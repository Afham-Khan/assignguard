<?php

namespace App\Http\Controllers\Api\V1\Grading;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Services\AuditLogger;
use App\Services\GradebookService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class GradebookController extends Controller
{
    public function __construct(private readonly GradebookService $gradebook) {}

    public function show(Course $course): JsonResponse
    {
        $this->authorize('viewGradebook', $course);

        return ApiResponse::ok($this->gradebook->matrix($course));
    }

    public function export(Course $course, AuditLogger $audit): StreamedResponse
    {
        $this->authorize('viewGradebook', $course);

        $audit->log('gradebook.exported', $course);

        return $this->gradebook->exportCsv($course);
    }
}
