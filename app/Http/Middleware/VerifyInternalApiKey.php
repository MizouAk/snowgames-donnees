<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Server-to-server endpoints (e.g. chatbot → Laravel knowledge).
 * Requires X-Internal-Key matching services.knowledge_internal_key.
 */
class VerifyInternalApiKey
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('services.knowledge_internal_key', '');
        if ($expected === '') {
            abort(503, 'Knowledge endpoint is not configured.');
        }

        $provided = (string) $request->header('X-Internal-Key', '');
        if (! hash_equals($expected, $provided)) {
            abort(403, 'Forbidden');
        }

        return $next($request);
    }
}
