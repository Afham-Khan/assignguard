<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * announced_at makes AssignmentService::announce() idempotent (sent once, on publish or by the scheduler).
     * due_at becomes nullable so a duplicated draft can start without dates; publishing still requires it.
     */
    public function up(): void
    {
        Schema::table('assignments', function (Blueprint $table) {
            $table->timestamp('announced_at')->nullable()->after('publish_at');
            $table->timestamp('due_at')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('assignments', function (Blueprint $table) {
            $table->dropColumn('announced_at');
        });
    }
};
