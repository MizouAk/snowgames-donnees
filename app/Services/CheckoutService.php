<?php

namespace App\Services;

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use App\Models\Product;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class CheckoutService
{
    private const TX_ATTEMPTS = 5;

    private function throwFail(string $message, int $status = 422, array $errors = []): void
    {
        $payload = ['success' => false, 'message' => $message];
        if ($errors !== []) {
            $payload['errors'] = $errors;
        }
        throw new HttpResponseException(response()->json($payload, $status));
    }

    private function nextCustomerOrderSeq(int $userId): int
    {
        $max = (int) Order::where('user_id', $userId)->lockForUpdate()->max('customer_order_seq');

        return $max + 1;
    }

    /**
     * @param  \Illuminate\Support\Collection<int, \App\Models\CartItem>  $cartItems
     * @return array<int, int>
     */
    private function aggregateDemandFromCartItems(Collection $cartItems): array
    {
        return $cartItems
            ->groupBy('product_id')
            ->map(fn ($group) => (int) $group->sum('quantity'))
            ->all();
    }

    /**
     * @param  array<int, array{product_id: int, quantity: int}>  $lines
     * @return array<int, int>
     */
    private function aggregateDemandFromPromoLines(array $lines): array
    {
        $by = [];
        foreach ($lines as $row) {
            $pid = (int) $row['product_id'];
            $by[$pid] = ($by[$pid] ?? 0) + (int) $row['quantity'];
        }

        return $by;
    }

    /**
     * @param  array<int, string>  $with
     * @return \Illuminate\Support\Collection<int, \App\Models\Product>
     */
    private function lockProductsBySortedIds(array $sortedProductIds, array $with = []): Collection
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

    /**
     * WHY: Single conditional UPDATE prevents double-sell under concurrent checkouts (atomic in InnoDB).
     */
    private function decrementProductStockOrFail(int $productId, int $qty, string $productName): void
    {
        if ($qty <= 0) {
            return;
        }

        $affected = DB::update(
            'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
            [$qty, $productId, $qty]
        );

        if ($affected !== 1) {
            $fresh = (int) Product::query()->whereKey($productId)->value('stock');
            $this->throwFail(
                "Not enough stock for: {$productName}",
                422,
                ['product_id' => $productId, 'available' => $fresh, 'requested' => $qty]
            );
        }
    }

    /**
     * @return array{0: \App\Models\Order, 1: \App\Models\Payment}
     */
    public function checkoutCart(int $userId, string $address, string $phone, string $idempotencyKey): array
    {
        return DB::transaction(function () use ($userId, $address, $phone, $idempotencyKey) {
            $existing = Payment::query()
                ->where('user_id', $userId)
                ->where('idempotency_key', $idempotencyKey)
                ->lockForUpdate()
                ->first();
            if ($existing) {
                $ord = Order::query()->whereKey($existing->order_id)->with(['items.product.category'])->first();
                if (! $ord) {
                    $this->throwFail('Idempotent replay failed: order missing.', 500);
                }

                return [$ord, $existing];
            }

            $cart = Cart::query()
                ->where('user_id', $userId)
                ->lockForUpdate()
                ->first();

            if (! $cart) {
                $this->throwFail('Cart is empty', 422);
            }

            $items = CartItem::query()
                ->where('cart_id', $cart->id)
                ->with(['product'])
                ->lockForUpdate()
                ->get();

            if ($items->count() === 0) {
                $this->throwFail('Cart is empty', 422);
            }

            $demandByProduct = $this->aggregateDemandFromCartItems($items);
            $sortedProductIds = array_keys($demandByProduct);
            sort($sortedProductIds, SORT_NUMERIC);

            $products = $this->lockProductsBySortedIds($sortedProductIds);

            if ($products->count() !== count($sortedProductIds)) {
                $this->throwFail('Product not found', 422);
            }

            foreach ($demandByProduct as $productId => $need) {
                $p = $products->get((int) $productId);
                if (! $p) {
                    $this->throwFail('Product not found', 422);
                }
                if ((int) $p->stock < (int) $need) {
                    $this->throwFail(
                        "Not enough stock for: {$p->name}",
                        422,
                        [
                            'product_id' => (int) $productId,
                            'available' => (int) $p->stock,
                            'requested' => (int) $need,
                        ]
                    );
                }
            }

            $lineTotals = [];
            $currency = 'MAD';
            foreach ($items as $item) {
                $p = $products->get((int) $item->product_id);
                $qty = (int) $item->quantity;
                $unit = (int) $p->price_minor;
                $currency = (string) $p->currency;
                $lineTotals[] = PricingService::lineTotalMinor($unit, $qty);
            }
            $subtotal = PricingService::subtotalFromLineTotals($lineTotals);
            $taxBps = 0;
            $tax = PricingService::taxFromSubtotalMinor($subtotal, $taxBps);
            $totalMinor = PricingService::orderTotalMinor($subtotal, $tax, 0, 0);

            $order = Order::create([
                'user_id' => $userId,
                'customer_order_seq' => $this->nextCustomerOrderSeq($userId),
                'total_minor' => $totalMinor,
                'currency' => $currency,
                'status' => 'pending',
                'address' => $address,
                'phone' => $phone,
            ]);

            foreach ($items as $item) {
                $p = $products->get((int) $item->product_id);
                $qty = (int) $item->quantity;
                $unit = (int) $p->price_minor;
                $lineTotal = PricingService::lineTotalMinor($unit, $qty);
                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $p->id,
                    'quantity' => $qty,
                    'unit_price_minor' => $unit,
                    'line_total_minor' => $lineTotal,
                    'currency' => (string) $p->currency,
                ]);
            }

            foreach ($demandByProduct as $productId => $need) {
                $p = $products->get((int) $productId);
                $this->decrementProductStockOrFail((int) $productId, (int) $need, (string) $p->name);
            }

            CartItem::query()->where('cart_id', $cart->id)->delete();

            $payment = Payment::create([
                'order_id' => $order->id,
                'user_id' => $userId,
                'status' => Payment::STATUS_PENDING,
                'idempotency_key' => $idempotencyKey,
                'psp_reference' => null,
                'amount_minor' => $totalMinor,
                'currency' => $currency,
            ]);

            return [$order->load(['items.product.category']), $payment];
        }, self::TX_ATTEMPTS);
    }

    /**
     * @param  array<int, array{product_id: int, quantity: int}>  $lines
     * @return array{0: \App\Models\Order, 1: \App\Models\Payment}
     */
    public function checkoutPromo(int $userId, array $lines, string $address, string $phone, array $offersIds, string $idempotencyKey): array
    {
        return DB::transaction(function () use ($userId, $lines, $address, $phone, $offersIds, $idempotencyKey) {
            $existing = Payment::query()
                ->where('user_id', $userId)
                ->where('idempotency_key', $idempotencyKey)
                ->lockForUpdate()
                ->first();
            if ($existing) {
                $ord = Order::query()->whereKey($existing->order_id)->with(['items.product.category'])->first();
                if (! $ord) {
                    $this->throwFail('Idempotent replay failed: order missing.', 500);
                }

                return [$ord, $existing];
            }

            $demandByProduct = $this->aggregateDemandFromPromoLines($lines);
            $sortedProductIds = array_keys($demandByProduct);
            sort($sortedProductIds, SORT_NUMERIC);

            $products = $this->lockProductsBySortedIds($sortedProductIds, ['category']);

            if ($products->count() !== count($sortedProductIds)) {
                $this->throwFail('Product not found', 422);
            }

            foreach ($lines as $row) {
                $pid = (int) $row['product_id'];
                $p = $products->get($pid);

                if (! $p) {
                    $this->throwFail('Product not found', 422);
                }

                if (! in_array((int) $p->category_id, $offersIds, true)) {
                    $this->throwFail(
                        'Promotional checkout only allows products from offers / promotion categories.',
                        422
                    );
                }

                if ($p->offer_ends_at && $p->offer_ends_at->isPast()) {
                    $this->throwFail("The offer for \"{$p->name}\" has ended.", 422);
                }
            }

            foreach ($demandByProduct as $productId => $need) {
                $p = $products->get((int) $productId);
                if (! $p) {
                    $this->throwFail('Product not found', 422);
                }
                if ((int) $p->stock < (int) $need) {
                    $this->throwFail(
                        "Not enough stock for: {$p->name}",
                        422,
                        ['product_id' => $p->id, 'available' => (int) $p->stock, 'requested' => (int) $need]
                    );
                }
            }

            $lineTotals = [];
            $currency = 'MAD';
            foreach ($lines as $row) {
                $p = $products->get((int) $row['product_id']);
                $qty = (int) $row['quantity'];
                $unit = (int) $p->price_minor;
                $currency = (string) $p->currency;
                $lineTotals[] = PricingService::lineTotalMinor($unit, $qty);
            }
            $subtotal = PricingService::subtotalFromLineTotals($lineTotals);
            $tax = PricingService::taxFromSubtotalMinor($subtotal, 0);
            $totalMinor = PricingService::orderTotalMinor($subtotal, $tax, 0, 0);

            $order = Order::create([
                'user_id' => $userId,
                'customer_order_seq' => $this->nextCustomerOrderSeq($userId),
                'total_minor' => $totalMinor,
                'currency' => $currency,
                'status' => 'pending',
                'address' => $address,
                'phone' => $phone,
            ]);

            foreach ($lines as $row) {
                $p = $products->get((int) $row['product_id']);
                $qty = (int) $row['quantity'];
                $unit = (int) $p->price_minor;
                $lineTotal = PricingService::lineTotalMinor($unit, $qty);
                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $p->id,
                    'quantity' => $qty,
                    'unit_price_minor' => $unit,
                    'line_total_minor' => $lineTotal,
                    'currency' => (string) $p->currency,
                ]);
            }

            foreach ($demandByProduct as $productId => $need) {
                $p = $products->get((int) $productId);
                $this->decrementProductStockOrFail((int) $productId, (int) $need, (string) $p->name);
            }

            $payment = Payment::create([
                'order_id' => $order->id,
                'user_id' => $userId,
                'status' => Payment::STATUS_PENDING,
                'idempotency_key' => $idempotencyKey,
                'psp_reference' => null,
                'amount_minor' => $totalMinor,
                'currency' => $currency,
            ]);

            return [$order->load(['items.product.category']), $payment];
        }, self::TX_ATTEMPTS);
    }
}
