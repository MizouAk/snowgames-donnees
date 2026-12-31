<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\SecurityAudit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class UserSessionController extends Controller
{
    /**
     * List other database sessions for the authenticated user (device management).
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $currentId = $request->session()->getId();

        $rows = DB::table('sessions')
            ->where('user_id', $user->id)
            ->orderByDesc('last_activity')
            ->get(['id', 'ip_address', 'user_agent', 'last_activity']);

        $sessions = $rows->map(function ($row) use ($currentId) {
            return [
                'id' => $row->id,
                'ip_address' => $row->ip_address,
                'user_agent' => $row->user_agent,
                'last_activity' => (int) $row->last_activity,
                'last_activity_human' => date('c', (int) $row->last_activity),
                'is_current' => $row->id === $currentId,
            ];
        });

        return response()->json([
            'success' => true,
            'data' => $sessions,
        ]);
    }

    /**
     * Terminate a single session (cannot terminate current via this route — use logout).
     */
    public function destroy(Request $request, string $sessionId)
    {
        $user = $request->user();
        if ($sessionId === $request->session()->getId()) {
            return response()->json([
                'success' => false,
                'message' => 'Use POST /logout to end the current session.',
            ], 422);
        }

        $deleted = DB::table('sessions')
            ->where('user_id', $user->id)
            ->where('id', $sessionId)
            ->delete();

        if ($deleted === 0) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found.',
            ], 404);
        }

        SecurityAudit::sessionEvent('revoked', (int) $user->id, ['revoked_session_id' => $sessionId]);

        return response()->json([
            'success' => true,
            'message' => 'Session terminated.',
        ]);
    }

    /**
     * Invalidate all other devices; current browser stays signed in.
     */
    public function revokeOthers(Request $request)
    {
        $user = $request->user();
        $user->increment('session_version');
        $user->refresh();

        $currentId = $request->session()->getId();
        DB::table('sessions')
            ->where('user_id', $user->id)
            ->where('id', '!=', $currentId)
            ->delete();

        $request->session()->put('session_version', (int) $user->session_version);

        SecurityAudit::sessionEvent('revoke_others', (int) $user->id, []);

        return response()->json([
            'success' => true,
            'message' => 'Signed out on all other devices.',
        ]);
    }

    /**
     * Sign out everywhere (this device included).
     */
    public function logoutAllDevices(Request $request)
    {
        $user = $request->user();
        $user->increment('session_version');
        DB::table('sessions')->where('user_id', $user->id)->delete();

        SecurityAudit::sessionEvent('logout_all', (int) $user->id, []);

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'success' => true,
            'message' => 'Signed out on all devices.',
        ]);
    }
}
