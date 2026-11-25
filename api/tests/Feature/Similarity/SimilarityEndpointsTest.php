<?php

namespace Tests\Feature\Similarity;

use App\Enums\MatchReview;
use App\Jobs\RecheckAssignment;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Models\User;
use App\Notifications\HighSimilarityDetected;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\Support\CreatesSubmissions;
use Tests\TestCase;

class SimilarityEndpointsTest extends TestCase
{
    use CreatesSubmissions, RefreshDatabase;

    private User $teacher;

    private Course $course;

    private Assignment $assignment;

    private Submission $source;

    private Submission $copy;

    private Submission $original;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Notification::fake();
        $this->teacher = User::factory()->teacher()->create();
        $this->course = $this->teacherCourse($this->teacher);
        $this->assignment = Assignment::factory()->for($this->course)->create();

        $this->source = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $this->copy = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_02'));
        $this->original = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('unrelated_green'));
    }

    private function match(): SimilarityMatch
    {
        return SimilarityMatch::query()->orderByDesc('score')->firstOrFail();
    }

    public function test_teacher_sees_summary_distribution_and_pairs(): void
    {
        $this->signIn($this->teacher);

        $response = $this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity")
            ->assertOk()
            ->assertJsonPath('meta.summary.total', 3)
            ->assertJsonPath('meta.summary.checked', 3)
            ->assertJsonPath('meta.summary.flagged', 2)
            ->assertJsonPath('meta.summary.matches.pending', 1)
            ->assertJsonPath('meta.assignment.similarity_threshold', 40)
            ->assertJsonCount(10, 'meta.distribution')
            ->assertJsonPath('data.0.band', 'high')
            ->assertJsonPath('data.0.review_status', 'pending')
            ->assertJsonMissingPath('data.0.passages')
            ->assertJsonStructure(['data' => [['id', 'score', 'a_coverage', 'b_coverage', 'submission_a' => ['id', 'student' => ['id', 'name', 'student_no']], 'submission_b']],
                'meta' => ['current_page', 'per_page', 'total', 'last_page', 'summary', 'distribution']]);

        $this->assertSame(2, collect($response->json('meta.distribution'))->where('from', '>=', 70)->sum('count'));

        $this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity?review_status=confirmed")->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity?min_score=99")->assertJsonCount(0, 'data');
        $name = $this->copy->student()->first()->name;
        $this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity?search=".urlencode($name))->assertJsonCount(1, 'data');
        $this->assertApiError($this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity?min_score=200"), 422, 'validation');
    }

    public function test_match_detail_has_both_texts_passages_and_receipts(): void
    {
        $this->signIn($this->teacher);
        $match = $this->match();

        $this->getJson("/api/v1/similarity/{$match->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $match->id)
            ->assertJsonPath('data.a.type', 'submission')
            ->assertJsonPath('data.a.text', trim($this->fixture('essay_01')))
            ->assertJsonPath('data.a.version.is_current', true)
            ->assertJsonPath('data.assignment.course.code', $this->course->code)
            ->assertJsonStructure(['data' => ['passages' => [['a', 'b']], 'a' => ['student' => ['name'], 'version' => ['receipt_code', 'sha256', 'version_no']], 'b' => ['text']]]);
    }

    public function test_admin_can_view_but_not_review(): void
    {
        $this->signIn(User::factory()->admin()->create());
        $match = $this->match();

        $this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity")->assertOk();
        $this->getJson("/api/v1/similarity/{$match->id}")->assertOk();
        $this->assertApiError($this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed']), 403, 'forbidden');
    }

    public function test_students_are_blocked_from_every_similarity_endpoint(): void
    {
        $this->signIn($this->copy->student()->first());
        $match = $this->match();

        $this->assertApiError($this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity"), 403, 'forbidden');
        $this->assertApiError($this->getJson("/api/v1/similarity/{$match->id}"), 403, 'forbidden');
        $this->assertApiError($this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed']), 403, 'forbidden');
        $this->assertApiError($this->postJson("/api/v1/assignments/{$this->assignment->id}/similarity/recheck"), 403, 'forbidden');
        $this->assertApiError($this->getJson('/api/v1/review-queue'), 403, 'forbidden');
    }

    public function test_other_teacher_is_blocked(): void
    {
        $this->signIn(User::factory()->teacher()->create());
        $match = $this->match();

        $this->assertApiError($this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity"), 403, 'forbidden');
        $this->assertApiError($this->getJson("/api/v1/similarity/{$match->id}"), 403, 'forbidden');
        $this->assertApiError($this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed']), 403, 'forbidden');
        $this->assertApiError($this->postJson("/api/v1/assignments/{$this->assignment->id}/similarity/recheck"), 403, 'forbidden');
        $this->getJson('/api/v1/review-queue')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_guest_is_rejected(): void
    {
        $this->assertApiError($this->getJson("/api/v1/assignments/{$this->assignment->id}/similarity"), 401, 'not-signed-in');
    }

    public function test_dismissing_unflags_and_confirming_keeps_flag(): void
    {
        $this->signIn($this->teacher);
        $match = $this->match();

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed', 'note' => 'Both cite the same lecture notes.'])
            ->assertOk()
            ->assertJsonPath('data.review_status', 'dismissed')
            ->assertJsonPath('data.reviewer.id', $this->teacher->id)
            ->assertJsonPath('data.submissions.0.flagged', false);

        $this->assertFalse($this->copy->fresh()->flagged);
        $this->assertGreaterThan(70, (float) $this->copy->fresh()->similarity_score, 'the measured score is kept');
        $this->assertDatabaseHas('audit_logs', ['action' => 'similarity.reviewed', 'subject_id' => $match->id, 'actor_id' => $this->teacher->id]);

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'confirmed', 'note' => 'Same structure and sentences.'])
            ->assertOk()
            ->assertJsonPath('data.review_status', 'confirmed');
        $this->assertTrue($this->copy->fresh()->flagged);
        $this->assertTrue($this->source->fresh()->flagged);

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'pending'])
            ->assertOk()
            ->assertJsonPath('data.reviewer', null);
        $this->assertSame(3, AuditLog::where('action', 'similarity.reviewed')->count());
        Notification::assertSentToTimes($this->teacher, HighSimilarityDetected::class, 2);
    }

    public function test_review_response_includes_history(): void
    {
        $this->signIn($this->teacher);
        $match = $this->match();

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'confirmed', 'note' => 'Same sentences.'])
            ->assertOk()
            ->assertJsonCount(1, 'data.history')
            ->assertJsonPath('data.history.0.status', 'confirmed')
            ->assertJsonPath('data.history.0.note', 'Same sentences.')
            ->assertJsonPath('data.history.0.reviewer.id', $this->teacher->id);

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed'])
            ->assertOk()
            ->assertJsonCount(2, 'data.history')
            ->assertJsonPath('data.history.0.status', 'dismissed')
            ->assertJsonPath('data.history.0.from', 'confirmed');
    }

    public function test_submission_detail_exposes_top_match_to_staff_only(): void
    {
        $match = $this->match();
        $url = "/api/v1/submissions/{$this->copy->id}";

        $this->signIn($this->teacher);
        $this->getJson($url)->assertOk()->assertJsonPath('data.top_match_id', $match->id);
        $this->getJson("/api/v1/submissions/{$this->original->id}")->assertOk()->assertJsonPath('data.top_match_id', null);

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed'])->assertOk();
        $this->getJson($url)->assertOk()->assertJsonPath('data.top_match_id', null);

        $this->signIn($this->copy->student);
        $this->getJson($url)->assertOk()->assertJsonMissingPath('data.top_match_id');
    }

    public function test_review_validation(): void
    {
        $this->signIn($this->teacher);
        $match = $this->match();

        $this->assertApiError($this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'guilty']), 422, 'validation')
            ->assertJsonValidationErrors('status');
        $this->assertApiError($this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'confirmed']), 422, 'validation')
            ->assertJsonValidationErrors('note');
        $this->assertSame(MatchReview::Pending, $match->fresh()->review_status);
    }

    public function test_review_queue_lists_pending_matches_above_threshold(): void
    {
        $this->signIn($this->teacher);

        $this->getJson('/api/v1/review-queue')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.assignment.id', $this->assignment->id)
            ->assertJsonPath('data.0.assignment.course.code', $this->course->code);

        $this->getJson('/api/v1/review-queue?course_id='.($this->course->id + 1000))->assertJsonCount(0, 'data');

        $this->match()->update(['review_status' => MatchReview::Dismissed]);
        $this->getJson('/api/v1/review-queue')->assertJsonCount(0, 'data');

        $this->signIn(User::factory()->admin()->create());
        $this->assertApiError($this->getJson('/api/v1/review-queue'), 403, 'forbidden');
    }

    public function test_recheck_queues_a_job_for_the_owner(): void
    {
        Queue::fake();
        $this->signIn($this->teacher);

        $this->postJson("/api/v1/assignments/{$this->assignment->id}/similarity/recheck")
            ->assertStatus(202)
            ->assertJsonPath('data.queued', true);

        Queue::assertPushed(RecheckAssignment::class, fn (RecheckAssignment $job) => $job->assignment->is($this->assignment));
        $this->assertDatabaseHas('audit_logs', ['action' => 'similarity.recheck_requested', 'subject_id' => $this->assignment->id]);
    }

    public function test_recheck_applies_new_starter_text_and_threshold(): void
    {
        $this->assignment->update(['similarity_threshold' => 95]);
        RecheckAssignment::dispatchSync($this->assignment->fresh());

        $this->assertFalse($this->copy->fresh()->flagged);
        $this->assertSame(1, SimilarityMatch::count());

        // The copied essay becomes "starter text": every shared k-gram is excluded and the pending match disappears.
        $this->assignment->update(['similarity_threshold' => 40, 'starter_text' => $this->fixture('essay_01')]);
        RecheckAssignment::dispatchSync($this->assignment->fresh());

        $this->assertSame(0, SimilarityMatch::count());
        $this->assertFalse($this->copy->fresh()->flagged);
        $this->assertEquals(0.0, (float) $this->copy->fresh()->similarity_score);
    }

    public function test_recheck_keeps_reviewed_decision_when_score_barely_changes(): void
    {
        $match = $this->match();
        $match->update(['review_status' => MatchReview::Confirmed, 'review_note' => 'Copied.', 'reviewed_by' => $this->teacher->id, 'reviewed_at' => now()]);

        RecheckAssignment::dispatchSync($this->assignment->fresh());

        $this->assertSame(MatchReview::Confirmed, $match->fresh()->review_status);
        $this->assertSame($match->id, SimilarityMatch::sole()->id);
    }

    public function test_match_detail_includes_review_history_newest_first(): void
    {
        $this->signIn($this->teacher);
        $match = $this->match();
        $this->getJson("/api/v1/similarity/{$match->id}")->assertOk()->assertJsonPath('data.history', []);

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed', 'note' => 'Shared lecture notes.'])->assertOk();
        $this->travel(1)->minutes();
        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'confirmed', 'note' => 'Same sentences.'])->assertOk();

        $this->getJson("/api/v1/similarity/{$match->id}")->assertOk()
            ->assertJsonCount(2, 'data.history')
            ->assertJsonPath('data.history.0.status', 'confirmed')
            ->assertJsonPath('data.history.0.from', 'dismissed')
            ->assertJsonPath('data.history.0.note', 'Same sentences.')
            ->assertJsonPath('data.history.0.reviewer', ['id' => $this->teacher->id, 'name' => $this->teacher->name])
            ->assertJsonPath('data.history.1.status', 'dismissed')
            ->assertJsonPath('data.history.1.note', 'Shared lecture notes.')
            ->assertJsonStructure(['data' => ['history' => [['status', 'from', 'note', 'reviewer', 'at']]]]);
    }

    public function test_roster_rows_link_to_their_strongest_open_match(): void
    {
        $this->signIn($this->teacher);
        $match = $this->match();
        $url = "/api/v1/assignments/{$this->assignment->id}/submissions";

        $rows = collect($this->getJson($url)->assertOk()->json('data'))->keyBy('submission.id');
        $this->assertSame($match->id, $rows[$this->copy->id]['top_match_id']);
        $this->assertSame($match->id, $rows[$this->source->id]['top_match_id']);
        $this->assertNull($rows[$this->original->id]['top_match_id']);

        $this->putJson("/api/v1/similarity/{$match->id}/review", ['status' => 'dismissed'])->assertOk();
        $rows = collect($this->getJson($url)->json('data'))->keyBy('submission.id');
        $this->assertNull($rows[$this->copy->id]['top_match_id'], 'dismissed matches are not offered');

        $this->getJson("{$url}?flagged=true")->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson("{$url}?flagged=false")->assertOk()->assertJsonPath('meta.total', 3);
    }
}
