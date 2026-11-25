<?php

namespace Tests\Feature\Me;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Str;
use Tests\TestCase;

class NotificationsTest extends TestCase
{
    use RefreshDatabase;

    private function notify(User $user, int $count, bool $read = false): void
    {
        foreach (range(1, $count) as $i) {
            $user->notifications()->create([
                'id' => Str::uuid()->toString(),
                'type' => 'App\\Notifications\\AssignmentPublished',
                'data' => ['type' => 'assignment-published', 'title' => "Assignment {$i}"],
                'read_at' => $read ? now() : null,
            ]);
        }
    }

    public function test_lists_own_notifications_paginated(): void
    {
        $user = $this->signIn();
        $this->notify($user, 12);
        $this->notify($user, 2, read: true);
        $this->notify(User::factory()->create(), 3);

        $this->getJson('/api/v1/me/notifications?per_page=10')
            ->assertOk()
            ->assertJsonCount(10, 'data')
            ->assertJsonPath('meta.total', 14)
            ->assertJsonPath('meta.per_page', 10)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.unread_count', 12)
            ->assertJsonPath('data.0.type', 'assignment-published')
            ->assertJsonStructure(['success', 'message', 'data' => [['id', 'type', 'data', 'read_at', 'created_at']], 'meta' => ['current_page', 'per_page', 'total', 'last_page']]);

        $this->getJson('/api/v1/me/notifications?unread=1')->assertJsonPath('meta.total', 12);
    }

    public function test_per_page_accepts_any_size_from_5_to_100(): void
    {
        $user = $this->signIn();
        $this->notify($user, 8);

        $this->getJson('/api/v1/me/notifications?per_page=5')->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('meta.per_page', 5)
            ->assertJsonPath('meta.last_page', 2);
        $this->getJson('/api/v1/me/notifications?per_page=7')->assertJsonPath('meta.per_page', 7);
        $this->getJson('/api/v1/me/notifications?per_page=4')->assertJsonPath('meta.per_page', 10);
        $this->getJson('/api/v1/me/notifications?per_page=500')->assertJsonPath('meta.per_page', 10);
        $this->getJson('/api/v1/me/notifications?per_page=abc')->assertJsonPath('meta.per_page', 10);
        $this->getJson('/api/v1/me/notifications')->assertJsonPath('meta.per_page', 10);
    }

    public function test_marks_selected_notifications_read(): void
    {
        $user = $this->signIn();
        $this->notify($user, 3);
        $ids = $user->notifications()->limit(2)->pluck('id')->all();

        $this->postJson('/api/v1/me/notifications/read', ['ids' => $ids])
            ->assertOk()
            ->assertJsonPath('data.marked', 2)
            ->assertJsonPath('data.unread_count', 1);
    }

    public function test_cannot_mark_another_users_notifications(): void
    {
        $this->signIn();
        $other = User::factory()->create();
        $this->notify($other, 1);
        $id = $other->notifications()->value('id');

        $this->postJson('/api/v1/me/notifications/read', ['ids' => [$id]])
            ->assertOk()
            ->assertJsonPath('data.marked', 0);

        $this->assertNull(DatabaseNotification::find($id)->read_at);
    }

    public function test_marks_all_read_and_me_reflects_count(): void
    {
        $user = $this->signIn();
        $this->notify($user, 4);

        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.unread_notifications_count', 4);

        $this->postJson('/api/v1/me/notifications/read', ['all' => true])
            ->assertOk()
            ->assertJsonPath('data.marked', 4);

        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.unread_notifications_count', 0);
    }

    public function test_mark_read_requires_ids_or_all(): void
    {
        $this->signIn();

        $this->assertApiError($this->postJson('/api/v1/me/notifications/read', []), 422, 'validation')
            ->assertJsonValidationErrors('ids');
    }
}
