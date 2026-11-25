<?php

namespace App\Services;

use App\Models\Assignment;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;

/**
 * The student's own work across every enrolled course (archived ones included): GET me/submissions and
 * GET me/grades. Each is a fixed number of queries, whatever the number of courses or assignments.
 *
 * Row status (same words everywhere):
 *  - submitted | graded | returned  the submission's own status (a file was uploaded),
 *  - missing        nothing uploaded and the assignment is over (closed, or past late_until ?? due_at),
 *  - not_required   as missing, but the student joined the course after the assignment closed.
 */
class StudentWorkService
{
    public const SORTABLE = ['due_at', 'last_submitted_at', 'title'];

    public const STATUSES = ['submitted', 'graded', 'returned', 'missing', 'not_required'];

    private const SORT_COLUMNS = [
        'due_at' => 'assignments.due_at',
        'last_submitted_at' => 'submissions.last_submitted_at',
        'title' => 'assignments.title',
    ];

    private const STATUS_SQL = "CASE WHEN submissions.attempts > 0 THEN submissions.status::text
        WHEN COALESCE(assignments.late_until, assignments.due_at) < course_student.joined_at THEN 'not_required'
        ELSE 'missing' END";

    /**
     * One row per visible assignment that has a submission or is over (missing / not_required).
     *
     * @param  array{course_id?: ?int, status?: list<string>|string|null, search?: ?string, sort?: ?string, direction?: ?string}  $filters
     */
    public function submissions(User $student, array $filters, int $perPage): LengthAwarePaginator
    {
        $statuses = array_values(array_filter((array) ($filters['status'] ?? [])));
        $sort = $filters['sort'] ?? 'due_at';
        $direction = $filters['direction'] ?? ($sort === 'title' ? 'asc' : 'desc');

        $page = Assignment::query()
            ->select('assignments.*', 'submissions.id as my_submission_id')
            ->selectRaw(self::STATUS_SQL.' AS row_status')
            ->join('course_student', fn (JoinClause $j) => $j->on('course_student.course_id', '=', 'assignments.course_id')
                ->where('course_student.student_id', $student->id))
            ->join('courses', 'courses.id', '=', 'assignments.course_id')
            ->leftJoin('submissions', fn (JoinClause $j) => $j->on('submissions.assignment_id', '=', 'assignments.id')
                ->where('submissions.student_id', $student->id))
            ->visibleToStudents()
            ->where(fn (Builder $q) => $q->where('submissions.attempts', '>', 0)
                ->orWhere('assignments.status', 'closed')
                ->orWhereRaw('COALESCE(assignments.late_until, assignments.due_at) < ?', [now()]))
            ->when($filters['course_id'] ?? null, fn (Builder $q, $id) => $q->where('assignments.course_id', $id))
            ->when($statuses, fn (Builder $q) => $q->whereIn(DB::raw('('.self::STATUS_SQL.')'), $statuses))
            ->when($filters['search'] ?? null, fn (Builder $q, string $term) => $q->where(fn (Builder $w) => $w
                ->where('assignments.title', 'ilike', "%{$term}%")
                ->orWhere('courses.code', 'ilike', "%{$term}%")
                ->orWhere('courses.title', 'ilike', "%{$term}%")))
            ->with('course:id,code,title')
            ->orderByRaw(self::SORT_COLUMNS[$sort].' '.($direction === 'asc' ? 'asc' : 'desc').' NULLS LAST')
            ->orderBy('assignments.id')
            ->paginate($perPage);

        $submissions = Submission::query()
            ->whereIn('id', $page->getCollection()->pluck('my_submission_id')->filter())
            ->with('currentVersion:id,submission_id,version_no,receipt_code,submitted_at')
            ->withCount('versions')
            ->get()
            ->keyBy('id');

        $page->getCollection()->each(fn (Assignment $a) => $a->setRelation('mySubmission', $submissions->get($a->getAttribute('my_submission_id'))));

        return $page;
    }

    /**
     * Grades per enrolled course (active first, then archived), every visible assignment with its status:
     * graded (released) | awaiting (uploaded, grade not released) | missing | not_required | upcoming.
     * Totals: earned = sum of released final scores; possible = max points of released grades plus
     * missing assignments (a missing assignment counts as 0). Awaiting, upcoming and not_required do not count.
     *
     * @return list<array<string, mixed>>
     */
    public function grades(User $student): array
    {
        $courses = $student->enrolledCourses()
            ->select('courses.id', 'courses.code', 'courses.title', 'courses.term', 'courses.archived_at')
            ->orderByRaw('courses.archived_at IS NOT NULL')
            ->orderBy('courses.code')
            ->get();

        $assignments = Assignment::query()
            ->whereIn('course_id', $courses->modelKeys())
            ->visibleToStudents()
            ->orderByRaw('due_at ASC NULLS LAST')
            ->orderBy('id')
            ->get(['id', 'course_id', 'title', 'status', 'due_at', 'late_until', 'max_points']);

        $submissions = Submission::query()
            ->where('student_id', $student->id)
            ->whereIn('assignment_id', $assignments->modelKeys())
            ->get(['id', 'assignment_id', 'attempts', 'status', 'final_score', 'released_at'])
            ->keyBy('assignment_id');

        $assignments = $assignments->groupBy('course_id');

        return $courses->map(function ($course) use ($assignments, $submissions) {
            $rows = $assignments->get($course->id, collect())->map(function (Assignment $a) use ($submissions, $course) {
                $submission = $submissions->get($a->id);
                $released = $submission?->released_at !== null;
                $status = match (true) {
                    $released => 'graded',
                    $submission !== null && $submission->attempts > 0 => 'awaiting',
                    ! $a->isOver() => 'upcoming',
                    $a->isRequiredFor($course->pivot->joined_at) => 'missing',
                    default => 'not_required',
                };

                return [
                    'id' => $a->id,
                    'title' => $a->title,
                    'due_at' => $a->due_at?->toIso8601ZuluString(),
                    'max_points' => (float) $a->max_points,
                    'status' => $status,
                    'final_score' => $released && $submission->final_score !== null ? (float) $submission->final_score : null,
                    'released_at' => $released ? $submission->released_at->toIso8601ZuluString() : null,
                ];
            })->values();

            $earned = $rows->where('status', 'graded')->sum('final_score');
            $possible = $rows->whereIn('status', ['graded', 'missing'])->sum('max_points');

            return [
                'course' => [
                    'id' => $course->id,
                    'code' => $course->code,
                    'title' => $course->title,
                    'term' => $course->term,
                    'is_archived' => $course->isArchived(),
                ],
                'assignments' => $rows->all(),
                'total' => [
                    'earned' => round($earned, 2),
                    'possible' => round($possible, 2),
                    'percent' => $possible > 0 ? round($earned / $possible * 100, 1) : null,
                ],
            ];
        })->values()->all();
    }
}
