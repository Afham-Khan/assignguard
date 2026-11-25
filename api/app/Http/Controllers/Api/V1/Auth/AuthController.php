<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\AuthService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function __construct(private readonly AuthService $auth) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        $user = $this->auth->register($request->validated(), $request);

        return ApiResponse::created($this->profile($user), 'Welcome to AssignGuard.');
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $user = $this->auth->login(
            $request->string('email')->toString(),
            $request->string('password')->toString(),
            $request->boolean('remember'),
            $request,
        );

        return ApiResponse::ok($this->profile($user), 'Signed in.');
    }

    public function logout(Request $request): JsonResponse
    {
        $this->auth->logout($request);

        return ApiResponse::message('Signed out.');
    }

    public function me(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->profile($request->user()));
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $this->auth->sendResetLink($request->string('email')->toString());

        return ApiResponse::message('If an account exists for that email, a reset link is on its way.');
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->auth->resetPassword($request->validated());

        return ApiResponse::message('Your password has been reset. You can sign in now.');
    }

    /**
     * @return array<string, mixed>
     */
    private function profile(User $user): array
    {
        return [
            ...(new UserResource($user))->resolve(request()),
            'unread_notifications_count' => $user->unreadNotifications()->count(),
        ];
    }
}
