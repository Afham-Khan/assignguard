<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListUsersRequest;
use App\Http\Requests\Admin\StoreUserRequest;
use App\Http\Requests\Admin\UpdateUserRequest;
use App\Http\Requests\CsvImportRequest;
use App\Http\Resources\CourseResource;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\AdminUserService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends Controller
{
    public function __construct(private readonly AdminUserService $users) {}

    public function index(ListUsersRequest $request): JsonResponse
    {
        return ApiResponse::paginated(
            $this->users->paginate($request->filtersInput(), $this->perPage($request)),
            UserResource::class,
        );
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $user = $this->users->create($request->validated());

        return ApiResponse::created(new UserResource($user), "Account created. {$user->name} will receive an email to set a password.");
    }

    public function show(User $user): JsonResponse
    {
        return ApiResponse::ok($this->profile($this->users->detail($user)));
    }

    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $user = $this->users->update($user, $request->validated(), $request->user());

        return ApiResponse::ok($this->profile($user), 'User updated.');
    }

    public function toggleActive(Request $request, User $user): JsonResponse
    {
        $user = $this->users->toggleActive($user, $request->user());

        return ApiResponse::ok(
            new UserResource($user),
            $user->is_active ? "{$user->name} can sign in again." : "{$user->name} has been deactivated and will be signed out.",
        );
    }

    public function resetPassword(User $user): JsonResponse
    {
        $this->users->sendResetLink($user);

        return ApiResponse::message("A password reset link was sent to {$user->email}.");
    }

    public function import(CsvImportRequest $request): JsonResponse
    {
        $result = $this->users->import($request->file('file')->getRealPath());

        return ApiResponse::ok($result, "{$result['summary']['created']} created, {$result['summary']['skipped']} skipped.");
    }

    /**
     * @return array<string, mixed>
     */
    private function profile(User $user): array
    {
        return [
            ...(new UserResource($user))->resolve(request()),
            'taught_courses' => CourseResource::collection($user->taughtCourses)->resolve(request()),
            'enrolled_courses' => CourseResource::collection($user->enrolledCourses)->resolve(request()),
        ];
    }
}
