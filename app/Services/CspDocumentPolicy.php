<?php

namespace App\Services;

/**
 * Strict document CSP (nonce for Emotion & bootstrap inline script; no style-src unsafe-inline).
 */
final class CspDocumentPolicy
{
    public static function nonce(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=');
    }

    public static function connectSrc(): string
    {
        $custom = trim((string) config('spa.csp_connect_src'));
        if ($custom !== '') {
            return $custom;
        }

        $parts = collect(["'self'"]);

        $appUrl = (string) config('app.url');
        if ($appUrl !== '') {
            try {
                $u = parse_url($appUrl);
                if (is_array($u) && ! empty($u['scheme']) && ! empty($u['host'])) {
                    $origin = $u['scheme'].'://'.$u['host'].(isset($u['port']) ? ':'.$u['port'] : '');
                    $parts->push($origin);
                    $ws = ($u['scheme'] === 'https' ? 'wss' : 'ws').'://'.$u['host'].(isset($u['port']) ? ':'.$u['port'] : '');
                    $parts->push($ws);
                }
            } catch (\Throwable) {
                // ignore
            }
        }

        foreach (explode(',', (string) env('CORS_ALLOWED_ORIGINS', '')) as $o) {
            $o = trim($o);
            if ($o !== '') {
                $parts->push($o);
                try {
                    $u = parse_url($o);
                    if (is_array($u) && ! empty($u['scheme']) && ! empty($u['host'])) {
                        $ws = ($u['scheme'] === 'https' ? 'wss' : 'ws').'://'.$u['host'].(isset($u['port']) ? ':'.$u['port'] : '');
                        $parts->push($ws);
                    }
                } catch (\Throwable) {
                    // ignore
                }
            }
        }

        $parts->push('http://127.0.0.1:8000', 'http://localhost:8000', 'ws://127.0.0.1:6001', 'ws://localhost:6001', 'wss://127.0.0.1:6001', 'wss://localhost:6001');

        return $parts->unique()->implode(' ');
    }

    public static function headerValue(string $nonce): string
    {
        $n = $nonce;
        $connect = self::connectSrc();
        $styleAttr = strtolower(trim((string) config('spa.csp_style_src_attr', 'none')));
        if (! in_array($styleAttr, ['none', 'unsafe-inline'], true)) {
            $styleAttr = 'none';
        }

        $directives = [
            "default-src 'self'",
            "base-uri 'self'",
            "script-src 'self' 'nonce-{$n}'",
            "style-src-elem 'self' 'nonce-{$n}' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
            "style-src-attr '{$styleAttr}'",
            "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com",
            "img-src 'self' data: blob: https:",
            "connect-src {$connect}",
            "worker-src 'self' blob:",
            "frame-ancestors 'none'",
            "object-src 'none'",
            "form-action 'self'",
            'upgrade-insecure-requests',
        ];

        return implode('; ', $directives);
    }
}
