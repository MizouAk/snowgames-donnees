<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * WHY: Prior MySQL CHECKs referenced legacy float columns (`price`, `total`); after fintech migration
 * we must re-bind constraints to integer minor-unit columns and extend order status for payments.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return;
        }

        $this->dropCheckIfExists('products', 'chk_products_price_non_negative');
        $this->dropCheckIfExists('orders', 'chk_orders_total_non_negative');
        $this->dropCheckIfExists('orders', 'chk_orders_status');
        $this->dropCheckIfExists('order_items', 'chk_order_items_price_non_negative');

        $this->addCheckIfMissing(
            'products',
            'chk_products_price_minor_non_negative',
            'ALTER TABLE products ADD CONSTRAINT chk_products_price_minor_non_negative CHECK (price_minor >= 0)'
        );
        $this->addCheckIfMissing(
            'orders',
            'chk_orders_total_minor_non_negative',
            'ALTER TABLE orders ADD CONSTRAINT chk_orders_total_minor_non_negative CHECK (total_minor >= 0)'
        );
        $this->addCheckIfMissing(
            'orders',
            'chk_orders_status',
            "ALTER TABLE orders ADD CONSTRAINT chk_orders_status CHECK (status IN ('pending','paid','confirmed','shipped','delivered','cancelled'))"
        );
        $this->addCheckIfMissing(
            'order_items',
            'chk_order_items_unit_price_minor_non_negative',
            'ALTER TABLE order_items ADD CONSTRAINT chk_order_items_unit_price_minor_non_negative CHECK (unit_price_minor >= 0)'
        );
    }

    public function down(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return;
        }

        $this->dropCheckIfExists('order_items', 'chk_order_items_unit_price_minor_non_negative');
        $this->dropCheckIfExists('orders', 'chk_orders_status');
        $this->dropCheckIfExists('orders', 'chk_orders_total_minor_non_negative');
        $this->dropCheckIfExists('products', 'chk_products_price_minor_non_negative');
    }

    private function addCheckIfMissing(string $table, string $name, string $sql): void
    {
        if ($this->checkExists($table, $name)) {
            return;
        }
        DB::statement($sql);
    }

    private function dropCheckIfExists(string $table, string $name): void
    {
        if ($this->checkExists($table, $name)) {
            DB::statement("ALTER TABLE `{$table}` DROP CHECK `{$name}`");
        }
    }

    private function checkExists(string $table, string $checkName): bool
    {
        $db = DB::getDatabaseName();
        $row = DB::selectOne(
            'SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = ?',
            [$db, $table, $checkName, 'CHECK']
        );

        return $row !== null;
    }
};
