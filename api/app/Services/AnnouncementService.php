<?php

namespace App\Services;

use App\Models\Announcement;
use App\Models\Course;
use App\Models\User;
use App\Notifications\CourseAnnouncementPosted;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Notification;

class AnnouncementService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Pinned announcements first, then newest.
     */
    public function paginate(Course $course, int $perPage): LengthAwarePaginator
    {
        return $course->announcements()->with('author')->feed()->paginate($perPage);
    }

    /**
     * @param  array{title: string, body: string, pinned?: bool}  $data
     */
    public function create(Course $course, User $author, array $data): Announcement
    {
        $announcement = $course->announcements()->create([...$data, 'author_id' => $author->id]);
        $announcement->setRelation('course', $course)->setRelation('author', $author);

        $students = $course->students()->active()->get();
        Notification::send($students, new CourseAnnouncementPosted($announcement));

        $this->audit->log('announcement.created', $announcement, [
            'course_id' => $course->id,
            'notified' => $students->count(),
        ]);

        return $announcement;
    }

    /**
     * @param  array{title?: string, body?: string, pinned?: bool}  $data
     */
    public function update(Announcement $announcement, array $data): Announcement
    {
        $announcement->fill($data);
        $changed = array_keys($announcement->getDirty());

        if ($changed) {
            $announcement->save();
            $this->audit->log('announcement.updated', $announcement, ['fields' => $changed]);
        }

        return $announcement->load('author');
    }

    public function delete(Announcement $announcement): void
    {
        $announcement->delete();

        $this->audit->log('announcement.deleted', $announcement, [
            'course_id' => $announcement->course_id,
            'title' => $announcement->title,
        ]);
    }
}
