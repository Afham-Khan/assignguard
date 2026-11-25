<?php

use App\Enums\AssignmentKind;
use App\Enums\AssignmentStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->text('instructions')->nullable();
            $table->enum('kind', AssignmentKind::values())->default(AssignmentKind::Text->value);
            $table->enum('status', AssignmentStatus::values())->default(AssignmentStatus::Draft->value);
            $table->timestamp('publish_at')->nullable();
            $table->timestamp('due_at');
            $table->timestamp('late_until')->nullable();
            $table->decimal('late_penalty_per_day', 5, 2)->default(0);
            $table->decimal('max_points', 6, 2)->default(100);
            $table->jsonb('allowed_extensions');
            $table->unsignedSmallInteger('max_file_mb')->default(10);
            $table->unsignedSmallInteger('max_attempts')->default(3);
            $table->boolean('similarity_enabled')->default(true);
            $table->unsignedSmallInteger('similarity_threshold')->default(40);
            $table->boolean('show_similarity_to_students')->default(false);
            $table->text('starter_text')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['course_id', 'status']);
            $table->index('due_at');
        });

        DB::statement('ALTER TABLE assignments ADD CONSTRAINT assignments_late_penalty_range CHECK (late_penalty_per_day BETWEEN 0 AND 100)');
        DB::statement('ALTER TABLE assignments ADD CONSTRAINT assignments_max_attempts_range CHECK (max_attempts BETWEEN 1 AND 10)');
        DB::statement('ALTER TABLE assignments ADD CONSTRAINT assignments_threshold_range CHECK (similarity_threshold BETWEEN 1 AND 100)');
        DB::statement('ALTER TABLE assignments ADD CONSTRAINT assignments_max_points_positive CHECK (max_points > 0)');
        DB::statement('ALTER TABLE assignments ADD CONSTRAINT assignments_late_after_due CHECK (late_until IS NULL OR late_until >= due_at)');

        Schema::create('assignment_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assignment_id')->constrained()->cascadeOnDelete();
            $table->string('original_name');
            $table->string('path');
            $table->string('mime', 150);
            $table->unsignedBigInteger('size');
            $table->timestamps();

            $table->index('assignment_id');
        });

        Schema::create('rubric_criteria', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assignment_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->text('description')->nullable();
            $table->decimal('max_points', 6, 2);
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();

            $table->index(['assignment_id', 'position']);
        });

        DB::statement('ALTER TABLE rubric_criteria ADD CONSTRAINT rubric_criteria_max_points_positive CHECK (max_points > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('rubric_criteria');
        Schema::dropIfExists('assignment_files');
        Schema::dropIfExists('assignments');
    }
};
