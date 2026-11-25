<?php

namespace App\Services;

use App\Enums\Role;
use App\Exceptions\BusinessRuleException;
use App\Models\Course;
use App\Models\User;
use App\Support\CsvReader;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class EnrollmentService
{
    public const SORTABLE = ['name', 'email', 'student_no', 'joined_at'];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly UserProvisioner $provisioner,
    ) {}

    public function join(User $student, string $code): Course
    {
        $course = Course::query()->where('join_code', Course::normalizeJoinCode($code))->first();

        if ($course === null) {
            throw new BusinessRuleException('join-code-invalid', 'That join code does not match any course.', 422, [
                'code' => ['That join code does not match any course.'],
            ]);
        }

        if ($course->isArchived()) {
            throw new BusinessRuleException('course-archived', 'This course has been archived and is not accepting students.', 422);
        }

        if (! $course->join_enabled) {
            throw new BusinessRuleException('join-disabled', 'Joining by code is turned off for this course. Ask your teacher to add you.', 422);
        }

        if ($course->hasStudent($student)) {
            throw new BusinessRuleException('already-enrolled', 'You are already enrolled in this course.', 409);
        }

        $this->enrol($course, $student, 'join-code');

        return $course;
    }

    /**
     * Enrolled students with their submission count and average final score in this course.
     *
     * @param  array{search?: ?string, sort?: ?string, direction?: ?string}  $filters
     */
    public function students(Course $course, array $filters, int $perPage): LengthAwarePaginator
    {
        $sort = match ($filters['sort'] ?? 'name') {
            'joined_at' => 'course_student.joined_at',
            default => 'users.'.($filters['sort'] ?? 'name'),
        };
        $inThisCourse = fn (Builder $q) => $q->whereIn('assignment_id', $course->assignments()->select('id'));

        return $course->students()
            ->search($filters['search'] ?? null)
            ->withCount(['submissions' => $inThisCourse])
            ->withAvg(['submissions' => $inThisCourse], 'final_score')
            ->orderBy($sort, $filters['direction'] ?? 'asc')
            ->orderBy('users.id')
            ->paginate($perPage);
    }

    /**
     * @param  list<string>  $emails
     * @return array{summary: array<string, int>, results: list<array{email: string, status: string, message: string}>}
     */
    public function addByEmails(Course $course, array $emails): array
    {
        $users = User::query()->whereIn('email', $emails)->get()->keyBy('email');
        $enrolledIds = $course->students()->whereIn('users.id', $users->pluck('id'))->pluck('users.id')->all();

        $results = collect($emails)->map(function (string $email) use ($course, $users, $enrolledIds) {
            $user = $users->get($email);

            return match (true) {
                $user === null => $this->row($email, 'not_found', 'No account uses this email.'),
                ! $user->isStudent() => $this->row($email, 'not_student', 'This account is not a student account.'),
                in_array($user->id, $enrolledIds, true) => $this->row($email, 'already_enrolled', 'Already enrolled.'),
                default => $this->enrolRow($course, $user, 'email', 'Enrolled.'),
            };
        })->all();

        return $this->summarise($course, $results, 'course.students_added');
    }

    /**
     * CSV columns: name, email, student_no. Missing student accounts are created and sent a password-reset link.
     *
     * @return array{summary: array<string, int>, results: list<array<string, mixed>>}
     */
    public function import(Course $course, string $path): array
    {
        $rows = CsvReader::read($path, ['name', 'email'], ['student_no']);
        $seen = [];
        $results = [];

        foreach ($rows as $line => $row) {
            $row['email'] = $row['email'] !== null ? mb_strtolower($row['email']) : null;
            $row['student_no'] = $row['student_no'] !== null ? mb_strtoupper($row['student_no']) : null;

            $results[] = ['row' => $line, ...$this->importRow($course, $row, $seen)];

            if ($row['email'] !== null) {
                $seen[$row['email']] = true;
            }
        }

        return $this->summarise($course, $results, 'course.students_imported');
    }

    public function unenrol(Course $course, User $student): void
    {
        $detached = $course->students()->detach($student->id);

        if ($detached === 0) {
            throw new BusinessRuleException('not-enrolled', 'This student is not enrolled in the course.', 404);
        }

        $this->audit->log('course.student_removed', $course, [
            'student_id' => $student->id,
            'student_name' => $student->name,
        ]);
    }

    /**
     * @param  array{name: ?string, email: ?string, student_no: ?string}  $row
     * @param  array<string, true>  $seen
     * @return array<string, mixed>
     */
    private function importRow(Course $course, array $row, array $seen): array
    {
        $email = (string) $row['email'];

        if ($email !== '' && isset($seen[$email])) {
            return $this->row($email, 'invalid', 'This email appears more than once in the file.');
        }

        $existing = $email !== '' ? User::query()->where('email', $email)->first() : null;

        if ($existing !== null) {
            return match (true) {
                ! $existing->isStudent() => $this->row($email, 'not_student', 'This account is not a student account.'),
                $course->hasStudent($existing) => $this->row($email, 'already_enrolled', 'Already enrolled.'),
                default => $this->enrolRow($course, $existing, 'csv', 'Existing account enrolled.'),
            };
        }

        $validator = Validator::make($row, [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'email:rfc', 'max:190'],
            'student_no' => ['nullable', 'string', 'max:32', 'unique:users,student_no'],
        ], [
            'student_no.unique' => 'This student number belongs to another account.',
        ]);

        if ($validator->fails()) {
            return [...$this->row($email, 'invalid', $validator->errors()->first()), 'errors' => $validator->errors()->toArray()];
        }

        DB::transaction(function () use ($course, $row) {
            $student = $this->provisioner->create([...$row, 'role' => Role::Student], via: 'course-import');
            $this->enrol($course, $student, 'csv');
        });

        return $this->row($email, 'created', 'Account created and enrolled. A password setup link was emailed.');
    }

    private function enrol(Course $course, User $student, string $via): void
    {
        $course->students()->attach($student->id, ['joined_at' => now()]);
        $this->audit->log('course.joined', $course, ['via' => $via, 'student_id' => $student->id]);
    }

    /**
     * @return array{email: string, status: string, message: string}
     */
    private function enrolRow(Course $course, User $student, string $via, string $message): array
    {
        $this->enrol($course, $student, $via);

        return $this->row($student->email, 'enrolled', $message);
    }

    /**
     * @return array{email: string, status: string, message: string}
     */
    private function row(string $email, string $status, string $message): array
    {
        return ['email' => $email, 'status' => $status, 'message' => $message];
    }

    /**
     * @param  list<array<string, mixed>>  $results
     * @return array{summary: array<string, int>, results: list<array<string, mixed>>}
     */
    private function summarise(Course $course, array $results, string $action): array
    {
        $counts = collect($results)->countBy('status');
        $summary = [
            'total' => count($results),
            'enrolled' => $counts->get('enrolled', 0) + $counts->get('created', 0),
            'created' => $counts->get('created', 0),
            'skipped' => count($results) - $counts->get('enrolled', 0) - $counts->get('created', 0),
        ];

        $this->audit->log($action, $course, $summary);

        return ['summary' => $summary, 'results' => $results];
    }
}
