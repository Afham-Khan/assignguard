<?php

namespace App\Notifications;

use App\Models\Assignment;
use App\Notifications\Concerns\BrandedMail;
use App\Support\Display;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** "Due within 24 hours and you have not submitted." Sent at most once per student per assignment. */
class DeadlineReminder extends Notification implements ShouldQueue
{
    use BrandedMail, Queueable;

    public function __construct(public readonly Assignment $assignment)
    {
        $this->afterCommit();
    }

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $assignment = $this->assignment->loadMissing('course');

        return $this->mailMessage()
            ->subject("Due soon: {$assignment->title} ({$assignment->course->code})")
            ->greeting("Hello {$notifiable->name},")
            ->line("**{$assignment->title}** ({$assignment->course->code}) is due ".Display::dateTimeLong($assignment->due_at).' and we have not received your submission yet.')
            ->action('Submit now', Display::frontendUrl("/assignments/{$assignment->id}"))
            ->line('Every upload gets a receipt code, so you can always prove what you submitted and when.');
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $assignment = $this->assignment->loadMissing('course');

        return [
            'type' => 'deadline-reminder',
            'title' => "Due soon: {$assignment->title}",
            'body' => "{$assignment->course->code} · Due ".Display::dateTime($assignment->due_at),
            'assignment_id' => $assignment->id,
            'course_id' => $assignment->course_id,
            'course_code' => $assignment->course->code,
            'due_at' => $assignment->due_at->toIso8601ZuluString(),
            'url' => "/assignments/{$assignment->id}",
        ];
    }
}
