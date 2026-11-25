<?php

namespace App\Policies;

use App\Models\Submission;
use App\Models\User;

class SubmissionPolicy
{
    public function view(User $user, Submission $submission): bool
    {
        return $user->isAdmin()
            || $this->teaches($user, $submission)
            || $this->ownsAsStudent($user, $submission);
    }

    public function download(User $user, Submission $submission): bool
    {
        return $this->view($user, $submission);
    }

    /** Extracted text for the grading viewer: staff only, never students. */
    public function viewText(User $user, Submission $submission): bool
    {
        return $user->isAdmin() || $this->teaches($user, $submission);
    }

    public function grade(User $user, Submission $submission): bool
    {
        return $this->teaches($user, $submission);
    }

    public function release(User $user, Submission $submission): bool
    {
        return $this->teaches($user, $submission);
    }

    private function ownsAsStudent(User $user, Submission $submission): bool
    {
        return $user->isStudent() && $submission->student_id === $user->id;
    }

    private function teaches(User $user, Submission $submission): bool
    {
        return $user->isTeacher()
            && $submission->loadMissing('assignment.course')->assignment->course->teacher_id === $user->id;
    }
}
