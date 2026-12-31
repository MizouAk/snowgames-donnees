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
            $table->enum('type', ['cpu', 'gpu', 'ram', 'storage', 'motherboard', 'psu', 'case', 'cooling'])
                ->nullable()
                ->after('image');
        });

        DB::statement("
            UPDATE products
            SET type = CASE
                WHEN
                    LOWER(name) LIKE '%cpu%' OR LOWER(name) LIKE '%processor%' OR LOWER(name) LIKE '%processeur%'
                    OR LOWER(name) LIKE '%ryzen%' OR LOWER(name) LIKE '%intel core%'
                THEN 'cpu'
                WHEN
                    LOWER(name) LIKE '%gpu%' OR LOWER(name) LIKE '%graphics card%' OR LOWER(name) LIKE '%carte graphique%'
                    OR LOWER(name) LIKE '%rtx%' OR LOWER(name) LIKE '%gtx%' OR LOWER(name) LIKE '%radeon%' OR LOWER(name) LIKE '%rx %'
                THEN 'gpu'
                WHEN
                    LOWER(name) LIKE '%ram%' OR LOWER(name) LIKE '%memory%' OR LOWER(name) LIKE '%mémoire%'
                    OR LOWER(name) LIKE '%ddr4%' OR LOWER(name) LIKE '%ddr5%'
                THEN 'ram'
                WHEN
                    LOWER(name) LIKE '%ssd%' OR LOWER(name) LIKE '%hdd%' OR LOWER(name) LIKE '%nvme%'
                    OR LOWER(name) LIKE '%storage%' OR LOWER(name) LIKE '%stockage%'
                    OR LOWER(name) LIKE '%m.2%'
                THEN 'storage'
                WHEN
                    LOWER(name) LIKE '%motherboard%' OR LOWER(name) LIKE '%mainboard%' OR LOWER(name) LIKE '%carte mère%'
                    OR LOWER(name) LIKE '%carte mere%' OR LOWER(name) LIKE '%b550%' OR LOWER(name) LIKE '%b650%'
                    OR LOWER(name) LIKE '%b760%' OR LOWER(name) LIKE '%z790%'
                THEN 'motherboard'
                WHEN
                    LOWER(name) LIKE '%psu%' OR LOWER(name) LIKE '%power supply%' OR LOWER(name) LIKE '%alimentation%'
                    OR LOWER(name) LIKE '%80+ bronze%' OR LOWER(name) LIKE '%80+ gold%' OR LOWER(name) LIKE '%650w%' OR LOWER(name) LIKE '%750w%'
                THEN 'psu'
                WHEN
                    LOWER(name) LIKE '%case%' OR LOWER(name) LIKE '%chassis%' OR LOWER(name) LIKE '%boîtier%' OR LOWER(name) LIKE '%boitier%'
                    OR LOWER(name) LIKE '%airflow%'
                THEN 'case'
                WHEN
                    LOWER(name) LIKE '%cooling%' OR LOWER(name) LIKE '%refroidissement%' OR LOWER(name) LIKE '%watercooling%'
                    OR LOWER(name) LIKE '%aio%' OR LOWER(name) LIKE '%cooler%'
                THEN 'cooling'
                ELSE type
            END
        ");

        if (DB::getDriverName() === 'mysql') {
            DB::statement("
                UPDATE products p
                JOIN categories c ON c.id = p.category_id
                SET p.type = CASE
                    WHEN LOWER(c.name) LIKE '%cpu%' OR LOWER(c.name) LIKE '%processor%' OR LOWER(c.name) LIKE '%processeur%' THEN 'cpu'
                    WHEN LOWER(c.name) LIKE '%gpu%' OR LOWER(c.name) LIKE '%graphic%' OR LOWER(c.name) LIKE '%vga%' OR LOWER(c.name) LIKE '%carte graphique%' THEN 'gpu'
                    WHEN LOWER(c.name) LIKE '%ram%' OR LOWER(c.name) LIKE '%memory%' OR LOWER(c.name) LIKE '%mémoire%' THEN 'ram'
                    WHEN LOWER(c.name) LIKE '%storage%' OR LOWER(c.name) LIKE '%stockage%' OR LOWER(c.name) LIKE '%ssd%' OR LOWER(c.name) LIKE '%hdd%' THEN 'storage'
                    WHEN LOWER(c.name) LIKE '%motherboard%' OR LOWER(c.name) LIKE '%carte mère%' OR LOWER(c.name) LIKE '%carte mere%' THEN 'motherboard'
                    WHEN LOWER(c.name) LIKE '%psu%' OR LOWER(c.name) LIKE '%power supply%' OR LOWER(c.name) LIKE '%alimentation%' THEN 'psu'
                    WHEN LOWER(c.name) LIKE '%case%' OR LOWER(c.name) LIKE '%boîtier%' OR LOWER(c.name) LIKE '%boitier%' THEN 'case'
                    WHEN LOWER(c.name) LIKE '%cooling%' OR LOWER(c.name) LIKE '%refroidissement%' THEN 'cooling'
                    ELSE p.type
                END
                WHERE p.type IS NULL
            ");
        } else {
            DB::statement("
                UPDATE products
                SET type = CASE
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%cpu%' OR LOWER(name) LIKE '%processor%' OR LOWER(name) LIKE '%processeur%') THEN 'cpu'
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%gpu%' OR LOWER(name) LIKE '%graphic%' OR LOWER(name) LIKE '%vga%' OR LOWER(name) LIKE '%carte graphique%') THEN 'gpu'
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%ram%' OR LOWER(name) LIKE '%memory%' OR LOWER(name) LIKE '%mémoire%') THEN 'ram'
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%storage%' OR LOWER(name) LIKE '%stockage%' OR LOWER(name) LIKE '%ssd%' OR LOWER(name) LIKE '%hdd%') THEN 'storage'
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%motherboard%' OR LOWER(name) LIKE '%carte mère%' OR LOWER(name) LIKE '%carte mere%') THEN 'motherboard'
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%psu%' OR LOWER(name) LIKE '%power supply%' OR LOWER(name) LIKE '%alimentation%') THEN 'psu'
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%case%' OR LOWER(name) LIKE '%boîtier%' OR LOWER(name) LIKE '%boitier%') THEN 'case'
                    WHEN category_id IN (SELECT id FROM categories WHERE LOWER(name) LIKE '%cooling%' OR LOWER(name) LIKE '%refroidissement%') THEN 'cooling'
                    ELSE type
                END
                WHERE type IS NULL
            ");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('type');
        });
    }
};
