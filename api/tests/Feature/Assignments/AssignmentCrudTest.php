<?php

namespace Tests\Feature\Assignments;

use App\Enums\AssignmentKind;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class AssignmentCrudTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom();
    }

    private function payload(array $overrides = []): array
    {
        return [
            'title' => 'A5: Queues and Jobs',
            'instructions' => 'Explain the database queue driver.',
            'due_at' => now()->addWeek()->toIso8601String(),
            ...$overrides,
        ];
    }

    public function test_teacher_creates_a_draft_with_defaults_from_settings(): void
    {
        app(SettingsService::class)->setMany(['default_allowed_extensions' => ['pdf', 'txt'], 'default_similarity_threshold' => 55]);
        $this->signIn($this->teacher);

        $response = $this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload())
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.allowed_extensions', ['pdf', 'txt'])
            ->assertJsonPath('data.similarity_threshold', 55)
            ->assertJsonPath('data.has_submissions', false)
            ->assertJsonPath('data.rubric_locked', false);

        $this->assertDatabaseHas('assignments', ['id' => $response->json('data.id'), 'created_by' => $this->teacher->id]);
        $this->assertTrue(AuditLog::where('action', 'assignment.created')->exists());
    }

    public function test_create_normalises_extensions_and_accepts_full_settings(): void
    {
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload([
            'kind' => 'code',
            'allowed_extensions' => ['.PY', 'java', 'py'],
            'late_until' => now()->addWeek()->addDays(2)->toIso8601String(),
            'late_penalty_per_day' => 12.5,
            'max_attempts' => 5,
            'max_file_mb' => 5,
            'similarity_threshold' => 60,
        ]))
            ->assertCreated()
            ->assertJsonPath('data.kind', 'code')
            ->assertJsonPath('data.allowed_extensions', ['py', 'java'])
            ->assertJsonPath('data.late_penalty_per_day', 12.5)
            ->assertJsonPath('data.max_attempts', 5);
    }

    public function test_create_validation(): void
    {
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/courses/{$this->course->id}/assignments", [
            'title' => 'x',
            'due_at' => now()->subDay()->toIso8601String(),
            'late_penalty_per_day' => 150,
            'max_attempts' => 11,
            'allowed_extensions' => ['exe'],
            'max_file_mb' => 500,
            'similarity_threshold' => 5,
            'kind' => 'video',
        ])
            ->assertStatus(422)
            ->assertJsonPath('code', 'validation')
            ->assertJsonValidationErrors(['title', 'due_at', 'late_penalty_per_day', 'max_attempts', 'allowed_extensions.0', 'max_file_mb', 'similarity_threshold', 'kind']);

        $this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload([
            'late_until' => now()->addDays(2)->toIso8601String(),
            'publish_at' => now()->addWeeks(2)->toIso8601String(),
        ]))->assertJsonValidationErrors(['late_until', 'publish_at']);
    }

    public function test_only_the_course_teacher_can_create(): void
    {
        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload()), 403, 'forbidden');

        $this->signIn($this->student());
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload()), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload()), 403, 'forbidden');
    }

    public function test_teacher_list_has_counts_for_every_status(): void
    {
        $a = $this->assignment(['title' => 'Alpha', 'due_at' => now()->addDays(1)]);
        $this->assignment(['title' => 'Draft one', 'status' => 'draft', 'due_at' => now()->addDays(2)]);
        $this->submissionFor($a, $this->student(0), ['flagged' => true, 'is_late' => true, 'late_days' => 1]);
        $this->submissionFor($a, $this->student(1), ['graded_at' => now(), 'final_score' => 70]);

        $this->signIn($this->teacher);

        $this->getJson("/api/v1/courses/{$this->course->id}/assignments")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.title', 'Alpha')
            ->assertJsonPath('data.0.counts', ['enrolled' => 3, 'submitted' => 2, 'graded' => 1, 'released' => 0, 'flagged' => 1, 'late' => 1]);

        $this->getJson("/api/v1/courses/{$this->course->id}/assignments?status=draft")
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Draft one');
    }

    public function test_student_list_shows_only_visible_assignments_with_own_submission(): void
    {
        $student = $this->student(0);
        $visible = $this->assignment(['title' => 'Visible']);
        $this->assignment(['title' => 'Draft', 'status' => 'draft']);
        $this->assignment(['title' => 'Scheduled', 'publish_at' => now()->addDay(), 'due_at' => now()->addWeek()]);
        $this->submissionFor($visible, $student);
        $this->submissionFor($visible, $this->student(1));

        $this->signIn($student);

        $this->getJson("/api/v1/courses/{$this->course->id}/assignments")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Visible')
            ->assertJsonPath('data.0.my_submission.student_id', $student->id)
            ->assertJsonMissingPath('data.0.my_submission.grade')
            ->assertJsonMissingPath('data.0.counts')
            ->assertJsonMissingPath('data.0.similarity_threshold');
    }

    public function test_outsiders_cannot_list_or_view(): void
    {
        $assignment = $this->assignment();
        $outsider = User::factory()->student()->create();
        $this->enrol($outsider, Course::factory()->create());

        $this->signIn($outsider);
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/assignments"), 403, 'forbidden');
        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}"), 403, 'forbidden');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}"), 403, 'forbidden');
    }

    public function test_student_show_includes_question_rubric_and_own_submission(): void
    {
        $assignment = $this->assignment(['starter_text' => 'Answer the question below.']);
        $assignment->rubric()->create(['title' => 'Clarity', 'max_points' => 100, 'position' => 0]);
        $this->submissionFor($assignment, $this->student(0));

        $this->signIn($this->student(0));

        $this->getJson("/api/v1/assignments/{$assignment->id}")
            ->assertOk()
            ->assertJsonPath('data.starter_text', 'Answer the question below.')
            ->assertJsonPath('data.rubric.0.title', 'Clarity')
            ->assertJsonPath('data.my_submission.attempts', 1)
            ->assertJsonPath('data.course.code', 'SE-312')
            ->assertJsonMissingPath('data.similarity_threshold');
    }

    public function test_student_cannot_view_a_draft(): void
    {
        $assignment = $this->assignment(['status' => 'draft']);
        $this->signIn($this->student());

        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}"), 403, 'forbidden');
    }

    public function test_teacher_updates_due_dates(): void
    {
        $assignment = $this->assignment();
        $this->signIn($this->teacher);
        $due = now()->addDays(10)->startOfMinute();

        $this->putJson("/api/v1/assignments/{$assignment->id}", [
            'due_at' => $due->toIso8601String(),
            'late_until' => $due->copy()->addDay()->toIso8601String(),
            'title' => 'Renamed',
        ])->assertOk()->assertJsonPath('data.title', 'Renamed');

        $this->assertTrue($assignment->fresh()->due_at->equalTo($due));
        $this->assertTrue(AuditLog::where('action', 'assignment.updated')->exists());
    }

    public function test_update_checks_dates_against_stored_values(): void
    {
        $assignment = $this->assignment(['due_at' => now()->addWeek()]);
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/assignments/{$assignment->id}", ['late_until' => now()->addDay()->toIso8601String()])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['late_until']);
    }

    public function test_kind_and_extensions_are_locked_after_first_submission(): void
    {
        $assignment = $this->assignment();
        $this->submissionFor($assignment, $this->student());
        $this->signIn($this->teacher);

        $this->assertApiError($this->putJson("/api/v1/assignments/{$assignment->id}", ['kind' => 'code']), 409, 'has-submissions');
        $this->assertApiError($this->putJson("/api/v1/assignments/{$assignment->id}", ['allowed_extensions' => ['pdf']]), 409, 'has-submissions');

        $this->putJson("/api/v1/assignments/{$assignment->id}", ['kind' => 'text', 'allowed_extensions' => ['pdf', 'docx', 'txt']])
            ->assertOk();
        $this->assertSame(AssignmentKind::Text, $assignment->fresh()->kind);
    }

    public function test_admin_can_view_but_not_change(): void
    {
        $assignment = $this->assignment();
        $this->signIn(User::factory()->admin()->create());

        $this->getJson("/api/v1/assignments/{$assignment->id}")->assertOk();
        $this->assertApiError($this->putJson("/api/v1/assignments/{$assignment->id}", ['title' => 'Nope']), 403, 'forbidden');
        $this->assertApiError($this->deleteJson("/api/v1/assignments/{$assignment->id}"), 403, 'forbidden');
    }

    public function test_delete_only_without_submissions(): void
    {
        $empty = $this->assignment();
        $used = $this->assignment();
        $this->submissionFor($used, $this->student());
        $this->signIn($this->teacher);

        $this->deleteJson("/api/v1/assignments/{$empty->id}")->assertOk()->assertJsonPath('message', 'Assignment deleted.');
        $this->assertModelMissing($empty);

        $this->assertApiError($this->deleteJson("/api/v1/assignments/{$used->id}"), 409, 'has-submissions');
        $this->assertModelExists($used);
    }

    public function test_missing_assignment_is_404(): void
    {
        $this->signIn($this->teacher);
        $this->assertApiError($this->getJson('/api/v1/assignments/999999'), 404, 'not-found');
        $this->assertSame(0, Assignment::count());
    }

    public function test_default_file_limit_comes_from_settings_and_never_exceeds_the_site_limit(): void
    {
        $settings = app(SettingsService::class);
        $this->signIn($this->teacher);

        $settings->setMany(['default_max_file_mb' => 15, 'max_upload_mb' => 20]);
        $this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload())->assertCreated()
            ->assertJsonPath('data.max_file_mb', 15);

        $settings->setMany(['max_upload_mb' => 8]);
        $this->postJson("/api/v1/courses/{$this->course->id}/assignments", $this->payload())->assertCreated()
            ->assertJsonPath('data.max_file_mb', 8);
    }
}
