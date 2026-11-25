<?php

namespace App\Console\Commands;

use App\Models\Assignment;
use App\Services\AssignmentService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/**
 * Every 5 minutes: announce published assignments whose publish_at has passed. AssignmentService::announce()
 * claims announced_at atomically, so overlapping runs never notify twice.
 */
#[Signature('assignguard:publish-scheduled')]
#[Description('Announce scheduled assignments whose publish time has arrived')]
class PublishScheduledAssignments extends Command
{
    public function handle(AssignmentService $assignments): int
    {
        $due = Assignment::query()
            ->awaitingAnnouncement()
            ->whereNotNull('publish_at')
            ->orderBy('publish_at')
            ->get();

        $announced = $due->filter(fn (Assignment $assignment) => $assignments->announce($assignment))->count();

        $this->info("Announced {$announced} scheduled assignment(s).");

        return self::SUCCESS;
    }
}
