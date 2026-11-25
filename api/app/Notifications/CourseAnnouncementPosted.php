<?php

namespace App\Notifications;

use App\Models\Announcement;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;

class CourseAnnouncementPosted extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly Announcement $announcement)
    {
        $this->afterCommit();
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $announcement = $this->announcement->loadMissing('course', 'author');
        $course = $announcement->course;

        return (new MailMessage)
            ->subject("[{$course->code}] {$announcement->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$announcement->author->name} posted an announcement in {$course->code} {$course->title}:")
            ->line(Str::limit($announcement->body, 600))
            ->action('Open course', $this->url());
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $announcement = $this->announcement->loadMissing('course');

        return [
            'type' => 'course-announcement',
            'title' => $announcement->title,
            'body' => $announcement->course->code.' · '.Str::limit($announcement->body, 140),
            'course_id' => $announcement->course_id,
            'course_code' => $announcement->course->code,
            'announcement_id' => $announcement->id,
            'url' => "/courses/{$announcement->course_id}",
        ];
    }

    private function url(): string
    {
        return rtrim(config('app.frontend_url'), '/')."/courses/{$this->announcement->course_id}";
    }
}
