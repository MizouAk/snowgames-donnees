<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ApplyScheduledOrderStatusesTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_does_not_deliver_on_ship_day_when_delivery_is_next_day(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-04-13 09:00:00', 'UTC'));

        $user = User::forceCreate([
            'name' => 'T',
            'email' => 'sched-ship@example.com',
            'password' => Hash::make('password'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $order = Order::forceCreate([
            'user_id' => $user->id,
            'customer_order_seq' => 1,
            'total_minor' => 1000,
            'currency' => 'MAD',
            'status' => 'confirmed',
            'payment_method' => 'cod',
            'scheduled_ship_date' => '2026-04-13',
            'scheduled_delivery_date' => '2026-04-14',
            'address' => 'A',
            'phone' => '1',
        ]);

        Artisan::call('orders:apply-scheduled-statuses');

        $order->refresh();
        $this->assertSame('shipped', $order->status);

        Carbon::setTestNow(Carbon::parse('2026-04-14 09:00:00', 'UTC'));
        Artisan::call('orders:apply-scheduled-statuses');

        $order->refresh();
        $this->assertSame('delivered', $order->status);
    }

    public function test_same_day_ship_and_delivery_can_deliver_when_due(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-04-15 09:00:00', 'UTC'));

        $user = User::forceCreate([
            'name' => 'T',
            'email' => 'sched-same@example.com',
            'password' => Hash::make('password'),
            'role' => 'client',
            'language' => 'en',
        ]);

        $order = Order::forceCreate([
            'user_id' => $user->id,
            'customer_order_seq' => 1,
            'total_minor' => 1000,
            'currency' => 'MAD',
            'status' => 'confirmed',
            'payment_method' => 'cod',
            'scheduled_ship_date' => '2026-04-15',
            'scheduled_delivery_date' => '2026-04-15',
            'address' => 'A',
            'phone' => '1',
        ]);

        Artisan::call('orders:apply-scheduled-statuses');

        $order->refresh();
        $this->assertSame('delivered', $order->status);
    }
}
