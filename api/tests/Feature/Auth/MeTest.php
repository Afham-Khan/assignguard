<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class MeTest extends TestCase
{
    use RefreshDatabase;

    public function test_me_returns_the_signed_in_user_with_unread_count(): void
    {
        $user = $this->signIn(User::factory()->student()->create(['name' => 'Hamza Qureshi']));
        $user->notifications()->create(['id' => Str::uuid()->toString(), 'type' => 'App\\Notifications\\Test', 'data' => ['type' => 'test']]);

        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.initials', 'HQ')
            ->assertJsonPath('data.unread_notifications_count', 1)
            ->assertJsonMissingPath('data.password')
            ->assertJsonMissingPath('data.remember_token');
    }

    public function test_guest_gets_not_signed_in_envelope(): void
    {
        $this->assertApiError($this->getJson('/api/v1/auth/me'), 401, 'not-signed-in')
            ->assertJsonPath('message', 'You need to sign in to continue.')
            ->assertJsonMissingPath('errors');
    }

    public function test_deactivated_user_is_signed_out_with_account_disabled(): void
    {
        $user = $this->signIn(User::factory()->create());
        $user->update(['is_active' => false]);

        $this->assertApiError($this->getJson('/api/v1/auth/me'), 403, 'account-disabled');
        $this->assertGuest('web');
    }

    public function test_dashboard_returns_an_object_for_every_role(): void
    {
        foreach ([User::factory()->admin(), User::factory()->teacher(), User::factory()->student()] as $factory) {
            $this->signIn($factory->create());

            $response = $this->getJson('/api/v1/me/dashboard')->assertOk()->assertJsonPath('success', true);
            $this->assertStringContainsString('"data":{', $response->getContent());
        }
    }
}
