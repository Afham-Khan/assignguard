<?php

use App\Http\Controllers\Api\V1\Ai\AiController;
use App\Http\Controllers\Api\V1\Similarity\ReviewQueueController;
use App\Http\Controllers\Api\V1\Similarity\SimilarityController;
use Illuminate\Support\Facades\Route;

// Similarity results name two students: staff only (role), then ownership (policies).
Route::middleware(['auth:sanctum', 'active', 'role:teacher,admin'])->group(function () {
    Route::get('assignments/{assignment}/similarity', [SimilarityController::class, 'index'])->name('similarity.index');
    Route::post('assignments/{assignment}/similarity/recheck', [SimilarityController::class, 'recheck'])
        ->middleware('throttle:3,1')->name('similarity.recheck');
    Route::get('similarity/{match}', [SimilarityController::class, 'show'])->name('similarity.show');
    Route::put('similarity/{match}/review', [SimilarityController::class, 'review'])->name('similarity.review');

    Route::get('review-queue', ReviewQueueController::class)->middleware('role:teacher')->name('similarity.review-queue');

    Route::post('submissions/{submission}/feedback-draft', [AiController::class, 'feedbackDraft'])
        ->middleware('throttle:ai')->name('ai.feedback-draft');
    Route::post('assignments/{assignment}/rubric/suggest', [AiController::class, 'suggestRubric'])
        ->middleware('throttle:ai')->name('ai.rubric-suggest');
});
