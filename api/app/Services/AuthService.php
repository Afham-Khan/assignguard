<?php

namespace App\Services;

use App\Enums\Role;
use App\Exceptions\BusinessRuleException;
use App\Models\Course;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  array{name: string, email: string, password: string, student_no?: ?string, department?: ?string, join_code?: ?string}  $data
     */
    public function register(array $data, Request $request): User
    {
        $user = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'student_no' => $data['student_no'] ?? null,
                'department' => $data['department'] ?? null,
                'role' => Role::Student,
                'is_active' => true,
            ]);

            if (! empty($data['join_code'])) {
                $course = Course::query()->where('join_code', $data['join_code'])->firstOrFail();
                $course->students()->attach($user->id, ['joined_at' => now()]);
                $this->audit->log('course.joined', $course, ['via' => 'register'], $user);
            }

            $this->audit->log('auth.registered', $user, [], $user);

            return $user;
        });

        event(new Registered($user));

        $this->startSession($user, false, $request);

        return $user;
    }

    public function login(string $email, string $password, bool $remember, Request $request): User
    {
        $guard = Auth::guard('web');

        if (! $guard->validate(['email' => Str::lower($email), 'password' => $password])) {
            $this->audit->log('auth.login_failed', null, ['email' => Str::lower($email)]);

            throw ValidationException::withMessages([
                'email' => 'These credentials do not match our records.',
            ]);
        }

        /** @var User $user */
        $user = $guard->getLastAttempted();

        if (! $user->is_active) {
            throw new BusinessRuleException(
                'account-disabled',
                'Your account has been deactivated. Contact the administrator.',
                403,
            );
        }

        $this->startSession($user, $remember, $request);
        $this->audit->log('auth.login', $user, ['remember' => $remember], $user);

        return $user;
    }

    public function logout(Request $request): void
    {
        $user = $request->user();

        Auth::guard('web')->logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        if ($user) {
            $this->audit->log('auth.logout', $user, [], $user);
        }
    }

    public function sendResetLink(string $email): void
    {
        $status = Password::broker()->sendResetLink(['email' => Str::lower($email)]);

        if ($status === Password::RESET_LINK_SENT) {
            $this->audit->log('auth.password_reset_requested', User::where('email', Str::lower($email))->first());
        }
    }

    /**
     * @param  array{email: string, token: string, password: string}  $data
     */
    public function resetPassword(array $data): void
    {
        $status = Password::broker()->reset(
            [
                'email' => Str::lower($data['email']),
                'token' => $data['token'],
                'password' => $data['password'],
                'password_confirmation' => $data['password'],
            ],
            function (User $user, string $password) {
                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                ])->save();

                DB::table('sessions')->where('user_id', $user->id)->delete();

                event(new PasswordReset($user));

                $this->audit->log('auth.password_reset', $user, [], $user);
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => __($status)]);
        }
    }

    private function startSession(User $user, bool $remember, Request $request): void
    {
        Auth::guard('web')->login($user, $remember);

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $user->forceFill(['last_login_at' => now()])->saveQuietly();
    }
}
