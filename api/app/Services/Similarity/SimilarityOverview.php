<?php

namespace App\Services\Similarity;

use App\Enums\SimilarityStatus;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Document;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/** Read side of similarity: per-assignment summary, pair lists, the compare view and the review queue. */
class SimilarityOverview
{
    /** Columns of a match without the (large) passages, for list views. */
    private const LIST_COLUMNS = [
        'similarity_matches.id', 'similarity_matches.assignment_id', 'document_a_id', 'document_b_id', 'submission_a_id',
        'submission_b_id', 'score', 'a_coverage', 'b_coverage', 'shared_fingerprints', 'review_status', 'review_note',
        'reviewed_by', 'reviewed_at', 'similarity_matches.created_at',
    ];

    /**
     * Counts are one aggregate query each (Query Builder), not a loop over submissions.
     *
     * @return array<string, mixed>
     */
    public function summary(Assignment $assignment): array
    {
        $counts = DB::table('submissions')
            ->where('assignment_id', $assignment->id)
            ->selectRaw('COUNT(*) AS total')
            ->selectRaw("COUNT(*) FILTER (WHERE similarity_status = 'done') AS checked")
            ->selectRaw("COUNT(*) FILTER (WHERE similarity_status IN ('pending', 'processing')) AS pending")
            ->selectRaw("COUNT(*) FILTER (WHERE similarity_status = 'failed') AS failed")
            ->selectRaw("COUNT(*) FILTER (WHERE similarity_status = 'skipped') AS skipped")
            ->selectRaw('COUNT(*) FILTER (WHERE flagged) AS flagged')
            ->selectRaw('MAX(similarity_score) AS max_score')
            ->selectRaw("AVG(similarity_score) FILTER (WHERE similarity_status = 'done') AS average_score")
            ->first();

        $buckets = DB::table('submissions')
            ->where('assignment_id', $assignment->id)
            ->where('similarity_status', SimilarityStatus::Done->value)
            ->whereNotNull('similarity_score')
            ->selectRaw('LEAST(FLOOR(similarity_score / 10), 9)::int AS bucket, COUNT(*) AS count')
            ->groupBy('bucket')
            ->pluck('count', 'bucket');

        $reviews = DB::table('similarity_matches')
            ->where('assignment_id', $assignment->id)
            ->selectRaw('review_status, COUNT(*) AS count')
            ->groupBy('review_status')
            ->pluck('count', 'review_status');

        return [
            'assignment' => [
                'id' => $assignment->id,
                'title' => $assignment->title,
                'kind' => $assignment->kind,
                'similarity_enabled' => $assignment->similarity_enabled,
                'similarity_threshold' => $assignment->similarity_threshold,
                'has_starter_text' => filled($assignment->starter_text),
            ],
            'summary' => [
                'total' => (int) $counts->total,
                'checked' => (int) $counts->checked,
                'pending' => (int) $counts->pending,
                'failed' => (int) $counts->failed,
                'skipped' => (int) $counts->skipped,
                'flagged' => (int) $counts->flagged,
                'max_score' => $counts->max_score !== null ? round((float) $counts->max_score, 1) : null,
                'average_score' => $counts->average_score !== null ? round((float) $counts->average_score, 1) : null,
                'matches' => [
                    'pending' => (int) ($reviews['pending'] ?? 0),
                    'confirmed' => (int) ($reviews['confirmed'] ?? 0),
                    'dismissed' => (int) ($reviews['dismissed'] ?? 0),
                ],
            ],
            'distribution' => array_map(fn (int $i) => [
                'range' => ($i * 10).'-'.($i * 10 + 10),
                'from' => $i * 10,
                'to' => $i * 10 + 10,
                'count' => (int) ($buckets[$i] ?? 0),
            ], range(0, 9)),
        ];
    }

    /**
     * @param  array{review_status?: ?string, min_score?: mixed, search?: ?string, sort?: ?string, direction?: ?string}  $filters
     */
    public function pairs(Assignment $assignment, array $filters, int $perPage): LengthAwarePaginator
    {
        $query = $this->listQuery()->where('similarity_matches.assignment_id', $assignment->id);
        $this->applyFilters($query, $filters);

        $matches = $query->paginate($perPage);
        $matches->getCollection()->each->setRelation('assignment', $assignment);

        return $matches;
    }

    /**
     * Teacher's queue: unreviewed matches at or above each assignment's own threshold, across their courses.
     *
     * @param  array{course_id?: mixed, assignment_id?: mixed, search?: ?string}  $filters
     */
    public function reviewQueue(User $teacher, array $filters, int $perPage): LengthAwarePaginator
    {
        $query = $this->listQuery()
            ->join('assignments', 'assignments.id', '=', 'similarity_matches.assignment_id')
            ->join('courses', 'courses.id', '=', 'assignments.course_id')
            ->where('courses.teacher_id', $teacher->id)
            ->whereNull('courses.archived_at')
            ->where('similarity_matches.review_status', 'pending')
            ->whereColumn('similarity_matches.score', '>=', 'assignments.similarity_threshold')
            ->when($filters['course_id'] ?? null, fn (Builder $q, $id) => $q->where('courses.id', $id))
            ->when($filters['assignment_id'] ?? null, fn (Builder $q, $id) => $q->where('assignments.id', $id))
            ->with('assignment:id,course_id,title,similarity_threshold', 'assignment.course:id,code,title');
        $this->applyFilters($query, ['search' => $filters['search'] ?? null]);

        return $query->paginate($perPage);
    }

    /** Everything the compare view needs: both texts, passages, names, versions and receipts. */
    public function detail(SimilarityMatch $match): array
    {
        $match->load([
            'assignment:id,course_id,title,kind,similarity_threshold',
            'assignment.course:id,code,title',
            'submissionA:id,student_id,current_version_id,similarity_score,flagged',
            'submissionA.student:id,name,student_no',
            'submissionB:id,student_id,current_version_id,similarity_score,flagged',
            'submissionB.student:id,name,student_no',
            'documentA.submissionVersion', 'documentA.referenceDocument:id,document_id,title,original_name',
            'documentB.submissionVersion', 'documentB.referenceDocument:id,document_id,title,original_name',
            'reviewer:id,name',
        ]);

        return [
            'assignment' => [
                'id' => $match->assignment->id,
                'title' => $match->assignment->title,
                'kind' => $match->assignment->kind,
                'similarity_threshold' => $match->assignment->similarity_threshold,
                'course' => $match->assignment->course->only(['id', 'code', 'title']),
            ],
            'a' => $this->side($match->documentA, $match->submissionA),
            'b' => $this->side($match->documentB, $match->submissionB),
            'history' => $this->history($match),
        ];
    }

    /**
     * Review history of a match, newest first, read from the audit log (similarity.reviewed stores
     * from/to/note, the actor is the reviewer). No separate table: the audit log is the record.
     *
     * @return list<array{status: string, from: ?string, note: ?string, reviewer: ?array{id: int, name: string}, at: ?string}>
     */
    private function history(SimilarityMatch $match): array
    {
        return AuditLog::query()
            ->where('action', 'similarity.reviewed')
            ->where('subject_type', $match->getMorphClass())
            ->where('subject_id', $match->id)
            ->with('actor:id,name')
            ->latest('created_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (AuditLog $log) => [
                'status' => $log->meta['to'] ?? null,
                'from' => $log->meta['from'] ?? null,
                'note' => $log->meta['note'] ?? null,
                'reviewer' => $log->actor ? ['id' => $log->actor->id, 'name' => $log->actor->name] : null,
                'at' => $log->created_at?->toIso8601ZuluString(),
            ])
            ->all();
    }

    private function listQuery(): Builder
    {
        return SimilarityMatch::query()
            ->select(self::LIST_COLUMNS)
            ->with([
                'submissionA:id,student_id,similarity_score',
                'submissionA.student:id,name,student_no',
                'submissionB:id,student_id,similarity_score',
                'submissionB.student:id,name,student_no',
                'documentA:id,source', 'documentA.referenceDocument:id,document_id,title',
                'documentB:id,source', 'documentB.referenceDocument:id,document_id,title',
                'reviewer:id,name',
            ]);
    }

    private function applyFilters(Builder $query, array $filters): void
    {
        $student = fn (string $relation, string $term) => fn (Builder $q) => $q->whereHas($relation,
            fn (Builder $s) => $s->where('name', 'ilike', "%{$term}%")->orWhere('student_no', 'ilike', "%{$term}%"));

        $query
            ->when($filters['review_status'] ?? null, fn (Builder $q, string $status) => $q->where('similarity_matches.review_status', $status))
            ->when(isset($filters['min_score']), fn (Builder $q) => $q->where('similarity_matches.score', '>=', (float) $filters['min_score']))
            ->when($filters['search'] ?? null, fn (Builder $q, string $term) => $q->where(fn (Builder $w) => $w
                ->where($student('submissionA.student', $term))
                ->orWhere($student('submissionB.student', $term))));

        $sort = ($filters['sort'] ?? 'score') === 'created_at' ? 'similarity_matches.created_at' : 'similarity_matches.score';
        $query->orderBy($sort, ($filters['direction'] ?? 'desc') === 'asc' ? 'asc' : 'desc')->orderBy('similarity_matches.id');
    }

    /** @return array<string, mixed> */
    private function side(Document $document, ?Submission $submission): array
    {
        $version = $submission ? $document->submissionVersion : null;
        $reference = $submission ? null : $document->referenceDocument;

        return [
            'type' => $submission ? 'submission' : 'reference',
            'document_id' => $document->id,
            'word_count' => $document->word_count,
            'text' => (string) $document->text,
            'submission_id' => $submission?->id,
            'student' => $submission ? $submission->student->only(['id', 'name', 'student_no']) : null,
            'similarity_score' => $submission?->similarity_score !== null ? (float) $submission->similarity_score : null,
            'flagged' => $submission?->flagged,
            'version' => $version ? [
                'id' => $version->id,
                'version_no' => $version->version_no,
                'original_name' => $version->original_name,
                'receipt_code' => $version->receipt_code,
                'sha256' => $version->sha256,
                'submitted_at' => $version->submitted_at?->toIso8601ZuluString(),
                'is_current' => $submission->current_version_id === $version->id,
            ] : null,
            'reference' => $reference?->only(['id', 'title', 'original_name']),
        ];
    }
}
