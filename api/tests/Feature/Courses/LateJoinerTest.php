<?php

namespace Tests\Feature\Courses;

use App\Models\Assignment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

/** An assignment that closed before a student joined the course is "not_required" for them, never "missing". */
class LateJoinerTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    private User $early;

    private User $late;

    private Assignment $before;

    private Assignment $after;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom(0);
        $this->early = $this->enrol(User::factory()->student()->create(['name' => 'Ali Early']));
        $this->late = User::factory()->student()->create(['name' => 'Bina Late']);
        $this->course->students()->attach($this->late, ['joined_at' => now()->subDays(5)]);

        // Closed (late window included) before Bina joined.
        $this->before = $this->assignment(['title' => 'Before', 'due_at' => now()->subDays(12), 'late_until' => now()->subDays(10), 'max_points' => 10]);
        // Closed after she joined: she was expected to do it.
        $this->after = $this->assignment(['title' => 'After', 'due_at' => now()->subDays(2), 'max_points' => 10]);
    }

    public function test_roster_marks_late_joiner_not_required(): void
    {
        $this->signIn($this->teacher);
        $url = "/api/v1/assignments/{$this->before->id}/submissions";

        $this->getJson($url)->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.student.name', 'Ali Early')
            ->assertJsonPath('data.0.status', 'missing')
            ->assertJsonPath('data.1.student.name', 'Bina Late')
            ->assertJsonPath('data.1.status', 'not_required');

        $this->getJson("{$url}?status=missing")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.student.name', 'Ali Early');
        $this->getJson("{$url}?status=not_required")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.student.name', 'Bina Late');

        $this->getJson("/api/v1/assignments/{$this->after->id}/submissions?status=missing")->assertJsonPath('meta.total', 2);

        $stats = $this->getJson("/api/v1/assignments/{$this->before->id}/stats")->assertOk()->json('data');
        $this->assertSame(1, $stats['missing']);
        $this->assertSame(1, $stats['not_required']);
    }

    public function test_gradebook_cells(): void
    {
        $this->signIn($this->teacher);

        $this->getJson("/api/v1/courses/{$this->course->id}/gradebook")->assertOk()
            ->assertJsonPath('data.students.0.name', 'Ali Early')
            ->assertJsonPath('data.students.0.cells.0.status', 'missing')
            ->assertJsonPath('data.students.1.name', 'Bina Late')
            ->assertJsonPath('data.students.1.cells.0.status', 'not_required')
            ->assertJsonPath('data.students.1.cells.1.status', 'missing');
    }

    public function test_student_views_and_dashboard(): void
    {
        $this->signIn($this->late);

        $this->getJson('/api/v1/me/submissions?sort=title&direction=asc')->assertOk()
            ->assertJsonPath('data.0.assignment.title', 'After')
            ->assertJsonPath('data.0.status', 'missing')
            ->assertJsonPath('data.1.assignment.title', 'Before')
            ->assertJsonPath('data.1.status', 'not_required');
        $this->getJson('/api/v1/me/submissions?status[]=missing')->assertJsonPath('meta.total', 1);

        $this->getJson('/api/v1/me/grades')->assertOk()
            ->assertJsonPath('data.0.assignments.0.status', 'not_required')
            ->assertJsonPath('data.0.assignments.1.status', 'missing')
            ->assertJsonPath('data.0.total', ['earned' => 0, 'possible' => 10, 'percent' => 0]);

        $this->getJson('/api/v1/me/dashboard')->assertOk()->assertJsonPath('data.stats.missing', 1);

        $this->signIn($this->early);
        $this->getJson('/api/v1/me/dashboard')->assertOk()->assertJsonPath('data.stats.missing', 2);
    }
}
