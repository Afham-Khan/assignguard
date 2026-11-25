<?php

namespace App\Notifications;

use App\Models\Submission;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class GradesReleased extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly Submission $submission, public readonly bool $updated = false)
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
        $assignment = $this->submission->loadMissing('assignment.course')->assignment;

        return (new MailMessage)
            ->subject(($this->updated ? 'Grade updated: ' : 'Grade released: ').$assignment->title)
            ->greeting("Hello {$notifiable->name},")
            ->line($this->updated
                ? "Your grade for {$assignment->course->code} {$assignment->title} was updated."
                : "Your grade for {$assignment->course->code} {$assignment->title} is now available.")
            ->action('View feedback', rtrim(config('app.frontend_url'), '/')."/assignments/{$assignment->id}");
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $assignment = $this->submission->loadMissing('assignment.course')->assignment;

        return [
            'type' => 'grades-released',
            'title' => ($this->updated ? 'Grade updated: ' : 'Grade released: ').$assignment->title,
            'body' => "{$assignment->course->code} · {$this->submission->final_score} / {$assignment->max_points}",
            'assignment_id' => $assignment->id,
            'course_code' => $assignment->course->code,
            'submission_id' => $this->submission->id,
            'final_score' => (float) $this->submission->final_score,
            'max_points' => (float) $assignment->max_points,
            'updated' => $this->updated,
            'url' => "/assignments/{$assignment->id}",
        ];
    }
}
