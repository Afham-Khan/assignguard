<?php

namespace App\Services;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Submission;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Course gradebook (students × assignments), CSV export and per-assignment statistics. */
class GradebookService
{
    /** Cells starting with these characters are executed as formulas by spreadsheet apps. */
    private const FORMULA_PREFIXES = ['=', '+', '-', '@', "\t", "\r"];

    public function matrix(Course $course): array
    {
        // Only what students can see: drafts and scheduled (publish_at in the future) assignments stay out.
        $assignments = $course->assignments()
            ->visibleToStudents()
            ->orderByRaw('due_at ASC NULLS LAST')
            ->orderBy('id')
            ->get();

        $students = $course->students()->orderBy('name')->get();

        $all = Submission::query()->whereIn('assignment_id', $assignments->modelKeys())->get();
        $submissions = $all->groupBy('student_id')
            ->map->keyBy('assignment_id');

        $rows = $students->map(function ($student) use ($assignments, $submissions) {
            $mine = $submissions->get($student->id, collect());
            $cells = $assignments->map(fn (Assignment $a) => $this->cell($a, $mine->get($a->id), $student->pivot->joined_at))->values();

            $earned = $cells->whereNotNull('final_score')->sum('final_score');
            $possible = $cells->whereNotNull('final_score')->sum('max_points');

            return [
                'id' => $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'student_no' => $student->student_no,
                'cells' => $cells->all(),
                'total' => [
                    'earned' => round($earned, 2),
                    'possible' => round($possible, 2),
                    'percent' => $possible > 0 ? round($earned / $possible * 100, 1) : null,
                ],
            ];
        });

        return [
            'course' => ['id' => $course->id, 'code' => $course->code, 'title' => $course->title],
            'assignments' => $assignments->map(fn (Assignment $a) => [
                'id' => $a->id,
                'title' => $a->title,
                'status' => $a->status,
                'due_at' => $a->due_at?->toIso8601ZuluString(),
                'max_points' => (float) $a->max_points,
                'average' => ($graded = $all->where('assignment_id', $a->id)->whereNotNull('final_score'))->isNotEmpty()
                    ? round((float) $graded->avg('final_score'), 2)
                    : null,
            ])->values()->all(),
            'students' => $rows->values()->all(),
        ];
    }

    public function exportCsv(Course $course): StreamedResponse
    {
        $matrix = $this->matrix($course);
        $filename = $course->code.'-gradebook-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($matrix) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");

            $this->writeRow($out, [
                'Student No', 'Name', 'Email',
                ...array_map(fn (array $a) => "{$a['title']} (/{$a['max_points']})", $matrix['assignments']),
                'Earned', 'Possible', 'Percent',
            ]);

            foreach ($matrix['students'] as $student) {
                $this->writeRow($out, [
                    $student['student_no'], $student['name'], $student['email'],
                    ...array_map(fn (array $cell) => $cell['final_score'] ?? $cell['status'], $student['cells']),
                    $student['total']['earned'], $student['total']['possible'], $student['total']['percent'],
                ]);
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Per-assignment progress, grades and similarity — Query Builder aggregates with CASE buckets. */
    public function assignmentStats(Assignment $assignment): array
    {
        $enrolled = DB::table('course_student')->where('course_id', $assignment->course_id)->count();

        $totals = DB::table('submissions')
            ->where('assignment_id', $assignment->id)
            ->selectRaw('COUNT(*) AS submitted')
            ->selectRaw('COUNT(*) FILTER (WHERE is_late) AS late')
            ->selectRaw('COUNT(graded_at) AS graded')
            ->selectRaw('COUNT(released_at) AS released')
            ->selectRaw('COUNT(*) FILTER (WHERE flagged) AS flagged')
            ->selectRaw('AVG(final_score) AS average_final')
            ->selectRaw('AVG(similarity_score) AS average_similarity')
            ->first();

        $maxPoints = max((float) $assignment->max_points, 0.01);

        // Enrolled students with no submission; those who joined after it closed are not_required, not missing.
        $withoutSubmission = DB::table('course_student')
            ->where('course_student.course_id', $assignment->course_id)
            ->whereNotExists(fn ($q) => $q->from('submissions')
                ->whereColumn('submissions.student_id', 'course_student.student_id')
                ->where('submissions.assignment_id', $assignment->id));
        $notRequired = $assignment->closesAt()
            ? (clone $withoutSubmission)->where('course_student.joined_at', '>', $assignment->closesAt())->count()
            : 0;

        return [
            'enrolled' => $enrolled,
            'submitted' => (int) $totals->submitted,
            'on_time' => (int) $totals->submitted - (int) $totals->late,
            'late' => (int) $totals->late,
            'missing' => $withoutSubmission->count() - $notRequired,
            'not_required' => $notRequired,
            'graded' => (int) $totals->graded,
            'released' => (int) $totals->released,
            'flagged' => (int) $totals->flagged,
            'max_points' => (float) $assignment->max_points,
            'average_final' => $totals->average_final !== null ? round((float) $totals->average_final, 2) : null,
            'average_similarity' => $totals->average_similarity !== null ? round((float) $totals->average_similarity, 1) : null,
            'score_distribution' => $this->buckets($assignment, "final_score / {$maxPoints} * 100", 'final_score'),
            'similarity_distribution' => $this->buckets($assignment, 'similarity_score', 'similarity_score'),
        ];
    }

    /** Ten 10-point buckets (0–9, 10–19, …, 90–100) of a percentage expression. */
    private function buckets(Assignment $assignment, string $percentExpression, string $column): array
    {
        $counts = DB::table('submissions')
            ->where('assignment_id', $assignment->id)
            ->whereNotNull($column)
            ->selectRaw("LEAST(FLOOR(({$percentExpression}) / 10), 9)::int AS bucket, COUNT(*) AS total")
            ->groupBy('bucket')
            ->pluck('total', 'bucket');

        return collect(range(0, 9))->map(fn (int $b) => [
            'range' => $b === 9 ? '90-100' : ($b * 10).'-'.($b * 10 + 9),
            'count' => (int) ($counts[$b] ?? 0),
        ])->all();
    }

    private function cell(Assignment $assignment, ?Submission $submission, ?string $joinedAt): array
    {
        $status = match (true) {
            $submission !== null => $submission->status->value,
            ! $assignment->isOver() => 'pending',
            $assignment->isRequiredFor($joinedAt) => 'missing',
            default => 'not_required',
        };

        return [
            'assignment_id' => $assignment->id,
            'status' => $status,
            'final_score' => $submission?->final_score !== null ? (float) $submission->final_score : null,
            'max_points' => (float) $assignment->max_points,
            'is_late' => (bool) $submission?->is_late,
            'released' => (bool) $submission?->isReleased(),
        ];
    }

    /** @param resource $handle */
    private function writeRow($handle, array $cells): void
    {
        fputcsv($handle, array_map(fn ($value) => $this->safeCell($value), $cells), escape: '');
    }

    private function safeCell(mixed $value): string
    {
        $value = (string) ($value ?? '');

        return $value !== '' && in_array($value[0], self::FORMULA_PREFIXES, true) && ! is_numeric($value)
            ? "'".$value
            : $value;
    }
}
