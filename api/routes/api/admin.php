<?php

use App\Http\Controllers\Api\V1\Admin\AuditLogController;
use App\Http\Controllers\Api\V1\Admin\ReportController;
use App\Http\Controllers\Api\V1\Admin\SettingsController;
use App\Http\Controllers\Api\V1\Admin\UserController;
use App\Http\Controllers\Api\V1\Courses\CourseController;
use Illuminate\Support\Facades\Route;

Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'role:admin'])->group(function () {
    Route::get('stats', [ReportController::class, 'stats'])->name('stats');
    Route::get('reports/integrity', [ReportController::class, 'integrity'])->name('reports.integrity');

    Route::prefix('users')->name('users.')->controller(UserController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::post('import', 'import')->middleware('throttle:uploads')->name('import');
        Route::get('{user}', 'show')->name('show');
        Route::put('{user}', 'update')->name('update');
        Route::post('{user}/toggle-active', 'toggleActive')->name('toggle-active');
        Route::post('{user}/reset-password', 'resetPassword')->middleware('throttle:password-reset')->name('reset-password');
    });

    Route::get('courses', [CourseController::class, 'index'])->name('courses.index');
    Route::get('audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');
    Route::get('settings', [SettingsController::class, 'show'])->name('settings.show');
    Route::put('settings', [SettingsController::class, 'update'])->name('settings.update');
});
