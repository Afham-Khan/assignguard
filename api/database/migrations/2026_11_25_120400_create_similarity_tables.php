<?php

use App\Enums\MatchReview;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reference_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->foreignId('assignment_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('original_name');
            $table->string('path');
            $table->foreignId('document_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['course_id', 'assignment_id']);
        });

        Schema::create('similarity_matches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assignment_id')->constrained()->cascadeOnDelete();
            $table->foreignId('document_a_id')->constrained('documents')->cascadeOnDelete();
            $table->foreignId('document_b_id')->constrained('documents')->cascadeOnDelete();
            $table->foreignId('submission_a_id')->nullable()->constrained('submissions')->cascadeOnDelete();
            $table->foreignId('submission_b_id')->nullable()->constrained('submissions')->cascadeOnDelete();
            $table->decimal('score', 4, 1);
            $table->decimal('a_coverage', 4, 1)->default(0);
            $table->decimal('b_coverage', 4, 1)->default(0);
            $table->unsignedInteger('shared_fingerprints')->default(0);
            $table->jsonb('passages')->default('[]');
            $table->enum('review_status', MatchReview::values())->default(MatchReview::Pending->value);
            $table->text('review_note')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();

            $table->unique(['document_a_id', 'document_b_id']);
            $table->index(['assignment_id', 'score']);
            $table->index(['assignment_id', 'review_status']);
            $table->index('submission_a_id');
            $table->index('submission_b_id');
        });

        DB::statement('ALTER TABLE similarity_matches ADD CONSTRAINT similarity_matches_ordered_pair CHECK (document_a_id < document_b_id)');
        DB::statement('ALTER TABLE similarity_matches ADD CONSTRAINT similarity_matches_score_range CHECK (score BETWEEN 0 AND 100)');
    }

    public function down(): void
    {
        Schema::dropIfExists('similarity_matches');
        Schema::dropIfExists('reference_documents');
    }
};
