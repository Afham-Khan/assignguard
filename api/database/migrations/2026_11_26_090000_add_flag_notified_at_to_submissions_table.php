<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * flag_notified_at: when the teacher was told about the submission's current flagged state. A re-upload
     * that is flagged again does not notify twice; it is cleared once the submission stops being flagged.
     */
    public function up(): void
    {
        Schema::table('submissions', function (Blueprint $table) {
            $table->timestamp('flag_notified_at')->nullable()->after('flagged');
        });

        // Submissions flagged before this column existed were already announced to the teacher.
        DB::table('submissions')->where('flagged', true)->update(['flag_notified_at' => DB::raw('updated_at')]);
    }

    public function down(): void
    {
        Schema::table('submissions', function (Blueprint $table) {
            $table->dropColumn('flag_notified_at');
        });
    }
};
