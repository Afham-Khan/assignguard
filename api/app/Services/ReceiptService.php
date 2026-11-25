<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\SubmissionVersion;

/** Tamper-evident receipts: every version has a receipt code + SHA-256 that anyone can verify publicly. */
class ReceiptService
{
    public function __construct(private readonly SettingsService $settings) {}

    /** Full receipt for the owner student, the course teacher or an admin. */
    public function receiptFor(SubmissionVersion $version): array
    {
        $version->loadMissing('submission.student', 'submission.assignment.course');
        $submission = $version->submission;
        $assignment = $submission->assignment;

        return [
            'receipt_code' => $version->receipt_code,
            'version_no' => $version->version_no,
            'original_name' => $version->original_name,
            'size' => $version->size,
            'sha256' => $version->sha256,
            'submitted_at' => $version->submitted_at->toIso8601ZuluString(),
            'is_late' => $assignment->due_at !== null && $version->submitted_at->gt($assignment->due_at),
            'student' => [
                'name' => $submission->student->name,
                'student_no' => $submission->student->student_no,
            ],
            'course' => ['code' => $assignment->course->code, 'title' => $assignment->course->title],
            'assignment' => [
                'id' => $assignment->id,
                'title' => $assignment->title,
                'due_at' => $assignment->due_at?->toIso8601ZuluString(),
            ],
            'institution' => $this->settings->get('institution_name'),
            'verify_url' => rtrim(config('app.frontend_url'), '/')."/verify/{$version->receipt_code}",
        ];
    }

    /** Public verification: proves a receipt exists without revealing the file or the student's name. */
    public function verify(string $code): array
    {
        $version = SubmissionVersion::query()
            ->with('submission.student', 'submission.assignment.course')
            ->where('receipt_code', SubmissionVersion::normalizeReceiptCode($code))
            ->first();

        if ($version === null) {
            throw new BusinessRuleException('not-found', 'No submission matches this receipt code.', 404);
        }

        $assignment = $version->submission->assignment;

        return [
            'valid' => true,
            'receipt_code' => $version->receipt_code,
            'version_no' => $version->version_no,
            'sha256' => $version->sha256,
            'submitted_at' => $version->submitted_at->toIso8601ZuluString(),
            'student_initials' => $version->submission->student->initials(),
            'course' => ['code' => $assignment->course->code, 'title' => $assignment->course->title],
            'assignment' => ['title' => $assignment->title],
            'institution' => $this->settings->get('institution_name'),
        ];
    }
}
