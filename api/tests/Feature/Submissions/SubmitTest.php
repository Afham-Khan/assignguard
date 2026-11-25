<?php

namespace Tests\Feature\Submissions;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Enums\SimilarityStatus;
use App\Jobs\ProcessSubmissionVersion;
use App\Models\AuditLog;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use App\Notifications\SubmissionReceived;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class SubmitTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    private User $me;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom();
        Storage::fake('local');
        Queue::fake();
        Notification::fake();
        $this->me = $this->signIn($this->student());
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function submit(int $assignmentId, ?UploadedFile $file = null, array $extra = []): TestResponse
    {
        return $this->post("/api/v1/assignments/{$assignmentId}/submit", [
            'file' => $file ?? $this->textFile(),
            ...$extra,
        ]);
    }

    private function textFile(string $name = 'answer.txt', string $content = 'My essay about queues and background jobs in Laravel.'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, $content);
    }

    public function test_submit_stores_the_file_and_issues_a_receipt(): void
    {
        $assignment = $this->assignment();
        $content = 'My essay about queues and background jobs in Laravel.';

        $response = $this->submit($assignment->id, $this->textFile('answer.txt', $content), ['note' => 'Final draft'])
            ->assertCreated()
            ->assertJsonPath('data.submission.status', 'submitted')
            ->assertJsonPath('data.submission.attempts', 1)
            ->assertJsonPath('data.submission.is_late', false)
            ->assertJsonPath('data.version.version_no', 1)
            ->assertJsonPath('data.version.sha256', hash('sha256', $content))
            ->assertJsonPath('data.version.note', 'Final draft')
            ->assertJsonMissingPath('data.version.path');

        $code = $response->json('data.version.receipt_code');
        $this->assertMatchesRegularExpression('/^AG-[A-Z2-9]{4}-[A-Z2-9]{4}$/', $code);
        $this->assertStringContainsString($code, $response->json('message'));

        $version = SubmissionVersion::with('document', 'submission')->where('receipt_code', $code)->firstOrFail();
        $this->assertMatchesRegularExpression("#^submissions/{$assignment->id}/{$this->me->id}/v1-[a-z0-9]{16}\\.txt$#", $version->path);
        Storage::disk('local')->assertExists($version->path);
        $this->assertSame($content, Storage::disk('local')->get($version->path));
        $this->assertSame(DocumentSource::Submission, $version->document->source);
        $this->assertSame(DocumentStatus::Pending, $version->document->status);
        $this->assertSame($assignment->id, $version->document->assignment_id);
        $this->assertSame($version->id, $version->submission->current_version_id);
        $this->assertSame(SimilarityStatus::Pending, $version->submission->similarity_status);

        Queue::assertPushed(ProcessSubmissionVersion::class, fn ($job) => $job->version->is($version));
        Notification::assertSentTo($this->me, SubmissionReceived::class,
            fn (SubmissionReceived $n) => $n->toArray($this->me)['receipt_code'] === $code);
        $this->assertTrue(AuditLog::where('action', 'submission.created')->where('subject_id', $version->submission_id)->exists());
    }

    public function test_each_upload_is_a_new_version(): void
    {
        $assignment = $this->assignment(['max_attempts' => 3]);

        $this->submit($assignment->id)->assertCreated();
        $this->submit($assignment->id, $this->textFile('v2.txt', 'Second version of the essay.'))
            ->assertCreated()
            ->assertJsonPath('data.version.version_no', 2)
            ->assertJsonPath('data.submission.attempts', 2);

        $submission = Submission::firstOrFail();
        $this->assertSame(2, $submission->versions()->count());
        $this->assertSame(2, $submission->currentVersion()->first()->version_no);
        $this->assertNotNull($submission->first_submitted_at);
    }

    public function test_attempts_exhausted(): void
    {
        $assignment = $this->assignment(['max_attempts' => 1]);

        $this->submit($assignment->id)->assertCreated();
        $this->assertApiError($this->submit($assignment->id), 422, 'attempts-exhausted');
        $this->assertSame(1, SubmissionVersion::count());
    }

    public function test_not_open_when_closed(): void
    {
        $assignment = $this->assignment(['status' => 'closed']);

        $this->assertApiError($this->submit($assignment->id), 422, 'not-open');
        $this->assertSame([], Storage::disk('local')->allFiles("submissions/{$assignment->id}"));
    }

    public function test_drafts_and_scheduled_assignments_are_hidden(): void
    {
        $this->assertApiError($this->submit($this->assignment(['status' => 'draft'])->id), 403, 'forbidden');
        $this->assertApiError($this->submit($this->assignment(['publish_at' => now()->addDay()])->id), 403, 'forbidden');
    }

    public function test_deadline_passed_without_late_window(): void
    {
        $assignment = $this->assignment(['due_at' => now()->addHour()]);
        Carbon::setTestNow(now()->addHours(2));

        $this->assertApiError($this->submit($assignment->id), 422, 'deadline-passed');
    }

    public function test_late_window_accepts_and_counts_late_days(): void
    {
        $due = now()->addHour()->startOfSecond();
        $assignment = $this->assignment(['due_at' => $due, 'late_until' => $due->copy()->addDays(3)]);

        Carbon::setTestNow($due->copy()->addDay()->addMinute());
        $this->submit($assignment->id)
            ->assertCreated()
            ->assertJsonPath('data.submission.is_late', true)
            ->assertJsonPath('data.submission.late_days', 2);

        Carbon::setTestNow($due->copy()->addDays(3)->addSecond());
        $this->assertApiError($this->submit($assignment->id), 422, 'deadline-passed');
    }

    public function test_exactly_one_day_late_counts_as_one_day(): void
    {
        $due = now()->addHour()->startOfSecond();
        $assignment = $this->assignment(['due_at' => $due, 'late_until' => $due->copy()->addDays(3)]);

        Carbon::setTestNow($due->copy()->addSecond());
        $this->submit($assignment->id)->assertJsonPath('data.submission.late_days', 1);
    }

    public function test_file_type_must_be_allowed(): void
    {
        $assignment = $this->assignment(['allowed_extensions' => ['pdf']]);

        $this->assertApiError($this->submit($assignment->id, $this->textFile()), 422, 'file-type-not-allowed')
            ->assertJsonPath('message', 'Only these file types are accepted: .pdf.');
    }

    public function test_file_content_must_match_its_extension(): void
    {
        $assignment = $this->assignment(['allowed_extensions' => ['pdf', 'docx', 'txt']]);

        $this->assertApiError($this->submit($assignment->id, $this->textFile('fake.pdf', 'not really a pdf')), 422, 'file-type-not-allowed');
        $this->assertApiError($this->submit($assignment->id, $this->textFile('fake.docx', 'plain text')), 422, 'file-type-not-allowed');
        $this->assertApiError($this->submit($assignment->id, $this->textFile('binary.txt', "MZ\0\0\x90binary")), 422, 'file-type-not-allowed');

        $this->submit($assignment->id, $this->textFile('real.pdf', "%PDF-1.7\n1 0 obj\n<<>>\nendobj\n"))->assertCreated();
    }

    public function test_real_docx_is_accepted(): void
    {
        $assignment = $this->assignment();
        $path = tempnam(sys_get_temp_dir(), 'docx');
        $zip = new \ZipArchive;
        $zip->open($path, \ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0"?><Types/>');
        $zip->addFromString('word/document.xml', '<w:document><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>');
        $zip->close();

        $this->submit($assignment->id, new UploadedFile($path, 'report.docx', null, null, true))->assertCreated();
    }

    public function test_file_too_large(): void
    {
        $assignment = $this->assignment(['max_file_mb' => 1]);

        $this->assertApiError($this->submit($assignment->id, UploadedFile::fake()->create('big.txt', 1100)), 422, 'file-too-large');
    }

    public function test_empty_file(): void
    {
        $assignment = $this->assignment();

        $this->assertApiError($this->submit($assignment->id, UploadedFile::fake()->createWithContent('empty.txt', '')), 422, 'empty-file');
    }

    public function test_file_is_required(): void
    {
        $assignment = $this->assignment();

        $this->post("/api/v1/assignments/{$assignment->id}/submit", ['note' => str_repeat('x', 1001)])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['file', 'note']);
    }

    public function test_graded_submission_cannot_get_a_new_version(): void
    {
        $assignment = $this->assignment();
        $this->submissionFor($assignment, $this->me, ['graded_at' => now(), 'raw_score' => 50, 'final_score' => 50]);

        $this->assertApiError($this->submit($assignment->id), 409, 'already-graded');
    }

    public function test_similarity_disabled_marks_skipped(): void
    {
        $assignment = $this->assignment(['similarity_enabled' => false]);

        $this->submit($assignment->id)->assertCreated();
        $this->assertSame(SimilarityStatus::Skipped, Submission::firstOrFail()->similarity_status);
        Queue::assertPushed(ProcessSubmissionVersion::class);
    }

    public function test_only_enrolled_students_can_submit(): void
    {
        $assignment = $this->assignment();

        $this->signIn(User::factory()->student()->create());
        $this->assertApiError($this->submit($assignment->id), 403, 'forbidden');

        $this->signIn($this->teacher);
        $this->assertApiError($this->submit($assignment->id), 403, 'forbidden');
        $this->assertSame(0, Submission::count());
    }
}
