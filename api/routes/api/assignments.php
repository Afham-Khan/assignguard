<?php

use App\Http\Controllers\Api\V1\Assignments\AssignmentController;
use App\Http\Controllers\Api\V1\Assignments\AssignmentFileController;
use App\Http\Controllers\Api\V1\Assignments\RubricController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::get('courses/{course}/assignments', [AssignmentController::class, 'index'])->name('assignments.index');
    Route::post('courses/{course}/assignments', [AssignmentController::class, 'store'])->name('assignments.store');

    Route::prefix('assignments/{assignment}')->name('assignments.')->group(function () {
        Route::get('/', [AssignmentController::class, 'show'])->name('show');
        Route::put('/', [AssignmentController::class, 'update'])->name('update');
        Route::delete('/', [AssignmentController::class, 'destroy'])->name('destroy');
        Route::post('publish', [AssignmentController::class, 'publish'])->name('publish');
        Route::post('close', [AssignmentController::class, 'close'])->name('close');
        Route::post('reopen', [AssignmentController::class, 'reopen'])->name('reopen');
        Route::post('duplicate', [AssignmentController::class, 'duplicate'])->name('duplicate');
        Route::get('stats', [AssignmentController::class, 'stats'])->name('stats');

        Route::put('rubric', [RubricController::class, 'update'])->name('rubric.update');

        Route::post('files', [AssignmentFileController::class, 'store'])->middleware('throttle:uploads')->name('files.store');
        Route::delete('files/{file}', [AssignmentFileController::class, 'destroy'])->scopeBindings()->name('files.destroy');
    });

    Route::get('assignment-files/{file}/download', [AssignmentFileController::class, 'download'])->name('assignment-files.download');
});
