<?php

use App\Http\Controllers\Api\V1\AppConfigController;
use Illuminate\Support\Facades\Route;

Route::get('app-config', AppConfigController::class)->middleware('throttle:60,1')->name('app-config');
