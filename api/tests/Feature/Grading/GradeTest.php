<?php

namespace Tests\Feature\Grading;

use App\Enums\SubmissionStatus;
use App\Models\AuditLog;
use App\Models\Submission;
use App\Models\User;
use App\Notifications\GradesReleased;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class GradeTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom(2);
        Notification::fake();
    }

    private function rubricAssignment(array $attributes = [])
    {
        $assignment = $this->assignment(['max_points' => 100, 'late_penalty_per_day' => 10, ...$attributes]);
        $assignment->rubric()->create(['title' => 'Content', 'max_points' => 60, 'position' => 0]);
        $assignment->rubric()->create(['title' => 'Writing', 'max_points' => 40, 'position' => 1]);

        return $assignment->load('rubric');
    }

    private function scores($assignment, float $first, float $second): array
    {
        return [
            ['criterion_id' => $assignment->rubric[0]->id, 'points' => $first, 'comment' => 'Solid'],
            ['criterion_id' => $assignment->rubric[1]->id, 'points' => $second],
        ];
    }

    public function test_rubric_grade_sums_criteria_and_stays_hidden(): void
    {
        $assignment = $this->rubricAssignment();
        $submission = $this->submissionFor($assignment, $this->student());
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/submissions/{$submission->id}/grade", [
            'scores' => $this->scores($assignment, 50, 30.5),
            'feedback' => 'Good structure.',
            'feedback_source' => 'gemini',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'graded')
            ->assertJsonPath('data.grade.raw_score', 80.5)
            ->assertJsonPath('data.grade.penalty', 0)
            ->assertJsonPath('data.grade.final_score', 80.5)
            ->assertJsonPath('data.grade.feedback_source', 'gemini')
            ->assertJsonPath('data.rubric_scores.0.comment', 'Solid')
            ->assertJsonPath('data.is_released', false);

        $this->assertSame($this->teacher->id, $submission->fresh()->graded_by);
        $this->assertTrue(AuditLog::where('action', 'grade.saved')->exists());
        Notification::assertNothingSent();

        $this->signIn($this->student());
        $this->getJson("/api/v1/assignments/{$assignment->id}/my-submission")->assertJsonMissingPath('data.submission.grade');
    }

    public function test_rubric_scores_are_validated_against_each_criterion(): void
    {
        $assignment = $this->rubricAssignment();
        $submission = $this->submissionFor($assignment, $this->student());
        $this->signIn($this->teacher);
        $url = "/api/v1/submissions/{$submission->id}/grade";

        $this->putJson($url, ['scores' => $this->scores($assignment, 61, 10)])
            ->assertStatus(422)->assertJsonValidationErrors(["scores.{$assignment->rubric[0]->id}"]);

        $this->putJson($url, ['scores' => [['criterion_id' => $assignment->rubric[0]->id, 'points' => 10]]])
            ->assertStatus(422)->assertJsonValidationErrors(["scores.{$assignment->rubric[1]->id}"]);

        $this->putJson($url, ['scores' => [...$this->scores($assignment, 1, 1), ['criterion_id' => 999999, 'points' => 1]]])
            ->assertStatus(422)->assertJsonValidationErrors(['scores']);

        $this->putJson($url, ['scores' => [['criterion_id' => $assignment->rubric[0]->id, 'points' => -1]], 'feedback_source' => 'robot'])
            ->assertStatus(422)->assertJsonValidationErrors(['scores.0.points', 'feedback_source']);

        $this->assertNull($submission->fresh()->graded_at);
    }

    public function test_raw_score_without_rubric(): void
    {
        $assignment = $this->assignment(['max_points' => 20]);
        $submission = $this->submissionFor($assignment, $this->student());
        $this->signIn($this->teacher);
        $url = "/api/v1/submissions/{$submission->id}/grade";

        $this->putJson($url, ['raw_score' => 21])->assertStatus(422)->assertJsonValidationErrors(['raw_score']);
        $this->putJson($url, [])->assertStatus(422)->assertJsonValidationErrors(['raw_score']);

        $this->putJson($url, ['raw_score' => 17.25, 'feedback' => 'Nice'])
            ->assertOk()
            ->assertJsonPath('data.grade.final_score', 17.25)
            ->assertJsonPath('data.grade.feedback_source', 'manual');
    }

    public function test_late_penalty_math(): void
    {
        $assignment = $this->assignment(['max_points' => 100, 'late_penalty_per_day' => 10]);
        $late = $this->submissionFor($assignment, $this->student(0), ['is_late' => true, 'late_days' => 2]);
        $veryLate = $this->submissionFor($assignment, $this->student(1), ['is_late' => true, 'late_days' => 15]);
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/submissions/{$late->id}/grade", ['raw_score' => 80])
            ->assertJsonPath('data.grade.raw_score', 80)
            ->assertJsonPath('data.grade.penalty', 16)
            ->assertJsonPath('data.grade.final_score', 64);

        $this->putJson("/api/v1/submissions/{$veryLate->id}/grade", ['raw_score' => 50])
            ->assertJsonPath('data.grade.penalty', 50)
            ->assertJsonPath('data.grade.final_score', 0);
    }

    public function test_only_the_course_teacher_grades(): void
    {
        $assignment = $this->assignment();
        $submission = $this->submissionFor($assignment, $this->student());

        foreach ([User::factory()->admin()->create(), User::factory()->teacher()->create(), $this->student()] as $user) {
            $this->signIn($user);
            $this->assertApiError($this->putJson("/api/v1/submissions/{$submission->id}/grade", ['raw_score' => 1]), 403, 'forbidden');
            $this->assertApiError($this->postJson("/api/v1/submissions/{$submission->id}/release"), 403, 'forbidden');
            $this->assertApiError($this->postJson("/api/v1/assignments/{$assignment->id}/release-grades"), 403, 'forbidden');
        }

        $this->assertNull($submission->fresh()->graded_at);
    }

    public function test_release_shows_the_grade_and_notifies(): void
    {
        $assignment = $this->assignment();
        $student = $this->student();
        $submission = $this->submissionFor($assignment, $student);
        $this->signIn($this->teacher);

        $this->assertApiError($this->postJson("/api/v1/submissions/{$submission->id}/release"), 422, 'not-graded');

        $this->putJson("/api/v1/submissions/{$submission->id}/grade", ['raw_score' => 70, 'feedback' => 'Well done'])->assertOk();
        $this->postJson("/api/v1/submissions/{$submission->id}/release")
            ->assertOk()
            ->assertJsonPath('data.status', 'returned')
            ->assertJsonPath('data.is_released', true);
        Notification::assertSentToTimes($student, GradesReleased::class, 1);

        $this->postJson("/api/v1/submissions/{$submission->id}/release")->assertOk()->assertJsonPath('message', 'Grade was already released.');
        Notification::assertSentToTimes($student, GradesReleased::class, 1);

        $this->signIn($student);
        $this->getJson("/api/v1/assignments/{$assignment->id}/my-submission")
            ->assertJsonPath('data.submission.grade.final_score', 70)
            ->assertJsonPath('data.submission.grade.feedback', 'Well done');
    }

    public function test_editing_after_release_is_audited_and_renotifies(): void
    {
        $assignment = $this->assignment();
        $student = $this->student();
        $submission = $this->submissionFor($assignment, $student, ['status' => 'returned', 'graded_at' => now(), 'released_at' => now(), 'raw_score' => 60, 'final_score' => 60]);
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/submissions/{$submission->id}/grade", ['raw_score' => 65])
            ->assertOk()
            ->assertJsonPath('data.status', 'returned')
            ->assertJsonPath('data.grade.final_score', 65);

        $log = AuditLog::where('action', 'grade.updated_after_release')->firstOrFail();
        $this->assertEquals(60, $log->meta['previous_final_score']);
        Notification::assertSentTo($student, GradesReleased::class, fn (GradesReleased $n) => $n->updated);
    }

    public function test_release_all_graded(): void
    {
        $this->buildClassroom(0);
        $assignment = $this->assignment();
        $students = User::factory()->student()->count(4)->create()->each(fn ($s) => $this->enrol($s));
        $this->submissionFor($assignment, $students[0], ['graded_at' => now(), 'status' => 'graded', 'final_score' => 50]);
        $this->submissionFor($assignment, $students[1], ['graded_at' => now(), 'status' => 'graded', 'final_score' => 60]);
        $this->submissionFor($assignment, $students[2]);
        $this->submissionFor($assignment, $students[3], ['graded_at' => now(), 'released_at' => now(), 'status' => 'returned', 'final_score' => 70]);
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/assignments/{$assignment->id}/release-grades")
            ->assertOk()
            ->assertJsonPath('data.released', 2)
            ->assertJsonPath('message', 'Released 2 grades.');

        $this->assertSame(3, Submission::whereNotNull('released_at')->count());
        $this->assertSame(3, Submission::where('status', SubmissionStatus::Returned)->count());
        Notification::assertSentTimes(GradesReleased::class, 2);
        Notification::assertNotSentTo($students[2], GradesReleased::class);

        $this->postJson("/api/v1/assignments/{$assignment->id}/release-grades")->assertJsonPath('data.released', 0);
    }
}
