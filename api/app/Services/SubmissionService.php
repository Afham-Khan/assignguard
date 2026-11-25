<?php

namespace App\Services;

use App\Enums\AssignmentStatus;
use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Enums\MatchReview;
use App\Enums\SimilarityStatus;
use App\Enums\SubmissionStatus;
use App\Exceptions\BusinessRuleException;
use App\Jobs\ProcessSubmissionVersion;
use App\Models\Assignment;
use App\Models\Document;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use App\Notifications\SubmissionReceived;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class SubmissionService
{
    public const DISK = 'local';

    private const ROSTER_SORTS = [
        'name' => 'users.name',
        'submitted_at' => 'submissions.last_submitted_at',
        'similarity' => 'submissions.similarity_score',
        'score' => 'submissions.final_score',
    ];

    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Upload a new version. Rules (ARCHITECTURE §6) are checked before and again inside a
     * transaction that locks the assignment row, so two parallel uploads cannot both pass
     * the attempts check or race past a teacher closing the assignment.
     */
    public function submit(Assignment $assignment, User $student, UploadedFile $file, ?string $note, ?string $ip): SubmissionVersion
    {
        $existing = $this->findFor($assignment, $student);
        $this->assertCanSubmit($assignment, $existing);
        $extension = $this->assertFileAcceptable($assignment, $file);

        $sha256 = hash_file('sha256', $file->getRealPath());
        $storedPath = null;

        try {
            $version = DB::transaction(function () use ($assignment, $student, $file, $note, $ip, $extension, $sha256, &$storedPath) {
                $assignment = Assignment::query()->whereKey($assignment->id)->lockForUpdate()->firstOrFail();
                $submission = Submission::query()
                    ->where('assignment_id', $assignment->id)
                    ->where('student_id', $student->id)
                    ->lockForUpdate()
                    ->first();

                $this->assertCanSubmit($assignment, $submission);

                $now = now();
                $versionNo = ($submission?->versions()->max('version_no') ?? 0) + 1;
                $storedPath = $file->storeAs(
                    "submissions/{$assignment->id}/{$student->id}",
                    "v{$versionNo}-".Str::lower(Str::random(16)).".{$extension}",
                    self::DISK,
                );

                if ($storedPath === false) {
                    throw new BusinessRuleException('upload-failed', 'The file could not be stored. Please try again.', 500);
                }

                $lateDays = $this->lateDays($assignment, $now);

                $submission ??= new Submission([
                    'assignment_id' => $assignment->id,
                    'student_id' => $student->id,
                    'attempts' => 0,
                    'first_submitted_at' => $now,
                ]);
                $submission->fill([
                    'status' => SubmissionStatus::Submitted,
                    'attempts' => $submission->attempts + 1,
                    'last_submitted_at' => $now,
                    'is_late' => $lateDays > 0,
                    'late_days' => $lateDays,
                    'similarity_status' => $assignment->similarity_enabled ? SimilarityStatus::Pending : SimilarityStatus::Skipped,
                    'similarity_score' => null,
                    'flagged' => false,
                ])->save();

                $document = Document::create([
                    'source' => DocumentSource::Submission,
                    'course_id' => $assignment->course_id,
                    'assignment_id' => $assignment->id,
                    'status' => DocumentStatus::Pending,
                ]);

                $version = $submission->versions()->create([
                    'version_no' => $versionNo,
                    'original_name' => Str::limit($file->getClientOriginalName(), 250, ''),
                    'path' => $storedPath,
                    'mime' => $file->getMimeType() ?: 'application/octet-stream',
                    'size' => $file->getSize(),
                    'sha256' => $sha256,
                    'receipt_code' => SubmissionVersion::generateReceiptCode(),
                    'document_id' => $document->id,
                    'note' => $note,
                    'submitted_at' => $now,
                    'ip' => $ip,
                ]);

                $submission->update(['current_version_id' => $version->id]);

                ProcessSubmissionVersion::dispatch($version)->afterCommit();

                return $version->setRelation('submission', $submission->setRelation('assignment', $assignment));
            });
        } catch (Throwable $e) {
            if (is_string($storedPath)) {
                Storage::disk(self::DISK)->delete($storedPath);
            }
            throw $e;
        }

        $this->audit->log('submission.created', $version->submission, [
            'version_no' => $version->version_no,
            'receipt_code' => $version->receipt_code,
            'sha256' => $version->sha256,
            'is_late' => $version->submission->is_late,
        ], $student);

        $student->notify(new SubmissionReceived($version));

        return $version;
    }

    /** The business code that currently blocks a new upload, or null when the student may submit. */
    public function blockerFor(Assignment $assignment, ?Submission $submission): ?string
    {
        try {
            $this->assertCanSubmit($assignment, $submission);

            return null;
        } catch (BusinessRuleException $e) {
            return $e->errorCode;
        }
    }

    public function findFor(Assignment $assignment, User $student): ?Submission
    {
        return Submission::query()
            ->where('assignment_id', $assignment->id)
            ->where('student_id', $student->id)
            ->first();
    }

    /**
     * One row per student on the course roster (missing ones included), plus anyone who
     * submitted and was later unenrolled. Users are left-joined to this assignment's submissions.
     * Row status: the submission's status, else "missing", or "not_required" for a late joiner.
     *
     * @param  array{search?: ?string, status?: list<string>|string|null, flagged?: bool, late?: bool, sort?: ?string, direction?: ?string}  $filters
     */
    public function roster(Assignment $assignment, array $filters, int $perPage): LengthAwarePaginator
    {
        $query = User::query()
            ->select('users.*', 'submissions.id as submission_id')
            ->leftJoin('submissions', fn (JoinClause $join) => $join
                ->on('submissions.student_id', '=', 'users.id')
                ->where('submissions.assignment_id', $assignment->id))
            ->where(fn (Builder $q) => $q
                ->whereExists(fn (QueryBuilder $sub) => $sub->from('course_student')
                    ->whereColumn('course_student.student_id', 'users.id')
                    ->where('course_student.course_id', $assignment->course_id))
                ->orWhereNotNull('submissions.id'))
            ->search($filters['search'] ?? null);

        // Late joiners (joined after the assignment closed) are "not_required" rather than "missing".
        $joinedLate = fn (QueryBuilder $sub) => $sub->from('course_student')
            ->whereColumn('course_student.student_id', 'users.id')
            ->where('course_student.course_id', $assignment->course_id)
            ->where('course_student.joined_at', '>', $assignment->closesAt());

        $statuses = (array) ($filters['status'] ?? []);
        $query->when($statuses, fn (Builder $q) => $q->where(function (Builder $any) use ($statuses, $assignment, $joinedLate) {
            foreach ($statuses as $status) {
                match ($status) {
                    'missing' => $any->orWhere(fn (Builder $w) => $w->whereNull('submissions.id')
                        ->when($assignment->closesAt(), fn (Builder $l) => $l->whereNotExists($joinedLate))),
                    'not_required' => $any->orWhere(fn (Builder $w) => $assignment->closesAt()
                        ? $w->whereNull('submissions.id')->whereExists($joinedLate)
                        : $w->whereRaw('false')),
                    default => $any->orWhere('submissions.status', $status),
                };
            }
        }));

        $query->when($filters['flagged'] ?? false, fn (Builder $q) => $q->where('submissions.flagged', true))
            ->when($filters['late'] ?? false, fn (Builder $q) => $q->where('submissions.is_late', true));

        $sort = self::ROSTER_SORTS[$filters['sort'] ?? 'name'] ?? 'users.name';
        $direction = ($filters['direction'] ?? 'asc') === 'desc' ? 'desc' : 'asc';
        $query->orderByRaw("{$sort} {$direction} NULLS LAST")->orderBy('users.name')->orderBy('users.id');

        $page = $query->paginate($perPage);

        $submissions = Submission::query()
            ->with('currentVersion')
            ->whereIn('id', $page->getCollection()->pluck('submission_id')->filter())
            ->get()
            ->keyBy('id');

        $joinedAt = DB::table('course_student')
            ->where('course_id', $assignment->course_id)
            ->whereIn('student_id', $page->getCollection()->pluck('id'))
            ->pluck('joined_at', 'student_id');

        $topMatches = $this->topOpenMatchIds($submissions->keys()->all());

        $page->getCollection()->each(function (User $user) use ($submissions, $joinedAt, $assignment, $topMatches) {
            $submission = $submissions->get($user->getAttribute('submission_id'));
            $user->setAttribute('top_match_id', $submission ? ($topMatches[$submission->id] ?? null) : null);
            $user->setRelation('rosterSubmission', $submission);
            $user->setAttribute('is_enrolled', $joinedAt->has($user->id));
            $user->setAttribute('roster_status', $submission?->status->value
                ?? ($assignment->isRequiredFor($joinedAt->get($user->id)) ? 'missing' : 'not_required'));
        });

        return $page;
    }

    /**
     * Per submission, its highest-scoring match that is not dismissed (matches only exist for current
     * versions), so the roster can open the compare view directly. One query for the page.
     *
     * @param  list<int>  $submissionIds
     * @return array<int, int> submission id => match id
     */
    private function topOpenMatchIds(array $submissionIds): array
    {
        if ($submissionIds === []) {
            return [];
        }

        $top = [];
        SimilarityMatch::query()
            ->where(fn (Builder $q) => $q->whereIn('submission_a_id', $submissionIds)->orWhereIn('submission_b_id', $submissionIds))
            ->where('review_status', '!=', MatchReview::Dismissed->value)
            ->orderByDesc('score')
            ->orderBy('id')
            ->get(['id', 'submission_a_id', 'submission_b_id'])
            ->each(function (SimilarityMatch $match) use (&$top) {
                foreach ([$match->submission_a_id, $match->submission_b_id] as $id) {
                    if ($id !== null) {
                        $top[$id] ??= $match->id;
                    }
                }
            });

        return $top;
    }

    private function assertCanSubmit(Assignment $assignment, ?Submission $submission): void
    {
        if ($assignment->status !== AssignmentStatus::Published || ! $assignment->isVisibleToStudents()) {
            throw new BusinessRuleException('not-open', 'This assignment is not open for submissions.');
        }

        if (now()->gt($assignment->closesAt())) {
            throw new BusinessRuleException('deadline-passed', $assignment->late_until
                ? 'The late submission window has closed.'
                : 'The deadline has passed.');
        }

        if ($submission?->isGraded()) {
            throw new BusinessRuleException('already-graded', 'Your submission has already been graded, so a new version cannot be uploaded.', 409);
        }

        if ($submission && $submission->attempts >= $assignment->max_attempts) {
            throw new BusinessRuleException('attempts-exhausted',
                "You have used all {$assignment->max_attempts} ".Str::plural('attempt', $assignment->max_attempts).' for this assignment.');
        }
    }

    /** Returns the lowercased extension once type, size and real content have been checked. */
    private function assertFileAcceptable(Assignment $assignment, UploadedFile $file): string
    {
        $size = (int) $file->getSize();
        if ($size === 0) {
            throw new BusinessRuleException('empty-file', 'The file is empty.');
        }

        $extension = Str::lower($file->getClientOriginalExtension());
        $allowed = $assignment->allowed_extensions ?? [];
        if (! in_array($extension, $allowed, true)) {
            throw new BusinessRuleException('file-type-not-allowed',
                'Only these file types are accepted: '.implode(', ', array_map(fn ($e) => ".{$e}", $allowed)).'.');
        }

        if ($size > $assignment->max_file_mb * 1024 * 1024) {
            throw new BusinessRuleException('file-too-large', "The file is larger than {$assignment->max_file_mb} MB.");
        }

        if (! $this->contentMatchesExtension($file, $extension)) {
            throw new BusinessRuleException('file-type-not-allowed', "The file content does not match its .{$extension} extension.");
        }

        return $extension;
    }

    /** Magic-byte check so a renamed binary cannot pass as a PDF, DOCX or text file. */
    private function contentMatchesExtension(UploadedFile $file, string $extension): bool
    {
        $head = (string) file_get_contents($file->getRealPath(), false, null, 0, 8192);

        return match ($extension) {
            'pdf' => str_contains(substr($head, 0, 1024), '%PDF-'),
            'docx' => str_starts_with($head, "PK\x03\x04") && in_array($file->getMimeType(), [
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'application/zip',
                'application/octet-stream',
            ], true),
            default => str_starts_with($head, "\xFF\xFE") || str_starts_with($head, "\xFE\xFF") || ! str_contains($head, "\0"),
        };
    }

    /** late_days = ceil((submitted_at − due_at) / 1 day) when after due, else 0. */
    public function lateDays(Assignment $assignment, Carbon $submittedAt): int
    {
        if ($assignment->due_at === null || $submittedAt->lte($assignment->due_at)) {
            return 0;
        }

        return (int) ceil($assignment->due_at->diffInSeconds($submittedAt) / 86400);
    }
}
