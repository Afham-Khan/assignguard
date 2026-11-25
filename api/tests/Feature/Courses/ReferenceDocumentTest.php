<?php

namespace Tests\Feature\Courses;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Document;
use App\Models\ReferenceDocument;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ReferenceDocumentTest extends TestCase
{
    use RefreshDatabase;

    private User $teacher;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Queue::fake();

        $this->teacher = User::factory()->teacher()->create();
        $this->course = Course::factory()->for($this->teacher, 'teacher')->create();
    }

    public function test_teacher_uploads_a_reference_and_processing_is_queued(): void
    {
        $assignment = Assignment::factory()->for($this->course)->create();
        $this->signIn($this->teacher);

        $response = $this->postJson("/api/v1/courses/{$this->course->id}/references", [
            'file' => UploadedFile::fake()->createWithContent('past-solution.txt', str_repeat('A known source text. ', 50)),
            'assignment_id' => $assignment->id,
        ])
            ->assertCreated()
            ->assertJsonPath('data.title', 'past-solution')
            ->assertJsonPath('data.original_name', 'past-solution.txt')
            ->assertJsonPath('data.extension', 'txt')
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.assignment.id', $assignment->id)
            ->assertJsonMissingPath('data.path');

        $reference = ReferenceDocument::findOrFail($response->json('data.id'));
        $this->assertStringStartsWith("references/{$this->course->id}/", $reference->path);
        Storage::disk('local')->assertExists($reference->path);
        $this->assertDatabaseHas('documents', [
            'id' => $reference->document_id,
            'source' => 'reference',
            'status' => 'pending',
            'course_id' => $this->course->id,
            'assignment_id' => $assignment->id,
        ]);
        Queue::assertPushed('App\Jobs\ProcessReferenceDocument');
        $this->assertDatabaseHas('audit_logs', ['action' => 'reference.uploaded', 'subject_id' => $reference->id]);
    }

    public function test_upload_validates_type_size_and_assignment(): void
    {
        app(SettingsService::class)->set('max_upload_mb', 1);
        $foreignAssignment = Assignment::factory()->create();
        $this->signIn($this->teacher);
        $url = "/api/v1/courses/{$this->course->id}/references";

        $this->assertApiError($this->postJson($url, ['file' => UploadedFile::fake()->create('virus.exe', 10)]), 422, 'validation')
            ->assertJsonValidationErrors('file');
        $this->assertApiError($this->postJson($url, ['file' => UploadedFile::fake()->create('big.pdf', 2048, 'application/pdf')]), 422, 'validation')
            ->assertJsonPath('errors.file.0', 'The file may not be larger than 1 MB.');
        $this->assertApiError($this->postJson($url, [
            'file' => UploadedFile::fake()->createWithContent('a.md', '# notes'),
            'assignment_id' => $foreignAssignment->id,
        ]), 422, 'validation')->assertJsonValidationErrors('assignment_id');

        Queue::assertNothingPushed();
    }

    public function test_references_are_hidden_from_students_and_other_teachers(): void
    {
        $student = User::factory()->student()->create();
        $this->course->students()->attach($student, ['joined_at' => now()]);
        ReferenceDocument::factory()->for($this->course)->create();

        $this->signIn($student);
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/references"), 403, 'forbidden');
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/references", [
            'file' => UploadedFile::fake()->createWithContent('a.txt', 'x'),
        ]), 403, 'forbidden');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/references"), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->getJson("/api/v1/courses/{$this->course->id}/references")->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_teacher_lists_and_deletes_references(): void
    {
        $document = Document::factory()->reference()->create(['course_id' => $this->course->id, 'assignment_id' => null]);
        $reference = ReferenceDocument::factory()->for($this->course)->create([
            'path' => "references/{$this->course->id}/file.txt",
            'document_id' => $document->id,
        ]);
        Storage::disk('local')->put($reference->path, 'content');
        $this->signIn($this->teacher);

        $this->getJson("/api/v1/courses/{$this->course->id}/references")
            ->assertOk()
            ->assertJsonPath('data.0.id', $reference->id)
            ->assertJsonPath('data.0.status', 'ready');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->deleteJson("/api/v1/references/{$reference->id}"), 403, 'forbidden');

        $this->signIn($this->teacher);
        $this->deleteJson("/api/v1/references/{$reference->id}")->assertOk();

        $this->assertModelMissing($reference);
        $this->assertModelMissing($document);
        Storage::disk('local')->assertMissing($reference->path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'reference.deleted', 'subject_id' => $reference->id]);
    }
}
