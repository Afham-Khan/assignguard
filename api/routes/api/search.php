<?php

use App\Http\Controllers\Api\V1\Search\SearchController;
use Illuminate\Support\Facades\Route;

Route::get('search', SearchController::class)
    ->middleware(['auth:sanctum', 'active', 'throttle:search'])
    ->name('search');
