<?php

namespace Tests\Feature\Dashboard;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\Support\CreatesSubmissions;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use CreatesSubmissions, RefreshDatabase;

    private User $teacher;

    private Course $course;

    private User $student;

    private Assignment $open;

    private Assignment $graded;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Notification::fake();
        $this->teacher = User::factory()->teacher()->create();
        $this->course = $this->teacherCourse($this->teacher);
        $this->student = $this->enrolledStudent($this->course);

        $this->open = Assignment::factory()->for($this->course)->create(['due_at' => now()->addDays(2), 'title' => 'Open essay']);
        Assignment::factory()->for($this->course)->create(['due_at' => now()->addDays(4), 'title' => 'Second essay']);
        $this->graded = Assignment::factory()->for($this->course)->closed()->create(['max_points' => 50]);
        Assignment::factory()->for($this->course)->draft()->create(['due_at' => now()->addDay()]);

        Submission::factory()->for($this->graded)->for($this->student, 'student')->released()
            ->create(['raw_score' => 40, 'final_score' => 40]);
        $this->submitAndProcess($this->open, $this->student, $this->fixture('essay_01'));
        $this->submitAndProcess($this->open, $this->enrolledStudent($this->course), $this->fixture('essay_02'));
    }

    public function test_student_dashboard(): void
    {
        $this->signIn($this->student);

        $this->getJson('/api/v1/me/dashboard')
            ->assertOk()
            ->assertJsonPath('data.role', 'student')
            ->assertJsonPath('data.stats.courses', 1)
            ->assertJsonPath('data.stats.submitted', 2)
            ->assertJsonPath('data.stats.average', 80)
            ->assertJsonPath('data.stats.upcoming_count', 1)
            ->assertJsonCount(2, 'data.due_soon')
            ->assertJsonPath('data.due_soon.0.title', 'Open essay')
            ->assertJsonPath('data.due_soon.0.submitted', true)
            ->assertJsonPath('data.due_soon.1.submitted', false)
            ->assertJsonPath('data.recent_grades.0.final_score', 40)
            ->assertJsonPath('data.recent_grades.0.max_points', 50)
            ->assertJsonCount(1, 'data.recent_receipts')
            ->assertJsonPath('data.recent_receipts.0.course.code', $this->course->code)
            ->assertJsonMissingPath('data.flagged_pending');
    }

    public function test_teacher_dashboard(): void
    {
        $this->signIn($this->teacher);

        $this->getJson('/api/v1/me/dashboard')
            ->assertOk()
            ->assertJsonPath('data.role', 'teacher')
            ->assertJsonPath('data.to_grade.count', 2)
            ->assertJsonCount(2, 'data.to_grade.items')
            ->assertJsonPath('data.flagged_pending.count', 1)
            ->assertJsonCount(2, 'data.flagged_pending.items.0.students')
            ->assertJsonPath('data.upcoming_deadlines.0.title', 'Open essay')
            ->assertJsonPath('data.upcoming_deadlines.0.submitted', 2)
            ->assertJsonPath('data.upcoming_deadlines.0.enrolled', 2)
            ->assertJsonPath('data.courses.0.students', 2)
            ->assertJsonPath('data.courses.0.submitted', 3)
            ->assertJsonPath('data.courses.0.graded', 1)
            ->assertJsonPath('data.courses.0.flagged', 2)
            ->assertJsonCount(3, 'data.recent_submissions');
    }

    public function test_teacher_dashboard_ignores_other_teachers_courses(): void
    {
        $this->signIn(User::factory()->teacher()->create());

        $this->getJson('/api/v1/me/dashboard')
            ->assertOk()
            ->assertJsonPath('data.to_grade.count', 0)
            ->assertJsonPath('data.flagged_pending.count', 0)
            ->assertJsonCount(0, 'data.courses');
    }

    public function test_admin_dashboard(): void
    {
        $this->signIn(User::factory()->admin()->create());

        $this->getJson('/api/v1/me/dashboard')
            ->assertOk()
            ->assertJsonPath('data.role', 'admin')
            ->assertJsonPath('data.similarity.flagged', 2)
            ->assertJsonPath('data.queue.failed_jobs', 0)
            ->assertJsonStructure(['data' => ['users_by_role', 'courses', 'assignments_by_status', 'submissions_per_day', 'recent_audit_events', 'queue']]);
    }

    public function test_dashboard_query_count_does_not_grow_with_class_size(): void
    {
        $this->signIn($this->teacher);
        DB::enableQueryLog();
        $this->getJson('/api/v1/me/dashboard')->assertOk();
        $before = count(DB::getQueryLog());

        foreach (range(1, 5) as $i) {
            Submission::factory()->for($this->open)->for($this->enrolledStudent($this->course), 'student')->create(['current_version_id' => null]);
        }
        DB::flushQueryLog();
        $this->getJson('/api/v1/me/dashboard')->assertOk();

        $this->assertSame($before, count(DB::getQueryLog()));
    }
}
