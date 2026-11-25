<?php

namespace App\Http\Controllers\Api\V1\Me;

use App\Http\Controllers\Controller;
use App\Http\Requests\Me\MarkNotificationsReadRequest;
use App\Http\Resources\NotificationResource;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $notifications = $user->notifications()
            ->when($request->boolean('unread'), fn ($q) => $q->whereNull('read_at'))
            ->paginate($this->perPageBetween($request, 10));

        return ApiResponse::paginated($notifications, NotificationResource::class, extraMeta: [
            'unread_count' => $user->unreadNotifications()->count(),
        ]);
    }

    public function markRead(MarkNotificationsReadRequest $request): JsonResponse
    {
        $user = $request->user();

        $updated = $user->unreadNotifications()
            ->when(! $request->boolean('all'), fn ($q) => $q->whereIn('id', $request->input('ids', [])))
            ->update(['read_at' => now()]);

        return ApiResponse::ok([
            'marked' => $updated,
            'unread_count' => $user->unreadNotifications()->count(),
        ], $updated === 1 ? 'Notification marked as read.' : 'Notifications marked as read.');
    }
}
