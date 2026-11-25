<?php

use App\Enums\FeedbackSource;
use App\Enums\SimilarityStatus;
use App\Enums\SubmissionStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assignment_id')->constrained()->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('users')->restrictOnDelete();
            $table->enum('status', SubmissionStatus::values())->default(SubmissionStatus::Submitted->value);
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->unsignedBigInteger('current_version_id')->nullable();
            $table->timestamp('first_submitted_at')->nullable();
            $table->timestamp('last_submitted_at')->nullable();
            $table->boolean('is_late')->default(false);
            $table->unsignedSmallInteger('late_days')->default(0);
            $table->enum('similarity_status', SimilarityStatus::values())->default(SimilarityStatus::Pending->value);
            $table->decimal('similarity_score', 4, 1)->nullable();
            $table->boolean('flagged')->default(false);
            $table->decimal('raw_score', 6, 2)->nullable();
            $table->decimal('penalty', 6, 2)->nullable();
            $table->decimal('final_score', 6, 2)->nullable();
            $table->text('feedback')->nullable();
            $table->enum('feedback_source', FeedbackSource::values())->nullable();
            $table->foreignId('graded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('graded_at')->nullable();
            $table->timestamp('released_at')->nullable();
            $table->timestamps();

            $table->unique(['assignment_id', 'student_id']);
            $table->index('student_id');
            $table->index(['assignment_id', 'status']);
            $table->index(['assignment_id', 'flagged']);
        });

        Schema::create('submission_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('submission_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('version_no');
            $table->string('original_name');
            $table->string('path');
            $table->string('mime', 150);
            $table->unsignedBigInteger('size');
            $table->char('sha256', 64)->index();
            $table->string('receipt_code', 14)->unique();
            $table->foreignId('document_id')->nullable()->constrained()->nullOnDelete();
            $table->text('note')->nullable();
            $table->timestamp('submitted_at');
            $table->string('ip', 45)->nullable();
            $table->timestamps();

            $table->unique(['submission_id', 'version_no']);
            $table->index('document_id');
        });

        Schema::table('submissions', function (Blueprint $table) {
            $table->foreign('current_version_id')->references('id')->on('submission_versions')->nullOnDelete();
        });

        DB::statement('ALTER TABLE submissions ADD CONSTRAINT submissions_similarity_range CHECK (similarity_score IS NULL OR similarity_score BETWEEN 0 AND 100)');

        Schema::create('rubric_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('submission_id')->constrained()->cascadeOnDelete();
            $table->foreignId('criterion_id')->constrained('rubric_criteria')->cascadeOnDelete();
            $table->decimal('points', 6, 2);
            $table->text('comment')->nullable();
            $table->timestamps();

            $table->unique(['submission_id', 'criterion_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rubric_scores');
        Schema::table('submissions', function (Blueprint $table) {
            $table->dropForeign(['current_version_id']);
        });
        Schema::dropIfExists('submission_versions');
        Schema::dropIfExists('submissions');
    }
};
