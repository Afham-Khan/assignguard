<?php

namespace App\Http\Controllers\Api\V1\Submissions;

use App\Http\Controllers\Controller;
use App\Services\ReceiptService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class ReceiptController extends Controller
{
    /** Public (no sign-in), rate limited: anyone holding a receipt code can check it is genuine. */
    public function verify(string $code, ReceiptService $receipts): JsonResponse
    {
        return ApiResponse::ok($receipts->verify($code), 'Receipt verified.');
    }
}
