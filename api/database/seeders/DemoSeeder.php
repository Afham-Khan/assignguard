<?php

namespace Database\Seeders;

use App\Enums\AssignmentKind;
use App\Enums\AssignmentStatus;
use App\Enums\Role;
use App\Models\Announcement;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DemoSeeder extends Seeder
{
    public const PASSWORD = 'Password123';

    private const STUDENTS = [
        'Ayesha Siddiqui', 'Muhammad Usman', 'Fatima Zahra', 'Hamza Qureshi', 'Zainab Raza',
        'Ali Haider', 'Hira Javed', 'Abdullah Khan', 'Maryam Nawaz Butt', 'Saad Rehman',
        'Iqra Shahid', 'Taha Farooq', 'Mahnoor Iqbal', 'Hassan Ali Shah', 'Noor ul Ain',
        'Umer Farooq', 'Sana Tariq', 'Bilal Hussain', 'Amna Riaz', 'Danish Mehmood',
        'Rabia Anwar', 'Fahad Mustafa', 'Areeba Aslam', 'Shahzaib Akram', 'Kinza Waheed',
        'Moiz Chaudhry', 'Laiba Arshad', 'Talha Saeed', 'Eman Fatima', 'Zeeshan Haider',
    ];

    public function run(SettingsService $settings): void
    {
        $settings->seedDefaults();

        $password = Hash::make(self::PASSWORD);

        $this->user('admin@assignguard.test', 'Admin Office', Role::Admin, $password, department: 'Academic Affairs');
        $sana = $this->user('sana.malik@assignguard.test', 'Dr. Sana Malik', Role::Teacher, $password, department: 'Software Engineering');
        $bilal = $this->user('bilal.ahmed@assignguard.test', 'Bilal Ahmed', Role::Teacher, $password, department: 'Computer Science');

        $students = collect(self::STUDENTS)->values()->map(fn (string $name, int $i) => $this->user(
            sprintf('student%02d@assignguard.test', $i + 1),
            $name,
            Role::Student,
            $password,
            studentNo: sprintf('FA23-BSE-%03d', $i + 1),
            department: 'Software Engineering',
        ));

        $web = $this->course($sana, 'SE-312', 'Web Engineering', 'A', 'WEBENG26',
            'Server-side MVC with Laravel, REST API design, authentication, security and testing.');
        $ds = $this->course($bilal, 'CS-221', 'Data Structures', 'B', 'DSTRUC26',
            'Linear and non-linear data structures, complexity analysis and implementation labs.');
        $sqe = $this->course($sana, 'SE-341', 'Software Quality Engineering', 'A', 'SQUALT26',
            'Test planning, reviews, inspections, metrics and quality assurance processes.');

        $this->enrol($web, $students);
        $this->enrol($ds, $students->slice(0, 20));
        $this->enrol($sqe, $students->slice(10, 20));

        $this->announce($web, $sana, 'Welcome to Web Engineering', 'Course outline and grading policy are in the first lecture slides. All submissions go through AssignGuard; keep your receipt codes.', true);
        $this->announce($web, $sana, 'A2 late window', 'The API design report accepts late submissions for two days with a 10% per-day penalty.');
        $this->announce($ds, $bilal, 'Lab timings', 'Labs run on Tuesday and Thursday, 11:00 to 13:00 in Lab 4.', true);
        $this->announce($ds, $bilal, 'Plagiarism reminder', 'Code submissions are compared within the class. Discuss ideas, but write your own code.');
        $this->announce($sqe, $sana, 'Project groups', 'Form groups of three by Friday and share the member list in class.');

        $this->seedWebAssignments($web);
        $this->seedDataStructuresAssignments($ds);
        $this->seedQualityAssignments($sqe);
    }

    private function seedWebAssignments(Course $course): void
    {
        $this->assignment($course, 'A1: Responsive Portfolio Page', [
            'status' => AssignmentStatus::Closed,
            'due_at' => now()->subDays(21)->setTime(23, 59),
            'instructions' => "Build a responsive single-page portfolio using semantic HTML and CSS.\n\nSubmit a PDF report with screenshots at phone, tablet and desktop widths.",
        ], [
            ['Semantic structure', 'Correct use of landmarks, headings and lists.', 30],
            ['Responsive layout', 'Works at 375px, 768px and 1280px without horizontal scroll.', 40],
            ['Report quality', 'Clear screenshots and explanation of decisions.', 30],
        ]);

        $this->assignment($course, 'A2: REST API Design Report', [
            'status' => AssignmentStatus::Published,
            'due_at' => now()->subDays(2)->setTime(23, 59),
            'late_until' => now()->addDays(2)->setTime(23, 59),
            'late_penalty_per_day' => 10,
            'instructions' => "Design the REST API for a library system. Document resources, routes, status codes and validation rules.\n\nExplain how Laravel Form Requests and API Resources map to your design.",
            'starter_text' => 'Design the REST API for a library system. Document resources, routes, status codes and validation rules.',
        ], [
            ['Resource modelling', 'Sensible resources, relationships and naming.', 30],
            ['HTTP semantics', 'Correct verbs, status codes and error envelope.', 30],
            ['Validation and security', 'Validation rules, authorisation and rate limits.', 25],
            ['Writing', 'Clear, well-structured report.', 15],
        ]);

        $this->assignment($course, 'A3: Sanctum SPA Authentication', [
            'status' => AssignmentStatus::Published,
            'due_at' => now()->addDays(7)->setTime(23, 59),
            'late_until' => now()->addDays(9)->setTime(23, 59),
            'late_penalty_per_day' => 15,
            'max_attempts' => 5,
            'instructions' => 'Explain the cookie-based SPA authentication flow in Laravel Sanctum: CSRF cookie, session regeneration, logout and session invalidation. Include sequence diagrams.',
        ], [
            ['Flow explanation', 'Correct order of requests and cookies.', 40],
            ['Security analysis', 'CSRF, session fixation and XSS considerations.', 40],
            ['Diagrams', 'Readable sequence diagrams.', 20],
        ]);

        $this->assignment($course, 'A4: Final Project Proposal', [
            'status' => AssignmentStatus::Draft,
            'due_at' => now()->addDays(21)->setTime(23, 59),
            'instructions' => 'One-page proposal: problem, users, core features, data model sketch and tech stack.',
        ], [
            ['Problem and users', null, 30],
            ['Feature scope', null, 40],
            ['Data model', null, 30],
        ]);

        $this->assignment($course, 'Quiz 2 Reflection', [
            'status' => AssignmentStatus::Published,
            'publish_at' => now()->addDays(3)->setTime(9, 0),
            'due_at' => now()->addDays(10)->setTime(23, 59),
            'max_points' => 10,
            'max_attempts' => 1,
            'instructions' => 'Short reflection on the mistakes you made in Quiz 2 and how you corrected them.',
        ], []);
    }

    private function seedDataStructuresAssignments(Course $course): void
    {
        $code = ['kind' => AssignmentKind::Code, 'allowed_extensions' => ['cpp', 'c', 'java', 'py', 'txt']];

        $this->assignment($course, 'Lab 3: Linked List Implementation', [
            ...$code,
            'status' => AssignmentStatus::Closed,
            'due_at' => now()->subDays(14)->setTime(17, 0),
            'max_points' => 50,
            'instructions' => 'Implement a singly linked list with insert, delete, search and reverse. Include a main() that tests each operation.',
        ], [
            ['Correctness', 'All operations behave correctly, including edge cases.', 25],
            ['Code quality', 'Naming, structure and memory handling.', 15],
            ['Tests', 'main() exercises every operation.', 10],
        ]);

        $this->assignment($course, 'Lab 5: Binary Search Tree', [
            ...$code,
            'status' => AssignmentStatus::Published,
            'due_at' => now()->addDays(5)->setTime(17, 0),
            'max_points' => 50,
            'similarity_threshold' => 35,
            'instructions' => 'Implement a BST with insert, delete (all three cases), in-order, pre-order and post-order traversal.',
            'starter_text' => "class Node {\n  int key;\n  Node left, right;\n}",
        ], [
            ['Insert and search', null, 15],
            ['Delete', 'Handles leaf, one child and two children.', 20],
            ['Traversals', null, 15],
        ]);

        $this->assignment($course, 'Assignment 2: Hashing Analysis', [
            'status' => AssignmentStatus::Published,
            'due_at' => now()->subDay()->setTime(23, 59),
            'late_penalty_per_day' => 20,
            'instructions' => 'Compare chaining and open addressing with experiments at load factors 0.25, 0.5, 0.75 and 0.9. Submit a PDF report.',
        ], [
            ['Experiment design', null, 40],
            ['Analysis', null, 40],
            ['Presentation', null, 20],
        ]);
    }

    private function seedQualityAssignments(Course $course): void
    {
        $this->assignment($course, 'Test Plan for a Submission Portal', [
            'status' => AssignmentStatus::Published,
            'due_at' => now()->addDays(10)->setTime(23, 59),
            'late_until' => now()->addDays(12)->setTime(23, 59),
            'late_penalty_per_day' => 5,
            'show_similarity_to_students' => true,
            'instructions' => 'Write an IEEE 829 style test plan for a university assignment submission portal.',
        ], [
            ['Scope and approach', null, 30],
            ['Test cases', 'Coverage of functional and security cases.', 50],
            ['Risks and schedule', null, 20],
        ]);

        $this->assignment($course, 'Code Review Checklist', [
            'status' => AssignmentStatus::Draft,
            'due_at' => now()->addDays(25)->setTime(23, 59),
            'instructions' => 'Prepare a code review checklist for a PHP web application.',
        ], [
            ['Completeness', null, 60],
            ['Clarity', null, 40],
        ]);
    }

    private function user(
        string $email,
        string $name,
        Role $role,
        string $passwordHash,
        ?string $studentNo = null,
        ?string $department = null,
    ): User {
        $user = User::query()->firstOrNew(['email' => $email]);

        $user->forceFill([
            'name' => $name,
            'role' => $role,
            'student_no' => $studentNo,
            'department' => $department,
            'is_active' => true,
            'email_verified_at' => $user->email_verified_at ?? now(),
        ]);

        if (! $user->exists) {
            $user->forceFill(['password' => $passwordHash]);
        }

        $user->save();

        return $user;
    }

    private function course(User $teacher, string $code, string $title, ?string $section, string $joinCode, string $description): Course
    {
        return Course::updateOrCreate(
            ['join_code' => $joinCode],
            [
                'code' => $code,
                'title' => $title,
                'section' => $section,
                'term' => 'Fall 2026',
                'description' => $description,
                'teacher_id' => $teacher->id,
                'join_enabled' => true,
            ],
        );
    }

    /**
     * @param  Collection<int, User>  $students
     */
    private function enrol(Course $course, Collection $students): void
    {
        $course->students()->syncWithoutDetaching(
            $students->mapWithKeys(fn (User $s) => [$s->id => ['joined_at' => now()->subWeeks(10)]])->all(),
        );
    }

    private function announce(Course $course, User $author, string $title, string $body, bool $pinned = false): void
    {
        Announcement::updateOrCreate(
            ['course_id' => $course->id, 'title' => $title],
            ['author_id' => $author->id, 'body' => $body, 'pinned' => $pinned],
        );
    }

    /**
     * @param  list<array{0: string, 1: ?string, 2: int}>  $rubric
     */
    private function assignment(Course $course, string $title, array $attributes, array $rubric): Assignment
    {
        return DB::transaction(function () use ($course, $title, $attributes, $rubric) {
            $assignment = Assignment::updateOrCreate(
                ['course_id' => $course->id, 'title' => $title],
                [
                    'kind' => AssignmentKind::Text,
                    'publish_at' => null,
                    'late_until' => null,
                    'late_penalty_per_day' => 10,
                    'max_points' => $rubric ? array_sum(array_column($rubric, 2)) : 100,
                    'allowed_extensions' => ['pdf', 'docx', 'txt'],
                    'max_file_mb' => 10,
                    'max_attempts' => 3,
                    'similarity_enabled' => true,
                    'similarity_threshold' => 40,
                    'show_similarity_to_students' => false,
                    'starter_text' => null,
                    'created_by' => $course->teacher_id,
                    ...$attributes,
                ],
            );

            foreach (array_values($rubric) as $position => [$criterion, $description, $points]) {
                $assignment->rubric()->updateOrCreate(
                    ['title' => $criterion],
                    ['description' => $description, 'max_points' => $points, 'position' => $position],
                );
            }

            return $assignment;
        });
    }
}
