<?php

namespace App\Console\Commands;

use App\Enums\AssignmentStatus;
use App\Models\Assignment;
use App\Services\AuditLogger;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/** Every 15 minutes: close published assignments whose late window (or due date) has passed. */
#[Signature('assignguard:close-due-assignments')]
#[Description('Close published assignments whose submission window has ended')]
class CloseDueAssignments extends Command
{
    public function handle(AuditLogger $audit): int
    {
        $due = Assignment::query()
            ->where('status', AssignmentStatus::Published->value)
            ->whereRaw('COALESCE(late_until, due_at) < ?', [now()])
            ->get();

        $closed = 0;
        foreach ($due as $assignment) {
            // Conditional update: a teacher closing it at the same moment is not overwritten or double-logged.
            $updated = Assignment::query()->whereKey($assignment->id)
                ->where('status', AssignmentStatus::Published->value)
                ->update(['status' => AssignmentStatus::Closed->value, 'updated_at' => now()]);

            if ($updated === 1) {
                $audit->log('assignment.closed', $assignment, [
                    'by' => 'system',
                    'closes_at' => $assignment->closesAt()->toIso8601ZuluString(),
                ]);
                $closed++;
            }
        }

        $this->info("Closed {$closed} assignment(s).");

        return self::SUCCESS;
    }
}
