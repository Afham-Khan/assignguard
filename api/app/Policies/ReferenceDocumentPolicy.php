<?php

namespace App\Policies;

use App\Models\Course;
use App\Models\ReferenceDocument;
use App\Models\User;

/** Reference sources may be past solutions, so students never see them. */
class ReferenceDocumentPolicy
{
    public function viewAny(User $user, Course $course): bool
    {
        return $user->isAdmin() || $user->can('manage', $course);
    }

    public function create(User $user, Course $course): bool
    {
        return $user->can('manage', $course);
    }

    public function delete(User $user, ReferenceDocument $reference): bool
    {
        return $user->can('manage', $reference->loadMissing('course')->course);
    }
}
