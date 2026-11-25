<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LoginTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_sign_in_with_valid_credentials(): void
    {
        $user = User::factory()->teacher()->create(['email' => 'sana@example.com']);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'SANA@example.com',
            'password' => 'Password123',
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('message', 'Signed in.')
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.role', 'teacher')
            ->assertJsonStructure(['data' => ['id', 'name', 'initials', 'email', 'role', 'is_active', 'last_login_at', 'unread_notifications_count']]);

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertNotNull($user->fresh()->last_login_at);
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.login', 'actor_id' => $user->id]);
    }

    public function test_remember_me_sets_a_recaller_cookie(): void
    {
        $user = User::factory()->create();

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'Password123',
            'remember' => true,
        ]);

        $response->assertOk();
        $this->assertNotEmpty(collect($response->headers->getCookies())
            ->filter(fn ($cookie) => str_starts_with($cookie->getName(), 'remember_web_')));
    }

    public function test_wrong_password_returns_validation_error(): void
    {
        $user = User::factory()->create();

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'WrongPass1',
        ]);

        $this->assertApiError($response, 422, 'validation')
            ->assertJsonValidationErrors('email')
            ->assertJsonPath('message', 'These credentials do not match our records.');
        $this->assertGuest('web');
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.login_failed']);
    }

    public function test_unknown_email_gets_the_same_error_as_wrong_password(): void
    {
        $this->postJson('/api/v1/auth/login', ['email' => 'ghost@example.com', 'password' => 'Password123'])
            ->assertStatus(422)
            ->assertJsonPath('message', 'These credentials do not match our records.');
    }

    public function test_deactivated_user_cannot_sign_in(): void
    {
        $user = User::factory()->inactive()->create();

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'Password123',
        ]);

        $this->assertApiError($response, 403, 'account-disabled');
        $this->assertGuest('web');
    }

    public function test_login_is_rate_limited_per_email_and_ip(): void
    {
        $user = User::factory()->create();

        foreach (range(1, 5) as $attempt) {
            $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'nope'])->assertStatus(422);
        }

        $response = $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'Password123']);

        $this->assertApiError($response, 429, 'rate-limited')->assertHeader('Retry-After');
        $this->assertStringContainsString('Try again in', $response->json('message'));

        $this->postJson('/api/v1/auth/login', ['email' => 'someone-else@example.com', 'password' => 'nope'])
            ->assertStatus(422);
    }

    public function test_login_requires_email_and_password(): void
    {
        $this->assertApiError($this->postJson('/api/v1/auth/login', []), 422, 'validation')
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_user_can_sign_out(): void
    {
        $user = $this->signIn();

        $this->postJson('/api/v1/auth/logout')
            ->assertOk()
            ->assertJsonPath('message', 'Signed out.');

        $this->assertGuest('web');
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.logout', 'actor_id' => $user->id]);
    }

    public function test_logout_requires_authentication(): void
    {
        $this->assertApiError($this->postJson('/api/v1/auth/logout'), 401, 'not-signed-in');
    }
}
