<?php

use App\Http\Controllers\Api\V1\Me\DashboardController;
use App\Http\Controllers\Api\V1\Me\NotificationController;
use App\Http\Controllers\Api\V1\Me\ProfileController;
use App\Http\Controllers\Api\V1\Me\SessionController;
use App\Http\Controllers\Api\V1\Me\StudentWorkController;
use Illuminate\Support\Facades\Route;

Route::prefix('me')->name('me.')->middleware(['auth:sanctum', 'active'])->group(function () {
    Route::put('profile', [ProfileController::class, 'update'])->name('profile');
    Route::put('password', [ProfileController::class, 'password'])->name('password');

    Route::get('sessions', [SessionController::class, 'index'])->name('sessions.index');
    Route::delete('sessions', [SessionController::class, 'destroyOthers'])->name('sessions.destroy-others');
    Route::delete('sessions/{session}', [SessionController::class, 'destroy'])->name('sessions.destroy');

    Route::get('notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::post('notifications/read', [NotificationController::class, 'markRead'])->name('notifications.read');

    Route::get('dashboard', DashboardController::class)->name('dashboard');

    Route::middleware('role:student')->controller(StudentWorkController::class)->group(function () {
        Route::get('submissions', 'submissions')->name('submissions');
        Route::get('grades', 'grades')->name('grades');
    });
});
