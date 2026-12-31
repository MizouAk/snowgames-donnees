<?php

$corsOriginFromUrl = static function (?string $url): ?string {
    $url = trim((string) $url);
    if ($url === '') {
        return null;
    }
    $parts = parse_url($url);
    if ($parts === false || empty($parts['scheme']) || empty($parts['host'])) {
        return null;
    }
    $scheme = strtolower((string) $parts['scheme']);
    if (! in_array($scheme, ['http', 'https'], true)) {
        return null;
    }
    $port = isset($parts['port']) ? ':'.$parts['port'] : '';

    return $scheme.'://'.$parts['host'].$port;
};

$defaults = 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173';

$explicit = env('CORS_ALLOWED_ORIGINS');
if ($explicit === null || trim((string) $explicit) === '') {
    $rawList = in_array(env('APP_ENV'), ['local', 'testing'], true) ? $defaults : '';
} else {
    $rawList = (string) $explicit;
}

$merged = [];
foreach (explode(',', $rawList) as $piece) {
    $o = $corsOriginFromUrl(trim($piece));
    if ($o !== null) {
        $merged[] = $o;
    }
}
foreach ([config('app.url'), config('app.frontend_url')] as $url) {
    $o = $corsOriginFromUrl($url);
    if ($o !== null) {
        $merged[] = $o;
    }
}

$origins = array_values(array_unique($merged));

return [

    'paths' => ['api/*', 'sanctum/csrf-cookie', 'sanctum/auth/*'],

    'allowed_methods' => ['*'],

    'allowed_origins' => $origins,

    /*
     * LAN regex patterns: enabled only in local/testing. Production must list exact
     * origins in CORS_ALLOWED_ORIGINS and/or APP_URL / FRONTEND_URL (merged above).
     */
    'allowed_origins_patterns' => in_array(config('app.env'), ['local', 'testing'], true)
        ? [
            '#^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$#i',
            '#^https?://192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$#i',
            '#^https?://10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$#i',
        ]
        : [],

    'allowed_headers' => [
        'Accept',
        'Accept-Language',
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'X-CSRF-TOKEN',
        'X-XSRF-TOKEN',
        'X-Language',
        'X-Internal-Key',
        'X-Chatbot-Internal-Secret',
    ],

    'exposed_headers' => [
        'Content-Type',
        'X-XSRF-TOKEN',
    ],

    'max_age' => 3600,

    'supports_credentials' => true,

];
