<?php

namespace Tests\Feature\Jobs;

use App\Enums\DocumentStatus;
use App\Enums\MatchReview;
use App\Enums\SimilarityStatus;
use App\Jobs\ProcessSubmissionVersion;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Document;
use App\Models\SimilarityMatch;
use App\Notifications\HighSimilarityDetected;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\Support\CreatesSubmissions;
use Tests\TestCase;

class ProcessSubmissionVersionTest extends TestCase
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
        $this->assignment = Assignment::factory()->for($this->course)->create([
            'starter_text' => $this->fixture('question_starter'),
        ]);
    }

    public function test_copied_pairs_are_flagged_and_originals_are_not(): void
    {
        $s1 = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $s2 = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_02'));
        $s3 = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_03'));
        $s4 = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_04'));
        $green = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('unrelated_green'));

        [$s1, $s2, $s3, $s4, $green] = array_map(fn ($s) => $s->fresh(), [$s1, $s2, $s3, $s4, $green]);

        $this->assertTrue($s1->flagged);
        $this->assertTrue($s2->flagged);
        $this->assertGreaterThan(70, (float) $s2->similarity_score);
        $this->assertFalse($s3->flagged, 'two copied paragraphs sit in the watch band, below 40');
        $this->assertGreaterThanOrEqual(25, (float) $s3->similarity_score);
        $this->assertEquals((float) $s3->similarity_score, (float) $s4->similarity_score);
        $this->assertFalse($green->flagged);
        $this->assertSame(SimilarityStatus::Done, $green->similarity_status);
        $this->assertLessThan(25, (float) $green->similarity_score);

        $pair = SimilarityMatch::query()->forSubmission($s2->id)->orderByDesc('score')->first();
        $this->assertTrue($pair->involves($s1));
        $this->assertLessThan($pair->document_b_id, $pair->document_a_id);
        $this->assertNotEmpty($pair->passages);
        $this->assertSame(MatchReview::Pending, $pair->review_status);

        $document = Document::find($s1->currentVersion()->first()->document_id);
        $this->assertSame(DocumentStatus::Ready, $document->status);
        $this->assertSame($document->fingerprint_count, DB::table('fingerprints')->where('document_id', $document->id)->count());

        Notification::assertSentTo($this->course->teacher, HighSimilarityDetected::class, 2);
    }

    public function test_starter_text_is_excluded(): void
    {
        $a = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_05'));
        $b = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_06'));

        $this->assertFalse($a->fresh()->flagged);
        $this->assertFalse($b->fresh()->flagged);
        $this->assertSame(0, SimilarityMatch::count());
        $this->assertEquals(0.0, (float) $b->fresh()->similarity_score);
    }

    public function test_new_version_removes_matches_of_the_superseded_version(): void
    {
        $source = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $copierStudent = $this->enrolledStudent($this->course);
        $copier = $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('essay_02'));
        $this->assertTrue($copier->fresh()->flagged);
        $this->assertSame(1, SimilarityMatch::count());

        $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('unrelated_green'));

        $this->assertSame(0, SimilarityMatch::count());
        $this->assertFalse($copier->fresh()->flagged);
        $this->assertFalse($source->fresh()->flagged);
        $this->assertEquals(0.0, (float) $source->fresh()->similarity_score);
    }

    public function test_teacher_is_notified_once_per_flagged_state(): void
    {
        $teacher = $this->course->teacher;
        $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $copierStudent = $this->enrolledStudent($this->course);
        $copier = $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('essay_02'));

        $match = SimilarityMatch::sole();
        Notification::assertSentToTimes($teacher, HighSimilarityDetected::class, 2);
        Notification::assertSentTo($teacher, HighSimilarityDetected::class,
            fn (HighSimilarityDetected $n) => $n->submission->id === $copier->id
                && $n->toArray($teacher)['url'] === "/similarity/{$match->id}");
        $this->assertNotNull($copier->fresh()->flag_notified_at);

        // Re-uploading the same copied text: flagged again, but the teacher already knows.
        $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('essay_02'));
        $this->assertTrue($copier->fresh()->flagged);
        Notification::assertSentToTimes($teacher, HighSimilarityDetected::class, 2);

        // A clean version clears the flag (and the notified marker) for both sides of the pair.
        $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('unrelated_green'));
        $this->assertFalse($copier->fresh()->flagged);
        $this->assertNull($copier->fresh()->flag_notified_at);

        // Copying again later is a new flagged state: notify again.
        $this->submitAndProcess($this->assignment, $copierStudent, $this->fixture('essay_02'));
        $this->assertTrue($copier->fresh()->flagged);
        Notification::assertSentToTimes($teacher, HighSimilarityDetected::class, 4);
    }

    public function test_reprocessing_is_idempotent(): void
    {
        $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $version = $this->submitText($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_02'));
        ProcessSubmissionVersion::dispatchSync($version);
        $before = SimilarityMatch::sole()->only(['id', 'score', 'passages']);
        $fingerprints = DB::table('fingerprints')->count();

        ProcessSubmissionVersion::dispatchSync($version->fresh());

        $this->assertSame($before, SimilarityMatch::sole()->only(['id', 'score', 'passages']));
        $this->assertSame($fingerprints, DB::table('fingerprints')->count());
        Notification::assertSentToTimes($this->course->teacher, HighSimilarityDetected::class, 2);
    }

    public function test_empty_submission_is_skipped_with_reason(): void
    {
        $submission = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), 'Too short to compare.');

        $this->assertSame(SimilarityStatus::Skipped, $submission->similarity_status);
        $document = Document::find($submission->currentVersion()->first()->document_id);
        $this->assertSame(DocumentStatus::Empty, $document->status);
        $this->assertStringContainsString('at least 30', $document->error);
        $this->assertSame(0, $document->fingerprint_count);
    }

    public function test_unreadable_file_fails_with_reason(): void
    {
        $submission = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), 'not really a pdf', 'report.pdf');

        $this->assertSame(SimilarityStatus::Failed, $submission->similarity_status);
        $this->assertSame(DocumentStatus::Failed, Document::find($submission->currentVersion()->first()->document_id)->status);
    }

    public function test_exact_duplicate_file_is_a_100_percent_match_even_without_text(): void
    {
        $bytes = '%PDF-1.4 scanned image only';
        $a = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $bytes, 'scan.pdf');
        $b = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $bytes, 'scan.pdf');

        $match = SimilarityMatch::sole();
        $this->assertEquals(100.0, (float) $match->score);
        $this->assertTrue($a->fresh()->flagged);
        $this->assertTrue($b->fresh()->flagged);
        $this->assertSame(SimilarityStatus::Done, $b->fresh()->similarity_status);
    }

    public function test_similarity_disabled_indexes_but_skips_comparison(): void
    {
        $this->assignment->update(['similarity_enabled' => false]);
        $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $b = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_02'));

        $this->assertSame(SimilarityStatus::Skipped, $b->similarity_status);
        $this->assertSame(0, SimilarityMatch::count());
        $this->assertGreaterThan(0, DB::table('fingerprints')->count());
    }

    public function test_submissions_of_other_assignments_are_never_compared(): void
    {
        $other = Assignment::factory()->for($this->course)->create();
        $this->submitAndProcess($other, $this->enrolledStudent($this->course), $this->fixture('essay_01'));
        $b = $this->submitAndProcess($this->assignment, $this->enrolledStudent($this->course), $this->fixture('essay_02'));

        $this->assertFalse($b->fresh()->flagged);
        $this->assertSame(0, SimilarityMatch::count());
    }

    public function test_code_assignment_catches_renamed_copy(): void
    {
        $assignment = Assignment::factory()->for($this->course)->code()->create();
        $a = $this->submitAndProcess($assignment, $this->enrolledStudent($this->course), $this->fixture('code_01'), 'sort.py');
        $b = $this->submitAndProcess($assignment, $this->enrolledStudent($this->course), $this->fixture('code_02'), 'sort.py');
        $c = $this->submitAndProcess($assignment, $this->enrolledStudent($this->course), $this->fixture('code_03'), 'search.py');

        $this->assertTrue($b->fresh()->flagged);
        $this->assertTrue($a->fresh()->flagged);
        $this->assertFalse($c->fresh()->flagged);
    }
}
