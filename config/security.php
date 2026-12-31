<?php

return [
    'llm_daily_budget' => (int) env('LLM_DAILY_BUDGET', 50),
    'flask_url' => env('FLASK_INTERNAL_URL', env('CHATBOT_URL', 'http://127.0.0.1:5000')),
    'session_version_check' => filter_var(env('SESSION_VERSION_CHECK', true), FILTER_VALIDATE_BOOL),
    'flask_jwt_secret' => env('FLASK_JWT_SECRET', ''),
    'psp_webhook_secret' => env('PSP_WEBHOOK_SECRET', ''),
];
