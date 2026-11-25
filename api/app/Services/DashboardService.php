<?php

namespace App\Services;

use App\Enums\Role;
use App\Enums\SimilarityStatus;
use App\Http\Resources\AuditLogResource;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use App\Services\Similarity\SimilarityOverview;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * GET me/dashboard, shaped by role. Every list is one eager-loaded query (no N+1) and every count is
 * an aggregate, so the page costs a fixed number of queries whatever the class size.
 */
class DashboardService
{
    private const LIST_LIMIT = 5;

    private const STALE_QUEUE_SECONDS = 120;

    public function __construct(
        private readonly ReportService $reports,
        private readonly SimilarityOverview $similarity,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function for(User $user): array
    {
        return match ($user->role) {
            Role::Admin => $this->admin($user),
            Role::Teacher => $this->teacher($user),
            Role::Student => $this->student($user),
        };
    }

    /**
     * @return array<string, mixed>
     */
    protected function admin(User $user): array
    {
        $stats = $this->reports->stats();
        $stats['recent_audit_events'] = AuditLogResource::collection($stats['recent_audit_events'])->resolve(request());

        // Jobs due now that no worker has picked up. Older than STALE_QUEUE_SECONDS = the worker is not running.
        $oldestDue = DB::table('jobs')->whereNull('reserved_at')->where('available_at', '<=', now()->getTimestamp())->min('available_at');
        $oldestWaiting = $oldestDue !== null ? max(0, now()->getTimestamp() - (int) $oldestDue) : null;

        return [
            'role' => 'admin',
            ...$stats,
            'queue' => [
                'waiting_jobs' => DB::table('jobs')->count(),
                'oldest_waiting_seconds' => $oldestWaiting,
                'stale' => $oldestWaiting !== null && $oldestWaiting > self::STALE_QUEUE_SECONDS,
                'failed_jobs' => DB::table('failed_jobs')->count(),
                'similarity_pending' => Submission::query()
                    ->whereIn('similarity_status', [SimilarityStatus::Pending->value, SimilarityStatus::Processing->value])
                    ->count(),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    protected function teacher(User $user): array
    {
        $ownSubmissions = fn (Builder $q) => $q->whereHas('assignment.course', fn (Builder $c) => $c->where('teacher_id', $user->id));

        $toGrade = Submission::query()->where($ownSubmissions)->awaitingGrading();
        $queue = $this->similarity->reviewQueue($user, [], self::LIST_LIMIT);

        $courses = Course::query()
            ->where('teacher_id', $user->id)
            ->active()
            ->withCount([
                'students',
                'assignments',
                'assignments as open_assignments_count' => fn (Builder $q) => $q->open(),
            ])
            ->orderBy('code')
            ->get();
        $progress = DB::table('submissions')
            ->join('assignments', 'assignments.id', '=', 'submissions.assignment_id')
            ->whereIn('assignments.course_id', $courses->pluck('id'))
            ->groupBy('assignments.course_id')
            ->select('assignments.course_id')
            ->selectRaw('COUNT(*) AS submitted, COUNT(*) FILTER (WHERE submissions.graded_at IS NOT NULL) AS graded')
            ->selectRaw('COUNT(*) FILTER (WHERE submissions.released_at IS NOT NULL) AS released, COUNT(*) FILTER (WHERE submissions.flagged) AS flagged')
            ->get()
            ->keyBy('course_id');

        $upcoming = Assignment::query()
            ->whereIn('course_id', $courses->pluck('id'))
            ->published()
            ->where('due_at', '>=', now())
            ->with('course:id,code,title')
            ->withCount('submissions')
            ->orderBy('due_at')
            ->limit(self::LIST_LIMIT)
            ->get();
        $enrolled = $courses->pluck('students_count', 'id');

        return [
            'role' => 'teacher',
            'to_grade' => [
                'count' => (clone $toGrade)->count(),
                'items' => (clone $toGrade)
                    ->with(['student:id,name,student_no', 'assignment:id,course_id,title,due_at', 'assignment.course:id,code'])
                    ->orderBy('last_submitted_at')
                    ->limit(self::LIST_LIMIT)
                    ->get()
                    ->map(fn (Submission $s) => $this->submissionRow($s)),
            ],
            'flagged_pending' => [
                'count' => $queue->total(),
                'items' => $queue->getCollection()->map(fn ($match) => [
                    'match_id' => $match->id,
                    'score' => (float) $match->score,
                    'assignment' => ['id' => $match->assignment->id, 'title' => $match->assignment->title],
                    'course' => ['id' => $match->assignment->course->id, 'code' => $match->assignment->course->code],
                    'students' => array_values(array_filter([
                        $match->submissionA?->student->name,
                        $match->submissionB?->student->name,
                    ])),
                    'is_reference' => $match->isAgainstReference(),
                ]),
            ],
            'upcoming_deadlines' => $upcoming->map(fn (Assignment $a) => [
                'id' => $a->id,
                'title' => $a->title,
                'course' => ['id' => $a->course->id, 'code' => $a->course->code],
                'due_at' => $a->due_at?->toIso8601ZuluString(),
                'submitted' => $a->submissions_count,
                'enrolled' => (int) ($enrolled[$a->course_id] ?? 0),
            ]),
            'courses' => $courses->map(fn (Course $c) => [
                'id' => $c->id,
                'code' => $c->code,
                'title' => $c->title,
                'students' => $c->students_count,
                'assignments' => $c->assignments_count,
                'open_assignments' => $c->open_assignments_count,
                'submitted' => (int) ($progress[$c->id]->submitted ?? 0),
                'graded' => (int) ($progress[$c->id]->graded ?? 0),
                'released' => (int) ($progress[$c->id]->released ?? 0),
                'flagged' => (int) ($progress[$c->id]->flagged ?? 0),
            ]),
            'recent_submissions' => Submission::query()
                ->where($ownSubmissions)
                ->whereNotNull('last_submitted_at')
                ->with(['student:id,name,student_no', 'assignment:id,course_id,title,due_at', 'assignment.course:id,code'])
                ->latest('last_submitted_at')
                ->limit(self::LIST_LIMIT)
                ->get()
                ->map(fn (Submission $s) => $this->submissionRow($s)),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    protected function student(User $user): array
    {
        $courseIds = DB::table('course_student')
            ->join('courses', 'courses.id', '=', 'course_student.course_id')
            ->where('course_student.student_id', $user->id)
            ->whereNull('courses.archived_at')
            ->pluck('courses.id');

        $open = Assignment::query()->whereIn('course_id', $courseIds)->open();
        $submittedHere = fn (Builder $q) => $q->where('student_id', $user->id)->where('attempts', '>', 0);

        $dueSoon = (clone $open)
            ->with('course:id,code,title')
            ->withExists(['submissions as submitted' => $submittedHere])
            ->orderBy('due_at')
            ->limit(self::LIST_LIMIT)
            ->get();

        $released = Submission::query()->where('student_id', $user->id)->released();
        $grades = (clone $released)
            ->with(['assignment:id,course_id,title,max_points', 'assignment.course:id,code'])
            ->latest('released_at')
            ->limit(self::LIST_LIMIT)
            ->get();
        $average = (clone $released)
            ->join('assignments', 'assignments.id', '=', 'submissions.assignment_id')
            ->whereNotNull('submissions.final_score')
            ->selectRaw('AVG(submissions.final_score / NULLIF(assignments.max_points, 0) * 100) AS average')
            ->value('average');

        $receipts = SubmissionVersion::query()
            ->whereHas('submission', fn (Builder $q) => $q->where('student_id', $user->id))
            ->with(['submission:id,assignment_id', 'submission.assignment:id,course_id,title', 'submission.assignment.course:id,code'])
            ->latest('submitted_at')
            ->limit(self::LIST_LIMIT)
            ->get();

        return [
            'role' => 'student',
            'stats' => [
                'courses' => $courseIds->count(),
                'submitted' => Submission::query()->where($submittedHere)->count(),
                'average' => $average !== null ? round((float) $average, 1) : null,
                'upcoming_count' => (clone $open)->whereDoesntHave('submissions', $submittedHere)->count(),
                'missing' => $this->missingCount($user, $courseIds, $submittedHere),
            ],
            'due_soon' => $dueSoon->map(fn (Assignment $a) => [
                'id' => $a->id,
                'title' => $a->title,
                'course' => ['id' => $a->course->id, 'code' => $a->course->code, 'title' => $a->course->title],
                'due_at' => $a->due_at?->toIso8601ZuluString(),
                'closes_at' => $a->closesAt()?->toIso8601ZuluString(),
                'is_late_window' => $a->due_at !== null && $a->due_at->isPast(),
                'submitted' => (bool) $a->submitted,
            ]),
            'recent_grades' => $grades->map(fn (Submission $s) => [
                'submission_id' => $s->id,
                'assignment' => ['id' => $s->assignment->id, 'title' => $s->assignment->title],
                'course' => ['id' => $s->assignment->course->id, 'code' => $s->assignment->course->code],
                'final_score' => $s->final_score !== null ? (float) $s->final_score : null,
                'max_points' => (float) $s->assignment->max_points,
                'released_at' => $s->released_at?->toIso8601ZuluString(),
            ]),
            'recent_receipts' => $receipts->map(fn (SubmissionVersion $v) => [
                'version_id' => $v->id,
                'receipt_code' => $v->receipt_code,
                'version_no' => $v->version_no,
                'submitted_at' => $v->submitted_at?->toIso8601ZuluString(),
                'assignment' => ['id' => $v->submission->assignment->id, 'title' => $v->submission->assignment->title],
                'course' => ['id' => $v->submission->assignment->course->id, 'code' => $v->submission->assignment->course->code],
            ]),
        ];
    }

    /**
     * Visible assignments that are over (closed or past late_until ?? due_at) with nothing uploaded. Late
     * joiners are excluded: an assignment that closed before the student joined is not_required.
     *
     * @param  Collection<int, int>  $courseIds
     */
    private function missingCount(User $user, $courseIds, \Closure $submittedHere): int
    {
        return Assignment::query()
            ->join('course_student', fn ($j) => $j->on('course_student.course_id', '=', 'assignments.course_id')
                ->where('course_student.student_id', $user->id))
            ->whereIn('assignments.course_id', $courseIds)
            ->visibleToStudents()
            ->where(fn (Builder $q) => $q->where('assignments.status', 'closed')
                ->orWhereRaw('COALESCE(assignments.late_until, assignments.due_at) < ?', [now()]))
            ->whereRaw('COALESCE(assignments.late_until, assignments.due_at) >= course_student.joined_at')
            ->whereDoesntHave('submissions', $submittedHere)
            ->count();
    }

    /** @return array<string, mixed> */
    private function submissionRow(Submission $s): array
    {
        return [
            'id' => $s->id,
            'student' => $s->student->only(['id', 'name', 'student_no']),
            'assignment' => ['id' => $s->assignment->id, 'title' => $s->assignment->title],
            'course' => ['id' => $s->assignment->course->id, 'code' => $s->assignment->course->code],
            'submitted_at' => $s->last_submitted_at?->toIso8601ZuluString(),
            'is_late' => $s->is_late,
            'flagged' => $s->flagged,
            'similarity_status' => $s->similarity_status,
            'graded' => $s->graded_at !== null,
        ];
    }
}
