<?php

namespace Tests\Feature\Courses;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CourseTest extends TestCase
{
    use RefreshDatabase;

    private User $teacher;

    protected function setUp(): void
    {
        parent::setUp();

        $this->teacher = User::factory()->teacher()->create();
    }

    public function test_teacher_creates_a_course_with_a_join_code(): void
    {
        $this->signIn($this->teacher);

        $response = $this->postJson('/api/v1/courses', [
            'code' => ' se-312 ',
            'title' => 'Web Engineering',
            'section' => 'A',
            'term' => 'Fall 2026',
            'description' => '',
        ])
            ->assertCreated()
            ->assertJsonPath('message', 'Course created.')
            ->assertJsonPath('data.code', 'SE-312')
            ->assertJsonPath('data.teacher.id', $this->teacher->id)
            ->assertJsonPath('data.join_enabled', true)
            ->assertJsonPath('data.students_count', 0)
            ->assertJsonPath('data.pending_grading_count', 0);

        $this->assertMatchesRegularExpression('/^[A-Z2-9]{8}$/', $response->json('data.join_code'));
        $this->assertDatabaseHas('courses', ['code' => 'SE-312', 'teacher_id' => $this->teacher->id, 'description' => null]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.created', 'actor_id' => $this->teacher->id]);
    }

    public function test_create_validates_fields(): void
    {
        $this->signIn($this->teacher);

        $this->assertApiError($this->postJson('/api/v1/courses', ['code' => 'SE 312 !', 'title' => 'X']), 422, 'validation')
            ->assertJsonValidationErrors(['code', 'title', 'term']);
    }

    public function test_students_and_admins_cannot_create_courses(): void
    {
        $this->signIn(User::factory()->student()->create());
        $this->assertApiError($this->postJson('/api/v1/courses', ['code' => 'SE-1', 'title' => 'Web', 'term' => 'Fall']), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->assertApiError($this->postJson('/api/v1/courses', ['code' => 'SE-1', 'title' => 'Web', 'term' => 'Fall']), 403, 'forbidden');
    }

    public function test_index_is_scoped_by_role(): void
    {
        $mine = Course::factory()->for($this->teacher, 'teacher')->create(['code' => 'SE-100']);
        $other = Course::factory()->create(['code' => 'CS-200']);
        $student = User::factory()->student()->create();
        $other->students()->attach($student, ['joined_at' => now()]);

        $this->signIn($this->teacher);
        $this->getJson('/api/v1/courses')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $mine->id);

        $this->signIn($student);
        $this->getJson('/api/v1/courses')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $other->id)
            ->assertJsonMissingPath('data.0.join_code')
            ->assertJsonMissingPath('data.0.pending_grading_count');

        $this->signIn(User::factory()->admin()->create());
        $this->getJson('/api/v1/courses')->assertOk()->assertJsonPath('meta.total', 2);
    }

    public function test_index_includes_counts_for_teacher(): void
    {
        $course = Course::factory()->for($this->teacher, 'teacher')->create();
        $assignment = Assignment::factory()->for($course)->create();
        Assignment::factory()->for($course)->draft()->create();
        $students = User::factory()->student()->count(3)->create();
        $course->students()->attach($students->pluck('id'), ['joined_at' => now()]);
        $toGrade = Submission::factory()->for($assignment)->for($students[0], 'student')->create();
        $toGrade->update(['current_version_id' => SubmissionVersion::factory()->for($toGrade)->create()->id]);
        Submission::factory()->for($assignment)->for($students[1], 'student')->graded()->create();
        Submission::factory()->for($assignment)->for($students[2], 'student')->create(['current_version_id' => null]);

        $this->signIn($this->teacher);
        $this->getJson('/api/v1/courses')->assertOk()
            ->assertJsonPath('data.0.students_count', 3)
            ->assertJsonPath('data.0.assignments_count', 2)
            ->assertJsonPath('data.0.pending_grading_count', 1);

        $this->signIn($students[0]);
        $this->getJson('/api/v1/courses')->assertOk()
            ->assertJsonPath('data.0.assignments_count', 1);
    }

    public function test_index_filters_search_sort_and_paginates(): void
    {
        Course::factory()->for($this->teacher, 'teacher')->create(['code' => 'SE-312', 'title' => 'Web Engineering', 'term' => 'Fall 2026']);
        Course::factory()->for($this->teacher, 'teacher')->create(['code' => 'SE-341', 'title' => 'Software Quality', 'term' => 'Spring 2026']);
        Course::factory()->for($this->teacher, 'teacher')->archived()->create(['code' => 'SE-101', 'title' => 'Intro']);
        $this->signIn($this->teacher);

        $this->getJson('/api/v1/courses?search=web')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.code', 'SE-312');

        $this->getJson('/api/v1/courses?term=Spring%202026')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/courses?archived=true')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.is_archived', true);
        $this->getJson('/api/v1/courses?archived=all')->assertJsonPath('meta.total', 3);

        $this->getJson('/api/v1/courses?sort=code&direction=desc&per_page=10')->assertOk()
            ->assertJsonPath('data.0.code', 'SE-341')
            ->assertJsonPath('meta.per_page', 10)
            ->assertJsonStructure(['meta' => ['current_page', 'per_page', 'total', 'last_page']]);

        $this->assertApiError($this->getJson('/api/v1/courses?sort=password'), 422, 'validation')
            ->assertJsonValidationErrors('sort');
    }

    public function test_students_get_next_due_and_can_list_past_courses(): void
    {
        $student = User::factory()->student()->create();
        $active = Course::factory()->for($this->teacher, 'teacher')->create(['code' => 'SE-312']);
        $quiet = Course::factory()->for($this->teacher, 'teacher')->create(['code' => 'SE-341']);
        $past = Course::factory()->for($this->teacher, 'teacher')->archived()->create(['code' => 'CS-101']);
        foreach ([$active, $quiet, $past] as $course) {
            $course->students()->attach($student, ['joined_at' => now()->subMonth()]);
        }

        Assignment::factory()->for($active)->create(['title' => 'Later', 'due_at' => now()->addWeek()]);
        $soon = Assignment::factory()->for($active)->create(['title' => 'Soon', 'due_at' => now()->subDay(), 'late_until' => now()->addDay()]);
        Assignment::factory()->for($active)->pastDue()->create(['title' => 'Closed already']);
        Assignment::factory()->for($active)->scheduled()->create(['title' => 'Hidden']);
        Assignment::factory()->for($active)->draft()->create(['title' => 'Draft', 'due_at' => now()->addHour()]);
        Submission::factory()->for($soon)->for($student, 'student')->create();
        Assignment::factory()->for($quiet)->pastDue()->create();

        $this->signIn($student);
        $this->getJson('/api/v1/courses?sort=code')->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.code', 'SE-312')
            ->assertJsonPath('data.0.next_due.id', $soon->id)
            ->assertJsonPath('data.0.next_due.title', 'Soon')
            ->assertJsonPath('data.0.next_due.closes_at', $soon->late_until->toIso8601ZuluString())
            ->assertJsonPath('data.0.next_due.submitted', true)
            ->assertJsonPath('data.1.next_due', null);

        $this->getJson('/api/v1/courses?archived=all')->assertOk()->assertJsonPath('meta.total', 3);
        $this->getJson('/api/v1/courses?archived=true')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.code', 'CS-101')
            ->assertJsonPath('data.0.is_archived', true);

        $this->signIn($this->teacher);
        $this->getJson('/api/v1/courses')->assertOk()->assertJsonMissingPath('data.0.next_due');
    }

    public function test_student_course_list_query_count_does_not_grow_with_courses(): void
    {
        $student = User::factory()->student()->create();
        $enrolInNew = function () use ($student) {
            $course = Course::factory()->for($this->teacher, 'teacher')->create();
            $course->students()->attach($student, ['joined_at' => now()]);
            Assignment::factory()->for($course)->count(2)->create();
        };
        $enrolInNew();
        $this->signIn($student);

        DB::enableQueryLog();
        $this->getJson('/api/v1/courses')->assertOk();
        $before = count(DB::getQueryLog());

        $enrolInNew();
        $enrolInNew();
        DB::flushQueryLog();
        $this->getJson('/api/v1/courses')->assertOk()->assertJsonPath('meta.total', 3);

        $this->assertSame($before, count(DB::getQueryLog()));
    }

    public function test_show_hides_join_code_from_students(): void
    {
        $course = Course::factory()->for($this->teacher, 'teacher')->create();
        $student = User::factory()->student()->create();
        $course->students()->attach($student, ['joined_at' => now()]);

        $this->signIn($student);
        $this->getJson("/api/v1/courses/{$course->id}")->assertOk()
            ->assertJsonPath('data.teacher.name', $this->teacher->name)
            ->assertJsonMissingPath('data.join_code');

        $this->signIn($this->teacher);
        $this->getJson("/api/v1/courses/{$course->id}")->assertOk()
            ->assertJsonPath('data.join_code', $course->join_code);

        $this->signIn(User::factory()->admin()->create());
        $this->getJson("/api/v1/courses/{$course->id}")->assertOk()
            ->assertJsonPath('data.join_code', $course->join_code);
    }

    public function test_outsiders_cannot_view_a_course(): void
    {
        $course = Course::factory()->create();

        $this->signIn(User::factory()->student()->create());
        $this->assertApiError($this->getJson("/api/v1/courses/{$course->id}"), 403, 'forbidden');

        $this->signIn($this->teacher);
        $this->assertApiError($this->getJson("/api/v1/courses/{$course->id}"), 403, 'forbidden');
        $this->assertApiError($this->getJson('/api/v1/courses/999999'), 404, 'not-found');
    }

    public function test_owner_updates_course(): void
    {
        $course = Course::factory()->for($this->teacher, 'teacher')->create(['title' => 'Old']);
        $this->signIn($this->teacher);

        $this->putJson("/api/v1/courses/{$course->id}", ['title' => 'Web Engineering II'])
            ->assertOk()
            ->assertJsonPath('data.title', 'Web Engineering II');

        $this->assertDatabaseHas('audit_logs', ['action' => 'course.updated', 'subject_id' => $course->id]);

        $this->putJson("/api/v1/courses/{$course->id}", ['title' => ''])
            ->assertStatus(422)
            ->assertJsonValidationErrors('title');
    }

    public function test_other_teacher_and_admin_cannot_modify_a_course(): void
    {
        $course = Course::factory()->for($this->teacher, 'teacher')->create();

        foreach ([User::factory()->teacher()->create(), User::factory()->admin()->create()] as $user) {
            $this->signIn($user);
            $this->assertApiError($this->putJson("/api/v1/courses/{$course->id}", ['title' => 'Hijack']), 403, 'forbidden');
            $this->assertApiError($this->postJson("/api/v1/courses/{$course->id}/archive"), 403, 'forbidden');
            $this->assertApiError($this->postJson("/api/v1/courses/{$course->id}/join-code"), 403, 'forbidden');
            $this->assertApiError($this->postJson("/api/v1/courses/{$course->id}/toggle-join"), 403, 'forbidden');
        }
    }

    public function test_archive_and_unarchive(): void
    {
        $course = Course::factory()->for($this->teacher, 'teacher')->create();
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/courses/{$course->id}/archive")->assertOk()->assertJsonPath('data.is_archived', true);
        $this->assertApiError($this->postJson("/api/v1/courses/{$course->id}/archive"), 409, 'already-archived');
        $this->postJson("/api/v1/courses/{$course->id}/unarchive")->assertOk()->assertJsonPath('data.is_archived', false);

        $this->assertDatabaseHas('audit_logs', ['action' => 'course.archived', 'subject_id' => $course->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.unarchived', 'subject_id' => $course->id]);
    }

    public function test_regenerate_join_code_and_toggle_join(): void
    {
        $course = Course::factory()->for($this->teacher, 'teacher')->create();
        $this->signIn($this->teacher);

        $newCode = $this->postJson("/api/v1/courses/{$course->id}/join-code")->assertOk()->json('data.join_code');
        $this->assertNotSame($course->join_code, $newCode);
        $this->assertSame($newCode, $course->fresh()->join_code);

        $this->postJson("/api/v1/courses/{$course->id}/toggle-join")->assertOk()->assertJsonPath('data.join_enabled', false);
        $this->postJson("/api/v1/courses/{$course->id}/toggle-join")->assertOk()->assertJsonPath('data.join_enabled', true);

        $this->assertDatabaseHas('audit_logs', ['action' => 'course.join_code_regenerated']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.join_disabled']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.join_enabled']);
    }

    public function test_guest_cannot_list_courses(): void
    {
        $this->assertApiError($this->getJson('/api/v1/courses'), 401, 'not-signed-in');
    }

    public function test_terms_lists_distinct_terms_visible_to_the_caller(): void
    {
        Course::factory()->for($this->teacher, 'teacher')->create(['term' => 'Spring 2026', 'created_at' => now()->subMonths(6)]);
        Course::factory()->for($this->teacher, 'teacher')->create(['term' => 'Fall 2026']);
        Course::factory()->for($this->teacher, 'teacher')->archived()->create(['term' => 'Fall 2026']);
        $enrolled = Course::factory()->create(['term' => 'Summer 2026']);
        Course::factory()->create(['term' => 'Fall 2025']);
        $student = User::factory()->student()->create();
        $enrolled->students()->attach($student, ['joined_at' => now()]);

        $this->signIn($this->teacher);
        $this->getJson('/api/v1/courses/terms')->assertOk()->assertJsonPath('data', ['Fall 2026', 'Spring 2026']);

        $this->signIn($student);
        $this->getJson('/api/v1/courses/terms')->assertOk()->assertJsonPath('data', ['Summer 2026']);

        $this->signIn(User::factory()->admin()->create());
        $this->assertCount(4, $this->getJson('/api/v1/courses/terms')->assertOk()->json('data'));

        $this->app['auth']->forgetGuards();
        $this->assertApiError($this->getJson('/api/v1/courses/terms'), 401, 'not-signed-in');
    }
}
