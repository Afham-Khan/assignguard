<?php

namespace App\Policies;

use App\Models\Announcement;
use App\Models\Course;
use App\Models\User;

class AnnouncementPolicy
{
    public function viewAny(User $user, Course $course): bool
    {
        return $user->can('view', $course);
    }

    public function create(User $user, Course $course): bool
    {
        return $user->can('manage', $course);
    }

    public function update(User $user, Announcement $announcement): bool
    {
        return $user->can('manage', $announcement->loadMissing('course')->course);
    }

    public function delete(User $user, Announcement $announcement): bool
    {
        return $this->update($user, $announcement);
    }
}
