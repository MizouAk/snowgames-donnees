<?php

namespace App\Http\Middleware;

use App\Services\CspDocumentPolicy;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Per-request CSP nonce + strict document Content-Security-Policy on HTML responses.
 */
class CspNonceMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $nonce = CspDocumentPolicy::nonce();
        $request->attributes->set('csp_nonce', $nonce);

        /** @var Response $response */
        $response = $next($request);

        $ct = (string) $response->headers->get('Content-Type', '');
        if (! str_contains($ct, 'text/html')) {
            return $response;
        }

        $response->headers->set('Content-Security-Policy', CspDocumentPolicy::headerValue($nonce));

        return $response;
    }
}
