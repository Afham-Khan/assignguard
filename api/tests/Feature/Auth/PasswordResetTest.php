<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_reset_link_points_to_the_frontend(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'zainab@example.com']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'Zainab@example.com'])
            ->assertOk()
            ->assertJsonPath('success', true);

        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use ($user) {
            $url = $notification->toMail($user)->actionUrl;

            return $url === config('app.frontend_url').'/reset-password/'.$notification->token.'?email='.urlencode($user->email);
        });
    }

    public function test_unknown_email_gets_the_same_response(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.com'])
            ->assertOk()
            ->assertJsonPath('message', 'If an account exists for that email, a reset link is on its way.');

        Notification::assertNothingSent();
    }

    public function test_forgot_password_is_rate_limited(): void
    {
        Notification::fake();

        foreach (range(1, 3) as $attempt) {
            $this->postJson('/api/v1/auth/forgot-password', ['email' => 'a@example.com'])->assertOk();
        }

        $this->assertApiError($this->postJson('/api/v1/auth/forgot-password', ['email' => 'a@example.com']), 429, 'rate-limited');
    }

    public function test_password_can_be_reset_with_a_valid_token(): void
    {
        $user = User::factory()->create();
        $token = Password::broker()->createToken($user);
        DB::table('sessions')->insert([
            'id' => str_repeat('a', 40), 'user_id' => $user->id, 'ip_address' => '10.0.0.1',
            'user_agent' => 'test', 'payload' => '', 'last_activity' => now()->timestamp,
        ]);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'NewSecret99',
            'password_confirmation' => 'NewSecret99',
        ])->assertOk()->assertJsonPath('success', true);

        $this->assertTrue(Hash::check('NewSecret99', $user->fresh()->password));
        $this->assertDatabaseMissing('sessions', ['user_id' => $user->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.password_reset', 'actor_id' => $user->id]);
    }

    public function test_invalid_token_is_rejected(): void
    {
        $user = User::factory()->create();

        $response = $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'not-a-real-token',
            'email' => $user->email,
            'password' => 'NewSecret99',
            'password_confirmation' => 'NewSecret99',
        ]);

        $this->assertApiError($response, 422, 'validation')->assertJsonValidationErrors('email');
        $this->assertTrue(Hash::check('Password123', $user->fresh()->password));
    }

    public function test_reset_requires_a_strong_confirmed_password(): void
    {
        $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'x',
            'email' => 'a@example.com',
            'password' => 'short',
            'password_confirmation' => 'other',
        ])->assertStatus(422)->assertJsonValidationErrors('password');
    }
}
