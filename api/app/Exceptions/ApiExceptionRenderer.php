<?php

namespace App\Exceptions;

use App\Support\ApiResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

final class ApiExceptionRenderer
{
    private const HTTP_CODES = [
        400 => ['bad-request', 'The request could not be understood.'],
        401 => ['not-signed-in', 'You need to sign in to continue.'],
        403 => ['forbidden', 'You do not have permission to do that.'],
        404 => ['not-found', 'We could not find what you were looking for.'],
        405 => ['method-not-allowed', 'That action is not supported here.'],
        409 => ['conflict', 'That change conflicts with the current state.'],
        413 => ['payload-too-large', 'The upload is too large.'],
        419 => ['csrf-mismatch', 'Your session expired. Refresh the page and try again.'],
        429 => ['rate-limited', 'Too many attempts. Please wait and try again.'],
        503 => ['unavailable', 'The service is temporarily unavailable.'],
    ];

    public function __invoke(Throwable $e, Request $request): ?JsonResponse
    {
        if (! $request->is('api/*') && ! $request->expectsJson()) {
            return null;
        }

        return match (true) {
            $e instanceof BusinessRuleException => ApiResponse::error(
                $e->getMessage(), $e->errorCode, $e->status, $e->errors ?: null,
            ),
            $e instanceof ValidationException => ApiResponse::error(
                $this->validationMessage($e), 'validation', 422, $e->errors(),
            ),
            $e instanceof AuthenticationException => $this->http(401),
            $e instanceof HttpExceptionInterface => $this->fromHttpException($e),
            default => $this->serverError($e),
        };
    }

    private function fromHttpException(HttpExceptionInterface $e): JsonResponse
    {
        $status = $e->getStatusCode();
        $previous = $e instanceof Throwable ? $e->getPrevious() : null;

        $message = match (true) {
            $previous instanceof ModelNotFoundException => class_basename($previous->getModel()).' not found.',
            $previous instanceof AuthorizationException && $this->isCustomMessage($previous->getMessage()) => $previous->getMessage(),
            $e instanceof ThrottleRequestsException => $this->throttleMessage($e),
            default => null,
        };

        return $this->http($status, $message, $e->getHeaders());
    }

    private function http(int $status, ?string $message = null, array $headers = []): JsonResponse
    {
        [$code, $default] = self::HTTP_CODES[$status] ?? ($status >= 500
            ? ['server-error', 'Something went wrong on our side.']
            : ['bad-request', 'The request could not be completed.']);

        return ApiResponse::error($message ?? $default, $code, $status, headers: $headers);
    }

    private function serverError(Throwable $e): JsonResponse
    {
        $extra = config('app.debug') ? [
            'debug' => [
                'exception' => $e::class,
                'message' => $e->getMessage(),
                'file' => $e->getFile().':'.$e->getLine(),
                'trace' => array_slice(array_map(
                    fn (array $frame) => ($frame['file'] ?? '?').':'.($frame['line'] ?? '?'),
                    $e->getTrace(),
                ), 0, 10),
            ],
        ] : [];

        return ApiResponse::error('Something went wrong on our side. Please try again.', 'server-error', 500, extra: $extra);
    }

    private function validationMessage(ValidationException $e): string
    {
        $first = collect($e->errors())->flatten()->first();
        $count = collect($e->errors())->flatten()->count();

        return $count > 1 ? "{$first} (and ".($count - 1).' more)' : ($first ?? 'Some fields need attention.');
    }

    private function throttleMessage(ThrottleRequestsException $e): string
    {
        $seconds = (int) ($e->getHeaders()['Retry-After'] ?? 60);

        return "Too many attempts. Try again in {$seconds} ".($seconds === 1 ? 'second.' : 'seconds.');
    }

    private function isCustomMessage(string $message): bool
    {
        return $message !== '' && $message !== 'This action is unauthorized.';
    }
}
