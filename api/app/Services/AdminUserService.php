<?php

namespace App\Services;

use App\Enums\Role;
use App\Exceptions\BusinessRuleException;
use App\Models\User;
use App\Support\CsvReader;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class AdminUserService
{
    public const SORTABLE = ['name', 'email', 'role', 'created_at', 'last_login_at'];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly UserProvisioner $provisioner,
    ) {}

    /**
     * @param  array{search?: ?string, role?: list<string>|null, active?: ?bool, sort?: ?string, direction?: ?string}  $filters
     */
    public function paginate(array $filters, int $perPage): LengthAwarePaginator
    {
        $sort = $filters['sort'] ?? 'name';

        return User::query()
            ->search($filters['search'] ?? null)
            ->when($filters['role'] ?? null, fn (Builder $q, array $roles) => $q->whereIn('role', $roles))
            ->when(isset($filters['active']), fn (Builder $q) => $q->where('is_active', $filters['active']))
            ->orderBy($sort, $filters['direction'] ?? ($sort === 'name' || $sort === 'email' ? 'asc' : 'desc'))
            ->orderBy('id')
            ->paginate($perPage);
    }

    public function detail(User $user): User
    {
        return $user->load([
            'taughtCourses' => fn ($q) => $q->withCount(['students', 'assignments'])->orderBy('code'),
            'enrolledCourses' => fn ($q) => $q->with('teacher')->orderBy('code'),
        ])->loadCount('submissions');
    }

    /**
     * @param  array{name: string, email: string, role: string, student_no?: ?string, department?: ?string}  $data
     */
    public function create(array $data): User
    {
        return $this->provisioner->create($data, via: 'admin');
    }

    /**
     * @param  array{name?: string, email?: string, role?: string, student_no?: ?string, department?: ?string}  $data
     */
    public function update(User $user, array $data, User $admin): User
    {
        $newRole = isset($data['role']) ? Role::from($data['role']) : $user->role;

        if ($newRole !== $user->role) {
            $this->guardRoleChange($user, $newRole, $admin);
        }

        $user->fill($data);

        if ($newRole !== Role::Student) {
            $user->student_no = null;
        }

        $changed = array_keys($user->getDirty());

        if ($changed) {
            $user->save();
            $this->audit->log('user.updated', $user, ['fields' => $changed]);
        }

        return $this->detail($user);
    }

    public function toggleActive(User $user, User $admin): User
    {
        if ($user->is($admin)) {
            throw new BusinessRuleException('cannot-deactivate-self', 'You cannot deactivate your own account.', 422);
        }

        $user->forceFill(['is_active' => ! $user->is_active])->save();
        $this->audit->log($user->is_active ? 'user.activated' : 'user.deactivated', $user);

        return $user;
    }

    public function sendResetLink(User $user): void
    {
        if ($this->provisioner->sendResetLink($user) === Password::RESET_THROTTLED) {
            throw new BusinessRuleException('rate-limited', 'A reset link was sent moments ago. Please wait a minute before sending another.', 429);
        }

        $this->audit->log('user.password_reset_sent', $user);
    }

    /**
     * CSV columns: name, email, role, student_no. Existing emails are skipped, never overwritten.
     *
     * @return array{summary: array<string, int>, results: list<array<string, mixed>>}
     */
    public function import(string $path): array
    {
        $results = [];
        $seen = [];

        foreach (CsvReader::read($path, ['name', 'email', 'role'], ['student_no', 'department']) as $line => $row) {
            $row['email'] = $row['email'] !== null ? mb_strtolower($row['email']) : null;
            $row['role'] = $row['role'] !== null ? mb_strtolower($row['role']) : null;
            $row['student_no'] = $row['student_no'] !== null && $row['role'] === Role::Student->value ? mb_strtoupper($row['student_no']) : null;

            $results[] = ['row' => $line, 'email' => (string) $row['email'], ...$this->importRow($row, $seen)];

            if ($row['email'] !== null) {
                $seen[$row['email']] = true;
            }
        }

        $counts = collect($results)->countBy('status');
        $summary = [
            'total' => count($results),
            'created' => $counts->get('created', 0),
            'skipped' => count($results) - $counts->get('created', 0),
        ];

        $this->audit->log('user.imported', null, $summary);

        return ['summary' => $summary, 'results' => $results];
    }

    /**
     * @param  array<string, ?string>  $row
     * @param  array<string, true>  $seen
     * @return array{status: string, message: string, errors?: array<string, list<string>>}
     */
    private function importRow(array $row, array $seen): array
    {
        if ($row['email'] !== null && isset($seen[$row['email']])) {
            return ['status' => 'invalid', 'message' => 'This email appears more than once in the file.'];
        }

        $validator = Validator::make($row, [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'email:rfc', 'max:190', 'unique:users,email'],
            'role' => ['required', Rule::enum(Role::class)],
            'student_no' => ['nullable', 'string', 'max:32', 'unique:users,student_no'],
            'department' => ['nullable', 'string', 'max:120'],
        ], [
            'email.unique' => 'An account with this email already exists.',
            'role.enum' => 'Role must be admin, teacher or student.',
            'student_no.unique' => 'This student number belongs to another account.',
        ]);

        if ($validator->fails()) {
            $exists = $validator->errors()->has('email') && User::query()->where('email', $row['email'])->exists();

            return [
                'status' => $exists ? 'exists' : 'invalid',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors()->toArray(),
            ];
        }

        $this->provisioner->create($row, via: 'admin-import');

        return ['status' => 'created', 'message' => 'Account created. A password setup link was emailed.'];
    }

    private function guardRoleChange(User $user, Role $newRole, User $admin): void
    {
        if ($user->is($admin)) {
            throw new BusinessRuleException('cannot-change-own-role', 'You cannot change your own role.', 422, [
                'role' => ['You cannot change your own role.'],
            ]);
        }

        if ($user->isTeacher() && $user->taughtCourses()->exists()) {
            throw new BusinessRuleException('teacher-owns-courses', 'This teacher still owns courses, so their role cannot change.', 422, [
                'role' => ['This teacher still owns courses, so their role cannot change.'],
            ]);
        }
    }
}
