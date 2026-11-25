<?php

namespace App\Jobs;

use App\Models\Assignment;
use App\Services\Similarity\SimilarityService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Attributes\DeleteWhenMissingModels;
use Illuminate\Queue\Attributes\Timeout;
use Illuminate\Queue\Attributes\Tries;
use Illuminate\Queue\Attributes\UniqueFor;

/** Re-run every comparison of an assignment, e.g. after the threshold or starter text changed. */
#[Tries(2)]
#[Timeout(600)]
#[UniqueFor(900)]
#[DeleteWhenMissingModels]
class RecheckAssignment implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public function __construct(public Assignment $assignment) {}

    public function uniqueId(): string
    {
        return (string) $this->assignment->id;
    }

    public function handle(SimilarityService $similarity): void
    {
        $similarity->recheckAssignment($this->assignment);
    }
}
