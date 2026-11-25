<?php

namespace Tests\Feature\Assignments;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class AssignmentStatsTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    public function test_stats_summarise_progress_grades_and_similarity(): void
    {
        $this->buildClassroom(4);
        $assignment = $this->assignment(['max_points' => 50]);
        $this->submissionFor($assignment, $this->student(0), ['graded_at' => now(), 'final_score' => 45, 'similarity_score' => 12.5]);
        $this->submissionFor($assignment, $this->student(1), ['graded_at' => now(), 'final_score' => 25, 'is_late' => true, 'late_days' => 1, 'released_at' => now()]);
        $this->submissionFor($assignment, $this->student(2), ['flagged' => true, 'similarity_score' => 91]);

        $this->signIn($this->teacher);

        $data = $this->getJson("/api/v1/assignments/{$assignment->id}/stats")->assertOk()->json('data');

        $this->assertSame(4, $data['enrolled']);
        $this->assertSame(3, $data['submitted']);
        $this->assertSame(2, $data['on_time']);
        $this->assertSame(1, $data['late']);
        $this->assertSame(1, $data['missing']);
        $this->assertSame(2, $data['graded']);
        $this->assertSame(1, $data['released']);
        $this->assertSame(1, $data['flagged']);
        $this->assertEquals(35, $data['average_final']);
        $this->assertCount(10, $data['score_distribution']);
        $this->assertSame(1, $data['score_distribution'][9]['count']);   // 45/50 = 90%
        $this->assertSame(1, $data['score_distribution'][5]['count']);   // 25/50 = 50%
        $this->assertSame(1, $data['similarity_distribution'][1]['count']);
        $this->assertSame(1, $data['similarity_distribution'][9]['count']);
        $this->assertSame('90-100', $data['similarity_distribution'][9]['range']);
    }

    public function test_stats_are_staff_only(): void
    {
        $this->buildClassroom(1);
        $assignment = $this->assignment();

        $this->signIn($this->student());
        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}/stats"), 403, 'forbidden');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->getJson("/api/v1/assignments/{$assignment->id}/stats"), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->getJson("/api/v1/assignments/{$assignment->id}/stats")->assertOk();
    }
}
