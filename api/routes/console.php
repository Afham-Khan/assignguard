<?php

use App\Console\Commands\CloseDueAssignments;
use App\Console\Commands\PublishScheduledAssignments;
use App\Console\Commands\SendDeadlineReminders;
use Illuminate\Support\Facades\Schedule;

// Run with `php artisan schedule:work` (dev) or one cron entry calling `schedule:run` every minute (prod).
Schedule::command(PublishScheduledAssignments::class)->everyFiveMinutes()->withoutOverlapping();
Schedule::command(CloseDueAssignments::class)->everyFifteenMinutes()->withoutOverlapping();
Schedule::command(SendDeadlineReminders::class)->hourly()->withoutOverlapping();
Schedule::command('queue:prune-failed', ['--hours' => 24 * 7])->daily();
