<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use App\Models\Review;
use Illuminate\Http\JsonResponse;

class StoreStatsController extends Controller
{
    /**
     * Public storefront statistics for the home hero.
     */
    public function index(): JsonResponse
    {
        $productCount = Product::count();
        $categoryCount = Category::count();
        $avg = Review::query()->avg('rating');
        $reviewCount = (int) Review::query()->count();
        $avgRating = $avg !== null ? round((float) $avg, 1) : null;

        return response()->json([
            'success' => true,
            'data' => [
                'products' => $productCount,
                'categories' => $categoryCount,
                'avg_rating' => $avgRating,
                'reviews_count' => $reviewCount,
            ],
        ]);
    }
}
