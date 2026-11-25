<?php

namespace App\Http\Controllers\Api\V1\Me;

use App\Http\Controllers\Controller;
use App\Http\Requests\Me\ChangePasswordRequest;
use App\Http\Requests\Me\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Services\AccountService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class ProfileController extends Controller
{
    public function __construct(private readonly AccountService $account) {}

    public function update(UpdateProfileRequest $request): JsonResponse
    {
        $user = $this->account->updateProfile($request->user(), $request->validated());

        return ApiResponse::ok(new UserResource($user), 'Profile updated.');
    }

    public function password(ChangePasswordRequest $request): JsonResponse
    {
        $revoked = $this->account->changePassword(
            $request->user(),
            $request->string('password')->toString(),
            $request,
        );

        return ApiResponse::ok(
            ['sessions_revoked' => $revoked],
            'Password changed. Other devices have been signed out.',
        );
    }
}
