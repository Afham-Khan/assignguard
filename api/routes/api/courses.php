<?php

use App\Http\Controllers\Api\V1\Courses\AnnouncementController;
use App\Http\Controllers\Api\V1\Courses\CourseController;
use App\Http\Controllers\Api\V1\Courses\EnrollmentController;
use App\Http\Controllers\Api\V1\Courses\ReferenceDocumentController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::post('courses/join', [EnrollmentController::class, 'join'])->middleware('throttle:course-join')->name('courses.join');

    Route::prefix('courses')->name('courses.')->controller(CourseController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::get('terms', 'terms')->name('terms');
        Route::get('{course}', 'show')->name('show');
        Route::put('{course}', 'update')->name('update');
        Route::post('{course}/archive', 'archive')->name('archive');
        Route::post('{course}/unarchive', 'unarchive')->name('unarchive');
        Route::post('{course}/join-code', 'regenerateJoinCode')->name('join-code');
        Route::post('{course}/toggle-join', 'toggleJoin')->name('toggle-join');
    });

    Route::prefix('courses/{course}/students')->name('courses.students.')->controller(EnrollmentController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::post('import', 'import')->middleware('throttle:uploads')->name('import');
        Route::delete('{student}', 'destroy')->name('destroy');
    });

    Route::get('courses/{course}/announcements', [AnnouncementController::class, 'index'])->name('courses.announcements.index');
    Route::post('courses/{course}/announcements', [AnnouncementController::class, 'store'])->name('courses.announcements.store');
    Route::put('announcements/{announcement}', [AnnouncementController::class, 'update'])->name('announcements.update');
    Route::delete('announcements/{announcement}', [AnnouncementController::class, 'destroy'])->name('announcements.destroy');

    Route::get('courses/{course}/references', [ReferenceDocumentController::class, 'index'])->name('courses.references.index');
    Route::post('courses/{course}/references', [ReferenceDocumentController::class, 'store'])->middleware('throttle:uploads')->name('courses.references.store');
    Route::delete('references/{reference}', [ReferenceDocumentController::class, 'destroy'])->name('references.destroy');
});
