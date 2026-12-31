<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'mysql') {
            DB::statement("
                ALTER TABLE products
                ADD CONSTRAINT chk_products_pc_component_type_consistency
                CHECK (
                    (is_pc_component = 1 AND type IS NOT NULL)
                    OR
                    (is_pc_component = 0 AND type IS NULL)
                )
            ");
            return;
        }

        if ($driver === 'pgsql') {
            DB::statement("
                ALTER TABLE products
                ADD CONSTRAINT chk_products_pc_component_type_consistency
                CHECK (
                    (is_pc_component = true AND type IS NOT NULL)
                    OR
                    (is_pc_component = false AND type IS NULL)
                )
            ");
        }

        // SQLite: named CHECK via ALTER is not portable across versions; enforced in app + MySQL in prod.
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'mysql') {
            DB::statement("ALTER TABLE products DROP CHECK chk_products_pc_component_type_consistency");
            return;
        }

        if ($driver === 'pgsql') {
            DB::statement("ALTER TABLE products DROP CONSTRAINT chk_products_pc_component_type_consistency");
            return;
        }

        // SQLite drop constraint support is limited; no-op for rollback safety.
    }
};
