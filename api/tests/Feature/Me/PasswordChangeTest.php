<?php

namespace Tests\Feature\Me;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PasswordChangeTest extends TestCase
{
    use RefreshDatabase;

    public function test_password_change_requires_current_password(): void
    {
        $this->signIn();

        $response = $this->putJson('/api/v1/me/password', [
            'current_password' => 'WrongPass1',
            'password' => 'NewSecret99',
            'password_confirmation' => 'NewSecret99',
        ]);

        $this->assertApiError($response, 422, 'validation')
            ->assertJsonValidationErrors('current_password')
            ->assertJsonPath('errors.current_password.0', 'Your current password is incorrect.');
    }

    public function test_new_password_must_differ_and_be_strong(): void
    {
        $this->signIn();

        $this->putJson('/api/v1/me/password', [
            'current_password' => 'Password123',
            'password' => 'Password123',
            'password_confirmation' => 'Password123',
        ])->assertJsonValidationErrors('password');

        $this->putJson('/api/v1/me/password', [
            'current_password' => 'Password123',
            'password' => 'abcdefgh',
            'password_confirmation' => 'abcdefgh',
        ])->assertJsonValidationErrors('password');
    }

    public function test_password_change_signs_out_other_sessions(): void
    {
        $user = $this->signIn(User::factory()->create());
        $other = User::factory()->create();
        $rememberToken = $user->remember_token;

        foreach ([[str_repeat('a', 40), $user->id], [str_repeat('b', 40), $user->id], [str_repeat('c', 40), $other->id]] as [$id, $owner]) {
            DB::table('sessions')->insert([
                'id' => $id, 'user_id' => $owner, 'ip_address' => '10.0.0.1',
                'user_agent' => 'test', 'payload' => '', 'last_activity' => now()->timestamp,
            ]);
        }

        $this->putJson('/api/v1/me/password', [
            'current_password' => 'Password123',
            'password' => 'NewSecret99',
            'password_confirmation' => 'NewSecret99',
        ])
            ->assertOk()
            ->assertJsonPath('data.sessions_revoked', 2);

        $user->refresh();
        $this->assertTrue(Hash::check('NewSecret99', $user->password));
        $this->assertNotSame($rememberToken, $user->remember_token);
        $this->assertSame(0, DB::table('sessions')->where('user_id', $user->id)->count());
        $this->assertSame(1, DB::table('sessions')->where('user_id', $other->id)->count());
        $this->assertAuthenticatedAs($user, 'web');
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.password_changed', 'actor_id' => $user->id]);
    }
}
