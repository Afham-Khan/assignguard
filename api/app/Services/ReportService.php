<?php

namespace App\Services;

use App\Enums\AssignmentStatus;
use App\Enums\MatchReview;
use App\Enums\Role;
use App\Enums\SimilarityStatus;
use App\Models\AuditLog;
use App\Models\Course;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Read-only figures for the admin overview and the integrity report.
 * Built with the Query Builder (joins, sub-queries, aggregates) because these are reports, not entity CRUD.
 */
class ReportService
{
    public const SERIES_DAYS = 30;

    /**
     * @return array<string, mixed>
     */
    public function stats(): array
    {
        $similarity = $this->similarityTotals(DB::table('submissions'));

        return [
            'users_by_role' => $this->usersByRole(),
            'courses' => [
                'active' => Course::query()->active()->count(),
                'archived' => Course::query()->archived()->count(),
            ],
            'assignments_by_status' => $this->assignmentsByStatus(),
            'submissions_per_day' => $this->submissionsPerDay(),
            'similarity' => $similarity,
            'recent_audit_events' => $this->recentAuditEvents(),
        ];
    }

    /**
     * One row per course: how many submissions were checked, flagged, and how the teacher reviewed the matches.
     *
     * @param  array{term?: ?string, archived?: ?string}  $filters
     * @return array{summary: array<string, mixed>, courses: list<array<string, mixed>>}
     */
    public function integrity(array $filters = []): array
    {
        $done = SimilarityStatus::Done->value;

        $submissions = DB::table('submissions as s')
            ->join('assignments as a', 'a.id', '=', 's.assignment_id')
            ->groupBy('a.course_id')
            ->select('a.course_id')
            ->selectRaw('count(*) as submissions')
            ->selectRaw('count(*) filter (where s.similarity_status = ?) as checked', [$done])
            ->selectRaw('count(*) filter (where s.flagged) as flagged')
            ->selectRaw('avg(s.similarity_score) filter (where s.similarity_status = ?) as average_score', [$done]);

        $reviews = DB::table('similarity_matches as m')
            ->join('assignments as a', 'a.id', '=', 'm.assignment_id')
            ->groupBy('a.course_id')
            ->select('a.course_id')
            ->selectRaw('count(*) filter (where m.review_status = ?) as confirmed', [MatchReview::Confirmed->value])
            ->selectRaw('count(*) filter (where m.review_status = ?) as dismissed', [MatchReview::Dismissed->value])
            ->selectRaw('count(*) filter (where m.review_status = ?) as pending_review', [MatchReview::Pending->value]);

        $rows = DB::table('courses as c')
            ->join('users as t', 't.id', '=', 'c.teacher_id')
            ->leftJoinSub($submissions, 'sub', 'sub.course_id', '=', 'c.id')
            ->leftJoinSub($reviews, 'rev', 'rev.course_id', '=', 'c.id')
            ->when($filters['term'] ?? null, fn (Builder $q, string $term) => $q->where('c.term', $term))
            ->when(($filters['archived'] ?? 'all') === 'false', fn (Builder $q) => $q->whereNull('c.archived_at'))
            ->select('c.id', 'c.code', 'c.title', 'c.section', 'c.term', 'c.archived_at', 't.name as teacher_name')
            ->selectRaw('coalesce(sub.submissions, 0) as submissions')
            ->selectRaw('coalesce(sub.checked, 0) as checked')
            ->selectRaw('coalesce(sub.flagged, 0) as flagged')
            ->selectRaw('sub.average_score')
            ->selectRaw('coalesce(rev.confirmed, 0) as confirmed')
            ->selectRaw('coalesce(rev.dismissed, 0) as dismissed')
            ->selectRaw('coalesce(rev.pending_review, 0) as pending_review')
            ->orderBy('c.code')
            ->get();

        $courses = $rows->map(fn (object $row) => [
            'course' => [
                'id' => $row->id,
                'code' => $row->code,
                'title' => $row->title,
                'section' => $row->section,
                'term' => $row->term,
                'is_archived' => $row->archived_at !== null,
                'teacher_name' => $row->teacher_name,
            ],
            'submissions' => (int) $row->submissions,
            'checked' => (int) $row->checked,
            'flagged' => (int) $row->flagged,
            'flag_rate' => $this->percent($row->flagged, $row->checked),
            'average_score' => $row->average_score !== null ? round((float) $row->average_score, 1) : null,
            'confirmed' => (int) $row->confirmed,
            'dismissed' => (int) $row->dismissed,
            'pending_review' => (int) $row->pending_review,
        ])->sortByDesc('flag_rate')->values();

        return [
            'summary' => [
                'courses' => $courses->count(),
                'submissions' => $courses->sum('submissions'),
                'checked' => $courses->sum('checked'),
                'flagged' => $courses->sum('flagged'),
                'flag_rate' => $this->percent($courses->sum('flagged'), $courses->sum('checked')),
                'confirmed' => $courses->sum('confirmed'),
                'dismissed' => $courses->sum('dismissed'),
                'pending_review' => $courses->sum('pending_review'),
            ],
            'courses' => $courses->all(),
        ];
    }

    /**
     * @return array{checked: int, flagged: int, flag_rate: float, average_score: ?float}
     */
    public function similarityTotals(Builder $submissions): array
    {
        $row = $submissions
            ->where('similarity_status', SimilarityStatus::Done->value)
            ->selectRaw('count(*) as checked, count(*) filter (where flagged) as flagged, avg(similarity_score) as average_score')
            ->first();

        return [
            'checked' => (int) $row->checked,
            'flagged' => (int) $row->flagged,
            'flag_rate' => $this->percent($row->flagged, $row->checked),
            'average_score' => $row->average_score !== null ? round((float) $row->average_score, 1) : null,
        ];
    }

    /**
     * @return array<string, array{total: int, active: int}>
     */
    private function usersByRole(): array
    {
        $rows = DB::table('users')
            ->groupBy('role')
            ->select('role')
            ->selectRaw('count(*) as total, count(*) filter (where is_active) as active')
            ->get()
            ->keyBy('role');

        return collect(Role::values())->mapWithKeys(fn (string $role) => [$role => [
            'total' => (int) ($rows[$role]->total ?? 0),
            'active' => (int) ($rows[$role]->active ?? 0),
        ]])->all();
    }

    /**
     * @return array<string, int>
     */
    private function assignmentsByStatus(): array
    {
        $counts = DB::table('assignments')
            ->groupBy('status')
            ->selectRaw('status, count(*) as total')
            ->pluck('total', 'status');

        return collect(AssignmentStatus::values())
            ->mapWithKeys(fn (string $status) => [$status => (int) ($counts[$status] ?? 0)])
            ->all();
    }

    /**
     * Daily count of new submissions, zero-filled so the chart has one point per day.
     *
     * @return list<array{date: string, count: int}>
     */
    private function submissionsPerDay(): array
    {
        $from = Carbon::today()->subDays(self::SERIES_DAYS - 1);

        $counts = DB::table('submissions')
            ->where('first_submitted_at', '>=', $from)
            ->groupByRaw('date(first_submitted_at)')
            ->selectRaw('date(first_submitted_at) as day, count(*) as total')
            ->pluck('total', 'day');

        return collect(range(0, self::SERIES_DAYS - 1))
            ->map(fn (int $offset) => $from->copy()->addDays($offset)->toDateString())
            ->map(fn (string $day) => ['date' => $day, 'count' => (int) ($counts[$day] ?? 0)])
            ->all();
    }

    /**
     * @return Collection<int, AuditLog>
     */
    private function recentAuditEvents(): Collection
    {
        return AuditLog::query()->with('actor')->latest('id')->limit(10)->get();
    }

    private function percent(int|string|null $part, int|string|null $whole): float
    {
        return (int) $whole === 0 ? 0.0 : round((int) $part / (int) $whole * 100, 1);
    }
}
