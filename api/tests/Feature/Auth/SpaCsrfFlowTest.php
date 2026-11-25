<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\EnforcedCsrfToken;
use Tests\TestCase;

class SpaCsrfFlowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['sanctum.middleware.validate_csrf_token' => EnforcedCsrfToken::class]);
    }

    public function test_csrf_cookie_endpoint_issues_an_xsrf_token(): void
    {
        $this->get('/sanctum/csrf-cookie')
            ->assertNoContent()
            ->assertCookie('XSRF-TOKEN')
            ->assertCookie(config('session.cookie'));
    }

    public function test_cors_allows_the_frontend_with_credentials(): void
    {
        $this->get('/sanctum/csrf-cookie')
            ->assertHeader('Access-Control-Allow-Origin', self::SPA_ORIGIN)
            ->assertHeader('Access-Control-Allow-Credentials', 'true');
    }

    public function test_login_without_csrf_token_is_rejected_with_419_envelope(): void
    {
        $user = User::factory()->create();

        $response = $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'Password123']);

        $this->assertApiError($response, 419, 'csrf-mismatch');
        $this->assertGuest('web');
    }

    public function test_full_spa_login_flow_with_csrf_cookie(): void
    {
        $user = User::factory()->create();

        $cookieResponse = $this->get('/sanctum/csrf-cookie');
        $sessionId = $cookieResponse->getCookie(config('session.cookie'))->getValue();
        $token = $cookieResponse->getCookie('XSRF-TOKEN')->getValue();

        $this->withCookie(config('session.cookie'), $sessionId)
            ->withHeader('X-CSRF-TOKEN', $token)
            ->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'Password123'])
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);

        $this->assertAuthenticatedAs($user, 'web');
    }
}
