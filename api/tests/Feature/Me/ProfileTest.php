<?php

namespace Tests\Feature\Me;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_update_profile(): void
    {
        $user = $this->signIn(User::factory()->student()->create());

        $this->putJson('/api/v1/me/profile', [
            'name' => 'Fatima Zahra',
            'email' => 'Fatima.Zahra@Example.com',
            'department' => 'Computer Science',
            'student_no' => 'sp24-bcs-010',
        ])
            ->assertOk()
            ->assertJsonPath('message', 'Profile updated.')
            ->assertJsonPath('data.name', 'Fatima Zahra')
            ->assertJsonPath('data.email', 'fatima.zahra@example.com')
            ->assertJsonPath('data.student_no', 'SP24-BCS-010');

        $this->assertDatabaseHas('users', ['id' => $user->id, 'department' => 'Computer Science']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'profile.updated', 'actor_id' => $user->id]);
    }

    public function test_email_must_be_unique(): void
    {
        User::factory()->create(['email' => 'taken@example.com']);
        $this->signIn();

        $this->assertApiError($this->putJson('/api/v1/me/profile', ['email' => 'taken@example.com']), 422, 'validation')
            ->assertJsonValidationErrors('email');
    }

    public function test_keeping_own_email_is_allowed(): void
    {
        $user = $this->signIn();

        $this->putJson('/api/v1/me/profile', ['email' => $user->email, 'name' => 'Same Email'])->assertOk();
    }

    public function test_staff_cannot_set_a_student_number(): void
    {
        $this->signIn(User::factory()->teacher()->create());

        $this->putJson('/api/v1/me/profile', ['student_no' => 'FA23-BSE-100'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('student_no');
    }

    public function test_role_and_status_cannot_be_changed_via_profile(): void
    {
        $user = $this->signIn();

        $this->putJson('/api/v1/me/profile', ['name' => 'Still Student', 'role' => 'admin', 'is_active' => false])->assertOk();

        $this->assertTrue($user->fresh()->isStudent());
        $this->assertTrue($user->fresh()->is_active);
    }

    public function test_guest_cannot_update_profile(): void
    {
        $this->assertApiError($this->putJson('/api/v1/me/profile', ['name' => 'X']), 401, 'not-signed-in');
    }
}
