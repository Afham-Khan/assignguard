<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\MessageBag;

final class ApiResponse
{
    public static function ok(mixed $data = null, string $message = '', int $status = 200, array $headers = []): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => self::resolve($data),
        ], $status, $headers);
    }

    public static function created(mixed $data = null, string $message = 'Created.'): JsonResponse
    {
        return self::ok($data, $message, 201);
    }

    public static function message(string $message, int $status = 200): JsonResponse
    {
        return self::ok(null, $message, $status);
    }

    /**
     * @param  class-string<JsonResource>|null  $resource
     */
    public static function paginated(LengthAwarePaginator $paginator, ?string $resource = null, string $message = '', array $extraMeta = []): JsonResponse
    {
        $items = $resource
            ? $resource::collection($paginator->getCollection())->resolve(request())
            : $paginator->items();

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                ...$extraMeta,
            ],
        ]);
    }

    public static function error(
        string $message,
        string $code,
        int $status,
        array|MessageBag|null $errors = null,
        array $headers = [],
        array $extra = [],
    ): JsonResponse {
        $body = [
            'success' => false,
            'message' => $message,
            'code' => $code,
        ];

        if ($errors !== null) {
            $body['errors'] = $errors instanceof MessageBag ? $errors->toArray() : $errors;
        }

        return response()->json([...$body, ...$extra], $status, $headers);
    }

    private static function resolve(mixed $data): mixed
    {
        return $data instanceof JsonResource ? $data->resolve(request()) : $data;
    }
}
