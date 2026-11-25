<?php

namespace Tests\Feature\Foundation;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
use Tests\TestCase;

class PoliciesTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $otherTeacher;

    private User $admin;

    private User $enrolled;

    private User $outsider;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        $this->owner = User::factory()->teacher()->create();
        $this->otherTeacher = User::factory()->teacher()->create();
        $this->admin = User::factory()->admin()->create();
        $this->enrolled = User::factory()->student()->create();
        $this->outsider = User::factory()->student()->create();

        $this->course = Course::factory()->for($this->owner, 'teacher')->create();
        $this->course->students()->attach($this->enrolled, ['joined_at' => now()]);
    }

    public function test_course_policy(): void
    {
        $this->assertTrue(Gate::forUser($this->owner)->allows('view', $this->course));
        $this->assertTrue(Gate::forUser($this->admin)->allows('view', $this->course));
        $this->assertTrue(Gate::forUser($this->enrolled)->allows('view', $this->course));
        $this->assertFalse(Gate::forUser($this->outsider)->allows('view', $this->course));
        $this->assertFalse(Gate::forUser($this->otherTeacher)->allows('view', $this->course));

        $this->assertTrue(Gate::forUser($this->owner)->allows('update', $this->course));
        $this->assertFalse(Gate::forUser($this->admin)->allows('update', $this->course));
        $this->assertFalse(Gate::forUser($this->otherTeacher)->allows('manage', $this->course));

        $this->assertTrue(Gate::forUser($this->otherTeacher)->allows('create', Course::class));
        $this->assertFalse(Gate::forUser($this->enrolled)->allows('create', Course::class));
        $this->assertTrue(Gate::forUser($this->enrolled)->allows('join', Course::class));
    }

    public function test_assignment_policy_hides_drafts_and_scheduled_from_students(): void
    {
        $published = Assignment::factory()->for($this->course)->create();
        $draft = Assignment::factory()->for($this->course)->draft()->create();
        $scheduled = Assignment::factory()->for($this->course)->scheduled()->create();

        $this->assertTrue(Gate::forUser($this->enrolled)->allows('view', $published));
        $this->assertTrue(Gate::forUser($this->enrolled)->allows('submit', $published));
        $this->assertFalse(Gate::forUser($this->enrolled)->allows('view', $draft));
        $this->assertFalse(Gate::forUser($this->enrolled)->allows('view', $scheduled));
        $this->assertFalse(Gate::forUser($this->outsider)->allows('view', $published));

        $this->assertTrue(Gate::forUser($this->owner)->allows('view', $draft));
        $this->assertTrue(Gate::forUser($this->owner)->allows('update', $draft));
        $this->assertTrue(Gate::forUser($this->owner)->allows('create', [Assignment::class, $this->course]));
        $this->assertFalse(Gate::forUser($this->otherTeacher)->allows('create', [Assignment::class, $this->course]));
        $this->assertTrue(Gate::forUser($this->admin)->allows('viewSubmissions', $published));
        $this->assertFalse(Gate::forUser($this->admin)->allows('update', $published));
        $this->assertFalse(Gate::forUser($this->owner)->allows('submit', $published));
    }

    public function test_submission_policy(): void
    {
        $assignment = Assignment::factory()->for($this->course)->create();
        $submission = Submission::factory()->for($assignment)->for($this->enrolled, 'student')->create();

        $this->assertTrue(Gate::forUser($this->enrolled)->allows('view', $submission));
        $this->assertFalse(Gate::forUser($this->outsider)->allows('view', $submission));
        $this->assertTrue(Gate::forUser($this->owner)->allows('grade', $submission));
        $this->assertFalse(Gate::forUser($this->otherTeacher)->allows('view', $submission));
        $this->assertTrue(Gate::forUser($this->admin)->allows('view', $submission));
        $this->assertFalse(Gate::forUser($this->admin)->allows('grade', $submission));
        $this->assertFalse(Gate::forUser($this->enrolled)->allows('grade', $submission));
    }
}
