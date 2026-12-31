<?php

namespace App\Services;

use Firebase\JWT\JWT;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class ChatbotService
{
    /**
     * WHY: Short-lived HS256 JWT proves Laravel authenticated the caller; Flask must not trust browser headers alone.
     */
    public static function mintChatJwt(?int $userId): string
    {
        $secret = (string) config('security.flask_jwt_secret');
        if ($secret === '') {
            throw new \RuntimeException('FLASK_JWT_SECRET is not configured');
        }

        $now = time();
        $payload = [
            'iss' => (string) config('app.url'),
            'aud' => 'chatbot',
            'sub' => 'laravel-proxy',
            'user_id' => $userId,
            'jti' => (string) Str::uuid(),
            'iat' => $now,
            'exp' => $now + 60,
        ];

        return JWT::encode($payload, $secret, 'HS256');
    }

    /**
     * @return array<string, mixed>
     */
    public static function forwardChat(string $message, ?string $sessionId, ?int $userId): array
    {
        $base = rtrim((string) config('services.chatbot.url'), '/');
        $secret = (string) config('services.chatbot.internal_secret');
        $jwt = self::mintChatJwt($userId);

        $http = Http::timeout(10)->acceptJson()->withHeaders([
            'Authorization' => 'Bearer '.$jwt,
        ]);
        if ($secret !== '') {
            $http = $http->withHeader('X-Chatbot-Internal-Secret', $secret);
        }

        $response = $http->post("{$base}/chat", [
            'message' => $message,
            'session_id' => $sessionId ?? 'default',
        ]);

        if ($response->successful()) {
            return $response->json() ?? ['success' => true];
        }

        return [
            'success' => false,
            'message' => 'Chatbot service returned an error.',
            'status' => $response->status(),
        ];
    }

    /**
     * Tell the Python chatbot to reload its knowledge from the DB.
     * Fire-and-forget: failures are logged but never block the admin request.
     */
    public static function refreshKnowledge(): void
    {
        Cache::forget('knowledge:chatbot_payload_v1');

        $url = rtrim((string) config('services.chatbot.url'), '/').'/refresh';
        $secret = (string) config('services.chatbot.internal_secret');

        try {
            $http = Http::timeout(5);
            if ($secret !== '') {
                $http = $http->withHeader('X-Chatbot-Internal-Secret', $secret);
            }
            $response = $http->post($url);
            Log::info('[ChatbotService] Refresh request sent', ['status' => $response->status()]);
        } catch (\Exception $e) {
            Log::warning('[ChatbotService] Could not reach chatbot', ['message' => $e->getMessage()]);
        }
    }
}
