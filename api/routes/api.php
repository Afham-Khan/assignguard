<?php

use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->group(function () {
    foreach (['app', 'auth', 'me', 'admin', 'courses', 'assignments', 'submissions', 'similarity', 'search'] as $file) {
        require __DIR__."/api/{$file}.php";
    }
});
