<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * WHY: APP_DEBUG in production leaks stack traces and secrets; insecure transport enables MITM.
 */
class ForceProductionSecurity
{
    public function handle(Request $request, Closure $next): Response
    {
        if (app()->environment('production') && config('app.debug')) {
            abort(500, 'Debug mode forbidden');
        }

        if (app()->environment('production') && ! $request->secure()) {
            // Railway/Docker healthchecks hit the app over plain HTTP on loopback; a 302 to
            // https breaks the deploy health probe (expects 2xx on GET /up).
            if ($request->is('up')) {
                return $next($request);
            }

            return redirect()->secure($request->getRequestUri());
        }

        return $next($request);
    }
}
