<?php

namespace Tests\Support;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;

/** A teacher, a course with enrolled students, and helpers for assignments and submissions. */
trait BuildsClassroom
{
    protected User $teacher;

    protected Course $course;

    protected function buildClassroom(int $students = 3): void
    {
        $this->teacher = User::factory()->teacher()->create(['name' => 'Dr. Sana Malik']);
        $this->course = Course::factory()->for($this->teacher, 'teacher')->create(['code' => 'SE-312', 'title' => 'Web Engineering']);

        User::factory()->student()->count($students)->create()
            ->each(fn (User $s) => $this->enrol($s));
    }

    protected function enrol(User $student, ?Course $course = null): User
    {
        ($course ?? $this->course)->students()->attach($student, ['joined_at' => now()->subMonths(3)]);

        return $student;
    }

    protected function student(int $index = 0): User
    {
        return $this->course->students()->orderBy('users.id')->get()[$index];
    }

    protected function assignment(array $attributes = []): Assignment
    {
        return Assignment::factory()->for($this->course)->create($attributes);
    }

    protected function submissionFor(Assignment $assignment, User $student, array $attributes = []): Submission
    {
        $submission = Submission::factory()->for($assignment)->for($student, 'student')->create($attributes);
        $version = SubmissionVersion::factory()->for($submission)->create([
            'path' => "submissions/{$assignment->id}/{$student->id}/v1-test.txt",
            'original_name' => 'answer.txt',
            'mime' => 'text/plain',
        ]);
        $submission->update(['current_version_id' => $version->id]);

        return $submission;
    }
}
