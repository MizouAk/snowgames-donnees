<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Lightweight API security smoke tests (no DB setup required).
 */
class AuthSessionSecurityTest extends TestCase
{
    public function test_guest_cannot_access_cart(): void
    {
        $this->getJson('/api/cart')->assertStatus(401);
    }

    public function test_knowledge_returns_503_when_internal_key_not_configured(): void
    {
        $prev = config('services.knowledge_internal_key');
        config(['services.knowledge_internal_key' => '']);

        try {
            $this->getJson('/api/knowledge', ['X-Internal-Key' => 'any'])->assertStatus(503);
        } finally {
            config(['services.knowledge_internal_key' => $prev]);
        }
    }

    public function test_chat_rejected_in_production_when_chatbot_secret_missing(): void
    {
        $prevEnv = config('app.env');
        $prevSecret = config('services.chatbot.internal_secret');
        config([
            'app.env' => 'production',
            'services.chatbot.internal_secret' => '',
        ]);

        try {
            $this->postJson('/api/chat', [
                'message' => 'hello',
                'session_id' => 's1',
            ])->assertStatus(503);
        } finally {
            config([
                'app.env' => $prevEnv,
                'services.chatbot.internal_secret' => $prevSecret,
            ]);
        }
    }

    public function test_chat_rejects_control_characters_in_message(): void
    {
        $prevEnv = config('app.env');
        config(['app.env' => 'testing']);

        try {
            $this->postJson('/api/chat', [
                'message' => "bad\x00char",
                'session_id' => 's1',
            ])->assertStatus(422);
        } finally {
            config(['app.env' => $prevEnv]);
        }
    }
}
