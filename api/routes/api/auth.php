<?php

use App\Http\Controllers\Api\V1\Auth\AuthController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->name('auth.')->controller(AuthController::class)->group(function () {
    Route::post('register', 'register')->middleware('throttle:login')->name('register');
    Route::post('login', 'login')->middleware('throttle:login')->name('login');
    Route::post('forgot-password', 'forgotPassword')->middleware('throttle:password-reset')->name('forgot-password');
    Route::post('reset-password', 'resetPassword')->middleware('throttle:password-reset')->name('reset-password');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::post('logout', 'logout')->name('logout');
        Route::get('me', 'me')->name('me');
    });
});
