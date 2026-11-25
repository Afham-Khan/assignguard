<?php

namespace Database\Seeders;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Enums\FeedbackSource;
use App\Enums\SimilarityStatus;
use App\Enums\SubmissionStatus;
use App\Jobs\ProcessSubmissionVersion;
use App\Models\Assignment;
use App\Models\Document;
use App\Models\RubricCriterion;
use App\Models\Submission;
use App\Models\SubmissionVersion;
use App\Models\User;
use App\Services\Ai\FeedbackContext;
use App\Services\Ai\TemplateFeedbackDrafter;
use App\Services\Similarity\DocumentIndexer;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use ZipArchive;

/**
 * Real submissions for the demo: files on the private disk, versions with receipts, some late, some graded
 * and released, then the similarity pipeline run synchronously so matches and flags exist.
 * Idempotent: a student who already has a submission for an assignment is never touched again.
 */
class SubmissionDemoSeeder extends Seeder
{
    /** SE-312 A2 plan: student no suffix => [hours relative to due (negative = early) per version, file type]. */
    private const A2_PLAN = [
        '001' => [[-120, -30], 'docx'], '002' => [[-50], 'txt'], '003' => [[-6], 'txt'], '004' => [[-3], 'docx'],
        '005' => [[-70], 'txt'], '006' => [[-20], 'txt'], '007' => [[-40], 'txt'], '008' => [[-26], 'docx'],
        '009' => [[-90], 'txt'], '010' => [[-100, -12], 'txt'], '011' => [[-60], 'docx'], '012' => [[-45], 'txt'],
        '013' => [[-33], 'txt'], '014' => [[-15], 'txt'], '015' => [[5], 'txt'], '016' => [[11], 'docx'],
        '017' => [[20], 'txt'], '018' => [[-8], 'txt'], '019' => [[-4], 'txt'], '020' => [[-2], 'txt'],
    ];

    /** A2 grades: student no suffix => [rubric fraction per criterion, released?]. Flagged students are left ungraded. */
    private const A2_GRADES = [
        '009' => [[0.9, 0.8, 0.8, 0.9], true],
        '011' => [[0.7, 0.9, 0.6, 0.8], true],
        '013' => [[0.8, 0.7, 0.9, 0.7], true],
        '012' => [[0.6, 0.7, 0.8, 0.6], false],
        '015' => [[0.8, 0.8, 0.7, 0.9], false],
    ];

    /** Lab 3 grades (closed lab): everyone except the two copied pairs' copiers is graded and released. */
    private const LAB3_GRADES = [
        '001' => [0.9, 0.8, 0.9], '003' => [0.8, 0.9, 0.7], '004' => [1.0, 0.8, 0.6],
        '005' => [0.9, 1.0, 1.0], '007' => [0.6, 0.7, 0.8],
    ];

    public function run(TemplateFeedbackDrafter $feedback): void
    {
        $a2 = $this->assignment('WEBENG26', 'A2: REST API Design Report');
        $lab3 = $this->assignment('DSTRUC26', 'Lab 3: Linked List Implementation');

        if (! $a2 || ! $lab3) {
            $this->command?->warn('Run DemoSeeder first: the SE-312 and CS-221 demo assignments are missing.');

            return;
        }

        $essays = require database_path('seeders/data/se312_a2_essays.php');
        foreach (self::A2_PLAN as $no => [$hours, $type]) {
            $texts = (array) $essays[$no];
            $this->submit($a2, $this->student($no), array_map(fn (string $text, int $h) => [
                'content' => $type === 'docx' ? $this->docx($text) : $text,
                'name' => 'A2_REST_API_Report.'.$type,
                'mime' => $type === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'text/plain',
                'hours' => $h,
            ], $texts, $hours));
        }

        $code = require database_path('seeders/data/cs221_lab3_code.php');
        $code['006'] = $code['004'];   // byte-identical copy: same sha256
        foreach ($code as $no => [$name, $source]) {
            $this->submit($lab3, $this->student($no), [[
                'content' => $source, 'name' => $name, 'mime' => 'text/plain', 'hours' => -30 - (int) $no * 5,
            ]]);
        }

        $this->process(collect([$a2, $lab3]));

        foreach (self::A2_GRADES as $no => [$fractions, $released]) {
            $this->grade($a2, $this->student($no), $fractions, $released, $feedback);
        }
        foreach (self::LAB3_GRADES as $no => $fractions) {
            $this->grade($lab3, $this->student($no), $fractions, true, $feedback);
        }

        $this->report(collect([$a2, $lab3]));
    }

    private function assignment(string $joinCode, string $title): ?Assignment
    {
        return Assignment::query()
            ->whereHas('course', fn ($q) => $q->where('join_code', $joinCode))
            ->where('title', $title)
            ->with(['course', 'rubric'])
            ->first();
    }

    private function student(string $no): User
    {
        return User::query()->where('email', 'student'.substr($no, 1).'@assignguard.test')->firstOrFail();
    }

    /** @param  list<array{content: string, name: string, mime: string, hours: int}>  $versions */
    private function submit(Assignment $assignment, User $student, array $versions): void
    {
        if (Submission::query()->where('assignment_id', $assignment->id)->where('student_id', $student->id)->exists()) {
            return;
        }

        DB::transaction(function () use ($assignment, $student, $versions) {
            $times = array_map(fn (array $v) => $this->at($assignment, $v['hours']), $versions);
            $last = end($times);
            $lateDays = $last->gt($assignment->due_at) ? (int) ceil($assignment->due_at->diffInSeconds($last) / 86400) : 0;

            $submission = Submission::create([
                'assignment_id' => $assignment->id,
                'student_id' => $student->id,
                'status' => SubmissionStatus::Submitted,
                'attempts' => count($versions),
                'first_submitted_at' => $times[0],
                'last_submitted_at' => $last,
                'is_late' => $lateDays > 0,
                'late_days' => $lateDays,
                'similarity_status' => SimilarityStatus::Pending,
            ]);

            foreach ($versions as $i => $version) {
                $no = $i + 1;
                $extension = pathinfo($version['name'], PATHINFO_EXTENSION);
                $path = "submissions/{$assignment->id}/{$student->id}/v{$no}-seed.{$extension}";
                Storage::disk(DocumentIndexer::DISK)->put($path, $version['content']);

                $document = Document::create([
                    'source' => DocumentSource::Submission,
                    'course_id' => $assignment->course_id,
                    'assignment_id' => $assignment->id,
                    'status' => DocumentStatus::Pending,
                ]);

                $created = $submission->versions()->create([
                    'version_no' => $no,
                    'original_name' => $version['name'],
                    'path' => $path,
                    'mime' => $version['mime'],
                    'size' => strlen($version['content']),
                    'sha256' => hash('sha256', $version['content']),
                    'receipt_code' => SubmissionVersion::generateReceiptCode(),
                    'document_id' => $document->id,
                    'submitted_at' => $times[$i],
                    'ip' => '10.20.30.'.(40 + $no),
                ]);
            }

            $submission->update(['current_version_id' => $created->id]);
        });
    }

    /** Submission time relative to the due date, never in the future. */
    private function at(Assignment $assignment, int $hours): Carbon
    {
        return Carbon::instance($assignment->due_at)->addHours($hours)->min(now()->subMinutes(30));
    }

    /** Run the real pipeline (extract → fingerprint → compare) for every unprocessed version, oldest first. */
    private function process(Collection $assignments): void
    {
        SubmissionVersion::query()
            ->whereHas('submission', fn ($q) => $q->whereIn('assignment_id', $assignments->pluck('id')))
            ->whereHas('document', fn ($q) => $q->where('status', DocumentStatus::Pending->value))
            ->orderBy('submitted_at')
            ->get()
            ->each(fn (SubmissionVersion $version) => ProcessSubmissionVersion::dispatchSync($version));
    }

    /** @param  list<float>  $fractions */
    private function grade(Assignment $assignment, User $student, array $fractions, bool $release, TemplateFeedbackDrafter $feedback): void
    {
        $submission = Submission::query()->where('assignment_id', $assignment->id)->where('student_id', $student->id)->first();
        if ($submission === null || $submission->graded_at !== null) {
            return;
        }

        $criteria = $assignment->rubric->values()->map(fn (RubricCriterion $c, int $i) => [
            'id' => $c->id,
            'title' => $c->title,
            'description' => $c->description,
            'max_points' => (float) $c->max_points,
            'points' => round((float) $c->max_points * ($fractions[$i] ?? 0.7)),
        ]);
        $raw = (float) $criteria->sum('points');
        $penalty = min($raw, round($raw * $submission->late_days * (float) $assignment->late_penalty_per_day / 100, 2));

        $text = $feedback->draft(new FeedbackContext(
            assignmentTitle: $assignment->title,
            instructions: $assignment->instructions,
            maxPoints: (float) $assignment->max_points,
            criteria: $criteria->map(fn (array $c) => collect($c)->except('id')->all())->all(),
            rawScore: $raw,
            submissionText: '',
            isLate: $submission->is_late,
            lateDays: $submission->late_days,
            latePenaltyPerDay: (float) $assignment->late_penalty_per_day,
        ));

        DB::transaction(function () use ($submission, $assignment, $criteria, $raw, $penalty, $text, $release) {
            foreach ($criteria as $criterion) {
                $submission->rubricScores()->updateOrCreate(['criterion_id' => $criterion['id']], ['points' => $criterion['points']]);
            }

            $gradedAt = Carbon::instance($submission->last_submitted_at)->addDay()->min(now()->subMinutes(10));
            $submission->update([
                'status' => $release ? SubmissionStatus::Returned : SubmissionStatus::Graded,
                'raw_score' => $raw,
                'penalty' => $penalty,
                'final_score' => $raw - $penalty,
                'feedback' => $text,
                'feedback_source' => FeedbackSource::Template,
                'graded_by' => $assignment->course->teacher_id,
                'graded_at' => $gradedAt,
                'released_at' => $release ? $gradedAt : null,
            ]);
        });
    }

    private function docx(string $text): string
    {
        $paragraphs = collect(preg_split('/\n\s*\n/', trim($text)))
            ->map(fn (string $p) => '<w:p><w:r><w:t xml:space="preserve">'.htmlspecialchars(trim($p), ENT_XML1).'</w:t></w:r></w:p>')
            ->implode('');

        $file = tempnam(sys_get_temp_dir(), 'ag-docx-');
        $zip = new ZipArchive;
        $zip->open($file, ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
        $zip->addFromString('word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'.$paragraphs.'</w:body></w:document>');
        $zip->close();

        $bytes = (string) file_get_contents($file);
        @unlink($file);

        return $bytes;
    }

    private function report(Collection $assignments): void
    {
        $rows = Submission::query()
            ->whereIn('assignment_id', $assignments->pluck('id'))
            ->with(['student:id,name', 'assignment:id,title'])
            ->orderByDesc('similarity_score')
            ->get()
            ->filter(fn (Submission $s) => (float) $s->similarity_score >= 25)
            ->map(fn (Submission $s) => [$s->assignment->title, $s->student->name, $s->similarity_score, $s->flagged ? 'flagged' : 'watch'])
            ->values()
            ->all();

        $this->command?->table(['Assignment', 'Student', 'Score', 'Band'], $rows);
    }
}
