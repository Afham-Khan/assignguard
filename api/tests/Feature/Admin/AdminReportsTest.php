<?php

namespace Tests\Feature\Admin;

use App\Enums\MatchReview;
use App\Enums\SimilarityStatus;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminReportsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create();
    }

    public function test_stats_shape_and_figures(): void
    {
        $course = Course::factory()->create();
        Course::factory()->archived()->create();
        $assignment = Assignment::factory()->for($course)->create();
        Assignment::factory()->for($course)->draft()->create();
        Submission::factory()->for($assignment)->flagged(80)->create(['first_submitted_at' => now()]);
        Submission::factory()->for($assignment)->create([
            'similarity_status' => SimilarityStatus::Done,
            'similarity_score' => 20,
            'first_submitted_at' => now()->subDays(2),
        ]);
        Submission::factory()->for($assignment)->create(['first_submitted_at' => now()->subDays(40)]);
        $this->signIn($this->admin);

        $response = $this->getJson('/api/v1/admin/stats')
            ->assertOk()
            ->assertJsonPath('data.users_by_role.admin', ['total' => 1, 'active' => 1])
            ->assertJsonPath('data.courses', ['active' => 1, 'archived' => 1])
            ->assertJsonPath('data.assignments_by_status', ['draft' => 1, 'published' => 1, 'closed' => 0])
            ->assertJsonPath('data.similarity', ['checked' => 2, 'flagged' => 1, 'flag_rate' => 50, 'average_score' => 50])
            ->assertJsonCount(30, 'data.submissions_per_day')
            ->assertJsonStructure(['data' => ['recent_audit_events']]);

        $series = collect($response->json('data.submissions_per_day'));
        $this->assertSame(now()->toDateString(), $series->last()['date']);
        $this->assertSame(1, $series->last()['count']);
        $this->assertSame(2, $series->sum('count'));
    }

    public function test_integrity_report_aggregates_per_course(): void
    {
        $web = Course::factory()->create(['code' => 'SE-312']);
        $empty = Course::factory()->create(['code' => 'CS-101']);
        $assignment = Assignment::factory()->for($web)->create();
        $a = Submission::factory()->for($assignment)->flagged(90)->create();
        $b = Submission::factory()->for($assignment)->flagged(70)->create();
        Submission::factory()->for($assignment)->create(['similarity_status' => SimilarityStatus::Done, 'similarity_score' => 10]);
        Submission::factory()->for($assignment)->create();
        SimilarityMatch::factory()->for($assignment)->reviewed(MatchReview::Confirmed)->create(['submission_a_id' => $a->id, 'submission_b_id' => $b->id]);
        SimilarityMatch::factory()->for($assignment)->reviewed(MatchReview::Dismissed)->create();
        SimilarityMatch::factory()->for($assignment)->create();
        $this->signIn($this->admin);

        $this->getJson('/api/v1/admin/reports/integrity')
            ->assertOk()
            ->assertJsonPath('data.summary.courses', 2)
            ->assertJsonPath('data.summary.flag_rate', 66.7)
            ->assertJsonPath('data.courses.0.course.code', 'SE-312')
            ->assertJsonPath('data.courses.0.submissions', 4)
            ->assertJsonPath('data.courses.0.checked', 3)
            ->assertJsonPath('data.courses.0.flagged', 2)
            ->assertJsonPath('data.courses.0.flag_rate', 66.7)
            ->assertJsonPath('data.courses.0.average_score', 56.7)
            ->assertJsonPath('data.courses.0.confirmed', 1)
            ->assertJsonPath('data.courses.0.dismissed', 1)
            ->assertJsonPath('data.courses.0.pending_review', 1)
            ->assertJsonPath('data.courses.1.course.id', $empty->id)
            ->assertJsonPath('data.courses.1.submissions', 0)
            ->assertJsonPath('data.courses.1.flag_rate', 0)
            ->assertJsonPath('data.courses.1.average_score', null);

        $this->getJson('/api/v1/admin/reports/integrity?term=Nope')->assertJsonPath('data.summary.courses', 0);
    }

    public function test_admin_course_list_includes_teacher_and_counts(): void
    {
        $course = Course::factory()->create();
        Course::factory()->create();
        $this->signIn($this->admin);

        $this->getJson("/api/v1/admin/courses?teacher_id={$course->teacher_id}")
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.teacher.id', $course->teacher_id)
            ->assertJsonPath('data.0.students_count', 0)
            ->assertJsonPath('data.0.join_code', $course->join_code);
    }

    public function test_audit_logs_filters_and_includes_actor(): void
    {
        $teacher = User::factory()->teacher()->create(['name' => 'Dr. Sana Malik']);
        $course = Course::factory()->for($teacher, 'teacher')->create();
        AuditLog::factory()->create(['actor_id' => $teacher->id, 'action' => 'course.created', 'subject_type' => Course::class, 'subject_id' => $course->id, 'created_at' => now()->subDays(3)]);
        AuditLog::factory()->create(['actor_id' => $teacher->id, 'action' => 'course.updated', 'subject_type' => Course::class, 'subject_id' => $course->id]);
        AuditLog::factory()->create(['actor_id' => $this->admin->id, 'action' => 'auth.login', 'subject_type' => User::class, 'subject_id' => $this->admin->id]);
        $this->signIn($this->admin);

        $this->getJson('/api/v1/admin/audit-logs?action=course.')
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.per_page', 50)
            ->assertJsonPath('data.0.action', 'course.updated')
            ->assertJsonPath('data.0.actor.name', 'Dr. Sana Malik')
            ->assertJsonPath('data.0.subject_type', 'Course');

        $this->getJson("/api/v1/admin/audit-logs?actor_id={$this->admin->id}")->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/admin/audit-logs?subject_type=User')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/admin/audit-logs?from='.now()->subDay()->toDateString())->assertJsonPath('meta.total', 2);
        $this->getJson('/api/v1/admin/audit-logs?to='.now()->subDays(2)->toDateString())->assertJsonPath('meta.total', 1);

        $this->assertApiError($this->getJson('/api/v1/admin/audit-logs?subject_type=Password&action=DROP%25'), 422, 'validation')
            ->assertJsonValidationErrors(['subject_type', 'action']);
    }

    public function test_settings_get_and_update(): void
    {
        $this->signIn($this->admin);

        $this->getJson('/api/v1/admin/settings')
            ->assertOk()
            ->assertJsonPath('data.values.max_upload_mb', 10)
            ->assertJsonStructure(['data' => ['values' => ['default_allowed_extensions', 'ai_enabled', 'institution_name'], 'supported_extensions']]);

        $this->putJson('/api/v1/admin/settings', [
            'default_allowed_extensions' => ['PDF', '.py'],
            'max_upload_mb' => '25',
            'ai_enabled' => false,
            'institution_name' => 'COMSATS Lahore',
        ])
            ->assertOk()
            ->assertJsonPath('data.values.default_allowed_extensions', ['pdf', 'py'])
            ->assertJsonPath('data.values.max_upload_mb', 25)
            ->assertJsonPath('data.values.ai_enabled', false);

        $this->assertDatabaseHas('audit_logs', ['action' => 'settings.updated']);
    }

    public function test_settings_validation(): void
    {
        $this->signIn($this->admin);

        $this->assertApiError($this->putJson('/api/v1/admin/settings', [
            'default_allowed_extensions' => ['pdf', 'exe'],
            'max_upload_mb' => 51,
            'default_similarity_threshold' => 5,
            'ai_enabled' => 'maybe',
        ]), 422, 'validation')->assertJsonValidationErrors([
            'default_allowed_extensions.1', 'max_upload_mb', 'default_similarity_threshold', 'ai_enabled',
        ]);

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->putJson('/api/v1/admin/settings', ['max_upload_mb' => 5]), 403, 'forbidden');
    }
}
