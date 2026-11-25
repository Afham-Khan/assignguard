<?php

namespace Tests\Feature\Courses;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EnrollmentTest extends TestCase
{
    use RefreshDatabase;

    private User $teacher;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        $this->teacher = User::factory()->teacher()->create();
        $this->course = Course::factory()->for($this->teacher, 'teacher')->create(['join_code' => 'WEBENG26']);
    }

    public function test_student_joins_with_a_code(): void
    {
        $student = $this->signIn(User::factory()->student()->create());

        $this->postJson('/api/v1/courses/join', ['code' => 'webe-ng26'])
            ->assertOk()
            ->assertJsonPath('data.id', $this->course->id)
            ->assertJsonMissingPath('data.join_code');

        $this->assertTrue($this->course->hasStudent($student));
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.joined', 'actor_id' => $student->id, 'subject_id' => $this->course->id]);
    }

    public function test_join_code_edge_cases(): void
    {
        $student = $this->signIn(User::factory()->student()->create());

        $this->assertApiError($this->postJson('/api/v1/courses/join', ['code' => 'NOPE2345']), 422, 'join-code-invalid')
            ->assertJsonValidationErrors('code');
        $this->assertApiError($this->postJson('/api/v1/courses/join', ['code' => 'ABC']), 422, 'validation');

        $this->course->update(['join_enabled' => false]);
        $this->assertApiError($this->postJson('/api/v1/courses/join', ['code' => 'WEBENG26']), 422, 'join-disabled');

        $this->course->update(['join_enabled' => true, 'archived_at' => now()]);
        $this->assertApiError($this->postJson('/api/v1/courses/join', ['code' => 'WEBENG26']), 422, 'course-archived');

        $this->course->update(['archived_at' => null]);
        $this->course->students()->attach($student, ['joined_at' => now()]);
        $this->assertApiError($this->postJson('/api/v1/courses/join', ['code' => 'WEBENG26']), 409, 'already-enrolled');
    }

    public function test_only_students_can_join(): void
    {
        $this->signIn(User::factory()->teacher()->create());

        $this->assertApiError($this->postJson('/api/v1/courses/join', ['code' => 'WEBENG26']), 403, 'forbidden');
    }

    public function test_teacher_lists_students_with_submission_stats(): void
    {
        $assignment = Assignment::factory()->for($this->course)->create();
        $otherAssignment = Assignment::factory()->create();
        $ali = User::factory()->student()->create(['name' => 'Ali Haider', 'student_no' => 'FA23-BSE-001']);
        $zainab = User::factory()->student()->create(['name' => 'Zainab Raza']);
        $this->course->students()->attach([$ali->id, $zainab->id], ['joined_at' => now()]);
        Submission::factory()->for($assignment)->for($ali, 'student')->graded(80)->create();
        Submission::factory()->for($otherAssignment)->for($ali, 'student')->graded(20)->create();

        $this->signIn($this->teacher);

        $this->getJson("/api/v1/courses/{$this->course->id}/students")
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.name', 'Ali Haider')
            ->assertJsonPath('data.0.submissions_count', 1)
            ->assertJsonPath('data.0.average_score', 80)
            ->assertJsonPath('data.1.submissions_count', 0)
            ->assertJsonPath('data.1.average_score', null)
            ->assertJsonStructure(['data' => [['id', 'name', 'email', 'student_no', 'joined_at']]]);

        $this->getJson("/api/v1/courses/{$this->course->id}/students?search=bse-001")->assertJsonPath('meta.total', 1);
        $this->getJson("/api/v1/courses/{$this->course->id}/students?sort=name&direction=desc")->assertJsonPath('data.0.name', 'Zainab Raza');
        $this->getJson("/api/v1/courses/{$this->course->id}/students?sort=joined_at")->assertOk();
    }

    public function test_students_list_is_staff_only(): void
    {
        $student = User::factory()->student()->create();
        $this->course->students()->attach($student, ['joined_at' => now()]);

        $this->signIn($student);
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/students"), 403, 'forbidden');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->getJson("/api/v1/courses/{$this->course->id}/students"), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->getJson("/api/v1/courses/{$this->course->id}/students")->assertOk();
    }

    public function test_teacher_adds_students_by_email_with_per_row_results(): void
    {
        $new = User::factory()->student()->create(['email' => 'new@uni.test']);
        $enrolled = User::factory()->student()->create(['email' => 'enrolled@uni.test']);
        User::factory()->teacher()->create(['email' => 'prof@uni.test']);
        $this->course->students()->attach($enrolled, ['joined_at' => now()]);
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/courses/{$this->course->id}/students", [
            'emails' => "NEW@uni.test, enrolled@uni.test\nprof@uni.test ghost@uni.test new@uni.test",
        ])
            ->assertOk()
            ->assertJsonPath('message', '1 enrolled, 3 skipped.')
            ->assertJsonPath('data.summary', ['total' => 4, 'enrolled' => 1, 'created' => 0, 'skipped' => 3])
            ->assertJsonPath('data.results.0', ['email' => 'new@uni.test', 'status' => 'enrolled', 'message' => 'Enrolled.'])
            ->assertJsonPath('data.results.1.status', 'already_enrolled')
            ->assertJsonPath('data.results.2.status', 'not_student')
            ->assertJsonPath('data.results.3.status', 'not_found');

        $this->assertTrue($this->course->hasStudent($new));
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.students_added', 'subject_id' => $this->course->id]);
    }

    public function test_add_by_email_validates_and_authorizes(): void
    {
        $this->signIn($this->teacher);
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/students", ['emails' => ['not-an-email']]), 422, 'validation')
            ->assertJsonValidationErrors('emails.0');
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/students", []), 422, 'validation');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/students", ['emails' => ['a@b.test']]), 403, 'forbidden');
    }

    public function test_csv_import_creates_accounts_and_reports_each_row(): void
    {
        Notification::fake();
        $existing = User::factory()->student()->create(['email' => 'existing@uni.test']);
        User::factory()->teacher()->create(['email' => 'prof@uni.test']);
        User::factory()->student()->create(['student_no' => 'FA23-BSE-999']);
        $this->signIn($this->teacher);

        $csv = implode("\n", [
            "\u{FEFF}Name,Email,Student No",
            'Hira Javed,HIRA@uni.test,fa23-bse-050',
            'Existing Student,existing@uni.test,',
            'Professor,prof@uni.test,',
            ',bad-email,',
            'Clash,clash@uni.test,FA23-BSE-999',
            'Hira Again,hira@uni.test,',
            '',
            'Bilal,bilal@uni.test,',
        ]);

        $response = $this->postJson("/api/v1/courses/{$this->course->id}/students/import", [
            'file' => UploadedFile::fake()->createWithContent('roster.csv', $csv),
        ])->assertOk();

        $response
            ->assertJsonPath('data.summary', ['total' => 7, 'enrolled' => 3, 'created' => 2, 'skipped' => 4])
            ->assertJsonPath('data.results.0.row', 2)
            ->assertJsonPath('data.results.0.status', 'created')
            ->assertJsonPath('data.results.1.status', 'enrolled')
            ->assertJsonPath('data.results.2.status', 'not_student')
            ->assertJsonPath('data.results.3.status', 'invalid')
            ->assertJsonPath('data.results.4.status', 'invalid')
            ->assertJsonPath('data.results.5.status', 'invalid')
            ->assertJsonPath('data.results.6.status', 'created');
        $this->assertArrayHasKey('name', $response->json('data.results.3.errors'));
        $this->assertArrayHasKey('student_no', $response->json('data.results.4.errors'));

        $hira = User::where('email', 'hira@uni.test')->firstOrFail();
        $this->assertTrue($hira->isStudent());
        $this->assertSame('FA23-BSE-050', $hira->student_no);
        $this->assertTrue($this->course->hasStudent($hira));
        $this->assertTrue($this->course->hasStudent($existing));
        Notification::assertSentTo($hira, ResetPassword::class);
        Notification::assertNotSentTo($existing, ResetPassword::class);
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.students_imported']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.created', 'subject_id' => $hira->id]);
    }

    public function test_csv_import_rejects_bad_files(): void
    {
        $this->signIn($this->teacher);
        $url = "/api/v1/courses/{$this->course->id}/students/import";

        $this->assertApiError($this->postJson($url, ['file' => UploadedFile::fake()->createWithContent('roster.csv', "full_name,mail\nA,b@c.test")]), 422, 'csv-invalid-header')
            ->assertJsonValidationErrors('file');
        $this->assertApiError($this->postJson($url, ['file' => UploadedFile::fake()->createWithContent('roster.csv', "name,email\n")]), 422, 'csv-empty');
        $this->assertApiError($this->postJson($url, ['file' => UploadedFile::fake()->create('roster.pdf', 10, 'application/pdf')]), 422, 'validation');

        $rows = collect(range(1, 501))->map(fn ($i) => "Student {$i},s{$i}@uni.test")->implode("\n");
        $this->assertApiError($this->postJson($url, ['file' => UploadedFile::fake()->createWithContent('roster.csv', "name,email\n{$rows}")]), 422, 'csv-too-many-rows');
        $this->assertSame(0, $this->course->students()->count());
    }

    public function test_csv_import_is_owner_only(): void
    {
        $this->signIn(User::factory()->admin()->create());

        $this->assertApiError($this->postJson("/api/v1/courses/{$this->course->id}/students/import", [
            'file' => UploadedFile::fake()->createWithContent('roster.csv', "name,email\nA B,a@b.test"),
        ]), 403, 'forbidden');
    }

    public function test_unenrol_keeps_submissions(): void
    {
        $student = User::factory()->student()->create();
        $this->course->students()->attach($student, ['joined_at' => now()]);
        $submission = Submission::factory()->for(Assignment::factory()->for($this->course))->for($student, 'student')->create();
        $this->signIn($this->teacher);

        $this->deleteJson("/api/v1/courses/{$this->course->id}/students/{$student->id}")->assertOk();

        $this->assertFalse($this->course->hasStudent($student));
        $this->assertModelExists($submission);
        $this->assertDatabaseHas('audit_logs', ['action' => 'course.student_removed', 'subject_id' => $this->course->id]);

        $this->assertApiError($this->deleteJson("/api/v1/courses/{$this->course->id}/students/{$student->id}"), 404, 'not-enrolled');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->deleteJson("/api/v1/courses/{$this->course->id}/students/{$student->id}"), 403, 'forbidden');
    }
}
