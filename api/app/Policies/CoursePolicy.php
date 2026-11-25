<?php

namespace App\Policies;

use App\Models\Course;
use App\Models\User;

class CoursePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Course $course): bool
    {
        return $user->isAdmin()
            || $this->owns($user, $course)
            || ($user->isStudent() && $course->hasStudent($user));
    }

    public function create(User $user): bool
    {
        return $user->isTeacher();
    }

    public function update(User $user, Course $course): bool
    {
        return $this->owns($user, $course);
    }

    public function manage(User $user, Course $course): bool
    {
        return $this->owns($user, $course);
    }

    public function archive(User $user, Course $course): bool
    {
        return $this->owns($user, $course);
    }

    public function viewStudents(User $user, Course $course): bool
    {
        return $user->isAdmin() || $this->owns($user, $course);
    }

    public function viewGradebook(User $user, Course $course): bool
    {
        return $user->isAdmin() || $this->owns($user, $course);
    }

    public function join(User $user): bool
    {
        return $user->isStudent();
    }

    private function owns(User $user, Course $course): bool
    {
        return $user->isTeacher() && $course->teacher_id === $user->id;
    }
}
