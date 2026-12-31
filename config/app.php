<?php

/**
 * Extends the framework defaults so Railway / copy-paste .env values that contain
 * trailing CR/LF do not break Symfony's URI validation during `php artisan route:cache`.
 */
$base = require __DIR__.'/../vendor/laravel/framework/config/app.php';

$base['url'] = trim((string) env('APP_URL', 'http://localhost'));
$base['frontend_url'] = trim((string) env('FRONTEND_URL', 'http://localhost:3000'));

$assetUrl = env('ASSET_URL');
$base['asset_url'] = ($assetUrl === null || $assetUrl === '') ? null : trim((string) $assetUrl);

return $base;
