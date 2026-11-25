<?php

namespace App\Notifications;

use App\Models\Assignment;
use App\Notifications\Concerns\BrandedMail;
use App\Support\Display;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AssignmentPublished extends Notification implements ShouldQueue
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
        $due = Display::dateTimeLong($assignment->due_at);

        return $this->mailMessage()
            ->subject("New assignment in {$assignment->course->code}: {$assignment->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$assignment->course->code} {$assignment->course->title} has a new assignment: **{$assignment->title}**.")
            ->lineIf($due !== null, "Due: {$due}.")
            ->action('Open assignment', Display::frontendUrl($this->path()))
            ->line('You can read the brief, download any handouts and submit from the assignment page.');
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $assignment = $this->assignment->loadMissing('course');

        return [
            'type' => 'assignment-published',
            'title' => "New assignment: {$assignment->title}",
            'body' => $assignment->course->code.($assignment->due_at ? ' · Due '.Display::dateTime($assignment->due_at) : ''),
            'assignment_id' => $assignment->id,
            'course_id' => $assignment->course_id,
            'course_code' => $assignment->course->code,
            'due_at' => $assignment->due_at?->toIso8601ZuluString(),
            'url' => $this->path(),
        ];
    }

    private function path(): string
    {
        return "/assignments/{$this->assignment->id}";
    }
}
