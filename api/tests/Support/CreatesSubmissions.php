<?php

namespace Tests\Support;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Enums\SimilarityStatus;
use App\Jobs\ProcessSubmissionVersion;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Document;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use Illuminate\Support\Facades\Storage;

/** Builds submissions the way the submit flow does (stored file + pending document + version) for pipeline tests. */
trait CreatesSubmissions
{
    protected function fixture(string $name): string
    {
        $matches = glob(base_path("tests/fixtures/similarity/*/{$name}*"));

        return file_get_contents($matches[0]);
    }

    protected function teacherCourse(?User $teacher = null): Course
    {
        return Course::factory()->for($teacher ?? User::factory()->teacher()->create(), 'teacher')->create();
    }

    /** Store a new version for this student and return it (not yet processed). */
    protected function submitText(Assignment $assignment, User $student, string $content, string $name = 'essay.txt'): SubmissionVersion
    {
        $submission = Submission::query()->firstOrCreate(
            ['assignment_id' => $assignment->id, 'student_id' => $student->id],
            ['attempts' => 0, 'first_submitted_at' => now(), 'similarity_status' => SimilarityStatus::Pending],
        );
        $versionNo = $submission->attempts + 1;
        $path = "submissions/{$assignment->id}/{$submission->id}/v{$versionNo}-".basename($name);
        Storage::disk('local')->put($path, $content);

        $document = Document::create([
            'source' => DocumentSource::Submission,
            'course_id' => $assignment->course_id,
            'assignment_id' => $assignment->id,
            'status' => DocumentStatus::Pending,
        ]);

        $version = SubmissionVersion::factory()->create([
            'submission_id' => $submission->id,
            'version_no' => $versionNo,
            'original_name' => $name,
            'path' => $path,
            'mime' => 'text/plain',
            'size' => strlen($content),
            'sha256' => hash('sha256', $content),
            'document_id' => $document->id,
        ]);

        $submission->update([
            'attempts' => $versionNo,
            'current_version_id' => $version->id,
            'last_submitted_at' => now(),
            'similarity_status' => SimilarityStatus::Pending,
            'similarity_score' => null,
            'flagged' => false,   // as SubmissionService::submit does for every new version
        ]);

        return $version;
    }

    /** Submit and run the pipeline synchronously. */
    protected function submitAndProcess(Assignment $assignment, User $student, string $content, string $name = 'essay.txt'): Submission
    {
        $version = $this->submitText($assignment, $student, $content, $name);
        ProcessSubmissionVersion::dispatchSync($version);

        return $version->submission()->first();
    }

    protected function enrolledStudent(Course $course): User
    {
        $student = User::factory()->student()->create();
        $course->students()->attach($student, ['joined_at' => now()->subMonths(3)]);

        return $student;
    }
}
