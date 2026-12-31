<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * WHY: Sanctum PAT in Authorization: Bearer bypasses cookie revocation unless explicitly designed;
 * this SPA deployment forbids alternate auth planes on the same API surface.
 */
class DisableBearerOnSPA
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->is('api/webhooks/*')) {
            return $next($request);
        }

        if ($request->bearerToken() !== null && $request->bearerToken() !== '') {
            abort(401, 'Bearer authentication is disabled for this API');
        }

        return $next($request);
    }
}
