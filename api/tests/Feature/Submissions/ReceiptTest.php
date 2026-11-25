<?php

namespace Tests\Feature\Submissions;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BuildsClassroom;
use Tests\TestCase;

class ReceiptTest extends TestCase
{
    use BuildsClassroom, RefreshDatabase;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildClassroom(0);
        $this->student = $this->enrol(User::factory()->student()->create(['name' => 'Ayesha Noor', 'student_no' => 'FA23-BSE-042']));
    }

    public function test_owner_gets_full_receipt_data(): void
    {
        $assignment = $this->assignment(['title' => 'A2: REST API Design Report']);
        $version = $this->submissionFor($assignment, $this->student)->currentVersion()->first();

        $this->signIn($this->student);

        $this->getJson("/api/v1/versions/{$version->id}/receipt")
            ->assertOk()
            ->assertJsonPath('data.receipt_code', $version->receipt_code)
            ->assertJsonPath('data.sha256', $version->sha256)
            ->assertJsonPath('data.student.name', 'Ayesha Noor')
            ->assertJsonPath('data.student.student_no', 'FA23-BSE-042')
            ->assertJsonPath('data.course.code', 'SE-312')
            ->assertJsonPath('data.assignment.title', 'A2: REST API Design Report')
            ->assertJsonPath('data.verify_url', "http://localhost:5180/verify/{$version->receipt_code}")
            ->assertJsonPath('data.institution', 'AssignGuard University');
    }

    public function test_public_verify_reveals_only_initials(): void
    {
        $assignment = $this->assignment(['title' => 'A2']);
        $version = $this->submissionFor($assignment, $this->student)->currentVersion()->first();

        $response = $this->getJson('/api/v1/receipts/'.strtolower($version->receipt_code))
            ->assertOk()
            ->assertJsonPath('data.valid', true)
            ->assertJsonPath('data.receipt_code', $version->receipt_code)
            ->assertJsonPath('data.student_initials', 'AN')
            ->assertJsonPath('data.course', ['code' => 'SE-312', 'title' => 'Web Engineering'])
            ->assertJsonPath('data.assignment', ['title' => 'A2'])
            ->assertJsonPath('data.sha256', $version->sha256)
            ->assertJsonPath('data.version_no', 1);

        $body = $response->getContent();
        $this->assertStringNotContainsString('Ayesha', $body);
        $this->assertStringNotContainsString('FA23-BSE-042', $body);
        $this->assertStringNotContainsString('answer.txt', $body);
    }

    public function test_unknown_receipt_is_404(): void
    {
        $this->assertApiError($this->getJson('/api/v1/receipts/AG-ZZZZ-ZZZZ'), 404, 'not-found');
    }

    public function test_public_verify_is_rate_limited(): void
    {
        foreach (range(1, 30) as $i) {
            $this->getJson('/api/v1/receipts/AG-AAAA-AAAA')->assertNotFound();
        }

        $this->assertApiError($this->getJson('/api/v1/receipts/AG-AAAA-AAAA'), 429, 'rate-limited');
    }
}
