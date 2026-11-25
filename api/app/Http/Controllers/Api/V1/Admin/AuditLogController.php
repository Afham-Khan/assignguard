<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListAuditLogsRequest;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;

class AuditLogController extends Controller
{
    public function index(ListAuditLogsRequest $request): JsonResponse
    {
        $filters = $request->validated();

        $logs = AuditLog::query()
            ->with('actor')
            ->when($filters['actor_id'] ?? null, fn (Builder $q, int|string $id) => $q->where('actor_id', $id))
            ->when($filters['action'] ?? null, fn (Builder $q, string $action) => $q->where('action', 'like', addcslashes($action, '%_\\').'%'))
            ->when($filters['subject_type'] ?? null, fn (Builder $q, string $type) => $q->where('subject_type', "App\\Models\\{$type}"))
            ->when($filters['subject_id'] ?? null, fn (Builder $q, int|string $id) => $q->where('subject_id', $id))
            ->when($filters['from'] ?? null, fn (Builder $q, string $from) => $q->where('created_at', '>=', Carbon::parse($from)->startOfDay()))
            ->when($filters['to'] ?? null, fn (Builder $q, string $to) => $q->where('created_at', '<=', Carbon::parse($to)->endOfDay()))
            ->orderBy('created_at', $filters['direction'] ?? 'desc')
            ->orderBy('id', $filters['direction'] ?? 'desc')
            ->paginate($this->perPage($request, 50));

        return ApiResponse::paginated($logs, AuditLogResource::class);
    }
}
