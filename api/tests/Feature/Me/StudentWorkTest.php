<?php

namespace Tests\Feature\Me;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class StudentWorkTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    private User $ali;

    private Course $archived;

    private Assignment $graded;

    private Assignment $awaiting;

    private Assignment $missing;

    private Assignment $open;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom(0);
        $this->ali = $this->enrol(User::factory()->student()->create(['name' => 'Ali Raza']));

        $this->graded = $this->assignment(['title' => 'Essay 1', 'max_points' => 50, 'status' => 'closed', 'due_at' => now()->subWeeks(2)]);
        $this->awaiting = $this->assignment(['title' => 'Essay 2', 'max_points' => 100, 'due_at' => now()->subDays(3)]);
        $this->missing = $this->assignment(['title' => 'Lab 1', 'max_points' => 20, 'due_at' => now()->subWeek()]);
        $this->open = $this->assignment(['title' => 'Lab 2', 'max_points' => 20, 'due_at' => now()->addDays(3)]);
        $this->assignment(['title' => 'Draft', 'status' => 'draft', 'due_at' => now()->subDay()]);
        $this->assignment(['title' => 'Scheduled', 'publish_at' => now()->addDay(), 'due_at' => now()->addWeek()]);

        $this->submissionFor($this->graded, $this->ali, ['status' => 'returned', 'graded_at' => now(), 'released_at' => now(), 'final_score' => 40, 'is_late' => true, 'late_days' => 1]);
        $this->submissionFor($this->awaiting, $this->ali, ['status' => 'graded', 'graded_at' => now(), 'final_score' => 90]);

        $this->archived = Course::factory()->for($this->teacher, 'teacher')->archived()->create(['code' => 'CS-101', 'title' => 'Programming', 'term' => 'Spring 2026']);
        $this->enrol($this->ali, $this->archived);
        $old = Assignment::factory()->for($this->archived)->closed()->create(['title' => 'Old project', 'max_points' => 10]);
        $this->submissionFor($old, $this->ali, ['status' => 'returned', 'graded_at' => now(), 'released_at' => now(), 'final_score' => 8]);

        // Another course the student is not in.
        $other = Course::factory()->create();
        Assignment::factory()->for($other)->pastDue()->create(['title' => 'Not mine']);
    }

    public function test_my_submissions_lists_submitted_and_missing_across_courses(): void
    {
        $this->signIn($this->ali);

        $response = $this->getJson('/api/v1/me/submissions?sort=title&direction=asc')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('meta.total', 4)
            ->assertJsonStructure(['data' => [[
                'assignment' => ['id', 'title', 'due_at', 'closes_at', 'max_points', 'status'],
                'course' => ['id', 'code', 'title'],
                'submission_id', 'status', 'versions_count', 'last_submitted_at', 'is_late', 'late_days',
                'released', 'final_score', 'current_version',
            ]], 'meta' => ['current_page', 'per_page', 'total', 'last_page']]);

        $rows = collect($response->json('data'))->keyBy('assignment.title');
        $this->assertSame(['Essay 1', 'Essay 2', 'Lab 1', 'Old project'], $rows->keys()->all());

        $this->assertSame('returned', $rows['Essay 1']['status']);
        $this->assertTrue($rows['Essay 1']['released']);
        $this->assertEquals(40, $rows['Essay 1']['final_score']);
        $this->assertSame(1, $rows['Essay 1']['versions_count']);
        $this->assertTrue($rows['Essay 1']['is_late']);
        $this->assertMatchesRegularExpression('/^AG-/', $rows['Essay 1']['current_version']['receipt_code']);

        $this->assertSame('graded', $rows['Essay 2']['status']);
        $this->assertFalse($rows['Essay 2']['released']);
        $this->assertNull($rows['Essay 2']['final_score'], 'unreleased grades stay hidden');

        $this->assertSame('missing', $rows['Lab 1']['status']);
        $this->assertNull($rows['Lab 1']['current_version']);
        $this->assertSame(0, $rows['Lab 1']['versions_count']);

        $this->assertSame('CS-101', $rows['Old project']['course']['code']);
    }

    public function test_my_submissions_filters_and_sorts(): void
    {
        $this->signIn($this->ali);

        $this->getJson('/api/v1/me/submissions?status[]=missing')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.assignment.title', 'Lab 1');
        $this->getJson('/api/v1/me/submissions?status=returned')->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson('/api/v1/me/submissions?status[]=graded&status[]=missing')->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson("/api/v1/me/submissions?course_id={$this->archived->id}")->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.assignment.title', 'Old project');
        $this->getJson('/api/v1/me/submissions?search=cs-101')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/me/submissions?search=essay&sort=due_at&direction=desc')->assertOk()
            ->assertJsonPath('data.0.assignment.title', 'Essay 2');
        $this->getJson('/api/v1/me/submissions?sort=last_submitted_at&per_page=10')->assertOk()
            ->assertJsonPath('meta.per_page', 10)
            ->assertJsonPath('data.3.assignment.title', 'Lab 1');   // never submitted: nulls last
    }

    public function test_my_submissions_validation(): void
    {
        $this->signIn($this->ali);

        $this->assertApiError($this->getJson('/api/v1/me/submissions?status[]=lost'), 422, 'validation')
            ->assertJsonValidationErrors('status');
        $this->assertApiError($this->getJson('/api/v1/me/submissions?sort=password'), 422, 'validation')
            ->assertJsonValidationErrors('sort');
        $this->assertApiError($this->getJson('/api/v1/me/submissions?course_id=abc'), 422, 'validation')
            ->assertJsonValidationErrors('course_id');
    }

    public function test_my_grades_per_course_with_totals(): void
    {
        $this->signIn($this->ali);

        $response = $this->getJson('/api/v1/me/grades')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.course.code', 'SE-312')
            ->assertJsonPath('data.0.course.is_archived', false)
            ->assertJsonPath('data.1.course', ['id' => $this->archived->id, 'code' => 'CS-101', 'title' => 'Programming', 'term' => 'Spring 2026', 'is_archived' => true])
            ->assertJsonPath('data.1.total', ['earned' => 8, 'possible' => 10, 'percent' => 80]);

        $rows = collect($response->json('data.0.assignments'))->keyBy('title');
        $this->assertSame(['Essay 1', 'Lab 1', 'Essay 2', 'Lab 2'], $rows->keys()->all());   // by due date
        $this->assertSame('graded', $rows['Essay 1']['status']);
        $this->assertEquals(40, $rows['Essay 1']['final_score']);
        $this->assertNotNull($rows['Essay 1']['released_at']);
        $this->assertSame('awaiting', $rows['Essay 2']['status']);
        $this->assertNull($rows['Essay 2']['final_score']);
        $this->assertSame('missing', $rows['Lab 1']['status']);
        $this->assertSame('upcoming', $rows['Lab 2']['status']);

        // earned 40 of (50 released + 20 missing); awaiting and upcoming do not count.
        $response->assertJsonPath('data.0.total', ['earned' => 40, 'possible' => 70, 'percent' => 57.1]);
    }

    public function test_student_endpoints_are_for_students_only(): void
    {
        $this->assertApiError($this->getJson('/api/v1/me/submissions'), 401, 'not-signed-in');

        foreach ([$this->teacher, User::factory()->admin()->create()] as $user) {
            $this->signIn($user);
            $this->assertApiError($this->getJson('/api/v1/me/submissions'), 403, 'forbidden');
            $this->assertApiError($this->getJson('/api/v1/me/grades'), 403, 'forbidden');
        }
    }

    public function test_only_own_work_is_listed(): void
    {
        $bina = $this->enrol(User::factory()->student()->create());
        $this->signIn($bina);

        $this->getJson('/api/v1/me/submissions')->assertOk()
            ->assertJsonPath('meta.total', 3)   // Essay 1, Essay 2, Lab 1 all missing for her
            ->assertJsonPath('data.0.submission_id', null);
        $this->getJson('/api/v1/me/grades')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_query_count_does_not_grow_with_rows(): void
    {
        $this->signIn($this->ali);
        DB::enableQueryLog();
        $this->getJson('/api/v1/me/submissions')->assertOk();
        $this->getJson('/api/v1/me/grades')->assertOk();
        $before = count(DB::getQueryLog());

        foreach (range(1, 4) as $i) {
            $this->submissionFor($this->assignment(['due_at' => now()->subDays($i)]), $this->ali);
        }
        DB::flushQueryLog();
        $this->getJson('/api/v1/me/submissions')->assertOk()->assertJsonPath('meta.total', 8);
        $this->getJson('/api/v1/me/grades')->assertOk();

        $this->assertSame($before, count(DB::getQueryLog()));
    }
}
