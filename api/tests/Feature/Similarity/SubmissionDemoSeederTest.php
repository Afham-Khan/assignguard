<?php

namespace Tests\Feature\Similarity;

use App\Models\Assignment;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Database\Seeders\SubmissionDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SubmissionDemoSeederTest extends TestCase
{
    use RefreshDatabase;

    private function flaggedNames(string $title): array
    {
        return Submission::query()
            ->whereHas('assignment', fn ($q) => $q->where('title', $title))
            ->flagged()
            ->with('student:id,email')
            ->get()
            ->pluck('student.email')
            ->sort()
            ->values()
            ->all();
    }

    public function test_demo_submissions_flag_exactly_the_copied_pairs_and_are_idempotent(): void
    {
        Storage::fake('local');
        Notification::fake();

        $this->seed([DemoSeeder::class, SubmissionDemoSeeder::class]);

        $watch = Submission::whereBelongsTo(Assignment::where('title', 'A2: REST API Design Report')->sole())
            ->whereIn('student_id', User::whereIn('email', ['student05@assignguard.test', 'student06@assignguard.test'])->pluck('id'))->get();
        $this->assertTrue($watch->every(fn (Submission $s) => $s->similarity_score >= 25 && ! $s->flagged), 'two shared paragraphs land in the watch band');
        $a2 = Assignment::where('title', 'A2: REST API Design Report')->firstOrFail();
        $this->assertSame(20, $a2->submissions()->count());
        $this->assertSame(0, $a2->submissions()->where('similarity_status', '!=', 'done')->count());
        $this->assertSame(
            ['student01@assignguard.test', 'student02@assignguard.test', 'student03@assignguard.test', 'student04@assignguard.test'],
            $this->flaggedNames('A2: REST API Design Report'),
        );
        $this->assertSame(3, $a2->submissions()->where('is_late', true)->count());
        $this->assertSame(3, $a2->submissions()->released()->count());

        $starterPasted = Submission::whereBelongsTo($a2)->whereIn('student_id', User::whereIn('email', ['student07@assignguard.test', 'student08@assignguard.test'])->pluck('id'))->get();
        $this->assertTrue($starterPasted->every(fn (Submission $s) => (float) $s->similarity_score < 25));

        $this->assertSame(
            ['student01@assignguard.test', 'student02@assignguard.test', 'student04@assignguard.test', 'student06@assignguard.test'],
            $this->flaggedNames('Lab 3: Linked List Implementation'),
        );

        $matches = SimilarityMatch::count();
        $this->seed(SubmissionDemoSeeder::class);
        $this->assertSame(20, $a2->submissions()->count());
        $this->assertSame($matches, SimilarityMatch::count());
    }
}
