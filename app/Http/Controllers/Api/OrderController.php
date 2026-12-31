<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Exceptions\HttpResponseException;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use App\Models\Product;
use App\Services\OrderScheduleStatusService;
use Illuminate\Support\Str;

class OrderController extends Controller
{
    private const TX_ATTEMPTS = 5;

    /**
     * Lock product rows in a stable primary-key order to reduce deadlocks under concurrency.
     *
     * @param  array<int, int>  $sortedProductIds
     * @param  array<int, string>  $with
     * @return \Illuminate\Support\Collection<int, \App\Models\Product>
     */
    private function lockProductsBySortedIds(array $sortedProductIds, array $with = [])
    {
        if ($sortedProductIds === []) {
            return collect();
        }

        $q = Product::query()
            ->whereIn('id', $sortedProductIds)
            ->orderBy('id')
            ->lockForUpdate();

        if ($with !== []) {
            $q->with($with);
        }

        return $q->get()->keyBy('id');
    }

    private function success($data = null, string $message = null, int $status = 200)
    {
        $payload = ['success' => true];
        if ($message !== null) $payload['message'] = $message;
        if ($data !== null) $payload['data'] = $data;

        return response()->json($payload, $status);
    }

    private function fail(string $message, int $status = 422, array $errors = [])
    {
        $payload = ['success' => false, 'message' => $message];
        if (!empty($errors)) $payload['errors'] = $errors;

        return response()->json($payload, $status);
    }

    // هادي هي اللي بدلات abort() — كتخلي response ديال error موحّد حتى داخل transaction
    private function throwFail(string $message, int $status = 422, array $errors = []): void
    {
        throw new HttpResponseException($this->fail($message, $status, $errors));
    }

    // GET /api/orders
    public function index(Request $request)
    {
        app(OrderScheduleStatusService::class)->applyDueStatuses();

        $perPage = (int) $request->query('per_page', 10);

        $orders = Order::where('user_id', auth()->id())
            ->with(['items.product.category'])
            ->orderBy('id', 'desc')
            ->paginate($perPage);

        return $this->success($orders);
    }

    // GET /api/orders/{id}
    public function show($id)
    {
        app(OrderScheduleStatusService::class)->applyDueStatuses();

        $order = Order::where('id', $id)
            ->with(['items.product.category'])
            ->first();

        if (! $order || ! auth()->user()->can('view', $order)) {
            return $this->fail('Order not found', 404);
        }

        return $this->success($order);
    }

    // POST /api/orders/{id}/cancel
    public function cancel($id)
    {
        $order = Order::where('id', $id)->with(['items'])->first();

        if (! $order || ! auth()->user()->can('cancel', $order)) {
            return $this->fail('Order not found', 404);
        }

        $order = DB::transaction(function () use ($order) {

            $locked = Order::where('id', $order->id)
                ->lockForUpdate()
                ->with(['items'])
                ->first();

            if (! $locked) {
                $this->throwFail('Order not found', 404);
            }

            if (! in_array($locked->status, ['pending'], true)) {
                $this->throwFail('Only unpaid pending orders can be cancelled', 422);
            }

            $productIds = $locked->items->pluck('product_id')->unique()->sort()->values()->all();
            $this->lockProductsBySortedIds($productIds);

            foreach ($locked->items as $item) {
                Product::query()
                    ->whereKey($item->product_id)
                    ->increment('stock', (int) $item->quantity);
            }

            $locked->status = 'cancelled';
            $locked->save();

            return $locked->load(['items.product.category']);
        }, self::TX_ATTEMPTS);

        return $this->success($order, 'Order cancelled');
    }

    /**
     * Customer chooses cash on delivery for a pending order (pay when receiving).
     */
    public function chooseCashOnDelivery(string $id)
    {
        $order = Order::where('id', $id)->first();

        if (! $order || ! auth()->user()->can('view', $order)) {
            return $this->fail('Order not found', 404);
        }

        $order = DB::transaction(function () use ($order) {
            $locked = Order::query()->whereKey($order->id)->lockForUpdate()->first();

            if (! $locked) {
                $this->throwFail('Order not found', 404);
            }

            if ($locked->status !== 'pending') {
                $this->throwFail('Only pending orders can choose cash on delivery.', 422);
            }

            $locked->payment_method = 'cod';
            $locked->status = 'confirmed';
            $locked->save();

            return $locked->load(['items.product.category']);
        }, self::TX_ATTEMPTS);

        return $this->success($order, 'Cash on delivery selected');
    }

    /**
     * Complete online payment (demo / local only, or SIMULATE_ONLINE_PAYMENT=true).
     * Real production should use your PSP checkout + webhook instead.
     */
    public function completeOnlinePayment(string $id)
    {
        $allowed = app()->environment('local') || (bool) config('services.simulate_online_payment', false);
        if (! $allowed) {
            return $this->fail('Online payment is not enabled on this server. Use your payment provider.', 503);
        }

        $order = Order::where('id', $id)->first();

        if (! $order || ! auth()->user()->can('view', $order)) {
            return $this->fail('Order not found', 404);
        }

        $order = DB::transaction(function () use ($order) {
            $lockedOrder = Order::query()->whereKey($order->id)->lockForUpdate()->first();

            if (! $lockedOrder) {
                $this->throwFail('Order not found', 404);
            }

            if ($lockedOrder->status !== 'pending') {
                $this->throwFail('This order is not awaiting online payment.', 422);
            }

            $payment = Payment::query()->where('order_id', $lockedOrder->id)->lockForUpdate()->first();

            if (! $payment) {
                $this->throwFail('Payment not found', 404);
            }

            if ($payment->status === Payment::STATUS_PAID) {
                $this->throwFail('Payment already completed.', 422);
            }

            if ($payment->status === Payment::STATUS_FAILED) {
                $this->throwFail('Payment failed. Contact support or place a new order.', 422);
            }

            if (in_array($payment->status, [Payment::STATUS_PENDING, Payment::STATUS_AUTHORIZED], true)) {
                $payment->transition(Payment::STATUS_PAID, 'simulated:'.(string) Str::uuid());
            }

            $lockedOrder->payment_method = 'online';
            $lockedOrder->status = 'paid';
            $lockedOrder->save();

            return $lockedOrder->load(['items.product.category']);
        }, self::TX_ATTEMPTS);

        return $this->success($order, 'Payment successful');
    }

    // GET /api/admin/orders (Admin only - view all customer orders, NOT admin's own)
    public function allOrders(Request $request)
    {
        $this->authorize('viewAnyAdmin', Order::class);

        app(OrderScheduleStatusService::class)->applyDueStatuses();

        $perPage = (int) $request->query('per_page', 15);

        // Get all orders EXCEPT admin's own orders
        $orders = Order::where('user_id', '!=', auth()->id())
            ->with(['items.product.category', 'user'])
            ->orderBy('id', 'desc')
            ->paginate($perPage);

        return $this->success($orders);
    }

    /**
     * Admin: only cancellation is manual. Other statuses come from checkout (client) or the daily scheduler.
     */
    public function updateStatus($id, Request $request)
    {
        $data = $request->validate([
            'status' => 'required|string|in:cancelled',
        ]);

        $order = Order::with(['items', 'user'])->find($id);

        if (! $order) {
            return $this->fail('Order not found', 404);
        }

        if (! auth()->user()->can('adminUpdate', $order)) {
            return $this->fail('Order not found', 404);
        }

        $order = DB::transaction(function () use ($order, $data) {
            $locked = Order::query()
                ->whereKey($order->id)
                ->lockForUpdate()
                ->with(['items', 'user'])
                ->first();

            if ($data['status'] === 'cancelled' && $locked->status !== 'cancelled') {
                $productIds = $locked->items->pluck('product_id')->unique()->sort()->values()->all();
                $this->lockProductsBySortedIds($productIds);
                foreach ($locked->items as $item) {
                    Product::query()
                        ->whereKey($item->product_id)
                        ->increment('stock', (int) $item->quantity);
                }
            }

            $locked->status = $data['status'];
            $locked->save();

            return $locked;
        }, self::TX_ATTEMPTS);

        try {
            \App\Services\NotificationService::notifyOrderStatusUpdate(
                $order->user_id,
                $order->id,
                $data['status'],
                $order->user?->language ?? 'en'
            );
        } catch (\Throwable $e) {
            report($e);
        }

        return $this->success($order->load(['items.product.category']), 'Order cancelled');
    }

    /** Admin: set ship / delivery calendar dates (status changes are automatic). */
    public function updateOrderSchedule(string $id, Request $request)
    {
        $data = $request->validate([
            'scheduled_ship_date' => 'nullable|date',
            'scheduled_delivery_date' => 'nullable|date',
        ]);

        $order = Order::with('user')->find($id);

        if (! $order || ! auth()->user()->can('adminUpdate', $order)) {
            return $this->fail('Order not found', 404);
        }

        if ($order->status === 'cancelled') {
            return $this->fail('Cannot edit schedule for a cancelled order.', 422);
        }

        if (! empty($data['scheduled_ship_date']) && ! empty($data['scheduled_delivery_date'])) {
            if ($data['scheduled_delivery_date'] < $data['scheduled_ship_date']) {
                return $this->fail('Delivery date must be on or after ship date.', 422);
            }
        }

        DB::transaction(function () use ($order, $data) {
            $locked = Order::query()->whereKey($order->id)->lockForUpdate()->first();
            $locked->scheduled_ship_date = $data['scheduled_ship_date'] ?? null;
            $locked->scheduled_delivery_date = $data['scheduled_delivery_date'] ?? null;
            $locked->save();
        }, self::TX_ATTEMPTS);

        app(OrderScheduleStatusService::class)->applyDueStatuses();

        return $this->success($order->fresh()->load(['items.product.category', 'user']), 'Schedule updated');
    }

    // GET /api/admin/chart-stats  (Admin - aggregated chart data)
    public function chartStats()
    {
        $this->authorize('viewAnyAdmin', Order::class);

        $year = now()->year;

        // Monthly order counts (current year)
        $monthlyOrdersRaw = Order::selectRaw('MONTH(created_at) as month, COUNT(*) as count')
            ->whereYear('created_at', $year)
            ->groupBy('month')
            ->pluck('count', 'month');

        // Monthly revenue, exclude cancelled (current year)
        $monthlyRevenueRaw = Order::selectRaw('MONTH(created_at) as month, SUM(total_minor) / 100.0 as revenue')
            ->whereYear('created_at', $year)
            ->where('status', '!=', 'cancelled')
            ->groupBy('month')
            ->pluck('revenue', 'month');

        // Top 8 products by total quantity ordered (all time)
        $topProducts = DB::table('order_items')
            ->join('products', 'order_items.product_id', '=', 'products.id')
            ->selectRaw('products.name, SUM(order_items.quantity) as total_qty')
            ->groupBy('products.id', 'products.name')
            ->orderByDesc('total_qty')
            ->limit(8)
            ->get();

        // Build 12-element arrays (index 0 = January)
        $orders  = [];
        $revenue = [];
        for ($m = 1; $m <= 12; $m++) {
            $orders[]  = (int)   ($monthlyOrdersRaw[$m]  ?? 0);
            $revenue[] = (float) ($monthlyRevenueRaw[$m] ?? 0);
        }

        $totalOrders  = Order::where('status', '!=', 'cancelled')->count();
        $totalRevenue = Order::where('status', '!=', 'cancelled')
            ->sum('total_minor');

        $paymentCod = (int) Order::query()
            ->where('status', '!=', 'cancelled')
            ->where('payment_method', 'cod')
            ->count();
        $paymentOnline = (int) Order::query()
            ->where('status', '!=', 'cancelled')
            ->where('payment_method', 'online')
            ->count();
        $paymentUnset = (int) Order::query()
            ->where('status', '!=', 'cancelled')
            ->where(function ($q) {
                $q->whereNull('payment_method')->orWhere('payment_method', '');
            })
            ->count();

        return $this->success([
            'monthly_orders'  => $orders,
            'monthly_revenue' => $revenue,
            'top_products'    => $topProducts,
            'total_orders'    => $totalOrders,
            'total_revenue'   => round(((int) $totalRevenue) / 100, 2),
            'year'            => $year,
            'payment_method_breakdown' => [
                'cod' => $paymentCod,
                'online' => $paymentOnline,
                'unspecified' => $paymentUnset,
            ],
        ]);
    }

    // POST /api/admin/orders/{id}/cancel  (Admin force-cancel any order)
    public function adminCancel($id)
    {
        $order = Order::with(['items', 'user'])->find($id);

        if (! $order) {
            return $this->fail('Order not found', 404);
        }

        if (! auth()->user()->can('adminUpdate', $order)) {
            return $this->fail('Order not found', 404);
        }

        if ($order->status === 'cancelled') {
            return $this->fail('Order is already cancelled', 422);
        }

        $order = DB::transaction(function () use ($order) {
            $locked = Order::query()
                ->whereKey($order->id)
                ->lockForUpdate()
                ->with(['items', 'user'])
                ->first();

            if ($locked->status === 'cancelled') {
                return $locked;
            }

            if ($locked->status !== 'delivered') {
                $productIds = $locked->items->pluck('product_id')->unique()->sort()->values()->all();
                $this->lockProductsBySortedIds($productIds);
                foreach ($locked->items as $item) {
                    Product::query()
                        ->whereKey($item->product_id)
                        ->increment('stock', (int) $item->quantity);
                }
            }

            $locked->status = 'cancelled';
            $locked->save();

            return $locked;
        }, self::TX_ATTEMPTS);

        return $this->success($order->load(['items.product.category']), 'Order cancelled');
    }
}
