<?php

namespace Tests\Feature\Foundation;

use App\Enums\AssignmentStatus;
use App\Enums\Role;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\SettingsService;
use Database\Seeders\DemoSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

class ModelsAndSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_assignment_open_scope_respects_status_schedule_and_late_window(): void
    {
        $course = Course::factory()->create();
        $open = Assignment::factory()->for($course)->create();
        $inGrace = Assignment::factory()->for($course)->pastDue()->withGracePeriod(3)->create();
        Assignment::factory()->for($course)->pastDue()->create();
        Assignment::factory()->for($course)->draft()->create();
        Assignment::factory()->for($course)->closed()->create();
        Assignment::factory()->for($course)->scheduled()->create();

        $this->assertEqualsCanonicalizing([$open->id, $inGrace->id], Assignment::open()->pluck('id')->all());
        $this->assertTrue($inGrace->isAcceptingSubmissions());
        $this->assertSame(AssignmentStatus::Published, $open->fresh()->status);
        $this->assertSame(['pdf', 'docx', 'txt'], $open->fresh()->allowed_extensions);
    }

    public function test_submission_flagged_scope_and_enum_casts(): void
    {
        $flagged = Submission::factory()->flagged(81.5)->create();
        Submission::factory()->create();

        $this->assertSame([$flagged->id], Submission::flagged()->pluck('id')->all());
        $this->assertSame('81.5', $flagged->fresh()->similarity_score);
    }

    public function test_course_visible_to_scope(): void
    {
        $teacher = User::factory()->teacher()->create();
        $student = User::factory()->student()->create();
        $mine = Course::factory()->for($teacher, 'teacher')->create();
        $other = Course::factory()->create();
        $other->students()->attach($student, ['joined_at' => now()]);

        $this->assertSame([$mine->id], Course::visibleTo($teacher)->pluck('id')->all());
        $this->assertSame([$other->id], Course::visibleTo($student)->pluck('id')->all());
        $this->assertCount(2, Course::visibleTo(User::factory()->admin()->create())->get());
    }

    public function test_codes_have_the_documented_format(): void
    {
        $this->assertMatchesRegularExpression('/^AG-[A-Z2-9]{4}-[A-Z2-9]{4}$/', SubmissionVersion::generateReceiptCode());
        $this->assertMatchesRegularExpression('/^[A-Z2-9]{8}$/', Course::generateJoinCode());
    }

    public function test_database_enforces_ordered_similarity_pairs(): void
    {
        $match = SimilarityMatch::factory()->create();

        $this->expectException(QueryException::class);
        SimilarityMatch::factory()->create([
            'assignment_id' => $match->assignment_id,
            'document_a_id' => $match->document_b_id,
            'document_b_id' => $match->document_a_id,
        ]);
    }

    public function test_audit_logger_records_actor_subject_and_ip(): void
    {
        $user = User::factory()->create();
        Auth::login($user);
        $course = Course::factory()->create();

        $log = app(AuditLogger::class)->log('course.created', $course, ['code' => $course->code]);

        $this->assertInstanceOf(AuditLog::class, $log);
        $this->assertSame($user->id, $log->actor_id);
        $this->assertSame(Course::class, $log->subject_type);
        $this->assertSame($course->id, $log->subject_id);
        $this->assertSame(['code' => $course->code], $log->fresh()->meta);
    }

    public function test_settings_service_merges_defaults_with_stored_values(): void
    {
        $settings = app(SettingsService::class);

        $this->assertSame(40, $settings->get('default_similarity_threshold'));

        $settings->set('default_similarity_threshold', 55);
        $settings->set('ai_enabled', false);

        $this->assertSame(55, $settings->get('default_similarity_threshold'));
        $this->assertFalse($settings->get('ai_enabled'));
        $this->assertSame(['pdf', 'docx', 'txt'], $settings->get('default_allowed_extensions'));

        $this->expectException(\InvalidArgumentException::class);
        $settings->set('unknown_key', 1);
    }

    public function test_demo_seeder_is_idempotent(): void
    {
        $this->seed(DemoSeeder::class);
        $counts = [User::count(), Course::count(), Assignment::count()];

        $this->seed(DemoSeeder::class);

        $this->assertSame($counts, [User::count(), Course::count(), Assignment::count()]);
        $this->assertSame([1, 2, 30], [
            User::withRole(Role::Admin)->count(),
            User::withRole(Role::Teacher)->count(),
            User::withRole(Role::Student)->count(),
        ]);
        $this->assertSame(0, Submission::count());
        $this->assertTrue(Auth::attempt(['email' => 'student01@assignguard.test', 'password' => DemoSeeder::PASSWORD]));
        $this->assertEqualsCanonicalizing(
            ['draft', 'published', 'closed'],
            Assignment::query()->distinct()->pluck('status')->map->value->all(),
        );
    }
}
