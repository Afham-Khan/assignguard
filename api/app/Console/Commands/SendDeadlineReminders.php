<?php

namespace App\Console\Commands;

use App\Models\Assignment;
use App\Models\User;
use App\Notifications\DeadlineReminder;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Hourly: remind enrolled students who have not submitted an assignment due within 24 hours.
 * Idempotent: the unique row in reminders_sent is claimed before the notification is sent.
 */
#[Signature('assignguard:send-deadline-reminders')]
#[Description('Remind students who have not submitted an assignment due in the next 24 hours')]
class SendDeadlineReminders extends Command
{
    public const KIND = 'due-24h';

    public function handle(): int
    {
        $assignments = Assignment::query()
            ->published()
            ->dueBetween(now(), now()->addDay())
            ->whereHas('course', fn ($q) => $q->active())
            ->with('course:id,code,title')
            ->get();

        $sent = 0;
        foreach ($assignments as $assignment) {
            $students = User::query()->active()
                ->whereIn('id', DB::table('course_student')->where('course_id', $assignment->course_id)->select('student_id'))
                ->whereNotIn('id', DB::table('submissions')->where('assignment_id', $assignment->id)->where('attempts', '>', 0)->select('student_id'))
                ->whereNotIn('id', DB::table('reminders_sent')->where('assignment_id', $assignment->id)->where('kind', self::KIND)->select('student_id'))
                ->get();

            foreach ($students as $student) {
                $claimed = DB::table('reminders_sent')->insertOrIgnore([
                    'assignment_id' => $assignment->id,
                    'student_id' => $student->id,
                    'kind' => self::KIND,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                if ($claimed === 1) {
                    $student->notify(new DeadlineReminder($assignment));
                    $sent++;
                }
            }
        }

        $this->info("Sent {$sent} reminder(s) for {$assignments->count()} assignment(s) due within 24 hours.");

        return self::SUCCESS;
    }
}
