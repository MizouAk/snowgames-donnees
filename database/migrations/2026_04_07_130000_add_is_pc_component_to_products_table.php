<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->boolean('is_pc_component')->default(false)->after('type');
            $table->index(['is_pc_component', 'type']);
        });

        // Backfill: only rows already typed as PC parts become PC components.
        DB::table('products')
            ->whereNotNull('type')
            ->update(['is_pc_component' => true]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex('products_is_pc_component_type_index');
            $table->dropColumn('is_pc_component');
        });
    }
};
