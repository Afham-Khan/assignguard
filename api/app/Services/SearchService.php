<?php

namespace App\Services;

use App\Enums\Role;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * Global search for the command palette: a few role-scoped matches per group, each with an SPA url.
 * One query per group (relations eager-loaded), never more than LIMIT rows each.
 */
class SearchService
{
    private const LIMIT = 5;

    /**
     * @return list<array{key: string, label: string, items: list<array{id: int, title: string, subtitle: string, url: string}>}>
     */
    public function for(User $user, string $term): array
    {
        $like = '%'.addcslashes($term, '%_\\').'%';

        $groups = match (true) {
            $user->isAdmin() => [
                'courses' => $this->courses(Course::query(), $like),
                'users' => $this->users(User::query(), $like),
                'assignments' => $this->assignments(Assignment::query(), $like),
            ],
            $user->isTeacher() => [
                'courses' => $this->courses(Course::query()->where('teacher_id', $user->id), $like),
                'assignments' => $this->assignments(
                    Assignment::query()->whereHas('course', fn (Builder $q) => $q->where('teacher_id', $user->id)),
                    $like,
                ),
                'students' => $this->students($user, $like),
            ],
            default => [
                'courses' => $this->courses(Course::query()->visibleTo($user), $like),
                'assignments' => $this->assignments(
                    Assignment::query()->visibleToStudents()
                        ->whereHas('course.students', fn (Builder $q) => $q->whereKey($user->id)),
                    $like,
                ),
            ],
        };

        $labels = ['courses' => 'Courses', 'assignments' => 'Assignments', 'students' => 'Students', 'users' => 'Users'];

        return collect($groups)
            ->filter()
            ->map(fn (array $items, string $key) => ['key' => $key, 'label' => $labels[$key], 'items' => $items])
            ->values()
            ->all();
    }

    private function courses(Builder $query, string $like): array
    {
        return $query
            ->where(fn (Builder $w) => $w->where('code', 'ilike', $like)->orWhere('title', 'ilike', $like))
            ->orderByRaw('archived_at IS NOT NULL')
            ->orderBy('code')
            ->limit(self::LIMIT)
            ->get(['id', 'code', 'title', 'term', 'archived_at'])
            ->map(fn (Course $c) => [
                'id' => $c->id,
                'title' => "{$c->code} · {$c->title}",
                'subtitle' => $c->term.($c->isArchived() ? ' · Archived' : ''),
                'url' => "/courses/{$c->id}",
            ])
            ->all();
    }

    private function assignments(Builder $query, string $like): array
    {
        return $query
            ->where('assignments.title', 'ilike', $like)
            ->with('course:id,code')
            ->orderByRaw('assignments.due_at DESC NULLS LAST')
            ->orderBy('assignments.id')
            ->limit(self::LIMIT)
            ->get(['assignments.id', 'assignments.title', 'assignments.course_id', 'assignments.status', 'assignments.due_at'])
            ->map(fn (Assignment $a) => [
                'id' => $a->id,
                'title' => $a->title,
                'subtitle' => $a->course->code.($a->due_at ? ' · Due '.$a->due_at->timezone(config('app.display_timezone'))->format('j M Y') : ' · '.ucfirst($a->status->value)),
                'url' => "/assignments/{$a->id}",
            ])
            ->all();
    }

    private function users(Builder $query, string $like): array
    {
        return $this->matchingPeople($query, $like)
            ->get(['id', 'name', 'email', 'role', 'student_no'])
            ->map(fn (User $u) => [
                'id' => $u->id,
                'title' => $u->name,
                'subtitle' => implode(' · ', array_filter([$u->email, ucfirst($u->role->value), $u->student_no])),
                'url' => "/admin/users?user={$u->id}",
            ])
            ->all();
    }

    /** Students enrolled in the teacher's courses; each links to the roster of the first shared course. */
    private function students(User $teacher, string $like): array
    {
        $own = fn (Builder|BelongsToMany $q) => $q->where('courses.teacher_id', $teacher->id);

        return $this->matchingPeople(User::query()->where('role', Role::Student->value)->whereHas('enrolledCourses', $own), $like)
            ->with(['enrolledCourses' => fn (BelongsToMany $q) => $own($q)->orderBy('courses.id')->select('courses.id', 'courses.code')])
            ->get(['id', 'name', 'email', 'student_no'])
            ->map(function (User $u) {
                $course = $u->enrolledCourses->first();

                return [
                    'id' => $u->id,
                    'title' => $u->name,
                    'subtitle' => implode(' · ', array_filter([$u->student_no, $u->email, $course->code])),
                    'url' => "/courses/{$course->id}/students?s_search=".rawurlencode($u->student_no ?: $u->email),
                ];
            })
            ->all();
    }

    private function matchingPeople(Builder $query, string $like): Builder
    {
        return $query
            ->where(fn (Builder $w) => $w->where('name', 'ilike', $like)
                ->orWhere('email', 'ilike', $like)
                ->orWhere('student_no', 'ilike', $like))
            ->orderBy('name')
            ->orderBy('id')
            ->limit(self::LIMIT);
    }
}
