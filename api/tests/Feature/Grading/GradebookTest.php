<?php

namespace Tests\Feature\Grading;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class GradebookTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    private User $ali;

    private User $bina;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom(0);
        $this->ali = $this->enrol(User::factory()->student()->create(['name' => 'Ali Raza', 'student_no' => 'FA23-BSE-001']));
        $this->bina = $this->enrol(User::factory()->student()->create(['name' => '=HYPERLINK("http://evil")', 'student_no' => 'FA23-BSE-002']));

        $a1 = $this->assignment(['title' => 'A1', 'max_points' => 50, 'status' => 'closed', 'due_at' => now()->subWeek()]);
        $a2 = $this->assignment(['title' => 'A2', 'max_points' => 100, 'due_at' => now()->addWeek()]);
        $this->assignment(['title' => 'Draft', 'status' => 'draft']);

        $this->submissionFor($a1, $this->ali, ['status' => 'returned', 'graded_at' => now(), 'released_at' => now(), 'final_score' => 40]);
        $this->submissionFor($a2, $this->ali, ['status' => 'graded', 'graded_at' => now(), 'final_score' => 90, 'is_late' => true, 'late_days' => 1]);
        $this->submissionFor($a2, $this->bina);
    }

    public function test_gradebook_matrix_and_totals(): void
    {
        $this->signIn($this->teacher);

        $this->getJson("/api/v1/courses/{$this->course->id}/gradebook")
            ->assertOk()
            ->assertJsonPath('data.course.code', 'SE-312')
            ->assertJsonCount(2, 'data.assignments')
            ->assertJsonPath('data.assignments.0.title', 'A1')
            ->assertJsonPath('data.assignments.0.average', 40)
            ->assertJsonPath('data.students.1.name', 'Ali Raza')
            ->assertJsonPath('data.students.1.cells.0.final_score', 40)
            ->assertJsonPath('data.students.1.cells.0.status', 'returned')
            ->assertJsonPath('data.students.1.cells.1.is_late', true)
            ->assertJsonPath('data.students.1.total', ['earned' => 130, 'possible' => 150, 'percent' => 86.7])
            ->assertJsonPath('data.students.0.cells.0.status', 'missing')
            ->assertJsonPath('data.students.0.cells.1.status', 'submitted')
            ->assertJsonPath('data.students.0.total.percent', null);
    }

    public function test_scheduled_assignments_stay_out_of_the_gradebook(): void
    {
        $this->assignment(['title' => 'Scheduled', 'publish_at' => now()->addDay(), 'due_at' => now()->addWeeks(2)]);
        $this->assignment(['title' => 'Released earlier', 'publish_at' => now()->subDay(), 'due_at' => now()->addWeeks(3)]);
        $this->signIn($this->teacher);

        $titles = collect($this->getJson("/api/v1/courses/{$this->course->id}/gradebook")->assertOk()->json('data.assignments'))->pluck('title');
        $this->assertSame(['A1', 'A2', 'Released earlier'], $titles->all());

        $csv = $this->get("/api/v1/courses/{$this->course->id}/gradebook/export")->assertOk()->streamedContent();
        $this->assertStringNotContainsString('Scheduled', $csv);
    }

    public function test_csv_export_is_formula_safe(): void
    {
        $this->signIn($this->teacher);

        $response = $this->get("/api/v1/courses/{$this->course->id}/gradebook/export")->assertOk();
        $this->assertStringContainsString('text/csv', $response->headers->get('content-type'));
        $this->assertStringContainsString('SE-312-gradebook-', $response->headers->get('content-disposition'));

        $csv = $response->streamedContent();
        $this->assertStringContainsString('"Student No",Name,Email,"A1 (/50)","A2 (/100)",Earned,Possible,Percent', $csv);
        $this->assertStringContainsString('FA23-BSE-001,"Ali Raza"', $csv);
        $this->assertStringContainsString(',40,90,130,150,86.7', $csv);
        $this->assertStringContainsString("'=HYPERLINK", $csv);
        $this->assertStringNotContainsString(',=HYPERLINK', $csv);
        $this->assertStringNotContainsString('"=HYPERLINK', $csv);
    }

    public function test_gradebook_access(): void
    {
        $this->signIn($this->ali);
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/gradebook"), 403, 'forbidden');
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/gradebook/export"), 403, 'forbidden');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/gradebook"), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->getJson("/api/v1/courses/{$this->course->id}/gradebook")->assertOk();
    }
}
