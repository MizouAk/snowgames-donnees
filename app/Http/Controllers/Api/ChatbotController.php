<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ChatProxyRequest;
use App\Services\ChatbotService;

class ChatbotController extends Controller
{
    public function chat(ChatProxyRequest $request)
    {
        if (config('app.env') === 'production' && (! (bool) config('services.chatbot.internal_secret') || (string) config('security.flask_jwt_secret') === '')) {
            return response()->json([
                'success' => false,
                'message' => 'Chatbot is not configured.',
            ], 503);
        }

        try {
            $userId = $request->user()?->id;
            $payload = ChatbotService::forwardChat(
                (string) $request->validated('message'),
                $request->validated('session_id') ?? null,
                $userId !== null ? (int) $userId : null
            );

            if (($payload['success'] ?? true) === false) {
                $st = (int) ($payload['status'] ?? 502);

                return response()->json($payload, $st >= 400 && $st < 600 ? $st : 502);
            }

            return response()->json($payload);
        } catch (\RuntimeException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 503);
        } catch (\Illuminate\Http\Client\ConnectionException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Chatbot service is not available. Please try again later.',
            ], 503);
        } catch (\Exception $e) {
            report($e);

            return response()->json([
                'success' => false,
                'message' => 'An unexpected error occurred.',
            ], 500);
        }
    }
}
