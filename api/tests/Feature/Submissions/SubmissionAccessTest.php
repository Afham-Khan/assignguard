<?php

namespace Tests\Feature\Submissions;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Models\Document;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class SubmissionAccessTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom(0);
        Storage::fake('local');
    }

    private function namedStudent(string $name, string $studentNo): User
    {
        return $this->enrol(User::factory()->student()->create(['name' => $name, 'student_no' => $studentNo]));
    }

    public function test_teacher_roster_includes_missing_students(): void
    {
        $assignment = $this->assignment(['max_points' => 100]);
        $ali = $this->namedStudent('Ali Raza', 'FA23-BSE-001');
        $bina = $this->namedStudent('Bina Khan', 'FA23-BSE-002');
        $this->namedStudent('Chand Bibi', 'FA23-BSE-003');
        $this->submissionFor($assignment, $ali, ['flagged' => true, 'similarity_score' => 80, 'graded_at' => now(), 'final_score' => 40, 'status' => 'graded']);
        $this->submissionFor($assignment, $bina, ['is_late' => true, 'late_days' => 1, 'final_score' => 90, 'graded_at' => now(), 'status' => 'graded']);
        $left = User::factory()->student()->create(['name' => 'Dawood Left']);
        $this->submissionFor($assignment, $left);   // submitted, then unenrolled

        $this->signIn($this->teacher);
        $url = "/api/v1/assignments/{$assignment->id}/submissions";

        $this->getJson($url)
            ->assertOk()
            ->assertJsonPath('meta.total', 4)
            ->assertJsonPath('data.0.student.name', 'Ali Raza')
            ->assertJsonPath('data.0.status', 'graded')
            ->assertJsonPath('data.0.enrolled', true)
            ->assertJsonPath('data.0.submission.similarity.flagged', true)
            ->assertJsonPath('data.0.submission.current_version.original_name', 'answer.txt')
            ->assertJsonPath('data.2.student.name', 'Chand Bibi')
            ->assertJsonPath('data.2.status', 'missing')
            ->assertJsonPath('data.2.submission', null)
            ->assertJsonPath('data.3.student.name', 'Dawood Left')
            ->assertJsonPath('data.3.enrolled', false);

        $this->getJson("{$url}?status=missing")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.student.name', 'Chand Bibi');
        $this->getJson("{$url}?flagged=1")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.student.name', 'Ali Raza');
        $this->getJson("{$url}?late=true")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.student.name', 'Bina Khan');
        $this->getJson("{$url}?search=BSE-003")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.student.name', 'Chand Bibi');
        $this->getJson("{$url}?sort=score&direction=desc")
            ->assertJsonPath('data.0.student.name', 'Bina Khan')
            ->assertJsonPath('data.1.student.name', 'Ali Raza')
            ->assertJsonPath('data.2.student.name', 'Chand Bibi');
        $this->getJson("{$url}?status=lost")->assertStatus(422)->assertJsonValidationErrors(['status']);
    }

    public function test_roster_is_staff_only(): void
    {
        $assignment = $this->assignment();
        $student = $this->enrol(User::factory()->student()->create());

        $this->signIn($student);
        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}/submissions"), 403, 'forbidden');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}/submissions"), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->getJson("/api/v1/assignments/{$assignment->id}/submissions")->assertOk()->assertJsonPath('meta.total', 1);
    }

    public function test_my_submission_hides_grade_until_released_and_similarity_unless_allowed(): void
    {
        $assignment = $this->assignment(['max_attempts' => 3]);
        $student = $this->enrol(User::factory()->student()->create());
        $submission = $this->submissionFor($assignment, $student, ['graded_at' => now(), 'final_score' => 77, 'raw_score' => 77, 'similarity_score' => 30]);
        $this->signIn($student);
        $url = "/api/v1/assignments/{$assignment->id}/my-submission";

        $this->getJson($url)
            ->assertOk()
            ->assertJsonPath('data.submission.id', $submission->id)
            ->assertJsonPath('data.submission.versions.0.receipt_code', $submission->currentVersion()->first()->receipt_code)
            ->assertJsonPath('data.submission.is_released', false)
            ->assertJsonMissingPath('data.submission.grade')
            ->assertJsonMissingPath('data.submission.similarity')
            ->assertJsonPath('data.attempts_used', 1)
            ->assertJsonPath('data.attempts_left', 2)
            ->assertJsonPath('data.can_submit', false)
            ->assertJsonPath('data.blocked_reason', 'already-graded');

        $submission->update(['released_at' => now(), 'status' => 'returned']);
        $assignment->update(['show_similarity_to_students' => true]);

        $this->getJson($url)
            ->assertJsonPath('data.submission.grade.final_score', 77)
            ->assertJsonPath('data.submission.similarity.score', 30)
            ->assertJsonMissingPath('data.submission.similarity.flagged')
            ->assertJsonMissingPath('data.submission.grade.feedback_source');
    }

    public function test_my_submission_is_empty_before_first_upload(): void
    {
        $assignment = $this->assignment(['max_attempts' => 2]);
        $this->signIn($this->enrol(User::factory()->student()->create()));

        $this->getJson("/api/v1/assignments/{$assignment->id}/my-submission")
            ->assertOk()
            ->assertJsonPath('data.submission', null)
            ->assertJsonPath('data.can_submit', true)
            ->assertJsonPath('data.attempts_left', 2);
    }

    public function test_versions_and_downloads_respect_ownership(): void
    {
        $assignment = $this->assignment();
        $owner = $this->enrol(User::factory()->student()->create());
        $classmate = $this->enrol(User::factory()->student()->create());
        $submission = $this->submissionFor($assignment, $owner);
        $version = $submission->currentVersion()->first();
        Storage::disk('local')->put($version->path, 'owner essay');

        $this->signIn($owner);
        $this->getJson("/api/v1/submissions/{$submission->id}/versions")->assertOk()->assertJsonCount(1, 'data');
        $this->getJson("/api/v1/submissions/{$submission->id}")->assertOk()->assertJsonPath('data.id', $submission->id);
        $download = $this->get("/api/v1/versions/{$version->id}/download")->assertOk();
        $this->assertSame('owner essay', $download->streamedContent());
        $this->assertStringContainsString('answer.txt', $download->headers->get('content-disposition'));

        $this->signIn($classmate);
        $this->assertApiError($this->getJson("/api/v1/submissions/{$submission->id}"), 403, 'forbidden');
        $this->assertApiError($this->getJson("/api/v1/submissions/{$submission->id}/versions"), 403, 'forbidden');
        $this->assertApiError($this->getJson("/api/v1/versions/{$version->id}/download"), 403, 'forbidden');
        $this->assertApiError($this->getJson("/api/v1/versions/{$version->id}/receipt"), 403, 'forbidden');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->getJson("/api/v1/versions/{$version->id}/download"), 403, 'forbidden');

        $this->signIn($this->teacher);
        $this->get("/api/v1/versions/{$version->id}/download")->assertOk();

        $this->signIn(User::factory()->admin()->create());
        $this->get("/api/v1/versions/{$version->id}/download")->assertOk();
    }

    public function test_version_text_is_for_staff_only(): void
    {
        $assignment = $this->assignment();
        $student = $this->enrol(User::factory()->student()->create());
        $version = $this->submissionFor($assignment, $student)->currentVersion()->first();
        $document = Document::create([
            'source' => DocumentSource::Submission, 'course_id' => $this->course->id, 'assignment_id' => $assignment->id,
            'text' => 'Extracted essay text', 'word_count' => 3, 'status' => DocumentStatus::Ready,
        ]);
        $version->update(['document_id' => $document->id]);

        $this->signIn($this->teacher);
        $this->getJson("/api/v1/versions/{$version->id}/text")
            ->assertOk()
            ->assertJsonPath('data.status', 'ready')
            ->assertJsonPath('data.text', 'Extracted essay text')
            ->assertJsonPath('data.word_count', 3);

        $this->signIn($student);
        $this->assertApiError($this->getJson("/api/v1/versions/{$version->id}/text"), 403, 'forbidden');
    }

    public function test_version_text_is_pending_before_processing(): void
    {
        $assignment = $this->assignment();
        $version = $this->submissionFor($assignment, $this->enrol(User::factory()->student()->create()))->currentVersion()->first();

        $this->signIn($this->teacher);
        $this->getJson("/api/v1/versions/{$version->id}/text")->assertOk()->assertJsonPath('data.status', 'pending')->assertJsonPath('data.text', null);
    }

    public function test_roster_accepts_several_statuses_and_text_booleans(): void
    {
        $assignment = $this->assignment();
        $ali = $this->namedStudent('Ali Raza', 'FA23-BSE-001');
        $bina = $this->namedStudent('Bina Khan', 'FA23-BSE-002');
        $this->namedStudent('Chand Bibi', 'FA23-BSE-003');
        $this->submissionFor($assignment, $ali, ['status' => 'graded', 'graded_at' => now(), 'final_score' => 40]);
        $this->submissionFor($assignment, $bina, ['is_late' => true, 'late_days' => 1]);
        $this->signIn($this->teacher);
        $url = "/api/v1/assignments/{$assignment->id}/submissions";

        $this->getJson("{$url}?status[]=graded&status[]=missing")->assertOk()->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.student.name', 'Ali Raza')
            ->assertJsonPath('data.1.student.name', 'Chand Bibi');
        $this->getJson("{$url}?status=submitted,graded")->assertJsonPath('meta.total', 2);
        $this->getJson("{$url}?late=true")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.student.name', 'Bina Khan');
        $this->getJson("{$url}?late=0")->assertJsonPath('meta.total', 3);
        $this->assertApiError($this->getJson("{$url}?status[]=graded&status[]=lost"), 422, 'validation')->assertJsonValidationErrors('status');
        $this->assertApiError($this->getJson("{$url}?late=maybe"), 422, 'validation')->assertJsonValidationErrors('late');

        $this->signIn($ali);
        $this->assertApiError($this->getJson("{$url}?status=lost"), 403, 'forbidden');
    }
}
