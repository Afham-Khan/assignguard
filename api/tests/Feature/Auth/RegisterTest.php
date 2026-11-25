<?php

namespace Tests\Feature\Auth;

use App\Enums\Role;
use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegisterTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $overrides = []): array
    {
        return [
            'name' => 'Ayesha Siddiqui',
            'email' => 'Ayesha@Example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
            'student_no' => 'fa23-bse-001',
            ...$overrides,
        ];
    }

    public function test_student_can_register_and_is_signed_in(): void
    {
        $response = $this->postJson('/api/v1/auth/register', $this->payload());

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.email', 'ayesha@example.com')
            ->assertJsonPath('data.role', 'student')
            ->assertJsonPath('data.student_no', 'FA23-BSE-001')
            ->assertJsonPath('data.unread_notifications_count', 0)
            ->assertJsonMissingPath('data.password');

        $user = User::where('email', 'ayesha@example.com')->firstOrFail();
        $this->assertAuthenticatedAs($user, 'web');
        $this->assertSame(Role::Student, $user->role);
        $this->assertNotNull($user->last_login_at);
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.registered', 'actor_id' => $user->id]);
    }

    public function test_role_cannot_be_chosen_on_registration(): void
    {
        $this->postJson('/api/v1/auth/register', $this->payload(['role' => 'admin']))->assertCreated();

        $this->assertSame(Role::Student, User::where('email', 'ayesha@example.com')->firstOrFail()->role);
    }

    public function test_registering_with_a_join_code_enrols_the_student(): void
    {
        $course = Course::factory()->create(['join_code' => 'WEBENG26']);

        $this->postJson('/api/v1/auth/register', $this->payload(['join_code' => 'webeng26']))->assertCreated();

        $user = User::where('email', 'ayesha@example.com')->firstOrFail();
        $this->assertTrue($course->hasStudent($user));
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.joined', 'subject_id' => $course->id]);
    }

    public function test_invalid_or_closed_join_codes_are_rejected(): void
    {
        Course::factory()->archived()->create(['join_code' => 'ARCHIVED']);
        Course::factory()->joinDisabled()->create(['join_code' => 'CLOSED26']);

        foreach (['NOPE1234', 'ARCHIVED', 'CLOSED26'] as $code) {
            $this->assertApiError(
                $this->postJson('/api/v1/auth/register', $this->payload(['join_code' => $code])),
                422,
                'validation',
            )->assertJsonValidationErrors('join_code');
        }

        $this->assertDatabaseMissing('users', ['email' => 'ayesha@example.com']);
    }

    public function test_validation_rules_are_enforced(): void
    {
        User::factory()->create(['email' => 'taken@example.com', 'student_no' => 'FA23-BSE-009']);

        $response = $this->postJson('/api/v1/auth/register', [
            'name' => '',
            'email' => 'TAKEN@example.com',
            'password' => 'lettersonly',
            'password_confirmation' => 'different',
            'student_no' => 'fa23-bse-009',
        ]);

        $this->assertApiError($response, 422, 'validation')
            ->assertJsonValidationErrors(['name', 'email', 'password', 'student_no']);
    }

    public function test_password_needs_letters_and_numbers(): void
    {
        $this->postJson('/api/v1/auth/register', $this->payload([
            'password' => '12345678',
            'password_confirmation' => '12345678',
        ]))->assertJsonValidationErrors('password');
    }
}
