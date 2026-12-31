<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('notifications.{userId}', function ($user, $userId) {
    if (! $user) {
        return false;
    }
    // WHY: WebSocket subscription must respect the same revocation epoch as HTTP API (session binding).
    if (config('security.session_version_check', true) && request()->hasSession()) {
        $bound = request()->session()->get('session_version');
        if ($bound !== null && (int) $bound !== (int) $user->session_version) {
            return false;
        }
    }

    return (int) $user->id === (int) $userId;
});

// WHY: No anonymous business telemetry on a public channel; use authenticated private channels only.
Broadcast::channel('public-notifications', fn () => false);
