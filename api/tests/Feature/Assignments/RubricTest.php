<?php

namespace Tests\Feature\Assignments;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class RubricTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom();
    }

    public function test_replaces_the_whole_rubric_and_sets_max_points_to_the_sum(): void
    {
        $assignment = $this->assignment(['max_points' => 100]);
        $assignment->rubric()->create(['title' => 'Old', 'max_points' => 100, 'position' => 0]);
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/assignments/{$assignment->id}/rubric", ['criteria' => [
            ['title' => 'Design', 'description' => 'Structure', 'max_points' => 12.5],
            ['title' => 'Testing', 'max_points' => 7.5],
        ]])
            ->assertOk()
            ->assertJsonPath('data.max_points', 20)
            ->assertJsonPath('data.criteria.0.title', 'Design')
            ->assertJsonPath('data.criteria.0.position', 0)
            ->assertJsonPath('data.criteria.1.position', 1);

        $this->assertSame(['Design', 'Testing'], $assignment->rubric()->pluck('title')->all());
        $this->assertEquals(20, $assignment->fresh()->max_points);
    }

    public function test_rubric_validation(): void
    {
        $assignment = $this->assignment();
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/assignments/{$assignment->id}/rubric", ['criteria' => [['title' => '', 'max_points' => 0]]])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['criteria.0.title', 'criteria.0.max_points']);

        $this->putJson("/api/v1/assignments/{$assignment->id}/rubric", [])->assertJsonValidationErrors(['criteria']);
    }

    public function test_rubric_is_locked_once_any_grade_exists(): void
    {
        $assignment = $this->assignment();
        $this->submissionFor($assignment, $this->student(), ['graded_at' => now(), 'raw_score' => 50, 'final_score' => 50]);
        $this->signIn($this->teacher);

        $this->assertApiError(
            $this->putJson("/api/v1/assignments/{$assignment->id}/rubric", ['criteria' => [['title' => 'New', 'max_points' => 10]]]),
            409, 'rubric-locked',
        );
        $this->assertApiError($this->putJson("/api/v1/assignments/{$assignment->id}", ['max_points' => 50]), 409, 'rubric-locked');
    }

    public function test_max_points_come_from_the_rubric_when_one_exists(): void
    {
        $assignment = $this->assignment(['max_points' => 10]);
        $assignment->rubric()->create(['title' => 'Only', 'max_points' => 10, 'position' => 0]);
        $this->signIn($this->teacher);

        $this->assertApiError($this->putJson("/api/v1/assignments/{$assignment->id}", ['max_points' => 50]), 409, 'rubric-defines-points');
        $this->putJson("/api/v1/assignments/{$assignment->id}", ['max_points' => 10])->assertOk();
    }

    public function test_only_the_owner_can_edit_the_rubric(): void
    {
        $assignment = $this->assignment();
        $body = ['criteria' => [['title' => 'X', 'max_points' => 1]]];

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->putJson("/api/v1/assignments/{$assignment->id}/rubric", $body), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->assertApiError($this->putJson("/api/v1/assignments/{$assignment->id}/rubric", $body), 403, 'forbidden');
    }
}
