<?php

namespace App\Jobs;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Enums\SimilarityStatus;
use App\Models\Document;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Services\Similarity\DocumentIndexer;
use App\Services\Similarity\SimilarityService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Attributes\Backoff;
use Illuminate\Queue\Attributes\DeleteWhenMissingModels;
use Illuminate\Queue\Attributes\Timeout;
use Illuminate\Queue\Attributes\Tries;
use Illuminate\Queue\Attributes\UniqueFor;
use Throwable;

/**
 * Background pipeline for one uploaded version: extract text → fingerprints → compare with the class.
 * Idempotent: running it twice gives the same documents, fingerprints, matches and flags.
 */
#[Tries(3)]
#[Backoff(10, 60, 180)]
#[Timeout(120)]
#[UniqueFor(600)]
#[DeleteWhenMissingModels]
class ProcessSubmissionVersion implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public function __construct(public SubmissionVersion $version) {}

    public function uniqueId(): string
    {
        return (string) $this->version->id;
    }

    public function handle(DocumentIndexer $indexer, SimilarityService $similarity): void
    {
        $version = $this->version->loadMissing('submission.assignment');
        $submission = $version->submission;
        $assignment = $submission->assignment;
        $isCurrent = $submission->current_version_id === $version->id;

        if ($isCurrent) {
            $submission->update(['similarity_status' => SimilarityStatus::Processing]);
        }

        $document = $this->document($version, $submission);
        [$kind] = $similarity->profile($document);
        $indexer->index($document, $version->path, $version->original_name, $kind);

        if (! $isCurrent) {
            return;   // an older version: keep its text for viewing, but only the latest version is compared
        }

        if (! $assignment->similarity_enabled) {
            $submission->update(['similarity_status' => SimilarityStatus::Skipped]);

            return;
        }

        $similarity->compareDocument($document->fresh());
    }

    public function failed(?Throwable $exception): void
    {
        $version = $this->version->fresh();
        if ($version === null) {
            return;
        }

        Document::query()->whereKey($version->document_id)
            ->update(['status' => DocumentStatus::Failed, 'error' => 'Processing failed after several attempts.']);
        Submission::query()->whereKey($version->submission_id)->where('current_version_id', $version->id)
            ->update(['similarity_status' => SimilarityStatus::Failed]);
    }

    /** B's submit flow creates the pending document; create it here if it is missing so the job is self-contained. */
    private function document(SubmissionVersion $version, Submission $submission): Document
    {
        if ($version->document_id !== null && $document = Document::find($version->document_id)) {
            return $document;
        }

        $document = Document::create([
            'source' => DocumentSource::Submission,
            'course_id' => $submission->assignment->course_id,
            'assignment_id' => $submission->assignment_id,
            'status' => DocumentStatus::Pending,
        ]);
        $version->update(['document_id' => $document->id]);

        return $document;
    }
}
