<?php

use App\Http\Controllers\Api\V1\Grading\GradebookController;
use App\Http\Controllers\Api\V1\Grading\GradeController;
use App\Http\Controllers\Api\V1\Submissions\ReceiptController;
use App\Http\Controllers\Api\V1\Submissions\SubmissionController;
use App\Http\Controllers\Api\V1\Submissions\VersionController;
use Illuminate\Support\Facades\Route;

Route::get('receipts/{code}', [ReceiptController::class, 'verify'])
    ->middleware('throttle:receipts')
    ->where('code', '[A-Za-z0-9-]{1,20}')
    ->name('receipts.verify');

Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::get('assignments/{assignment}/submissions', [SubmissionController::class, 'index'])->name('submissions.index');
    Route::get('assignments/{assignment}/my-submission', [SubmissionController::class, 'mine'])->name('submissions.mine');
    Route::post('assignments/{assignment}/submit', [SubmissionController::class, 'store'])
        ->middleware('throttle:uploads')
        ->name('submissions.store');
    Route::post('assignments/{assignment}/release-grades', [GradeController::class, 'releaseAll'])->name('grades.release-all');

    Route::get('submissions/{submission}', [SubmissionController::class, 'show'])->name('submissions.show');
    Route::get('submissions/{submission}/versions', [SubmissionController::class, 'versions'])->name('submissions.versions');
    Route::put('submissions/{submission}/grade', [GradeController::class, 'update'])->name('submissions.grade');
    Route::post('submissions/{submission}/release', [GradeController::class, 'release'])->name('submissions.release');

    Route::get('versions/{version}/download', [VersionController::class, 'download'])->name('versions.download');
    Route::get('versions/{version}/text', [VersionController::class, 'text'])->name('versions.text');
    Route::get('versions/{version}/receipt', [VersionController::class, 'receipt'])->name('versions.receipt');

    Route::get('courses/{course}/gradebook', [GradebookController::class, 'show'])->name('gradebook.show');
    Route::get('courses/{course}/gradebook/export', [GradebookController::class, 'export'])->name('gradebook.export');
});
