<?php

namespace App\Policies;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\User;

class AssignmentPolicy
{
    public function view(User $user, Assignment $assignment): bool
    {
        if ($user->isAdmin() || $this->owns($user, $assignment)) {
            return true;
        }

        return $user->isStudent()
            && $assignment->isVisibleToStudents()
            && $this->course($assignment)->hasStudent($user);
    }

    public function create(User $user, Course $course): bool
    {
        return $user->isTeacher() && $course->teacher_id === $user->id;
    }

    public function update(User $user, Assignment $assignment): bool
    {
        return $this->owns($user, $assignment);
    }

    public function delete(User $user, Assignment $assignment): bool
    {
        return $this->owns($user, $assignment);
    }

    public function manage(User $user, Assignment $assignment): bool
    {
        return $this->owns($user, $assignment);
    }

    public function viewSubmissions(User $user, Assignment $assignment): bool
    {
        return $user->isAdmin() || $this->owns($user, $assignment);
    }

    public function submit(User $user, Assignment $assignment): bool
    {
        return $user->isStudent()
            && $assignment->isVisibleToStudents()
            && $this->course($assignment)->hasStudent($user);
    }

    private function owns(User $user, Assignment $assignment): bool
    {
        return $user->isTeacher() && $this->course($assignment)->teacher_id === $user->id;
    }

    private function course(Assignment $assignment): Course
    {
        return $assignment->loadMissing('course')->course;
    }
}
