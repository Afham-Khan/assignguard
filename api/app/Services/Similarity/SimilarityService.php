<?php

namespace App\Services\Similarity;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Enums\MatchReview;
use App\Enums\SimilarityStatus;
use App\Models\Assignment;
use App\Models\Document;
use App\Models\ReferenceDocument;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Models\User;
use App\Notifications\HighSimilarityDetected;
use App\Services\AuditLogger;
use App\Services\Extraction\TextExtractor;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Database side of the similarity engine: find candidates with SQL, score them with the pure
 * SimilarityEngine, store matches and keep each submission's score/flag in sync.
 *
 * Rules (also in docs/SIMILARITY.md §12):
 *  - only the latest version of each submission takes part; older versions' matches are removed,
 *  - similarity_score = highest score over the submission's matches (what the engine measured),
 *  - flagged = it has a match that is not dismissed and scores >= the assignment threshold,
 *  - comparisons inside one assignment are serialised with a PostgreSQL advisory lock.
 */
class SimilarityService
{
    /** A pair must share at least this many distinct fingerprints to become a candidate / a stored match. */
    public const MIN_SHARED = 3;

    /** A re-check that moves a reviewed pair's score by more than this sends it back to "pending". */
    public const KEEP_REVIEW_WITHIN = 5.0;

    private const LOCK_NAMESPACE = 7311;

    private const DOCUMENT_RELATIONS = [
        'assignment:id,kind',
        'submissionVersion:id,submission_id,document_id,original_name,sha256',
        'referenceDocument:id,document_id,assignment_id,original_name,title',
    ];

    /** @var array<int, DocumentFingerprint> analysed documents, so a recheck tokenizes each text once */
    private array $analyses = [];

    public function __construct(
        private readonly SimilarityEngine $engine,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * Tokenizer settings for a document: [kind, language]. Submissions and assignment references use the
     * assignment's kind so both sides of a pair tokenize the same way; course-wide references use the file type.
     *
     * @return array{0: string, 1: string}
     */
    public function profile(Document $document): array
    {
        $document->loadMissing(self::DOCUMENT_RELATIONS);

        $name = $document->source === DocumentSource::Submission
            ? $document->submissionVersion?->original_name
            : $document->referenceDocument?->original_name;
        $extension = strtolower(pathinfo((string) $name, PATHINFO_EXTENSION));

        return [$document->assignment?->kind->value ?? TextExtractor::kindFor($extension), $extension];
    }

    /**
     * Compare one submission document with every candidate and store the results.
     *
     * @param  list<int>  $skip  documents already compared with this one (recheck)
     * @param  list<int>|null  $only  restrict to these documents (a new reference document)
     * @return list<int> ids of submissions that became flagged
     */
    public function compareDocument(Document $document, array $skip = [], ?array $only = null): array
    {
        $document->loadMissing([...self::DOCUMENT_RELATIONS, 'submissionVersion.submission.assignment.course']);
        $version = $document->submissionVersion
            ?? throw new InvalidArgumentException('Only submission documents are compared directly.');
        $submission = $version->submission;
        $assignment = $submission->assignment;

        if ($submission->current_version_id !== $version->id) {
            return [];   // a newer upload arrived; its own job does the comparison
        }

        $newlyFlagged = DB::transaction(function () use ($document, $version, $submission, $assignment, $skip, $only) {
            $this->lock($assignment);

            $touched = [$submission->id, ...$this->removeSupersededMatches($submission, $document->id)];

            $duplicates = $this->duplicateDocumentIds($submission, $version->sha256);
            $candidates = $document->status === DocumentStatus::Ready
                ? $this->candidateDocumentIds($document, $submission, $assignment)
                : [];
            $inScope = fn (int $id) => ! in_array($id, $skip, true) && ($only === null || in_array($id, $only, true));
            $ids = array_values(array_filter(array_unique([...$duplicates, ...$candidates]), $inScope));

            $others = Document::query()->whereIn('id', $ids)->with(self::DOCUMENT_RELATIONS)->get();
            $existing = SimilarityMatch::query()
                ->where(fn ($q) => $q->where('document_a_id', $document->id)->orWhere('document_b_id', $document->id))
                ->get()
                ->keyBy(fn (SimilarityMatch $m) => $m->document_a_id === $document->id ? $m->document_b_id : $m->document_a_id);
            $excluded = $this->starterHashes($assignment);
            $stored = 0;

            foreach ($others as $other) {
                $isDuplicate = in_array($other->id, $duplicates, true);
                [$a, $b] = $document->id < $other->id ? [$document, $other] : [$other, $document];
                $result = $this->score($a, $b, $excluded, $isDuplicate);
                $match = $existing->pull($other->id);

                if ($isDuplicate || $result->sharedCount >= self::MIN_SHARED) {
                    $this->storeMatch($match, $assignment, $a, $b, $result);
                    $stored++;
                } elseif ($match) {
                    $this->retire($match);
                }
                $touched[] = $other->submissionVersion?->submission_id;
            }

            // Pairs stored earlier that are no longer candidates (e.g. the starter text changed).
            foreach ($existing as $otherId => $match) {
                if ($inScope($otherId)) {
                    $this->retire($match);
                    $touched[] = $match->submission_a_id === $submission->id ? $match->submission_b_id : $match->submission_a_id;
                }
            }

            $status = match (true) {
                $document->status === DocumentStatus::Ready, $stored > 0 => SimilarityStatus::Done,
                $document->status === DocumentStatus::Failed => SimilarityStatus::Failed,
                default => SimilarityStatus::Skipped,
            };
            Submission::query()->whereKey($submission->id)->update(['similarity_status' => $status]);

            return $this->recompute(array_values(array_unique(array_filter($touched))), $assignment);
        });

        $this->notifyFlagged($newlyFlagged, $assignment);

        return $newlyFlagged;
    }

    /**
     * Candidate search (ARCHITECTURE §5.7), done by PostgreSQL rather than PHP: self-join fingerprints on
     * hash, restricted to the latest version of every other submission of the assignment plus the course's
     * reference documents, keep documents sharing >= MIN_SHARED distinct hashes. Uses the index on
     * fingerprints(document_id) for "mine" and fingerprints(hash) for "theirs".
     *
     * @return list<int> document ids, most shared first
     */
    public function candidateDocumentIds(Document $document, Submission $submission, Assignment $assignment): array
    {
        return $this->candidateQuery($document, $submission, $assignment)
            ->pluck('theirs.document_id')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    public function candidateQuery(Document $document, Submission $submission, Assignment $assignment): Builder
    {
        $pool = $this->latestDocumentsQuery($assignment->id)
            ->where('submissions.id', '<>', $submission->id)
            ->unionAll(DB::table('reference_documents')
                ->select('document_id')
                ->where('course_id', $assignment->course_id)
                ->whereNotNull('document_id')
                ->where(fn (Builder $q) => $q->whereNull('assignment_id')->orWhere('assignment_id', $assignment->id)));

        return DB::table('fingerprints as mine')
            ->join('fingerprints as theirs', 'theirs.hash', '=', 'mine.hash')
            ->where('mine.document_id', $document->id)
            ->where('theirs.document_id', '<>', $document->id)
            ->whereIn('theirs.document_id', $pool)
            ->groupBy('theirs.document_id')
            ->havingRaw('COUNT(DISTINCT mine.hash) >= ?', [self::MIN_SHARED])
            ->orderByRaw('COUNT(DISTINCT mine.hash) DESC')
            ->select('theirs.document_id', DB::raw('COUNT(DISTINCT mine.hash) AS shared'));
    }

    /** document_id of the current version of every submission of an assignment. */
    public function latestDocumentsQuery(int $assignmentId): Builder
    {
        return DB::table('submissions')
            ->join('submission_versions as v', 'v.id', '=', 'submissions.current_version_id')
            ->where('submissions.assignment_id', $assignmentId)
            ->whereNotNull('v.document_id')
            ->select('v.document_id');
    }

    /**
     * Re-run every comparison of an assignment (threshold or starter text changed). Each pair is scored once:
     * a document skips the documents processed before it, because that pair was already compared from their side.
     *
     * @return array{documents: int, newly_flagged: int}
     */
    public function recheckAssignment(Assignment $assignment): array
    {
        $this->analyses = [];
        $documents = Document::query()
            ->whereIn('id', $this->latestDocumentsQuery($assignment->id))
            ->orderBy('id')
            ->get();

        $processed = [];
        $flagged = [];
        foreach ($documents as $document) {
            $flagged = [...$flagged, ...$this->compareDocument($document, skip: $processed)];
            $processed[] = $document->id;
        }

        $all = DB::transaction(function () use ($assignment) {
            $this->lock($assignment);

            return $this->recompute($assignment->submissions()->pluck('id')->all(), $assignment->fresh());
        });
        $this->notifyFlagged(array_diff($all, $flagged), $assignment);

        return ['documents' => $documents->count(), 'newly_flagged' => count(array_unique([...$flagged, ...$all]))];
    }

    /**
     * Compare the latest submissions of the reference's assignment (or of every similarity-enabled assignment
     * of the course, for a course-wide reference) against one new reference document.
     */
    public function compareReference(ReferenceDocument $reference): int
    {
        $assignmentIds = $reference->assignment_id
            ? [$reference->assignment_id]
            : Assignment::query()->where('course_id', $reference->course_id)->where('similarity_enabled', true)->pluck('id')->all();

        $count = 0;
        foreach ($assignmentIds as $assignmentId) {
            $documents = Document::query()->whereIn('id', $this->latestDocumentsQuery($assignmentId))->get();
            foreach ($documents as $document) {
                $this->compareDocument($document, only: [$reference->document_id]);
                $count++;
            }
        }

        return $count;
    }

    public function review(SimilarityMatch $match, MatchReview $status, ?string $note, User $reviewer): SimilarityMatch
    {
        return DB::transaction(function () use ($match, $status, $note, $reviewer) {
            $assignment = $match->assignment()->firstOrFail();
            $this->lock($assignment);
            $from = $match->review_status;

            $match->update([
                'review_status' => $status,
                'review_note' => $note,
                'reviewed_by' => $status === MatchReview::Pending ? null : $reviewer->id,
                'reviewed_at' => $status === MatchReview::Pending ? null : now(),
            ]);

            $this->recompute(array_values(array_filter([$match->submission_a_id, $match->submission_b_id])), $assignment);

            $this->audit->log('similarity.reviewed', $match, [
                'from' => $from->value,
                'to' => $status->value,
                'score' => (float) $match->score,
                'submission_ids' => array_values(array_filter([$match->submission_a_id, $match->submission_b_id])),
                'note' => $note,
            ], $reviewer);

            return $match;
        });
    }

    /**
     * Recompute similarity_score and flagged for these submissions (all of one assignment) from their matches.
     *
     * @param  list<int>  $submissionIds
     * @return list<int> ids that changed from not flagged to flagged
     */
    public function recompute(array $submissionIds, Assignment $assignment): array
    {
        if ($submissionIds === []) {
            return [];
        }

        $sides = DB::table('similarity_matches')
            ->select('submission_a_id as submission_id', 'score', 'review_status')
            ->whereIn('submission_a_id', $submissionIds)
            ->unionAll(DB::table('similarity_matches')
                ->select('submission_b_id as submission_id', 'score', 'review_status')
                ->whereIn('submission_b_id', $submissionIds));

        $stats = DB::query()->fromSub($sides, 'sides')
            ->groupBy('submission_id')
            ->select('submission_id')
            ->selectRaw('MAX(score) AS max_score')
            ->selectRaw("MAX(score) FILTER (WHERE review_status <> 'dismissed') AS open_score")
            ->get()
            ->keyBy('submission_id');

        $newlyFlagged = [];
        $submissions = Submission::query()->whereIn('id', $submissionIds)->get(['id', 'flagged', 'flag_notified_at', 'similarity_score', 'similarity_status']);

        foreach ($submissions as $submission) {
            $row = $stats->get($submission->id);
            $score = $row ? (float) $row->max_score : ($submission->similarity_status === SimilarityStatus::Done ? 0.0 : null);
            $flagged = $row !== null && $row->open_score !== null && (float) $row->open_score >= $assignment->similarity_threshold;

            if (! $submission->flagged && $flagged) {
                $newlyFlagged[] = $submission->id;
            }

            $submission->forceFill(['similarity_score' => $score, 'flagged' => $flagged]);
            if (! $flagged) {
                $submission->flag_notified_at = null;   // the next time it is flagged is news again
            }
            if ($submission->isDirty()) {
                $submission->save();
            }
        }

        return $newlyFlagged;
    }

    /**
     * Matches that point at an older version of this student's submission are derived data of a file that
     * is no longer graded, so they are removed. Returns the other submissions involved (their flags change).
     *
     * @return list<int>
     */
    private function removeSupersededMatches(Submission $submission, int $currentDocumentId): array
    {
        $oldDocuments = DB::table('submission_versions')
            ->where('submission_id', $submission->id)
            ->whereNotNull('document_id')
            ->where('document_id', '<>', $currentDocumentId)
            ->pluck('document_id');

        if ($oldDocuments->isEmpty()) {
            return [];
        }

        $stale = SimilarityMatch::query()
            ->where(fn ($q) => $q->whereIn('document_a_id', $oldDocuments)->orWhereIn('document_b_id', $oldDocuments));

        $touched = (clone $stale)->get(['submission_a_id', 'submission_b_id'])
            ->flatMap(fn (SimilarityMatch $m) => [$m->submission_a_id, $m->submission_b_id])
            ->filter()
            ->all();
        $stale->delete();

        return array_values($touched);
    }

    /** @return list<int> documents of other students' latest versions with the same file hash */
    private function duplicateDocumentIds(Submission $submission, string $sha256): array
    {
        return $this->latestDocumentsQuery($submission->assignment_id)
            ->where('submissions.id', '<>', $submission->id)
            ->where('v.sha256', $sha256)
            ->pluck('v.document_id')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    /** @param  list<int>  $excluded */
    private function score(Document $a, Document $b, array $excluded, bool $isDuplicate): MatchResult
    {
        $result = new MatchResult(0.0, 0.0, 0.0, 0, []);
        if ($a->status === DocumentStatus::Ready && $b->status === DocumentStatus::Ready) {
            $fa = $this->analysis($a);
            $fb = $this->analysis($b);
            $result = $this->engine->compare($fa->fingerprints, $fb->fingerprints, $fa->tokens, $fb->tokens, $this->engine->k(), $excluded);
        }

        // Byte-identical files are a 100 % match even when no text could be extracted (e.g. a scanned PDF).
        return $isDuplicate ? new MatchResult(100.0, 100.0, 100.0, $result->sharedCount, $result->passages) : $result;
    }

    private function analysis(Document $document): DocumentFingerprint
    {
        [$kind, $language] = $this->profile($document);

        return $this->analyses[$document->id] ??= $this->engine->analyse((string) $document->text, $kind, $language);
    }

    private function storeMatch(?SimilarityMatch $match, Assignment $assignment, Document $a, Document $b, MatchResult $result): void
    {
        if ($match === null) {
            SimilarityMatch::create([
                'assignment_id' => $assignment->id,
                'document_a_id' => $a->id,
                'document_b_id' => $b->id,
                'submission_a_id' => $a->submissionVersion?->submission_id,
                'submission_b_id' => $b->submissionVersion?->submission_id,
                'review_status' => MatchReview::Pending,
                ...$result->toArray(),
            ]);

            return;
        }

        $moved = abs((float) $match->score - $result->score) > self::KEEP_REVIEW_WITHIN;
        $match->fill($result->toArray());
        if ($moved && $match->review_status !== MatchReview::Pending) {
            $match->fill(['review_status' => MatchReview::Pending, 'reviewed_by' => null, 'reviewed_at' => null]);
        }
        $match->save();
    }

    /**
     * A pair that no longer matches: an unreviewed match is just removed; a reviewed one keeps the teacher's
     * decision on record with the new (zero) numbers.
     */
    private function retire(SimilarityMatch $match): void
    {
        if ($match->review_status === MatchReview::Pending) {
            $match->delete();

            return;
        }

        $match->update(['score' => 0, 'a_coverage' => 0, 'b_coverage' => 0, 'shared_fingerprints' => 0, 'passages' => []]);
    }

    /** @return list<int> every k-gram hash of the assignment's starter text and starter documents */
    private function starterHashes(Assignment $assignment): array
    {
        $kind = $assignment->kind->value;
        $texts = Document::query()
            ->where('assignment_id', $assignment->id)
            ->fromSource(DocumentSource::Starter)
            ->ready()
            ->pluck('text')
            ->prepend($assignment->starter_text);

        return array_values(array_unique($texts->flatMap(fn (?string $text) => $this->engine->starterHashes($text, $kind))->all()));
    }

    /** Serialise comparisons inside one assignment (two workers never race on the same pair or flag). */
    private function lock(Assignment $assignment): void
    {
        DB::select('SELECT pg_advisory_xact_lock(?, ?)', [self::LOCK_NAMESPACE, $assignment->id]);
    }

    /**
     * Tell the teacher about submissions that are flagged and not yet notified for this flagged state.
     * flag_notified_at is claimed with a conditional UPDATE, so a re-upload that is flagged again (or two
     * workers finishing together) never sends a second notification. recompute() clears it on unflag.
     *
     * @param  list<int>  $submissionIds
     */
    private function notifyFlagged(array $submissionIds, Assignment $assignment): void
    {
        if ($submissionIds === []) {
            return;
        }

        $teacher = $assignment->loadMissing('course.teacher')->course->teacher;
        $submissions = Submission::query()->whereIn('id', $submissionIds)->flagged()->whereNull('flag_notified_at')->get();

        foreach ($submissions as $submission) {
            $claimed = Submission::query()->whereKey($submission->id)->flagged()->whereNull('flag_notified_at')
                ->update(['flag_notified_at' => now()]);

            if ($claimed === 1 && $teacher) {
                $teacher->notify(new HighSimilarityDetected($submission, $this->topOpenMatchId($submission)));
            }
        }
    }

    /** The highest-scoring match that is not dismissed: where the teacher's compare view should open. */
    private function topOpenMatchId(Submission $submission): ?int
    {
        return SimilarityMatch::query()
            ->where(fn ($q) => $q->where('submission_a_id', $submission->id)->orWhere('submission_b_id', $submission->id))
            ->where('review_status', '!=', MatchReview::Dismissed->value)
            ->orderByDesc('score')
            ->orderBy('id')
            ->value('id');
    }
}
