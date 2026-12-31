<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * Structured security events (no passwords, tokens, or bodies).
 */
class SecurityAudit
{
    public static function event(string $event, array $context = []): void
    {
        $payload = array_merge([
            'channel' => 'security',
            'event' => $event,
            'ip' => request()?->ip(),
        ], self::scrub($context));

        Log::info('security.'.$event, $payload);
    }

    public static function loginFailed(string $email, Request $request): void
    {
        self::event('login_failed', [
            'email_hash' => hash('sha256', strtolower(trim($email))),
        ]);
    }

    public static function loginSuccess(int $userId, Request $request): void
    {
        self::event('login_success', ['user_id' => $userId]);
    }

    public static function adminAction(string $action, int $userId, array $context = []): void
    {
        self::event('admin_'.$action, array_merge(['actor_id' => $userId], $context));
    }

    public static function sessionEvent(string $event, int $userId, array $context = []): void
    {
        self::event('session_'.$event, array_merge(['user_id' => $userId], $context));
    }

    private static function scrub(array $context): array
    {
        $blocked = ['password', 'password_confirmation', 'token', 'authorization', 'cookie'];

        return collect($context)->reject(function ($value, $key) use ($blocked) {
            return in_array(strtolower((string) $key), $blocked, true);
        })->all();
    }
}
