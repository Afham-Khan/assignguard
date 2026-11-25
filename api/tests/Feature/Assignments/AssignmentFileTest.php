<?php

namespace Tests\Feature\Assignments;

use App\Models\AssignmentFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class AssignmentFileTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom();
        Storage::fake('local');
    }

    private function upload(int $assignmentId, UploadedFile $file)
    {
        return $this->post("/api/v1/assignments/{$assignmentId}/files", ['file' => $file]);
    }

    public function test_teacher_uploads_a_handout_to_private_storage(): void
    {
        $assignment = $this->assignment();
        $this->signIn($this->teacher);

        $response = $this->upload($assignment->id, UploadedFile::fake()->create('Lab sheet.pdf', 120, 'application/pdf'))
            ->assertCreated()
            ->assertJsonPath('data.original_name', 'Lab sheet.pdf')
            ->assertJsonMissingPath('data.path');

        $file = AssignmentFile::findOrFail($response->json('data.id'));
        $this->assertStringStartsWith("assignments/{$assignment->id}/", $file->path);
        Storage::disk('local')->assertExists($file->path);
    }

    public function test_upload_validation_and_authorization(): void
    {
        $assignment = $this->assignment();

        $this->signIn($this->teacher);
        $this->upload($assignment->id, UploadedFile::fake()->create('virus.exe', 10))
            ->assertStatus(422)->assertJsonValidationErrors(['file']);

        $this->signIn($this->student());
        $this->assertApiError($this->upload($assignment->id, UploadedFile::fake()->create('notes.pdf', 10)), 403, 'forbidden');
    }

    public function test_enrolled_students_download_with_the_original_name_outsiders_cannot(): void
    {
        $assignment = $this->assignment();
        $this->signIn($this->teacher);
        $id = $this->upload($assignment->id, UploadedFile::fake()->createWithContent('brief.txt', 'Hello class'))->json('data.id');

        $this->signIn($this->student());
        $response = $this->get("/api/v1/assignment-files/{$id}/download")->assertOk();
        $this->assertStringContainsString('brief.txt', $response->headers->get('content-disposition'));
        $this->assertSame('Hello class', $response->streamedContent());

        $this->signIn(User::factory()->student()->create());
        $this->assertApiError($this->getJson("/api/v1/assignment-files/{$id}/download"), 403, 'forbidden');

        $draft = $this->assignment(['status' => 'draft']);
        $draftFile = AssignmentFile::factory()->for($draft)->create();
        $this->signIn($this->student());
        $this->assertApiError($this->getJson("/api/v1/assignment-files/{$draftFile->id}/download"), 403, 'forbidden');
    }

    public function test_teacher_deletes_a_file(): void
    {
        $assignment = $this->assignment();
        $this->signIn($this->teacher);
        $id = $this->upload($assignment->id, UploadedFile::fake()->create('a.pdf', 5))->json('data.id');
        $path = AssignmentFile::findOrFail($id)->path;

        $other = $this->assignment();
        $this->assertApiError($this->deleteJson("/api/v1/assignments/{$other->id}/files/{$id}"), 404, 'not-found');

        $this->deleteJson("/api/v1/assignments/{$assignment->id}/files/{$id}")->assertOk();
        $this->assertDatabaseMissing('assignment_files', ['id' => $id]);
        Storage::disk('local')->assertMissing($path);
    }
}
