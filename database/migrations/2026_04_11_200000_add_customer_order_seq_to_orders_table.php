<?php

use App\Models\Order;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->unsignedInteger('customer_order_seq')->nullable()->after('user_id');
        });

        $userIds = Order::query()->distinct()->pluck('user_id');
        foreach ($userIds as $userId) {
            $orders = Order::where('user_id', $userId)
                ->orderBy('created_at')
                ->orderBy('id')
                ->get();
            $seq = 0;
            foreach ($orders as $order) {
                $seq++;
                $order->customer_order_seq = $seq;
                $order->save();
            }
        }
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('customer_order_seq');
        });
    }
};
