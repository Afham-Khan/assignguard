<?php

namespace Tests\Feature\Similarity;

use App\Enums\DocumentStatus;
use App\Jobs\ProcessReferenceDocument;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Document;
use App\Models\ReferenceDocument;
use App\Models\SimilarityMatch;
use App\Models\User;
use App\Services\Similarity\SimilarityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\Support\CreatesSubmissions;
use Tests\TestCase;

class CandidateSearchTest extends TestCase
{
    use CreatesSubmissions, RefreshDatabase;

    private Course $course;

    private Assignment $assignment;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Notification::fake();
        $this->course = $this->teacherCourse();
        $this->assignment = Assignment::factory()->for($this->course)->create();
    }

    private function reference(string $fixture, ?Assignment $assignment): ReferenceDocument
    {
        $path = "references/{$this->course->id}/".$fixture.'.txt';
        Storage::disk('local')->put($path, $this->fixture($fixture));
        $document = Document::factory()->reference()->pending()->create([
            'course_id' => $this->course->id, 'assignment_id' => $assignment?->id, 'text' => null,
        ]);

        return ReferenceDocument::factory()->for($this->course)->create([
            'assignment_id' => $assignment?->id, 'original_name' => 'source.txt', 'path' => $path, 'document_id' => $document->id,
        ]);
    }

    public function test_candidate_query_only_returns_latest_versions_of_other_students_and_course_references(): void
    {
        $studentA = $this->enrolledStudent($this->course);
        $source = $this->submitAndProcess($this->assignment, $studentA, $this->fixture('essay_01'));
        $sourceDoc = $source->currentVersion()->first()->document_id;
        $this->submitAndProcess(Assignment::factory()->for($this->course)->create(), $studentA, $this->fixture('essay_01'));
        $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('unrelated_green'));

        $copierStudent = $this->enrolledStudent($this->course);
        $firstDraft = $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('essay_02'));
        $oldDoc = $firstDraft->currentVersion()->first()->document_id;
        $latest = $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('essay_01'));
        $latestDoc = Document::find($latest->currentVersion()->first()->document_id);

        $courseReference = $this->reference('essay_02', null);
        ProcessReferenceDocument::dispatchSync($courseReference);
        $otherCourseReference = ReferenceDocument::factory()->create(['document_id' => Document::factory()->create()->id]);

        $service = app(SimilarityService::class);
        $ids = $service->candidateDocumentIds($latestDoc, $latest, $this->assignment);

        $this->assertSame([$sourceDoc, $courseReference->fresh()->document_id], $ids, 'identical essay first, then the reference');
        $this->assertNotContains($oldDoc, $ids);
        $this->assertNotContains($otherCourseReference->document_id, $ids);

        $plan = collect(DB::select('EXPLAIN '.$service->candidateQuery($latestDoc, $latest, $this->assignment)->toRawSql()))
            ->pluck('QUERY PLAN')->implode("\n");
        $this->assertStringContainsString('fingerprints_document_id_index', $plan);
    }

    public function test_reference_document_is_indexed_and_compared_with_latest_submissions(): void
    {
        $copier = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_02'));
        $honest = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('unrelated_green'));
        $reference = $this->reference('essay_01', $this->assignment);

        ProcessReferenceDocument::dispatchSync($reference);

        $document = Document::find($reference->document_id);
        $this->assertSame(DocumentStatus::Ready, $document->status);
        $this->assertGreaterThan(0, $document->fingerprint_count);

        $match = SimilarityMatch::sole();
        $this->assertTrue($match->isAgainstReference());
        $this->assertTrue($match->involves($copier));
        $this->assertTrue($copier->fresh()->flagged);
        $this->assertFalse($honest->fresh()->flagged);

        // A student who submits after the reference was added is compared with it by their own job.
        $late = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $this->assertSame(100.0, (float) $late->fresh()->similarity_score);
    }

    public function test_course_wide_reference_covers_every_similarity_enabled_assignment(): void
    {
        $second = Assignment::factory()->for($this->course)->create();
        $disabled = Assignment::factory()->for($this->course)->create(['similarity_enabled' => false]);
        $a = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_04'));
        $b = $this->submitAndProcess($second, $this->enrolledStudent($this->course), $this->fixture('essay_04'));
        $this->submitAndProcess($disabled, $this->enrolledStudent($this->course), $this->fixture('essay_04'));

        ProcessReferenceDocument::dispatchSync($this->reference('essay_04', null));

        $this->assertSame(2, SimilarityMatch::count());
        $this->assertTrue($a->fresh()->flagged);
        $this->assertTrue($b->fresh()->flagged);
        $this->assertSame([$this->assignment->id, $second->id], SimilarityMatch::orderBy('assignment_id')->pluck('assignment_id')->all());
    }

    public function test_missing_reference_file_creates_a_failed_document_and_no_matches(): void
    {
        $otherCourse = Course::factory()->for(User::factory()->teacher(), 'teacher')->create();
        $reference = ReferenceDocument::factory()->for($otherCourse)->create(['original_name' => 'x.txt', 'path' => 'missing.txt']);

        ProcessReferenceDocument::dispatchSync($reference);

        $this->assertSame(DocumentStatus::Failed, Document::find($reference->fresh()->document_id)->status);
        $this->assertSame(0, SimilarityMatch::count());
    }
}
