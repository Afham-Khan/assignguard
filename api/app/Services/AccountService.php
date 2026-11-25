<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\User;
use App\Support\UserAgent;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AccountService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  array{name?: string, email?: string, department?: ?string, student_no?: ?string}  $data
     */
    public function updateProfile(User $user, array $data): User
    {
        $user->fill($data);
        $changed = array_keys($user->getDirty());

        if ($changed) {
            $user->save();
            $this->audit->log('profile.updated', $user, ['fields' => $changed]);
        }

        return $user;
    }

    public function changePassword(User $user, string $password, Request $request): int
    {
        $user->forceFill([
            'password' => $password,
            'remember_token' => Str::random(60),
        ])->save();

        Auth::guard('web')->login($user);

        $revoked = $this->revokeOtherSessions($user, $request, audit: false);
        $this->audit->log('auth.password_changed', $user, ['sessions_revoked' => $revoked]);

        return $revoked;
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function sessions(User $user, Request $request): Collection
    {
        $currentId = $this->currentSessionId($request);

        return DB::table('sessions')
            ->where('user_id', $user->id)
            ->orderByDesc('last_activity')
            ->get(['id', 'ip_address', 'user_agent', 'last_activity'])
            ->map(fn (object $row) => [
                'id' => $row->id,
                'ip_address' => $row->ip_address,
                ...UserAgent::describe($row->user_agent),
                'last_activity' => Carbon::createFromTimestamp($row->last_activity)->toIso8601ZuluString(),
                'is_current' => $row->id === $currentId,
            ])
            ->sortByDesc('is_current')
            ->values();
    }

    public function revokeSession(User $user, string $sessionId, Request $request): void
    {
        if ($sessionId === $this->currentSessionId($request)) {
            throw new BusinessRuleException('current-session', 'Use sign out to end your current session.');
        }

        $deleted = DB::table('sessions')
            ->where('user_id', $user->id)
            ->where('id', $sessionId)
            ->delete();

        if ($deleted === 0) {
            throw new BusinessRuleException('not-found', 'That session was not found.', 404);
        }

        $this->audit->log('auth.session_revoked', $user);
    }

    public function revokeOtherSessions(User $user, Request $request, bool $audit = true): int
    {
        $revoked = DB::table('sessions')
            ->where('user_id', $user->id)
            ->when($this->currentSessionId($request), fn ($q, $id) => $q->where('id', '!=', $id))
            ->delete();

        $user->forceFill(['remember_token' => Str::random(60)])->saveQuietly();

        if ($audit) {
            $this->audit->log('auth.sessions_revoked', $user, ['count' => $revoked]);
        }

        return $revoked;
    }

    private function currentSessionId(Request $request): ?string
    {
        return $request->hasSession() ? $request->session()->getId() : null;
    }
}
