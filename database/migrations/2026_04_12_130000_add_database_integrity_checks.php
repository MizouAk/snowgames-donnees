<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * MySQL / MariaDB: CHECK constraints and referential rules at DB level.
 * SQLite (local tests): skipped — use MySQL in staging/prod for full enforcement.
 */
return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::getDriverName();
        if (! in_array($driver, ['mysql', 'mariadb'], true)) {
            return;
        }

        $this->runMysql(
            "ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('client', 'admin'))",
            'chk_users_role',
            'users',
        );

        $this->runMysql(
            'ALTER TABLE products ADD CONSTRAINT chk_products_price_non_negative CHECK (price >= 0)',
            'chk_products_price_non_negative',
            'products',
        );

        $this->runMysql(
            'ALTER TABLE products ADD CONSTRAINT chk_products_stock_non_negative CHECK (stock >= 0)',
            'chk_products_stock_non_negative',
            'products',
        );

        $this->runMysql(
            "ALTER TABLE orders ADD CONSTRAINT chk_orders_status CHECK (status IN ('pending','confirmed','shipped','delivered','cancelled'))",
            'chk_orders_status',
            'orders',
        );

        $this->runMysql(
            'ALTER TABLE orders ADD CONSTRAINT chk_orders_total_non_negative CHECK (total >= 0)',
            'chk_orders_total_non_negative',
            'orders',
        );

        $this->runMysql(
            'ALTER TABLE order_items ADD CONSTRAINT chk_order_items_quantity_positive CHECK (quantity >= 1)',
            'chk_order_items_quantity_positive',
            'order_items',
        );

        $this->runMysql(
            'ALTER TABLE order_items ADD CONSTRAINT chk_order_items_price_non_negative CHECK (price >= 0)',
            'chk_order_items_price_non_negative',
            'order_items',
        );

        $this->runMysql(
            'ALTER TABLE cart_items ADD CONSTRAINT chk_cart_items_quantity_positive CHECK (quantity >= 1)',
            'chk_cart_items_quantity_positive',
            'cart_items',
        );

        $this->runMysql(
            'ALTER TABLE reviews ADD CONSTRAINT chk_reviews_rating_range CHECK (rating >= 1 AND rating <= 5)',
            'chk_reviews_rating_range',
            'reviews',
        );
    }

    public function down(): void
    {
        $driver = DB::getDriverName();
        if (! in_array($driver, ['mysql', 'mariadb'], true)) {
            return;
        }

        foreach ([
            ['reviews', 'chk_reviews_rating_range'],
            ['cart_items', 'chk_cart_items_quantity_positive'],
            ['order_items', 'chk_order_items_price_non_negative'],
            ['order_items', 'chk_order_items_quantity_positive'],
            ['orders', 'chk_orders_total_non_negative'],
            ['orders', 'chk_orders_status'],
            ['products', 'chk_products_stock_non_negative'],
            ['products', 'chk_products_price_non_negative'],
            ['users', 'chk_users_role'],
        ] as [$table, $name]) {
            if ($this->checkExists($table, $name)) {
                DB::statement("ALTER TABLE `{$table}` DROP CHECK `{$name}`");
            }
        }
    }

    private function runMysql(string $sql, string $checkName, string $table): void
    {
        if ($this->checkExists($table, $checkName)) {
            return;
        }
        DB::statement($sql);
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
