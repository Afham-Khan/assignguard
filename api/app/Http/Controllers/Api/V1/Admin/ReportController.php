<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Services\ReportService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ReportController extends Controller
{
    public function __construct(private readonly ReportService $reports) {}

    public function stats(): JsonResponse
    {
        $stats = $this->reports->stats();
        $stats['recent_audit_events'] = AuditLogResource::collection($stats['recent_audit_events'])->resolve(request());

        return ApiResponse::ok($stats);
    }

    public function integrity(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'term' => ['nullable', 'string', 'max:40'],
            'archived' => ['nullable', Rule::in(['all', 'false'])],
        ]);

        return ApiResponse::ok($this->reports->integrity($filters));
    }
}
