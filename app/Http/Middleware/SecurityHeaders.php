<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        $response->headers->set('X-Frame-Options', 'SAMEORIGIN');
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

        if (! app()->environment('local', 'testing')) {
            $response->headers->set(
                'Strict-Transport-Security',
                'max-age=31536000; includeSubDomains'
            );
        }

        if ($request->is('api/*')) {
            $cspCfg = config('security.csp.api', []);
            if ($cspCfg['enabled'] ?? true) {
                $policy = trim((string) ($cspCfg['policy'] ?? ''));
                if ($policy === '') {
                    $policy = trim((string) config('security.api_content_security_policy', ''));
                }
                if ($policy === '') {
                    $policy = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
                }
                $header = ($cspCfg['report_only'] ?? false)
                    ? 'Content-Security-Policy-Report-Only'
                    : 'Content-Security-Policy';
                $response->headers->set($header, $policy);
            }
        }

        return $response;
    }
}
