<?php

namespace App\Notifications;

use App\Models\Submission;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Sent to the course teacher once, when a submission first crosses the assignment's similarity threshold. */
class HighSimilarityDetected extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly Submission $submission)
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
        $submission = $this->load();
        $assignment = $submission->assignment;

        return (new MailMessage)
            ->subject("Similarity flag in {$assignment->course->code}: {$assignment->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$submission->student->name}'s submission for {$assignment->title} scored {$this->score()}% similarity, above your {$assignment->similarity_threshold}% threshold.")
            ->line('A score is a flag, not a verdict. Open the compare view and review the highlighted passages.')
            ->action('Review similarity', rtrim(config('app.frontend_url'), '/').$this->path());
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $submission = $this->load();
        $assignment = $submission->assignment;

        return [
            'type' => 'high-similarity',
            'title' => "High similarity: {$submission->student->name}",
            'body' => "{$assignment->course->code} · {$assignment->title} · {$this->score()}%",
            'submission_id' => $submission->id,
            'assignment_id' => $assignment->id,
            'course_id' => $assignment->course_id,
            'course_code' => $assignment->course->code,
            'score' => $this->score(),
            'url' => $this->path(),
        ];
    }

    private function load(): Submission
    {
        return $this->submission->loadMissing(['student:id,name', 'assignment.course:id,code,title']);
    }

    private function score(): float
    {
        return (float) $this->submission->similarity_score;
    }

    private function path(): string
    {
        return "/assignments/{$this->submission->assignment_id}/similarity";
    }
}
