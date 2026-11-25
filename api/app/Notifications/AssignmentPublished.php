<?php

namespace App\Notifications;

use App\Models\Assignment;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AssignmentPublished extends Notification implements ShouldQueue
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
        $due = $assignment->due_at?->timezone(config('app.timezone'))->format('D j M Y, H:i');

        return (new MailMessage)
            ->subject("New assignment in {$assignment->course->code}: {$assignment->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$assignment->course->code} {$assignment->course->title} has a new assignment: {$assignment->title}.")
            ->line("Due: {$due} (UTC).")
            ->action('Open assignment', $this->url());
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $assignment = $this->assignment->loadMissing('course');

        return [
            'type' => 'assignment-published',
            'title' => "New assignment: {$assignment->title}",
            'body' => "{$assignment->course->code} · due ".$assignment->due_at?->toIso8601ZuluString(),
            'assignment_id' => $assignment->id,
            'course_id' => $assignment->course_id,
            'course_code' => $assignment->course->code,
            'due_at' => $assignment->due_at?->toIso8601ZuluString(),
            'url' => "/assignments/{$assignment->id}",
        ];
    }

    private function url(): string
    {
        return rtrim(config('app.frontend_url'), '/')."/assignments/{$this->assignment->id}";
    }
}
