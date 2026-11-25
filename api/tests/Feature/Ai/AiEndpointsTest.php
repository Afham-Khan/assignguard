<?php

namespace Tests\Feature\Ai;

use App\Enums\DocumentStatus;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Document;
use App\Models\RubricCriterion;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class AiEndpointsTest extends TestCase
{
    use RefreshDatabase;

    private User $teacher;

    private User $student;

    private Assignment $assignment;

    private Submission $submission;

    /** @var list<RubricCriterion> */
    private array $criteria;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.gemini.key' => 'test-key', 'services.gemini.model' => 'gemini-2.5-flash']);
        $this->teacher = User::factory()->teacher()->create();
        $this->student = User::factory()->student()->create(['name' => 'Zara Malik', 'student_no' => 'FA23-BSE-777']);
        $course = Course::factory()->for($this->teacher, 'teacher')->create();
        $this->assignment = Assignment::factory()->for($course)->create(['title' => 'REST API Report', 'max_points' => 50, 'late_penalty_per_day' => 10]);
        $this->criteria = [
            RubricCriterion::factory()->for($this->assignment)->create(['title' => 'Resource modelling', 'max_points' => 30, 'position' => 0]),
            RubricCriterion::factory()->for($this->assignment)->create(['title' => 'Writing', 'max_points' => 20, 'position' => 1]),
        ];

        $document = Document::factory()->create([
            'assignment_id' => $this->assignment->id,
            'text' => 'My name is Zara Malik (FA23-BSE-777). '.str_repeat('Resources are nouns and verbs are HTTP methods. ', 300),
            'status' => DocumentStatus::Ready,
        ]);
        $this->submission = Submission::factory()->for($this->assignment)->for($this->student, 'student')->late(2)->create();
        $version = SubmissionVersion::factory()->for($this->submission)->create(['document_id' => $document->id]);
        $this->submission->update(['current_version_id' => $version->id]);
    }

    private function draft(array $body = []): TestResponse
    {
        $this->signIn($this->teacher);

        return $this->postJson("/api/v1/submissions/{$this->submission->id}/feedback-draft", $body ?: [
            'scores' => [
                ['criterion_id' => $this->criteria[0]->id, 'points' => 27],
                ['criterion_id' => $this->criteria[1]->id, 'points' => 8],
            ],
        ]);
    }

    private function geminiReturns(string $text): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response([
            'candidates' => [['content' => ['parts' => [['text' => $text]]]]],
        ])]);
    }

    public function test_gemini_draft_is_sanitized_and_never_receives_student_identity(): void
    {
        $this->geminiReturns(json_encode(['feedback' => '**Great** modelling of resources. <script>alert(1)</script>Your writing needs clearer structure and shorter paragraphs overall.']));

        $this->draft()
            ->assertOk()
            ->assertJsonPath('data.source', 'gemini')
            ->assertJsonPath('data.fallback_reason', null)
            ->assertJsonPath('data.draft', 'Great modelling of resources. alert(1)Your writing needs clearer structure and shorter paragraphs overall.');

        Http::assertSent(function (Request $request) {
            $body = $request->body();
            $prompt = json_decode($request['contents'][0]['parts'][0]['text'], true);

            return $request->hasHeader('x-goog-api-key', 'test-key')
                && str_contains($request->url(), 'models/gemini-2.5-flash:generateContent')
                && ! str_contains($body, 'Zara') && ! str_contains($body, 'Malik') && ! str_contains($body, 'FA23-BSE-777')
                && ! str_contains($body, $this->student->email)
                && mb_strlen($prompt['submission_excerpt']) <= 6100
                && $prompt['rubric'][0]['points'] == 27
                && $prompt['assignment_title'] === 'REST API Report';
        });
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.feedback_drafted', 'subject_id' => $this->submission->id]);
    }

    public function test_malformed_answer_falls_back_to_template(): void
    {
        $this->geminiReturns('Sure! Here is some feedback without JSON.');

        $this->draft()
            ->assertOk()
            ->assertJsonPath('data.source', 'template')
            ->assertJsonPath('data.fallback_reason', 'malformed-response');
    }

    public function test_server_error_falls_back_to_template(): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['error' => 'boom'], 500)]);

        $response = $this->draft()->assertOk()
            ->assertJsonPath('data.source', 'template')
            ->assertJsonPath('data.fallback_reason', 'provider-error');

        $draft = $response->json('data.draft');
        $this->assertStringContainsString('You scored 35 out of 50.', $draft);
        $this->assertStringContainsString('Resource modelling (27/30): Excellent work', $draft);
        $this->assertStringContainsString('Writing (8/20): Partly met', $draft);
        $this->assertStringContainsString('2 days late', $draft);
    }

    public function test_timeout_falls_back_to_template(): void
    {
        Http::fake(fn () => throw new ConnectionException('Operation timed out after 20000 milliseconds'));

        $this->draft()->assertOk()
            ->assertJsonPath('data.source', 'template')
            ->assertJsonPath('data.fallback_reason', 'timeout');
    }

    public function test_without_key_or_when_disabled_uses_template_without_calling_gemini(): void
    {
        Http::fake();
        config(['services.gemini.key' => null]);
        $this->draft()->assertOk()->assertJsonPath('data.fallback_reason', 'not-configured');

        config(['services.gemini.key' => 'test-key']);
        app(SettingsService::class)->set('ai_enabled', false);
        $this->draft()->assertOk()->assertJsonPath('data.fallback_reason', 'disabled');

        Http::assertNothingSent();
    }

    public function test_flagged_submission_gets_similarity_note_and_saved_scores_are_used(): void
    {
        Http::fake();
        config(['services.gemini.key' => null]);
        $this->submission->update(['flagged' => true]);
        $this->submission->rubricScores()->create(['criterion_id' => $this->criteria[0]->id, 'points' => 10]);

        $this->signIn($this->teacher);
        $draft = $this->postJson("/api/v1/submissions/{$this->submission->id}/feedback-draft")->assertOk()->json('data.draft');

        $this->assertStringContainsString('Resource modelling (10/30): Not yet met', $draft);
        $this->assertStringContainsString('closely match other work', $draft);
    }

    public function test_feedback_draft_validation_and_authorization(): void
    {
        $this->assertApiError($this->draft(['scores' => [['criterion_id' => 999999, 'points' => 1]]]), 422, 'validation');
        $this->assertApiError($this->draft(['scores' => [['criterion_id' => $this->criteria[1]->id, 'points' => 25]]]), 422, 'validation');
        $this->assertApiError($this->draft(['scores' => 'nope']), 422, 'validation');

        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->postJson("/api/v1/submissions/{$this->submission->id}/feedback-draft"), 403, 'forbidden');

        $this->signIn($this->student);
        $this->assertApiError($this->postJson("/api/v1/submissions/{$this->submission->id}/feedback-draft"), 403, 'forbidden');
    }

    public function test_rubric_suggestion_from_gemini_is_validated_and_scaled(): void
    {
        $this->geminiReturns(json_encode(['criteria' => [
            ['title' => 'Resources', 'description' => 'Clear nouns.', 'max_points' => 6],
            ['title' => 'Status codes', 'description' => 'Correct codes.', 'max_points' => 3],
            ['title' => 'Security', 'description' => null, 'max_points' => 1],
        ]]));
        $this->signIn($this->teacher);

        $response = $this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest")
            ->assertOk()
            ->assertJsonPath('data.source', 'gemini')
            ->assertJsonCount(3, 'data.criteria')
            ->assertJsonPath('data.criteria.0.max_points', 30);

        $this->assertEquals(50, array_sum(array_column($response->json('data.criteria'), 'max_points')));
        $this->assertSame(2, $this->assignment->rubric()->count(), 'suggestions are never saved');
    }

    public function test_rubric_suggestion_falls_back_to_template_by_kind(): void
    {
        $this->geminiReturns(json_encode(['criteria' => [['title' => 'Only one', 'max_points' => 5]]]));
        $this->signIn($this->teacher);

        $response = $this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest")
            ->assertOk()
            ->assertJsonPath('data.source', 'template')
            ->assertJsonPath('data.fallback_reason', 'malformed-response')
            ->assertJsonPath('data.criteria.0.title', 'Understanding and content');
        $this->assertEquals(50, array_sum(array_column($response->json('data.criteria'), 'max_points')));

        $this->assignment->update(['kind' => 'code']);
        $this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest")->assertJsonPath('data.criteria.0.title', 'Correctness');
    }

    public function test_rubric_suggestion_authorization(): void
    {
        $this->signIn(User::factory()->teacher()->create());
        $this->assertApiError($this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest"), 403, 'forbidden');

        $this->signIn(User::factory()->admin()->create());
        $this->assertApiError($this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest"), 403, 'forbidden');

        $this->signIn($this->teacher);
        $this->assertApiError($this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest", ['criteria_count' => 20]), 422, 'validation');
    }

    public function test_ai_endpoints_are_rate_limited(): void
    {
        Http::fake();
        config(['services.gemini.key' => null]);
        $this->signIn($this->teacher);

        for ($i = 0; $i < 20; $i++) {
            $this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest")->assertOk();
        }

        $this->assertApiError($this->postJson("/api/v1/assignments/{$this->assignment->id}/rubric/suggest"), 429, 'rate-limited');
    }
}
