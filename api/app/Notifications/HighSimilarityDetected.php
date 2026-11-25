<?php

namespace App\Notifications;

use App\Models\Submission;
use App\Notifications\Concerns\BrandedMail;
use App\Support\Display;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Sent to the course teacher once per flagged state of a submission (submissions.flag_notified_at), when it
 * crosses the assignment's similarity threshold. Links to the compare view of its strongest open match.
 */
class HighSimilarityDetected extends Notification implements ShouldQueue
{
    use BrandedMail, Queueable;

    /** A plain property with a default (not promoted): jobs queued before it existed still unserialize. */
    public ?int $matchId = null;

    public function __construct(public readonly Submission $submission, ?int $matchId = null)
    {
        $this->matchId = $matchId;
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

        return $this->mailMessage()
            ->subject("Similarity flag in {$assignment->course->code}: {$assignment->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$submission->student->name}'s submission for {$assignment->title} scored {$this->score()}% similarity, above your {$assignment->similarity_threshold}% threshold.")
            ->line('A score is a flag, not a verdict. Open the compare view and review the highlighted passages.')
            ->action('Review similarity', Display::frontendUrl($this->path()));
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
            'match_id' => $this->matchId,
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
        return $this->matchId
            ? "/similarity/{$this->matchId}"
            : "/assignments/{$this->submission->assignment_id}/similarity";
    }
}
