<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20);
            $table->string('title');
            $table->string('section', 20)->nullable();
            $table->string('term', 40);
            $table->text('description')->nullable();
            $table->foreignId('teacher_id')->constrained('users')->restrictOnDelete();
            $table->string('join_code', 8)->unique();
            $table->boolean('join_enabled')->default(true);
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();

            $table->index('teacher_id');
            $table->index('code');
        });

        Schema::create('course_student', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('users')->cascadeOnDelete();
            $table->timestamp('joined_at')->useCurrent();
            $table->timestamps();

            $table->unique(['course_id', 'student_id']);
            $table->index('student_id');
        });

        Schema::create('announcements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->foreignId('author_id')->constrained('users')->restrictOnDelete();
            $table->string('title');
            $table->text('body');
            $table->boolean('pinned')->default(false);
            $table->timestamps();

            $table->index(['course_id', 'pinned', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('announcements');
        Schema::dropIfExists('course_student');
        Schema::dropIfExists('courses');
    }
};
