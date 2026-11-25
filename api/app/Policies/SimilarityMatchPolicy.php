<?php

namespace App\Policies;

use App\Models\SimilarityMatch;
use App\Models\User;

/** Matches name two students, so only the course teacher (and admin, read-only) may see them. */
class SimilarityMatchPolicy
{
    public function view(User $user, SimilarityMatch $match): bool
    {
        return $user->isAdmin() || $this->teaches($user, $match);
    }

    public function review(User $user, SimilarityMatch $match): bool
    {
        return $this->teaches($user, $match);
    }

    private function teaches(User $user, SimilarityMatch $match): bool
    {
        return $user->isTeacher()
            && $match->loadMissing('assignment.course')->assignment->course->teacher_id === $user->id;
    }
}
