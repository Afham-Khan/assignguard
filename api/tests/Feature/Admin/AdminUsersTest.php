<?php

namespace Tests\Feature\Admin;

use App\Models\Course;
use App\Models\User;
use App\Notifications\PasswordLink;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class AdminUsersTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create(['name' => 'Admin Office']);
    }

    public function test_only_admins_reach_admin_routes(): void
    {
        foreach ([User::factory()->teacher()->create(), User::factory()->student()->create()] as $user) {
            $this->signIn($user);
            $this->assertApiError($this->getJson('/api/v1/admin/users'), 403, 'forbidden');
            $this->assertApiError($this->getJson('/api/v1/admin/stats'), 403, 'forbidden');
        }

        $this->app['auth']->forgetGuards();
        $this->assertApiError($this->getJson('/api/v1/admin/users'), 401, 'not-signed-in');
    }

    public function test_index_filters_searches_sorts_and_paginates(): void
    {
        User::factory()->teacher()->create(['name' => 'Bilal Ahmed', 'email' => 'bilal@uni.test']);
        User::factory()->student()->create(['name' => 'Ayesha Siddiqui', 'student_no' => 'FA23-BSE-001']);
        User::factory()->student()->inactive()->create(['name' => 'Zeeshan Haider']);
        $this->signIn($this->admin);

        $this->getJson('/api/v1/admin/users?per_page=10')->assertOk()
            ->assertJsonPath('meta.total', 4)
            ->assertJsonPath('meta.per_page', 10)
            ->assertJsonPath('data.0.name', 'Admin Office');

        $this->getJson('/api/v1/admin/users?role=student')->assertJsonPath('meta.total', 2);
        $this->getJson('/api/v1/admin/users?role=student&active=0')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.name', 'Zeeshan Haider');
        $this->getJson('/api/v1/admin/users?search=bse-001')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/admin/users?search=BILAL@')->assertJsonPath('data.0.email', 'bilal@uni.test');
        $this->getJson('/api/v1/admin/users?sort=name&direction=desc')->assertJsonPath('data.0.name', 'Zeeshan Haider');

        $this->assertApiError($this->getJson('/api/v1/admin/users?role=superuser'), 422, 'validation')->assertJsonValidationErrors('role');
    }

    public function test_admin_creates_a_teacher_who_receives_a_reset_link(): void
    {
        Notification::fake();
        $this->signIn($this->admin);

        $response = $this->postJson('/api/v1/admin/users', [
            'name' => 'Dr. Sana Malik',
            'email' => 'Sana.Malik@Uni.test',
            'role' => 'teacher',
            'department' => 'Software Engineering',
        ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'sana.malik@uni.test')
            ->assertJsonPath('data.role', 'teacher');

        $teacher = User::findOrFail($response->json('data.id'));
        Notification::assertSentTo($teacher, PasswordLink::class);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.created', 'subject_id' => $teacher->id, 'actor_id' => $this->admin->id]);
    }

    public function test_create_validates(): void
    {
        User::factory()->create(['email' => 'taken@uni.test']);
        $this->signIn($this->admin);

        $this->assertApiError($this->postJson('/api/v1/admin/users', [
            'name' => 'X',
            'email' => 'taken@uni.test',
            'role' => 'root',
        ]), 422, 'validation')->assertJsonValidationErrors(['name', 'email', 'role']);

        $this->postJson('/api/v1/admin/users', [
            'name' => 'Teacher With Number',
            'email' => 't@uni.test',
            'role' => 'teacher',
            'student_no' => 'FA23-1',
        ])->assertStatus(422)->assertJsonValidationErrors('student_no');
    }

    public function test_show_includes_courses_and_last_login(): void
    {
        $teacher = User::factory()->teacher()->create(['last_login_at' => now()->subHour()]);
        $course = Course::factory()->for($teacher, 'teacher')->create();
        $this->signIn($this->admin);

        $this->getJson("/api/v1/admin/users/{$teacher->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $teacher->id)
            ->assertJsonPath('data.taught_courses.0.id', $course->id)
            ->assertJsonPath('data.taught_courses.0.students_count', 0)
            ->assertJsonPath('data.enrolled_courses', [])
            ->assertJsonPath('data.submissions_count', 0)
            ->assertJsonStructure(['data' => ['last_login_at']]);
    }

    public function test_update_user_and_role_rules(): void
    {
        $student = User::factory()->student()->create(['student_no' => 'FA23-BSE-010']);
        $owner = User::factory()->teacher()->create();
        Course::factory()->for($owner, 'teacher')->create();
        $this->signIn($this->admin);

        $this->putJson("/api/v1/admin/users/{$student->id}", ['name' => 'Renamed Student', 'role' => 'teacher'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Renamed Student')
            ->assertJsonPath('data.role', 'teacher')
            ->assertJsonPath('data.student_no', null);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.updated', 'subject_id' => $student->id]);

        $this->assertApiError($this->putJson("/api/v1/admin/users/{$this->admin->id}", ['role' => 'teacher']), 422, 'cannot-change-own-role')
            ->assertJsonPath('errors.role.0', 'You cannot change your own role.');
        $this->assertApiError($this->putJson("/api/v1/admin/users/{$owner->id}", ['role' => 'student']), 422, 'teacher-owns-courses');
        $this->assertTrue($owner->fresh()->isTeacher());

        $this->putJson("/api/v1/admin/users/{$this->admin->id}", ['name' => 'Admin Desk'])->assertOk();
    }

    public function test_toggle_active_and_deactivated_user_is_locked_out(): void
    {
        $student = User::factory()->student()->create();
        $this->signIn($this->admin);

        $this->postJson("/api/v1/admin/users/{$student->id}/toggle-active")->assertOk()->assertJsonPath('data.is_active', false);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.deactivated', 'subject_id' => $student->id]);

        $this->assertApiError($this->postJson("/api/v1/admin/users/{$this->admin->id}/toggle-active"), 422, 'cannot-deactivate-self');

        $this->signIn($student->fresh());
        $this->assertApiError($this->getJson('/api/v1/courses'), 403, 'account-disabled');

        $this->signIn($this->admin);
        $this->postJson("/api/v1/admin/users/{$student->id}/toggle-active")->assertOk()->assertJsonPath('data.is_active', true);
    }

    public function test_reset_password_sends_a_link(): void
    {
        Notification::fake();
        $teacher = User::factory()->teacher()->create();
        $this->signIn($this->admin);

        $this->postJson("/api/v1/admin/users/{$teacher->id}/reset-password")->assertOk();

        Notification::assertSentTo($teacher, PasswordLink::class);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.password_reset_sent', 'subject_id' => $teacher->id]);
    }

    public function test_csv_import_creates_users_and_reports_rows(): void
    {
        Notification::fake();
        User::factory()->create(['email' => 'exists@uni.test']);
        $this->signIn($this->admin);

        $csv = implode("\n", [
            'name,email,role,student_no',
            'New Teacher,teacher@uni.test,Teacher,',
            'New Student,student@uni.test,student,fa23-bse-200',
            'Already Here,exists@uni.test,student,',
            'Bad Role,role@uni.test,dean,',
        ]);

        $this->postJson('/api/v1/admin/users/import', ['file' => UploadedFile::fake()->createWithContent('users.csv', $csv)])
            ->assertOk()
            ->assertJsonPath('data.summary', ['total' => 4, 'created' => 2, 'skipped' => 2])
            ->assertJsonPath('data.results.0.status', 'created')
            ->assertJsonPath('data.results.2.status', 'exists')
            ->assertJsonPath('data.results.3.status', 'invalid')
            ->assertJsonPath('data.results.3.errors.role.0', 'Role must be admin, teacher or student.');

        $this->assertTrue(User::where('email', 'teacher@uni.test')->firstOrFail()->isTeacher());
        $this->assertSame('FA23-BSE-200', User::where('email', 'student@uni.test')->value('student_no'));
        Notification::assertSentTo(User::where('email', 'student@uni.test')->first(), PasswordLink::class);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.imported']);
    }

    public function test_index_accepts_role_lists_and_text_booleans(): void
    {
        User::factory()->teacher()->create(['name' => 'Bilal Ahmed']);
        User::factory()->student()->create(['name' => 'Ayesha Siddiqui']);
        User::factory()->student()->inactive()->create(['name' => 'Zeeshan Haider']);
        $this->signIn($this->admin);

        $this->getJson('/api/v1/admin/users?role[]=teacher&role[]=student')->assertOk()->assertJsonPath('meta.total', 3);
        $this->getJson('/api/v1/admin/users?role=teacher,admin')->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson('/api/v1/admin/users?role=student&active=false')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.name', 'Zeeshan Haider');
        $this->getJson('/api/v1/admin/users?active=true')->assertJsonPath('meta.total', 3);
        $this->getJson('/api/v1/admin/users?active=1&role[]=student')->assertJsonPath('meta.total', 1);
        $this->assertApiError($this->getJson('/api/v1/admin/users?role[]=student&role[]=root'), 422, 'validation')->assertJsonValidationErrors('role');
        $this->assertApiError($this->getJson('/api/v1/admin/users?active=maybe'), 422, 'validation')->assertJsonValidationErrors('active');
    }

    public function test_account_emails_are_queued_after_commit(): void
    {
        Queue::fake();
        $this->signIn($this->admin);

        $this->postJson('/api/v1/admin/users', ['name' => 'Dr. Sana Malik', 'email' => 'sana@uni.test', 'role' => 'teacher'])->assertCreated();

        Queue::assertPushed(SendQueuedNotifications::class, fn (SendQueuedNotifications $job) => $job->notification instanceof PasswordLink
            && $job->notification->newAccount
            && $job->notification->afterCommit);

        $user = User::where('email', 'sana@uni.test')->firstOrFail();
        $mail = (new PasswordLink('token-1', newAccount: true))->toMail($user);
        $this->assertSame('Your AssignGuard account is ready', $mail->subject);
        $this->assertSame('Set your password', $mail->actionText);
        $this->assertStringStartsWith(config('app.frontend_url').'/reset-password/token-1', $mail->actionUrl);
    }
}
