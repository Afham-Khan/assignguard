<?php

namespace Tests\Feature\Jobs;

use App\Enums\AssignmentStatus;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use App\Models\User;
use App\Notifications\AssignmentPublished;
use App\Notifications\DeadlineReminder;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class ScheduledCommandsTest extends TestCase
{
    use RefreshDatabase;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->course = Course::factory()->for(User::factory()->teacher(), 'teacher')->create();
    }

    private function student(): User
    {
        $student = User::factory()->student()->create();
        $this->course->students()->attach($student, ['joined_at' => now()]);

        return $student;
    }

    public function test_deadline_reminders_go_once_to_students_without_a_submission(): void
    {
        $due = Assignment::factory()->for($this->course)->create(['due_at' => now()->addHours(10)]);
        Assignment::factory()->for($this->course)->create(['due_at' => now()->addDays(3)]);
        Assignment::factory()->for($this->course)->draft()->create(['due_at' => now()->addHours(5)]);
        Assignment::factory()->for($this->course)->create(['due_at' => now()->addHours(5), 'publish_at' => now()->addHour()]);

        $waiting = $this->student();
        $submitted = $this->student();
        $inactive = $this->student();
        $inactive->update(['is_active' => false]);
        Submission::factory()->for($due)->for($submitted, 'student')->create();
        $outsider = User::factory()->student()->create();

        $this->artisan('assignguard:send-deadline-reminders')
            ->expectsOutput('Sent 1 reminder(s) for 1 assignment(s) due within 24 hours.')
            ->assertSuccessful();

        Notification::assertSentTo($waiting, DeadlineReminder::class, fn (DeadlineReminder $n) => $n->assignment->is($due));
        Notification::assertNotSentTo([$submitted, $inactive, $outsider], DeadlineReminder::class);
        $this->assertDatabaseHas('reminders_sent', ['assignment_id' => $due->id, 'student_id' => $waiting->id, 'kind' => 'due-24h']);

        $this->artisan('assignguard:send-deadline-reminders')
            ->expectsOutput('Sent 0 reminder(s) for 1 assignment(s) due within 24 hours.');
        Notification::assertSentToTimes($waiting, DeadlineReminder::class, 1);
    }

    public function test_close_due_assignments_closes_only_past_windows_and_audits_as_system(): void
    {
        $past = Assignment::factory()->for($this->course)->pastDue()->create();
        $inLateWindow = Assignment::factory()->for($this->course)->create(['due_at' => now()->subDay(), 'late_until' => now()->addDay()]);
        $lateWindowOver = Assignment::factory()->for($this->course)->create(['due_at' => now()->subDays(3), 'late_until' => now()->subMinute()]);
        $draft = Assignment::factory()->for($this->course)->draft()->pastDue()->create();

        $this->artisan('assignguard:close-due-assignments')->expectsOutput('Closed 2 assignment(s).')->assertSuccessful();

        $this->assertSame(AssignmentStatus::Closed, $past->fresh()->status);
        $this->assertSame(AssignmentStatus::Closed, $lateWindowOver->fresh()->status);
        $this->assertSame(AssignmentStatus::Published, $inLateWindow->fresh()->status);
        $this->assertSame(AssignmentStatus::Draft, $draft->fresh()->status);
        $this->assertDatabaseHas('audit_logs', ['action' => 'assignment.closed', 'subject_id' => $past->id, 'actor_id' => null]);

        $this->artisan('assignguard:close-due-assignments')->expectsOutput('Closed 0 assignment(s).');
    }

    public function test_publish_scheduled_announces_once_when_publish_time_passes(): void
    {
        $student = $this->student();
        $ready = Assignment::factory()->for($this->course)->create(['publish_at' => now()->subMinute(), 'due_at' => now()->addWeek()]);
        $later = Assignment::factory()->for($this->course)->create(['publish_at' => now()->addDay(), 'due_at' => now()->addWeeks(2)]);
        Assignment::factory()->for($this->course)->draft()->create(['publish_at' => now()->subMinute()]);

        $this->artisan('assignguard:publish-scheduled')->expectsOutput('Announced 1 scheduled assignment(s).')->assertSuccessful();

        Notification::assertSentTo($student, AssignmentPublished::class, fn ($n) => $n->assignment->is($ready));
        $this->assertNotNull($ready->fresh()->announced_at);
        $this->assertNull($later->fresh()->announced_at);

        $this->artisan('assignguard:publish-scheduled')->expectsOutput('Announced 0 scheduled assignment(s).');
        Notification::assertSentToTimes($student, AssignmentPublished::class, 1);
    }

    public function test_schedule_registers_every_command(): void
    {
        $events = collect(app(Schedule::class)->events())->mapWithKeys(fn ($event) => [$event->command => $event->expression]);
        $find = fn (string $needle) => $events->first(fn ($expression, $command) => str_contains($command, $needle));

        $this->assertSame('*/5 * * * *', $find('assignguard:publish-scheduled'));
        $this->assertSame('*/15 * * * *', $find('assignguard:close-due-assignments'));
        $this->assertSame('0 * * * *', $find('assignguard:send-deadline-reminders'));
        $this->assertSame('0 0 * * *', $find('queue:prune-failed'));
    }
}
