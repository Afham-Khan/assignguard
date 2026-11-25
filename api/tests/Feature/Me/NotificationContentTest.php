<?php

namespace Tests\Feature\Me;

use App\Models\Announcement;
use App\Models\Assignment;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use App\Notifications\AssignmentPublished;
use App\Notifications\CourseAnnouncementPosted;
use App\Notifications\DeadlineReminder;
use App\Notifications\GradesReleased;
use App\Notifications\HighSimilarityDetected;
use App\Notifications\SubmissionReceived;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

/** Notification text is for people (display timezone, no raw ISO); data keeps ISO values and SPA routes. */
class NotificationContentTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    private User $student;

    private Assignment $assignment;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.display_timezone' => 'Asia/Karachi', 'app.frontend_url' => 'https://assignguard.example']);
        $this->buildClassroom(0);
        $this->student = $this->enrol(User::factory()->student()->create(['name' => 'Ali Raza']));
        // 18:59 UTC = 11:59 PM in Karachi (UTC+5).
        $this->assignment = $this->assignment(['title' => 'Essay 1', 'due_at' => Carbon::parse('2026-11-28T18:59:00Z'), 'max_points' => 50]);
    }

    public function test_assignment_published_and_deadline_reminder_read_naturally(): void
    {
        $published = (new AssignmentPublished($this->assignment))->toArray($this->student);
        $this->assertSame('SE-312 · Due Sat 28 Nov, 11:59 PM', $published['body']);
        $this->assertSame('2026-11-28T18:59:00Z', $published['due_at']);
        $this->assertSame("/assignments/{$this->assignment->id}", $published['url']);

        $reminder = (new DeadlineReminder($this->assignment))->toArray($this->student);
        $this->assertSame('SE-312 · Due Sat 28 Nov, 11:59 PM', $reminder['body']);
        $this->assertSame('2026-11-28T18:59:00Z', $reminder['due_at']);

        $mail = (new AssignmentPublished($this->assignment))->toMail($this->student);
        $this->assertSame('New assignment in SE-312: Essay 1', $mail->subject);
        $this->assertSame('Hello Ali Raza,', $mail->greeting);
        $this->assertContains('Due: Sat 28 Nov 2026, 11:59 PM PKT.', $mail->introLines);
        $this->assertSame("https://assignguard.example/assignments/{$this->assignment->id}", $mail->actionUrl);
        $this->assertStringNotContainsString('T18:59', implode(' ', $mail->introLines));

        $reminderMail = (new DeadlineReminder($this->assignment))->toMail($this->student);
        $this->assertStringContainsString('Sat 28 Nov 2026, 11:59 PM PKT', $reminderMail->introLines[0]);
    }

    public function test_display_timezone_is_configurable(): void
    {
        config(['app.display_timezone' => 'UTC']);

        $this->assertSame('SE-312 · Due Sat 28 Nov, 6:59 PM', (new AssignmentPublished($this->assignment))->toArray($this->student)['body']);
    }

    public function test_announcement_links_to_the_course_announcements_page(): void
    {
        $announcement = Announcement::factory()->for($this->course)->create(['title' => 'Quiz moved', 'body' => 'Quiz is on Monday.']);

        $data = (new CourseAnnouncementPosted($announcement))->toArray($this->student);
        $this->assertSame("/courses/{$this->course->id}/announcements", $data['url']);

        $mail = (new CourseAnnouncementPosted($announcement))->toMail($this->student);
        $this->assertSame('[SE-312] Quiz moved', $mail->subject);
        $this->assertSame("https://assignguard.example/courses/{$this->course->id}/announcements", $mail->actionUrl);
    }

    public function test_grade_and_receipt_notifications_use_readable_values(): void
    {
        $submission = $this->submissionFor($this->assignment, $this->student, ['status' => 'returned', 'final_score' => 37.5, 'graded_at' => now(), 'released_at' => now()]);

        $grade = (new GradesReleased($submission))->toArray($this->student);
        $this->assertSame('SE-312 · 37.5 / 50', $grade['body']);
        $this->assertSame("/assignments/{$this->assignment->id}", $grade['url']);
        $this->assertContains('Score: **37.5 / 50**', (new GradesReleased($submission))->toMail($this->student)->introLines);

        $version = SubmissionVersion::query()->findOrFail($submission->current_version_id);
        $version->update(['submitted_at' => Carbon::parse('2026-11-27T10:15:00Z')]);
        $receipt = (new SubmissionReceived($version))->toArray($this->student);
        $this->assertSame("SE-312 · Receipt {$version->receipt_code} · Version 1", $receipt['body']);
        $this->assertSame('2026-11-27T10:15:00Z', $receipt['submitted_at']);
        $this->assertContains('Submitted: Fri 27 Nov 2026, 3:15 PM PKT', (new SubmissionReceived($version))->toMail($this->student)->introLines);
    }

    public function test_high_similarity_links_to_the_compare_view(): void
    {
        $submission = Submission::factory()->for($this->assignment)->for($this->student, 'student')->flagged(81.5)->create();

        $data = (new HighSimilarityDetected($submission, 42))->toArray($this->teacher);
        $this->assertSame('/similarity/42', $data['url']);
        $this->assertSame(42, $data['match_id']);
        $this->assertSame('SE-312 · Essay 1 · 81.5%', $data['body']);

        $fallback = (new HighSimilarityDetected($submission))->toArray($this->teacher);
        $this->assertSame("/assignments/{$this->assignment->id}/similarity", $fallback['url']);
    }

    public function test_mail_is_branded(): void
    {
        $html = (string) (new AssignmentPublished($this->assignment))->toMail($this->student)->render();

        $this->assertStringContainsString(config('app.name'), $html);
        $this->assertStringContainsString('Open assignment', $html);
    }
}
