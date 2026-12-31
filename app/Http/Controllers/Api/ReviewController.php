<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Review;
use App\Models\Product;
use Illuminate\Support\Facades\DB;

class ReviewController extends Controller
{
    private function success($data = null, string $message = null, int $status = 200)
    {
        $payload = ['success' => true];
        if ($message !== null) $payload['message'] = $message;
        if ($data !== null) $payload['data'] = $data;
        return response()->json($payload, $status);
    }

    private function fail(string $message, int $status = 422)
    {
        return response()->json(['success' => false, 'message' => $message], $status);
    }

    /**
     * Verified purchase: same user, line item for this product, non-cancelled order, payment not failed.
     * Production requires paid order + paid payment (PSP webhook). Local also allows just-placed checkout
     * (pending + pending payment) when no payment gateway is wired.
     */
    private function findQualifyingOrderItemId(int $userId, int $productId): ?int
    {
        $q = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('payments', 'payments.order_id', '=', 'orders.id')
            ->where('orders.user_id', $userId)
            ->where('order_items.product_id', $productId)
            ->whereNotIn('orders.status', ['cancelled'])
            ->whereNotIn('payments.status', [Payment::STATUS_FAILED, Payment::STATUS_REFUNDED]);

        if (app()->environment('local')) {
            $q->where(function ($w) {
                $w->where(function ($inner) {
                    $inner->whereIn('orders.status', ['paid', 'delivered'])
                        ->where('payments.status', Payment::STATUS_PAID);
                })->orWhere(function ($inner) {
                    $inner->where('orders.status', 'pending')
                        ->whereIn('payments.status', [
                            Payment::STATUS_PENDING,
                            Payment::STATUS_AUTHORIZED,
                        ]);
                })->orWhere(function ($inner) {
                    $inner->where('orders.status', 'confirmed')
                        ->where('orders.payment_method', 'cod')
                        ->whereIn('payments.status', [
                            Payment::STATUS_PENDING,
                            Payment::STATUS_AUTHORIZED,
                        ]);
                });
            });
        } else {
            $q->whereIn('orders.status', ['paid', 'delivered'])
                ->where('payments.status', Payment::STATUS_PAID);
        }

        return $q->orderBy('order_items.id')->value('order_items.id');
    }

    // GET /api/products/{identifier}/reviews
    public function index(string $identifier)
    {
        $product = $this->resolveProduct($identifier);
        if (!$product) {
            return $this->fail('Product not found', 404);
        }

        $reviews = Review::where('product_id', $product->id)
            ->with('user:id,name')
            ->orderBy('created_at', 'desc')
            ->get();

        $stats = [
            'count'   => $reviews->count(),
            'average' => $reviews->count() > 0 ? round($reviews->avg('rating'), 1) : 0,
            'by_rating' => $reviews->groupBy('rating')->map->count(),
        ];

        return $this->success(['reviews' => $reviews, 'stats' => $stats]);
    }

    // POST /api/products/{identifier}/reviews  (auth required)
    public function store(Request $request, string $identifier)
    {
        $product = $this->resolveProduct($identifier);
        if (! $product) {
            return $this->fail('Product not found', 404);
        }

        $data = $request->validate([
            'rating' => 'required|integer|min:1|max:5',
            'comment' => 'nullable|string|max:1000',
        ]);

        $userId = (int) auth()->id();

        $orderItemId = $this->findQualifyingOrderItemId($userId, (int) $product->id);

        if (! $orderItemId) {
            abort(403, 'Purchase required');
        }

        $review = Review::updateOrCreate(
            ['product_id' => $product->id, 'user_id' => $userId],
            [
                'order_item_id' => $orderItemId,
                'rating' => $data['rating'],
                'comment' => $data['comment'] ?? null,
            ]
        );

        return $this->success($review->load('user:id,name'), 'Review saved', 201);
    }

    private function resolveProduct(string $identifier): ?Product
    {
        return Product::query()
            ->where('slug', $identifier)
            ->orWhere('id', $identifier)
            ->first();
    }

    // GET /api/admin/reviews/stats  (admin only)
    public function adminStats()
    {
        $this->authorize('viewAnyAdmin', Order::class);

        // Per-rating count across all products
        $ratingDist = Review::selectRaw('rating, COUNT(*) as count')
            ->groupBy('rating')
            ->orderBy('rating')
            ->get()
            ->mapWithKeys(fn($r) => [$r->rating => $r->count]);

        // Top 10 best-rated products (min 1 review)
        $topProducts = DB::table('reviews')
            ->join('products', 'reviews.product_id', '=', 'products.id')
            ->selectRaw('products.name, ROUND(AVG(reviews.rating),2) as avg_rating, COUNT(*) as review_count')
            ->groupBy('products.id', 'products.name')
            ->having('review_count', '>=', 1)
            ->orderByDesc('avg_rating')
            ->limit(10)
            ->get();

        $total = Review::count();
        $globalAvg = $total > 0 ? round(Review::avg('rating'), 2) : 0;

        return $this->success([
            'rating_distribution' => $ratingDist,
            'top_products'        => $topProducts,
            'total_reviews'       => $total,
            'global_average'      => $globalAvg,
        ]);
    }
}
