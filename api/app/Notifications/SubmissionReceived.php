<?php

namespace App\Notifications;

use App\Models\SubmissionVersion;
use App\Notifications\Concerns\BrandedMail;
use App\Support\Display;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class SubmissionReceived extends Notification implements ShouldQueue
{
    use BrandedMail, Queueable;

    public function __construct(public readonly SubmissionVersion $version)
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
        $version = $this->version->loadMissing('submission.assignment.course');
        $assignment = $version->submission->assignment;

        return $this->mailMessage()
            ->subject("Submission received: {$assignment->title} ({$version->receipt_code})")
            ->greeting("Hello {$notifiable->name},")
            ->line("We received version {$version->version_no} of your submission for {$assignment->course->code} {$assignment->title}.")
            ->line("Receipt code: **{$version->receipt_code}**")
            ->line('Submitted: '.Display::dateTimeLong($version->submitted_at))
            ->line("SHA-256: `{$version->sha256}`")
            ->action('Verify receipt', Display::frontendUrl("/verify/{$version->receipt_code}"))
            ->line('Keep this receipt. It proves what you submitted and when.');
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $version = $this->version->loadMissing('submission.assignment.course');
        $assignment = $version->submission->assignment;

        return [
            'type' => 'submission-received',
            'title' => "Submission received: {$assignment->title}",
            'body' => "{$assignment->course->code} · Receipt {$version->receipt_code} · Version {$version->version_no}",
            'assignment_id' => $assignment->id,
            'course_code' => $assignment->course->code,
            'submission_id' => $version->submission_id,
            'version_id' => $version->id,
            'version_no' => $version->version_no,
            'receipt_code' => $version->receipt_code,
            'sha256' => $version->sha256,
            'submitted_at' => $version->submitted_at?->toIso8601ZuluString(),
            'url' => "/assignments/{$assignment->id}",
        ];
    }
}
