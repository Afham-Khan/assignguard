<?php

namespace App\Http\Controllers\Api\V1\Me;

use App\Http\Controllers\Controller;
use App\Services\AccountService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SessionController extends Controller
{
    public function __construct(private readonly AccountService $account) {}

    public function index(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->account->sessions($request->user(), $request));
    }

    public function destroy(Request $request, string $session): JsonResponse
    {
        $this->account->revokeSession($request->user(), $session, $request);

        return ApiResponse::message('Session signed out.');
    }

    public function destroyOthers(Request $request): JsonResponse
    {
        $count = $this->account->revokeOtherSessions($request->user(), $request);

        return ApiResponse::ok(['sessions_revoked' => $count], 'Signed out of all other sessions.');
    }
}
