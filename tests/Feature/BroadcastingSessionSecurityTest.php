<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class BroadcastingSessionSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function statefulHeaders(): array
    {
        return ['Referer' => 'http://localhost:3000/'];
    }

    public function test_broadcasting_auth_applies_session_security_middleware(): void
    {
        $user = User::forceCreate([
            'name' => 'Echo',
            'email' => 'echo-broadcast@example.com',
            'password' => Hash::make('password'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $this->actingAs($user, 'web');
        $this->withSession(['session_version' => 0]);

        $user->forceFill(['session_version' => 9])->save();

        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\VerifyCsrfToken::class);

        $this->withHeaders($this->statefulHeaders())->postJson('/api/broadcasting/auth', [
            'socket_id' => '1.1',
            'channel_name' => 'private-notifications.'.$user->id,
        ])
            ->assertStatus(401)
            ->assertJsonFragment(['message' => 'Session revoked']);
    }

    public function test_broadcasting_auth_succeeds_when_stamp_matches_version(): void
    {
        $user = User::forceCreate([
            'name' => 'Echo2',
            'email' => 'echo-broadcast-ok@example.com',
            'password' => Hash::make('password'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $this->actingAs($user, 'web');
        $this->withSession(['session_version' => (int) $user->session_version]);

        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\VerifyCsrfToken::class);

        $this->withHeaders($this->statefulHeaders())->postJson('/api/broadcasting/auth', [
            'socket_id' => '2.2',
            'channel_name' => 'private-notifications.'.$user->id,
        ])
            ->assertOk();
    }

    public function test_broadcasting_auth_without_web_session_returns_403(): void
    {
        $user = User::forceCreate([
            'name' => 'EchoNoSess',
            'email' => 'echo-no-session@example.com',
            'password' => Hash::make('password'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $this->actingAs($user, 'sanctum');
        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\VerifyCsrfToken::class);

        // No Referer / SPA stateful headers — avoids StartSession for Sanctum stateful subset so
        // the request has no Laravel session while still resolving user via sanctum guard (PAT-style).
        $this->postJson('/api/broadcasting/auth', [
            'socket_id' => '3.3',
            'channel_name' => 'private-notifications.'.$user->id,
        ])
            ->assertStatus(403)
            ->assertJsonFragment([
                'message' => 'A browser session is required. Token-only authentication is not enabled for this API.',
            ]);
    }

    public function test_authenticated_user_without_session_is_rejected_on_protected_api(): void
    {
        $user = User::forceCreate([
            'name' => 'NoSess',
            'email' => 'no-session@example.com',
            'password' => Hash::make('password'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $this->actingAs($user, 'sanctum');

        $this->getJson('/api/user')
            ->assertStatus(403)
            ->assertJsonFragment([
                'message' => 'A browser session is required. Token-only authentication is not enabled for this API.',
            ]);
    }
}
