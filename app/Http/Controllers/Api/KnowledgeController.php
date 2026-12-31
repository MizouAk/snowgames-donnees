<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Services\PricingService;
use Illuminate\Support\Facades\Cache;

class KnowledgeController extends Controller
{
    /**
     * GET /api/knowledge (internal — requires X-Internal-Key)
     * Returns product/category data formatted for the chatbot service.
     */
    public function index()
    {
        $payload = Cache::remember('knowledge:chatbot_payload_v1', 300, function () {
            $products = Product::query()
                ->select(['id', 'name', 'price_minor', 'stock', 'description', 'category_id'])
                ->with(['category:id,name'])
                ->get();
            $grouped = $products->groupBy(fn ($p) => $p->category->name ?? 'Other');

            $lines = ["We are a computer selling store in Morocco.\n"];

            foreach ($grouped as $catName => $items) {
                $lines[] = "\n========================\n{$catName}:";
                foreach ($items as $p) {
                    $stock = $p->stock > 0 ? "Stock: {$p->stock}" : 'Out of stock';
                    $desc = mb_substr((string) $p->description, 0, 500);
                    $lines[] = "- {$p->name}\n"
                             .'  Price: '.PricingService::formatMinorForDisplay((int) $p->price_minor).' MAD'."\n"
                             . "  Description: {$desc}\n"
                             . "  {$stock}";
                }
            }

            $lines[] = "\n========================\n"
                     . "Shipping:\n- We ship only inside Morocco\n- We deliver to Casablanca, Rabat, Agadir, Marrakech\n\n"
                     . "Warranty: All products come with 1-year warranty\n\n"
                     . "Payment: Cash, Credit card, Online payment\n\n"
                     . "Support hours: Monday to Saturday, 9:00 AM to 6:00 PM";

            $text = implode("\n", $lines);

            return [
                'success' => true,
                'knowledge' => $text,
                'product_count' => $products->count(),
                'updated_at' => now()->toIso8601String(),
            ];
        });

        return response()->json($payload);
    }
}
