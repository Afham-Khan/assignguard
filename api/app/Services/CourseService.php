<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\Course;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class CourseService
{
    public const SORTABLE = ['code', 'title', 'term', 'created_at'];

    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Teacher: own courses. Student: enrolled courses. Admin: every course.
     *
     * @param  array{search?: ?string, term?: ?string, teacher_id?: ?int, archived?: ?string, sort?: ?string, direction?: ?string}  $filters
     */
    public function paginate(User $viewer, array $filters, int $perPage): LengthAwarePaginator
    {
        $sort = $filters['sort'] ?? 'created_at';
        $direction = $filters['direction'] ?? ($sort === 'created_at' ? 'desc' : 'asc');

        return Course::query()
            ->visibleTo($viewer)
            ->with('teacher')
            ->withCount($this->counts($viewer))
            ->search($filters['search'] ?? null)
            ->when($filters['term'] ?? null, fn (Builder $q, string $term) => $q->where('term', $term))
            ->when($filters['teacher_id'] ?? null, fn (Builder $q, int|string $id) => $q->where('teacher_id', $id))
            ->tap(fn (Builder $q) => $this->filterArchived($q, $filters['archived'] ?? null))
            ->orderBy($sort, $direction)
            ->orderBy('id')
            ->paginate($perPage);
    }

    public function detail(Course $course, User $viewer): Course
    {
        return $course->load('teacher')->loadCount($this->counts($viewer));
    }

    /**
     * @param  array{code: string, title: string, section?: ?string, term: string, description?: ?string, join_enabled?: bool}  $data
     */
    public function create(User $teacher, array $data): Course
    {
        $course = Course::create([
            ...$data,
            'teacher_id' => $teacher->id,
            'join_code' => Course::generateJoinCode(),
            'join_enabled' => $data['join_enabled'] ?? true,
        ]);

        $this->audit->log('course.created', $course, ['code' => $course->code]);

        return $this->detail($course, $teacher);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(Course $course, array $data, User $viewer): Course
    {
        $course->fill($data);
        $changed = array_keys($course->getDirty());

        if ($changed) {
            $course->save();
            $this->audit->log('course.updated', $course, ['fields' => $changed]);
        }

        return $this->detail($course, $viewer);
    }

    public function archive(Course $course, User $viewer): Course
    {
        if ($course->isArchived()) {
            throw new BusinessRuleException('already-archived', 'This course is already archived.', 409);
        }

        $course->update(['archived_at' => now()]);
        $this->audit->log('course.archived', $course);

        return $this->detail($course, $viewer);
    }

    public function unarchive(Course $course, User $viewer): Course
    {
        if (! $course->isArchived()) {
            throw new BusinessRuleException('not-archived', 'This course is not archived.', 409);
        }

        $course->update(['archived_at' => null]);
        $this->audit->log('course.unarchived', $course);

        return $this->detail($course, $viewer);
    }

    public function regenerateJoinCode(Course $course, User $viewer): Course
    {
        $course->update(['join_code' => Course::generateJoinCode()]);
        $this->audit->log('course.join_code_regenerated', $course);

        return $this->detail($course, $viewer);
    }

    public function toggleJoin(Course $course, User $viewer): Course
    {
        $course->update(['join_enabled' => ! $course->join_enabled]);
        $this->audit->log($course->join_enabled ? 'course.join_enabled' : 'course.join_disabled', $course);

        return $this->detail($course, $viewer);
    }

    /**
     * Counts shown on course cards. Students only count assignments they can see; staff also get "to grade".
     *
     * @return array<string|int, mixed>
     */
    private function counts(User $viewer): array
    {
        if ($viewer->isStudent()) {
            return ['students', 'assignments' => fn (Builder $q) => $q->visibleToStudents()];
        }

        return [
            'students',
            'assignments',
            'submissions as pending_grading_count' => fn (Builder $q) => $q->whereNull('submissions.graded_at'),
        ];
    }

    private function filterArchived(Builder $query, ?string $archived): void
    {
        match ($archived) {
            'all' => null,
            'true', '1' => $query->archived(),
            default => $query->active(),
        };
    }
}
