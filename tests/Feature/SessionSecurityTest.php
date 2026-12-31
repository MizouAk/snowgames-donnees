<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SessionSecurityTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Sanctum only starts the session for “stateful” SPA requests (Referer / Origin match).
     */
    private function statefulHeaders(): array
    {
        return ['Referer' => 'http://localhost:3000/'];
    }

    public function test_api_responses_include_strict_content_security_policy(): void
    {
        $this->getJson('/api/stats/store')
            ->assertOk()
            ->assertHeader('Content-Security-Policy');
    }

    public function test_session_stamp_mismatch_returns_401(): void
    {
        $user = User::forceCreate([
            'name' => 'Test',
            'email' => 'session-test@example.com',
            'password' => Hash::make('password'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $this->actingAs($user, 'web');
        $this->withSession(['session_version' => 0]);

        $user->forceFill(['session_version' => 7])->save();

        $this->withHeaders($this->statefulHeaders())->getJson('/api/user')
            ->assertStatus(401)
            ->assertJsonFragment(['message' => 'Session revoked']);
    }

    public function test_password_change_invalidates_other_session_stamps(): void
    {
        $user = User::forceCreate([
            'name' => 'Pwd',
            'email' => 'pwd-test@example.com',
            'password' => Hash::make('old-password-12'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $this->actingAs($user, 'web');
        $this->withSession(['session_version' => 0]);

        $this->withHeaders($this->statefulHeaders())->putJson('/api/user/settings', [
            'current_password' => 'old-password-12',
            'password' => 'new-password-12',
            'password_confirmation' => 'new-password-12',
        ])->assertOk();

        $user->refresh();
        $this->assertGreaterThan(0, (int) $user->session_version);
    }
}
