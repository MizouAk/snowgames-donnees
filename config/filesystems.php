<?php

/**
 * Override framework defaults for this project.
 *
 * Use the public disk by default so uploaded files in storage/app/public
 * are URL-accessible from /storage/* when the storage symlink exists.
 */
$base = require __DIR__.'/../vendor/laravel/framework/config/filesystems.php';

$base['default'] = env('FILESYSTEM_DISK', 'public');

$base['disks']['public'] = array_merge($base['disks']['public'] ?? [], [
    'driver' => 'local',
    'root' => storage_path('app/public'),
    'url' => rtrim((string) env('APP_URL', 'http://localhost'), '/').'/storage',
    'visibility' => 'public',
]);

$base['links'] = [
    public_path('storage') => storage_path('app/public'),
];

return $base;
