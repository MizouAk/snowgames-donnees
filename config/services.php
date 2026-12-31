<?php

return [

    /*
    |--------------------------------------------------------------------------
    | SPA URL (OAuth return — must match your React dev/prod origin)
    |--------------------------------------------------------------------------
    */
    'frontend_url' => trim((string) env('FRONTEND_URL', 'http://localhost:3000')),

    /*
    |--------------------------------------------------------------------------
    | Google OAuth (Socialite)
    |--------------------------------------------------------------------------
    |
    | GOOGLE_REDIRECT_URI must match exactly what you add in Google Cloud Console
    | (Laravel receives the callback), e.g. http://127.0.0.1:8000/auth/google/callback
    |
    */
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => (static function (): ?string {
            $raw = preg_replace('/[\r\n]+/', '', trim((string) env('GOOGLE_REDIRECT_URI', '')));
            if ($raw === '') {
                return null;
            }
            if (! preg_match('#^https?://#i', $raw)) {
                return 'https://'.ltrim($raw, '/');
            }

            return $raw;
        })(),
    ],

    /*
    |--------------------------------------------------------------------------
    | Demo online payment (no PSP)
    |--------------------------------------------------------------------------
    |
    | When true, POST /api/orders/{id}/pay-online marks the order paid (non-production
    | or explicit opt-in only — see OrderController).
    |
    */
    'simulate_online_payment' => (bool) env('SIMULATE_ONLINE_PAYMENT', false),

    /*
    |--------------------------------------------------------------------------
    | Brevo (Sendinblue) transactional API
    |--------------------------------------------------------------------------
    |
    | If BREVO_API_KEY is set, forgot-password emails are sent via HTTPS
    | (POST /v3/smtp/email) using your API key. Otherwise Laravel uses MAIL_* / Mail.
    |
    */
    'brevo' => [
        'api_key' => env('BREVO_API_KEY'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Internal API (chatbot → Laravel GET /api/knowledge)
    |--------------------------------------------------------------------------
    |
    | Set a long random value and pass the same as X-Internal-Key from the
    | Python service. Never expose this to browsers.
    |
    */
    'knowledge_internal_key' => env('LARAVEL_KNOWLEDGE_INTERNAL_KEY'),

    /*
    |--------------------------------------------------------------------------
    | Chatbot service (Laravel → Flask)
    |--------------------------------------------------------------------------
    |
    | Shared secret sent as X-Chatbot-Internal-Secret on server-to-server calls.
    | Set the same value in chatbot/.env as CHATBOT_INTERNAL_SECRET.
    |
    */
    'chatbot' => [
        'url' => trim((string) env('CHATBOT_URL', 'http://127.0.0.1:5000')),
        'internal_secret' => env('CHATBOT_INTERNAL_SECRET', ''),
    ],

];
