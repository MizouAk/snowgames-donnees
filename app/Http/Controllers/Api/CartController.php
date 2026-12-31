<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\Exceptions\HttpResponseException;

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Product;
use App\Services\PricingService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CartController extends Controller
{
    private const TX_ATTEMPTS = 5;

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

    // إذا بغيتي توقف flow داخل أي مكان (حتى داخل transaction)
    private function throwFail(string $message, int $status = 422, array $errors = []): void
    {
        throw new HttpResponseException($this->fail($message, $status, $errors));
    }

    private function userCart(): Cart
    {
        $userId = auth()->id();
        if (!$userId) {
            $this->throwFail('Unauthenticated', 401);
        }

        return Cart::firstOrCreate(['user_id' => $userId]);
    }

    private function cartResponse(Cart $cart)
    {
        $cart->load(['items.product.category']);

        $totalMinor = 0;

        $items = $cart->items->map(function ($item) use (&$totalMinor) {
            $unitMinor = (int) $item->product->price_minor;
            $subMinor = PricingService::lineTotalMinor($unitMinor, (int) $item->quantity);
            $totalMinor += $subMinor;

            return [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'quantity' => (int) $item->quantity,
                'product' => $item->product,
                'unit_price' => PricingService::formatMinorForDisplay($unitMinor),
                'subtotal' => PricingService::formatMinorForDisplay($subMinor),
            ];
        });

        return $this->success([
            'items' => $items,
            'total' => PricingService::formatMinorForDisplay($totalMinor),
        ]);
    }

    // GET /api/cart
    public function index()
    {
        $cart = $this->userCart();
        return $this->cartResponse($cart);
    }

    // POST /api/cart/add  {product_id, quantity}
    public function add(Request $request)
    {
        $data = $request->validate([
            'product_id' => 'required|integer|exists:products,id',
            'quantity'   => 'sometimes|integer|min:1|max:100',
        ]);

        $qty = (int) ($data['quantity'] ?? 1);

        DB::transaction(function () use ($data, $qty) {
            $userId = auth()->id();
            $product = Product::query()
                ->whereKey($data['product_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if ((int) $product->stock <= 0) {
                $this->throwFail('This product is out of stock.', 422);
            }

            $cart = Cart::query()->firstOrCreate(['user_id' => $userId]);
            $cart = Cart::query()->whereKey($cart->id)->lockForUpdate()->firstOrFail();

            $item = CartItem::query()
                ->where('cart_id', $cart->id)
                ->where('product_id', $data['product_id'])
                ->lockForUpdate()
                ->first();

            $currentQty = $item ? (int) $item->quantity : 0;
            $newQty = $currentQty + $qty;

            if ($newQty > (int) $product->stock) {
                $this->throwFail(
                    'Only '.$product->stock.' unit(s) available. You already have '.$currentQty.' in your cart.',
                    422
                );
            }

            if ($item) {
                $item->quantity = $newQty;
                $item->unit_price_minor = (int) $product->price_minor;
                $item->currency = (string) $product->currency;
                $item->save();
            } else {
                CartItem::create([
                    'cart_id' => $cart->id,
                    'product_id' => $data['product_id'],
                    'quantity' => $qty,
                    'unit_price_minor' => (int) $product->price_minor,
                    'currency' => (string) $product->currency,
                ]);
            }
        }, self::TX_ATTEMPTS);

        return $this->cartResponse($this->userCart());
    }

    // POST /api/cart/add-build  { components: {...}, accessories: [id, ...] }
    public function addBuild(Request $request)
    {
        $componentRules = [];
        foreach (Product::PC_TYPES as $type) {
            $componentRules["components.$type"] = [
                'nullable',
                'integer',
                Rule::exists('products', 'id')->where(fn ($q) => $q->where('is_pc_component', true)->where('type', $type)),
            ];
        }

        $data = $request->validate(array_merge($componentRules, [
            'components' => 'required|array',
            'accessories' => 'sometimes|array',
            'accessories.*' => [
                'integer',
                Rule::exists('products', 'id')->where(fn ($q) => $q->where('is_pc_component', false)),
            ],
        ]));

        $componentIds = collect($data['components'] ?? [])->filter()->map(fn ($id) => (int) $id);
        $accessoryIds = collect($data['accessories'] ?? [])->filter()->map(fn ($id) => (int) $id);
        $allIds = $componentIds->merge($accessoryIds)->unique()->values();

        if ($allIds->isEmpty()) {
            return $this->fail('No products selected for this build.', 422);
        }

        DB::transaction(function () use ($allIds) {
            $userId = auth()->id();
            $sortedIds = $allIds->sort()->values()->all();

            $lockedProducts = Product::query()
                ->whereIn('id', $sortedIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            if ($lockedProducts->count() !== count($sortedIds)) {
                $this->throwFail('One or more products are no longer available.', 422);
            }

            $cart = Cart::query()->firstOrCreate(['user_id' => $userId]);
            $cart = Cart::query()->whereKey($cart->id)->lockForUpdate()->firstOrFail();

            foreach ($allIds as $id) {
                $product = $lockedProducts->get($id);
                if (! $product || (int) $product->stock <= 0) {
                    $this->throwFail("Product #{$id} is unavailable or out of stock.", 422);
                }
                $item = CartItem::query()
                    ->where('cart_id', $cart->id)
                    ->where('product_id', $id)
                    ->lockForUpdate()
                    ->first();

                $currentQty = $item ? (int) $item->quantity : 0;
                $newQty = $currentQty + 1;

                if ($newQty > (int) $product->stock) {
                    $this->throwFail(
                        "Insufficient stock for {$product->name}. Stock: {$product->stock}, in cart: {$currentQty}.",
                        422
                    );
                }

                if ($item) {
                    $item->quantity = $newQty;
                    $item->unit_price_minor = (int) $product->price_minor;
                    $item->currency = (string) $product->currency;
                    $item->save();
                } else {
                    CartItem::create([
                        'cart_id' => $cart->id,
                        'product_id' => $id,
                        'quantity' => 1,
                        'unit_price_minor' => (int) $product->price_minor,
                        'currency' => (string) $product->currency,
                    ]);
                }
            }
        }, self::TX_ATTEMPTS);

        return $this->success([
            'added_items' => $allIds->count(),
        ], 'Build and accessories added to cart.');
    }

    // PUT /api/cart/update  {product_id, quantity}
    public function updateQuantity(Request $request)
    {
        $data = $request->validate([
            'product_id' => 'required|integer|exists:products,id',
            'quantity'   => 'required|integer|min:1|max:100',
        ]);

        DB::transaction(function () use ($data) {
            $userId = auth()->id();
            $product = Product::query()
                ->whereKey($data['product_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if ((int) $data['quantity'] > (int) $product->stock) {
                $this->throwFail(
                    'Only '.$product->stock.' unit(s) available in stock.',
                    422
                );
            }

            $cart = Cart::query()->firstOrCreate(['user_id' => $userId]);
            $cart = Cart::query()->whereKey($cart->id)->lockForUpdate()->firstOrFail();

            $item = CartItem::query()
                ->where('cart_id', $cart->id)
                ->where('product_id', $data['product_id'])
                ->lockForUpdate()
                ->first();

            if (! $item) {
                $this->throwFail('Item not found in cart', 404);
            }

            $item->quantity = (int) $data['quantity'];
            $item->unit_price_minor = (int) $product->price_minor;
            $item->currency = (string) $product->currency;
            $item->save();
        }, self::TX_ATTEMPTS);

        return $this->cartResponse($this->userCart());
    }

    // DELETE /api/cart/remove/{productId}
    public function remove($productId)
    {
        $cart = $this->userCart();

        CartItem::where('cart_id', $cart->id)
            ->where('product_id', $productId)
            ->delete();

        return $this->cartResponse($cart);
    }

    // DELETE /api/cart/clear
    public function clear()
    {
        $cart = $this->userCart();
        CartItem::where('cart_id', $cart->id)->delete();

        return $this->cartResponse($cart);
    }
}
