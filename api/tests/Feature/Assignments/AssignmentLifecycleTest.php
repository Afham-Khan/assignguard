<?php

namespace Tests\Feature\Assignments;

use App\Enums\AssignmentStatus;
use App\Models\User;
use App\Notifications\AssignmentPublished;
use App\Services\AssignmentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class AssignmentLifecycleTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom();
        Notification::fake();
    }

    public function test_publish_notifies_enrolled_students_once(): void
    {
        $assignment = $this->assignment(['status' => 'draft']);
        $outsider = User::factory()->student()->create();
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/assignments/{$assignment->id}/publish")
            ->assertOk()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.is_scheduled', false)
            ->assertJsonPath('message', 'Assignment published. Students have been notified.');

        Notification::assertSentTo($this->course->students, AssignmentPublished::class);
        Notification::assertNotSentTo($outsider, AssignmentPublished::class);
        Notification::assertSentTimes(AssignmentPublished::class, 3);
        $this->assertNotNull($assignment->fresh()->announced_at);

        $this->assertFalse(app(AssignmentService::class)->announce($assignment->fresh()));
        Notification::assertSentTimes(AssignmentPublished::class, 3);
    }

    public function test_scheduled_publish_stays_hidden_until_publish_at_then_announces(): void
    {
        $assignment = $this->assignment([
            'status' => 'draft',
            'publish_at' => now()->addDay(),
            'due_at' => now()->addWeek(),
        ]);
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/assignments/{$assignment->id}/publish")
            ->assertOk()
            ->assertJsonPath('data.is_scheduled', true)
            ->assertJsonPath('message', 'Assignment scheduled. Students will see it at the publish time.');
        Notification::assertNothingSent();

        $this->signIn($this->student());
        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}"), 403, 'forbidden');

        Carbon::setTestNow(now()->addDays(2));
        $this->assertTrue(app(AssignmentService::class)->announce($assignment->fresh()));
        Notification::assertSentTimes(AssignmentPublished::class, 3);
        $this->getJson("/api/v1/assignments/{$assignment->id}")->assertOk();
        Carbon::setTestNow();
    }

    public function test_publish_rules(): void
    {
        $this->signIn($this->teacher);

        $published = $this->assignment();
        $this->assertApiError($this->postJson("/api/v1/assignments/{$published->id}/publish"), 409, 'conflict');

        $past = $this->assignment(['status' => 'draft', 'due_at' => now()->subDay()]);
        $this->assertApiError($this->postJson("/api/v1/assignments/{$past->id}/publish"), 422, 'due-in-past');

        $undated = $this->assignment(['status' => 'draft', 'due_at' => null]);
        $this->assertApiError($this->postJson("/api/v1/assignments/{$undated->id}/publish"), 422, 'due-date-required');

        $this->signIn($this->student());
        $draft = $this->assignment(['status' => 'draft']);
        $this->assertApiError($this->postJson("/api/v1/assignments/{$draft->id}/publish"), 403, 'forbidden');
    }

    public function test_close_and_reopen(): void
    {
        $assignment = $this->assignment();
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/assignments/{$assignment->id}/close")->assertOk()->assertJsonPath('data.status', 'closed');
        $this->assertApiError($this->postJson("/api/v1/assignments/{$assignment->id}/close"), 409, 'conflict');
        $this->postJson("/api/v1/assignments/{$assignment->id}/reopen")->assertOk()->assertJsonPath('data.status', 'published');

        $expired = $this->assignment(['status' => 'closed', 'due_at' => now()->subDay()]);
        $this->assertApiError($this->postJson("/api/v1/assignments/{$expired->id}/reopen"), 422, 'due-in-past');
    }

    public function test_duplicate_copies_rubric_and_files_as_an_undated_draft(): void
    {
        Storage::fake('local');
        $assignment = $this->assignment(['title' => 'Lab 1', 'max_attempts' => 4]);
        $assignment->rubric()->create(['title' => 'Logic', 'max_points' => 60, 'position' => 0]);
        $assignment->rubric()->create(['title' => 'Style', 'max_points' => 40, 'position' => 1]);
        $this->signIn($this->teacher);
        $this->postJson("/api/v1/assignments/{$assignment->id}/files", [
            'file' => UploadedFile::fake()->createWithContent('brief.txt', 'Read me first'),
        ])->assertCreated();

        $response = $this->postJson("/api/v1/assignments/{$assignment->id}/duplicate")
            ->assertCreated()
            ->assertJsonPath('data.title', 'Lab 1 (copy)')
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.due_at', null)
            ->assertJsonPath('data.closes_at', null)
            ->assertJsonPath('data.max_attempts', 4)
            ->assertJsonPath('data.rubric.1.title', 'Style')
            ->assertJsonPath('data.files.0.original_name', 'brief.txt');

        $copyId = $response->json('data.id');
        $this->assertNotSame($assignment->id, $copyId);
        Storage::disk('local')->assertExists("assignments/{$copyId}");
        $this->assertCount(1, Storage::disk('local')->files("assignments/{$copyId}"));
        $this->assertSame(AssignmentStatus::Published, $assignment->fresh()->status);
    }
}
