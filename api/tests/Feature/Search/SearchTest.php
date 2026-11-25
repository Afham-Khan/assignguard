<?php

namespace Tests\Feature\Search;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class SearchTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    private User $ali;

    private User $otherTeacher;

    private Course $otherCourse;

    private Assignment $essay;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom(0);
        $this->ali = $this->enrol(User::factory()->student()->create(['name' => 'Ali Raza', 'email' => 'ali@uni.test', 'student_no' => 'FA22-001']));

        $this->essay = $this->assignment(['title' => 'Web Essay']);
        $this->assignment(['title' => 'Web Draft', 'status' => 'draft']);
        $this->assignment(['title' => 'Web Scheduled', 'publish_at' => now()->addDay(), 'due_at' => now()->addWeek()]);

        $this->otherTeacher = User::factory()->teacher()->create(['name' => 'Dr. Web Other']);
        $this->otherCourse = Course::factory()->for($this->otherTeacher, 'teacher')->create(['code' => 'CS-WEB', 'title' => 'Other Web Course']);
        Assignment::factory()->for($this->otherCourse)->create(['title' => 'Web Secret']);
        $this->enrol(User::factory()->student()->create(['name' => 'Web Stranger', 'student_no' => 'FA22-999']), $this->otherCourse);
    }

    private function search(string $q): TestResponse
    {
        return $this->getJson('/api/v1/search?q='.urlencode($q));
    }

    private function titles(TestResponse $response, string $group): array
    {
        return array_column(collect($response->json('data.groups'))->firstWhere('key', $group)['items'] ?? [], 'title');
    }

    public function test_requires_sign_in(): void
    {
        $this->assertApiError($this->search('web'), 401, 'not-signed-in');
    }

    public function test_query_must_be_two_to_hundred_characters(): void
    {
        $this->signIn($this->ali);

        $this->assertApiError($this->getJson('/api/v1/search'), 422, 'validation')->assertJsonValidationErrors('q');
        $this->assertApiError($this->search('w'), 422, 'validation')->assertJsonValidationErrors('q');
        $this->assertApiError($this->search(' w '), 422, 'validation');
        $this->assertApiError($this->search(str_repeat('a', 101)), 422, 'validation');
    }

    public function test_student_sees_enrolled_courses_and_visible_assignments_only(): void
    {
        $this->signIn($this->ali);

        $response = $this->search('web')->assertOk()->assertJsonPath('data.query', 'web');

        $this->assertSame(['courses', 'assignments'], array_column($response->json('data.groups'), 'key'));
        $this->assertSame(['SE-312 · Web Engineering'], $this->titles($response, 'courses'));
        $this->assertSame(['Web Essay'], $this->titles($response, 'assignments'));
        $response->assertJsonPath('data.groups.0.items.0.url', "/courses/{$this->course->id}")
            ->assertJsonPath('data.groups.1.items.0.url', "/assignments/{$this->essay->id}")
            ->assertJsonMissing(['title' => 'Web Secret'])
            ->assertJsonMissing(['title' => 'Web Stranger']);

        $this->assertSame([], $this->search('Ali')->json('data.groups'));
    }

    public function test_teacher_sees_own_courses_assignments_and_students(): void
    {
        $this->signIn($this->teacher);
        $second = Course::factory()->for($this->teacher, 'teacher')->create(['code' => 'SE-400', 'title' => 'Databases']);
        $this->enrol($this->ali, $second);

        $response = $this->search('web')->assertOk();
        $this->assertSame(['SE-312 · Web Engineering'], $this->titles($response, 'courses'));
        $this->assertEqualsCanonicalizing(['Web Essay', 'Web Draft', 'Web Scheduled'], $this->titles($response, 'assignments'));
        $this->assertSame([], $this->titles($response, 'students'));

        $students = $this->search('FA22')->assertOk();
        $this->assertSame(['Ali Raza'], $this->titles($students, 'students'));
        $students->assertJsonPath('data.groups.0.key', 'students')
            ->assertJsonPath('data.groups.0.items.0.url', "/courses/{$this->course->id}/students?s_search=FA22-001")
            ->assertJsonPath('data.groups.0.items.0.subtitle', 'FA22-001 · ali@uni.test · SE-312');
    }

    public function test_teacher_student_link_falls_back_to_email(): void
    {
        $this->signIn($this->teacher);
        $this->enrol(User::factory()->student()->create(['name' => 'Zara Khan', 'email' => 'zara+1@uni.test', 'student_no' => null]));

        $this->search('Zara')->assertOk()
            ->assertJsonPath('data.groups.0.items.0.url', "/courses/{$this->course->id}/students?s_search=zara%2B1%40uni.test");
    }

    public function test_admin_sees_everything(): void
    {
        $this->signIn(User::factory()->admin()->create());

        $response = $this->search('web')->assertOk();
        $this->assertSame(['courses', 'users', 'assignments'], array_column($response->json('data.groups'), 'key'));
        $this->assertCount(2, $this->titles($response, 'courses'));
        $this->assertEqualsCanonicalizing(['Dr. Web Other', 'Web Stranger'], $this->titles($response, 'users'));
        $this->assertContains('Web Secret', $this->titles($response, 'assignments'));

        $ali = $this->search('ali@uni')->assertOk();
        $ali->assertJsonPath('data.groups.0.items.0.url', "/admin/users?user={$this->ali->id}");
    }

    public function test_groups_are_capped_at_five(): void
    {
        $this->signIn($this->teacher);
        foreach (range(1, 7) as $i) {
            $this->assignment(['title' => "Lab {$i}"]);
        }

        $this->assertCount(5, $this->titles($this->search('lab')->assertOk(), 'assignments'));
    }

    public function test_wildcards_are_matched_literally(): void
    {
        $this->signIn($this->teacher);
        $this->assignment(['title' => '100% done']);
        $this->assignment(['title' => 'snake_case lab']);

        $this->assertSame(['100% done'], $this->titles($this->search('0%')->assertOk(), 'assignments'));
        $this->assertSame([], $this->search('%%')->json('data.groups'));
        $this->assertSame(['snake_case lab'], $this->titles($this->search('e_c')->assertOk(), 'assignments'));
        $this->assertSame([], $this->search('__')->json('data.groups'));
        $this->assertSame([], $this->search('\\\\')->json('data.groups'));
    }

    public function test_query_count_does_not_grow_with_results(): void
    {
        $this->signIn($this->teacher);
        foreach (range(1, 5) as $i) {
            $this->enrol(User::factory()->student()->create(['name' => "Webber {$i}"]));
        }

        DB::enableQueryLog();
        $this->search('web')->assertOk();
        $queries = count(DB::getQueryLog());

        $this->assertLessThanOrEqual(10, $queries);
    }
}
