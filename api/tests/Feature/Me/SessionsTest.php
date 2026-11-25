<?php

namespace Tests\Feature\Me;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SessionsTest extends TestCase
{
    use RefreshDatabase;

    private const CHROME_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    private const SAFARI_IPAD = 'Mozilla/5.0 (iPad; CPU OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1';

    private string $currentId;

    private User $user;

    private User $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->currentId = str_repeat('c', 40);
        $this->user = $this->signIn(User::factory()->create());
        $this->other = User::factory()->create();

        $this->insertSession($this->currentId, $this->user, self::CHROME_WINDOWS, now()->timestamp);
        $this->insertSession(str_repeat('i', 40), $this->user, self::SAFARI_IPAD, now()->subHour()->timestamp);
        $this->insertSession(str_repeat('o', 40), $this->other, self::CHROME_WINDOWS, now()->timestamp);

        $this->withCookie(config('session.cookie'), $this->currentId);
    }

    private function insertSession(string $id, User $user, string $agent, int $lastActivity): void
    {
        DB::table('sessions')->insert([
            'id' => $id, 'user_id' => $user->id, 'ip_address' => '203.0.113.5',
            'user_agent' => $agent, 'payload' => '', 'last_activity' => $lastActivity,
        ]);
    }

    public function test_lists_only_own_sessions_with_parsed_agents_and_current_flag(): void
    {
        $response = $this->getJson('/api/v1/me/sessions')->assertOk();

        $response->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $this->currentId)
            ->assertJsonPath('data.0.is_current', true)
            ->assertJsonPath('data.0.label', 'Chrome 131 on Windows')
            ->assertJsonPath('data.0.device', 'desktop')
            ->assertJsonPath('data.1.is_current', false)
            ->assertJsonPath('data.1.label', 'Safari 15 on iPadOS')
            ->assertJsonPath('data.1.device', 'tablet')
            ->assertJsonStructure(['data' => [['id', 'ip_address', 'browser', 'os', 'device', 'label', 'last_activity', 'is_current']]]);
    }

    public function test_can_revoke_another_own_session(): void
    {
        $this->deleteJson('/api/v1/me/sessions/'.str_repeat('i', 40))
            ->assertOk()
            ->assertJsonPath('message', 'Session signed out.');

        $this->assertDatabaseMissing('sessions', ['id' => str_repeat('i', 40)]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.session_revoked']);
    }

    public function test_cannot_revoke_someone_elses_session(): void
    {
        $this->assertApiError($this->deleteJson('/api/v1/me/sessions/'.str_repeat('o', 40)), 404, 'not-found');

        $this->assertDatabaseHas('sessions', ['id' => str_repeat('o', 40)]);
    }

    public function test_cannot_revoke_the_current_session(): void
    {
        $this->assertApiError($this->deleteJson('/api/v1/me/sessions/'.$this->currentId), 422, 'current-session');
    }

    public function test_can_revoke_all_other_sessions(): void
    {
        $this->deleteJson('/api/v1/me/sessions')
            ->assertOk()
            ->assertJsonPath('data.sessions_revoked', 1);

        $this->assertDatabaseHas('sessions', ['id' => $this->currentId]);
        $this->assertDatabaseMissing('sessions', ['id' => str_repeat('i', 40)]);
        $this->assertDatabaseHas('sessions', ['id' => str_repeat('o', 40)]);
    }
}
