<?php

namespace App\Jobs;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Models\Document;
use App\Models\ReferenceDocument;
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

/** Index a teacher's reference document, then check the latest submissions against it. */
#[Tries(3)]
#[Backoff(10, 60, 180)]
#[Timeout(300)]
#[UniqueFor(900)]
#[DeleteWhenMissingModels]
class ProcessReferenceDocument implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public function __construct(public ReferenceDocument $reference) {}

    public function uniqueId(): string
    {
        return (string) $this->reference->id;
    }

    public function handle(DocumentIndexer $indexer, SimilarityService $similarity): void
    {
        $reference = $this->reference;
        $document = $reference->document_id ? Document::find($reference->document_id) : null;

        if ($document === null) {
            $document = Document::create([
                'source' => DocumentSource::Reference,
                'course_id' => $reference->course_id,
                'assignment_id' => $reference->assignment_id,
                'status' => DocumentStatus::Pending,
            ]);
            $reference->update(['document_id' => $document->id]);
        }

        [$kind] = $similarity->profile($document);
        $result = $indexer->index($document, $reference->path, $reference->original_name, $kind);

        if ($result->isReady()) {
            $similarity->compareReference($reference->fresh());
        }
    }

    public function failed(?Throwable $exception): void
    {
        if ($id = $this->reference->fresh()?->document_id) {
            Document::query()->whereKey($id)
                ->update(['status' => DocumentStatus::Failed, 'error' => 'Processing failed after several attempts.']);
        }
    }
}
