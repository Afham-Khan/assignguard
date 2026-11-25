<?php

namespace Tests;

use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Testing\TestResponse;

abstract class TestCase extends BaseTestCase
{
    protected const SPA_ORIGIN = 'http://localhost:5180';

    protected function setUp(): void
    {
        parent::setUp();

        $this->withCredentials();
        $this->withHeaders([
            'Accept' => 'application/json',
            'Origin' => self::SPA_ORIGIN,
            'Referer' => self::SPA_ORIGIN.'/',
        ]);
    }

    protected function signIn(?User $user = null): User
    {
        $user ??= User::factory()->student()->create();
        $this->app['auth']->forgetGuards();
        $this->actingAs($user, 'web');

        return $user;
    }

    protected function assertApiError(TestResponse $response, int $status, string $code): TestResponse
    {
        return $response
            ->assertStatus($status)
            ->assertJsonPath('success', false)
            ->assertJsonPath('code', $code)
            ->assertJsonStructure(['success', 'message', 'code']);
    }
}
