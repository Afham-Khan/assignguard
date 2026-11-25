<?php

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('documents', function (Blueprint $table) {
            $table->id();
            $table->enum('source', DocumentSource::values());
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->foreignId('assignment_id')->nullable()->constrained()->cascadeOnDelete();
            $table->text('text')->nullable();
            $table->unsignedInteger('word_count')->default(0);
            $table->unsignedInteger('fingerprint_count')->default(0);
            $table->enum('status', DocumentStatus::values())->default(DocumentStatus::Pending->value);
            $table->text('error')->nullable();
            $table->timestamps();

            $table->index(['assignment_id', 'source', 'status']);
            $table->index(['course_id', 'source']);
        });

        Schema::create('fingerprints', function (Blueprint $table) {
            $table->id();
            $table->foreignId('document_id')->constrained()->cascadeOnDelete();
            $table->bigInteger('hash');
            $table->unsignedInteger('position');

            $table->index('hash');
            $table->index('document_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('fingerprints');
        Schema::dropIfExists('documents');
    }
};
