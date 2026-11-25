<?php

namespace App\Notifications;

use App\Models\Assignment;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** "Due within 24 hours and you have not submitted." Sent at most once per student per assignment. */
class DeadlineReminder extends Notification implements ShouldQueue
{
    use Queueable;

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
        $due = $assignment->due_at->timezone(config('app.timezone'))->format('D j M Y, H:i');

        return (new MailMessage)
            ->subject("Due soon: {$assignment->title} ({$assignment->course->code})")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$assignment->title} is due {$due} (UTC) and we have not received your submission yet.")
            ->action('Submit now', rtrim(config('app.frontend_url'), '/')."/assignments/{$assignment->id}");
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $assignment = $this->assignment->loadMissing('course');

        return [
            'type' => 'deadline-reminder',
            'title' => "Due soon: {$assignment->title}",
            'body' => "{$assignment->course->code} · due ".$assignment->due_at->toIso8601ZuluString(),
            'assignment_id' => $assignment->id,
            'course_id' => $assignment->course_id,
            'course_code' => $assignment->course->code,
            'due_at' => $assignment->due_at->toIso8601ZuluString(),
            'url' => "/assignments/{$assignment->id}",
        ];
    }
}
