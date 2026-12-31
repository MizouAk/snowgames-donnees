<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Binds the Laravel session to users.session_version so global revoke/password bump
 * invalidates this browser session (single revocation source of truth).
 */
class VerifySessionVersion
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('security.session_version_check', true)) {
            return $next($request);
        }

        $user = $request->user();

        if (! $user) {
            return $next($request);
        }

        if (! $request->hasSession()) {
            // WHY: Bearer/PAT without a web session must not bypass session_version revocation for SPA API.
            return response()->json([
                'success' => false,
                'message' => 'A browser session is required. Token-only authentication is not enabled for this API.',
            ], 403);
        }

        $expected = (int) ($user->session_version ?? 0);
        // WHY: Session stores the bound epoch at login; DB is authoritative when admins bump session_version.
        $bound = $request->session()->get('session_version');

        if ($bound === null) {
            $request->session()->put('session_version', $expected);

            return $next($request);
        }

        if ((int) $bound !== $expected) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            // WHY: JSON body (not bare abort) keeps API tests and SPA error handling consistent.
            return response()->json([
                'success' => false,
                'message' => 'Session revoked',
            ], 401);
        }

        return $next($request);
    }
}
