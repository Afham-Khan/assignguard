<?php

namespace Tests\Feature\Courses;

use App\Models\Announcement;
use App\Models\Course;
use App\Models\User;
use App\Notifications\CourseAnnouncementPosted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class AnnouncementTest extends TestCase
{
    use RefreshDatabase;

    private User $teacher;

    private User $student;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        $this->teacher = User::factory()->teacher()->create();
        $this->student = User::factory()->student()->create();
        $this->course = Course::factory()->for($this->teacher, 'teacher')->create();
        $this->course->students()->attach($this->student, ['joined_at' => now()]);
    }

    public function test_teacher_posts_announcement_and_enrolled_students_are_notified(): void
    {
        Notification::fake();
        $inactive = User::factory()->student()->inactive()->create();
        $this->course->students()->attach($inactive, ['joined_at' => now()]);
        $outsider = User::factory()->student()->create();
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/courses/{$this->course->id}/announcements", [
            'title' => 'Quiz moved',
            'body' => 'Quiz 3 moves to Thursday.',
            'pinned' => true,
        ])
            ->assertCreated()
            ->assertJsonPath('data.title', 'Quiz moved')
            ->assertJsonPath('data.pinned', true)
            ->assertJsonPath('data.author.id', $this->teacher->id);

        Notification::assertSentTo($this->student, CourseAnnouncementPosted::class,
            fn (CourseAnnouncementPosted $n, array $channels) => $channels === ['database', 'mail']
                && $n->toArray($this->student)['type'] === 'course-announcement');
        Notification::assertNotSentTo($inactive, CourseAnnouncementPosted::class);
        Notification::assertNotSentTo($outsider, CourseAnnouncementPosted::class);
        $this->assertDatabaseHas('audit_logs', ['action' => 'announcement.created', 'actor_id' => $this->teacher->id]);
    }

    public function test_notification_is_stored_in_the_database_feed(): void
    {
        $this->signIn($this->teacher);
        $this->postJson("/api/v1/courses/{$this->course->id}/announcements", ['title' => 'Welcome', 'body' => 'Hello class.'])->assertCreated();

        $this->signIn($this->student);
        $this->getJson('/api/v1/me/notifications')
            ->assertOk()
            ->assertJsonPath('data.0.type', 'course-announcement')
            ->assertJsonPath('data.0.data.course_id', $this->course->id);
    }

    public function test_students_read_announcements_pinned_first(): void
    {
        $old = Announcement::factory()->for($this->course)->create(['author_id' => $this->teacher->id, 'pinned' => true, 'created_at' => now()->subWeek()]);
        $new = Announcement::factory()->for($this->course)->create(['author_id' => $this->teacher->id, 'pinned' => false]);
        $this->signIn($this->student);

        $this->getJson("/api/v1/courses/{$this->course->id}/announcements")
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.id', $old->id)
            ->assertJsonPath('data.1.id', $new->id);

        $this->signIn(User::factory()->student()->create());
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/announcements"), 403, 'forbidden');
    }

    public function test_validation_and_authorization_on_create(): void
    {
        $this->signIn($this->teacher);
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/announcements", ['title' => 'Hi']), 422, 'validation')
            ->assertJsonValidationErrors(['title', 'body']);

        foreach ([$this->student, User::factory()->teacher()->create(), User::factory()->admin()->create()] as $user) {
            $this->signIn($user);
            $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/announcements", ['title' => 'Hack', 'body' => 'x']), 403, 'forbidden');
        }
    }

    public function test_teacher_updates_and_deletes_announcement(): void
    {
        $announcement = Announcement::factory()->for($this->course)->create(['author_id' => $this->teacher->id]);
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/announcements/{$announcement->id}", ['pinned' => true, 'title' => 'Updated title'])
            ->assertOk()
            ->assertJsonPath('data.pinned', true)
            ->assertJsonPath('data.title', 'Updated title');

        $this->deleteJson("/api/v1/announcements/{$announcement->id}")->assertOk();

        $this->assertModelMissing($announcement);
        $this->assertDatabaseHas('audit_logs', ['action' => 'announcement.updated', 'subject_id' => $announcement->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'announcement.deleted', 'subject_id' => $announcement->id]);
    }

    public function test_others_cannot_update_or_delete(): void
    {
        $announcement = Announcement::factory()->for($this->course)->create(['author_id' => $this->teacher->id]);

        foreach ([$this->student, User::factory()->teacher()->create()] as $user) {
            $this->signIn($user);
            $this->assertApiError($this->putJson("/api/v1/announcements/{$announcement->id}", ['title' => 'Nope nope']), 403, 'forbidden');
            $this->assertApiError($this->deleteJson("/api/v1/announcements/{$announcement->id}"), 403, 'forbidden');
        }

        $this->assertModelExists($announcement);
    }
}
