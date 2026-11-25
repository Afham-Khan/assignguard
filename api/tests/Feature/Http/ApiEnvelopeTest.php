<?php

namespace Tests\Feature\Http;

use App\Exceptions\BusinessRuleException;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Route;
use RuntimeException;
use Tests\TestCase;

class ApiEnvelopeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware('api')->prefix('api/v1/_test')->group(function () {
            Route::get('missing-model', fn () => User::findOrFail(999_999));
            Route::get('forbidden', fn () => throw new AuthorizationException);
            Route::get('csrf', fn () => throw new TokenMismatchException);
            Route::get('business', fn () => throw new BusinessRuleException('deadline-passed', 'The deadline has passed.'));
            Route::get('boom', fn () => throw new RuntimeException('SQLSTATE secret details'));
            Route::middleware(['auth:sanctum', 'active', 'role:teacher,admin'])->get('staff', fn () => ['ok' => true]);
        });
    }

    public function test_401_envelope(): void
    {
        $this->assertApiError($this->getJson('/api/v1/_test/staff'), 401, 'not-signed-in');
    }

    public function test_403_envelope_for_policy_denial(): void
    {
        $this->assertApiError($this->getJson('/api/v1/_test/forbidden'), 403, 'forbidden')
            ->assertJsonPath('message', 'You do not have permission to do that.');
    }

    public function test_role_middleware_blocks_other_roles(): void
    {
        $this->signIn(User::factory()->student()->create());

        $this->assertApiError($this->getJson('/api/v1/_test/staff'), 403, 'forbidden')
            ->assertJsonPath('message', 'Your role does not have access to this area.');
    }

    public function test_role_middleware_allows_listed_roles(): void
    {
        foreach ([User::factory()->teacher(), User::factory()->admin()] as $factory) {
            $this->signIn($factory->create());
            $this->getJson('/api/v1/_test/staff')->assertOk()->assertJson(['ok' => true]);
        }
    }

    public function test_404_envelope_for_unknown_route_and_missing_model(): void
    {
        $this->assertApiError($this->getJson('/api/v1/does-not-exist'), 404, 'not-found');

        $this->assertApiError($this->getJson('/api/v1/_test/missing-model'), 404, 'not-found')
            ->assertJsonPath('message', 'User not found.');
    }

    public function test_419_envelope(): void
    {
        $this->assertApiError($this->getJson('/api/v1/_test/csrf'), 419, 'csrf-mismatch');
    }

    public function test_422_validation_envelope_has_errors_object(): void
    {
        $this->assertApiError($this->postJson('/api/v1/auth/login', ['email' => 'not-an-email']), 422, 'validation')
            ->assertJsonStructure(['errors' => ['email', 'password']]);
    }

    public function test_business_rule_envelope(): void
    {
        $this->assertApiError($this->getJson('/api/v1/_test/business'), 422, 'deadline-passed')
            ->assertJsonPath('message', 'The deadline has passed.');
    }

    public function test_500_envelope_hides_details_without_debug(): void
    {
        config(['app.debug' => false]);

        $response = $this->assertApiError($this->getJson('/api/v1/_test/boom'), 500, 'server-error');

        $response->assertJsonMissingPath('debug');
        $this->assertStringNotContainsString('SQLSTATE', $response->getContent());
    }

    public function test_500_envelope_includes_debug_when_enabled(): void
    {
        config(['app.debug' => true]);

        $this->assertApiError($this->getJson('/api/v1/_test/boom'), 500, 'server-error')
            ->assertJsonPath('debug.exception', RuntimeException::class);
    }
}
