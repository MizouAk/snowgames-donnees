<?php
// Extrait de SnowGames. Annulation de commande et données agrégées du tableau de bord.

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Exceptions\HttpResponseException;

use App\Models\Order;
use App\Models\Product;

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

    private function throwFail(string $message, int $status = 422, array $errors = []): void
    {
        throw new HttpResponseException($this->fail($message, $status, $errors));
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
}
