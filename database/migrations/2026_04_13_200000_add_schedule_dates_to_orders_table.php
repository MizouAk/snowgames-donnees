<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->date('scheduled_ship_date')->nullable()->after('payment_method');
            $table->date('scheduled_delivery_date')->nullable()->after('scheduled_ship_date');
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn(['scheduled_ship_date', 'scheduled_delivery_date']);
        });
    }
};
