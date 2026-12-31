<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;

class GoogleOAuthExchangeController extends Controller
{
    /**
     * Completes Google OAuth using a one-time server-issued code (no token in URL).
     */
    public function exchange(Request $request)
    {
        $data = $request->validate([
            'exchange' => 'required|string|size:64|alpha_num',
        ]);

        $cacheKey = 'oauth:google:'.hash('sha256', $data['exchange']);
        $userId = Cache::pull($cacheKey);

        if (! $userId) {
            return response()->json([
                'message' => 'Invalid or expired sign-in link. Please try Google sign-in again.',
            ], 422);
        }

        $user = User::find($userId);
        if (! $user) {
            return response()->json(['message' => 'User not found.'], 404);
        }

        $user->tokens()->delete();

        Auth::guard('web')->login($user, true);
        $request->session()->regenerate();
        $user->refresh();
        // WHY: Same binding as password login so revocation applies to Google exchanges too.
        $request->session()->put('session_version', (int) $user->session_version);

        return response()->json([
            'message' => 'Signed in',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'language' => $user->language,
            ],
        ]);
    }
}
