<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Product;
use App\Models\Category;
use App\Models\PcComponentSpec;
use App\Services\ChatbotService;
use App\Services\SecurityAudit;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;


class ProductController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        $q = Product::with('category');
        $typeFilter = $this->validatedTypeFilter($request);
        if ($typeFilter === false) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid product type'
            ], 422);
        }

        $this->applyBuilderFilters($q, $request, $typeFilter);

        if ($request->has('is_pc_component')) {
            $raw = $request->query('is_pc_component');
            if (in_array($raw, [1, '1', true, 'true', 'yes'], true)) {
                $q->where('is_pc_component', true);
            } elseif (in_array($raw, [0, '0', false, 'false', 'no'], true)) {
                $q->where('is_pc_component', false);
            }
        }

        if ($request->filled('search')) {
            $search = $request->query('search');
            // Case-insensitive search in name, description, and category name
            $q->where(function($query) use ($search) {
                $query->whereRaw('LOWER(name) LIKE LOWER(?)', ["%{$search}%"])
                      ->orWhereRaw('LOWER(description) LIKE LOWER(?)', ["%{$search}%"])
                      ->orWhereHas('category', function($q2) use ($search) {
                          $q2->whereRaw('LOWER(name) LIKE LOWER(?)', ["%{$search}%"]);
                      });
            });
        }

        if ($request->filled('category_id')) {
            $ids = array_filter(explode(',', $request->query('category_id')), 'strlen');
            $ids = array_map('intval', $ids);
            Log::info('[ProductController] category filter', ['category_ids' => $ids]);
            $q->whereIn('category_id', $ids);
        }

        if ($request->boolean('exclude_offers')) {
            $offersIds = Category::offersCategoryIds();
            if ($offersIds !== []) {
                $q->whereNotIn('category_id', $offersIds);
            }
        }

        if ($request->boolean('offers_only')) {
            $offersIds = Category::offersCategoryIds();
            if ($offersIds === []) {
                $q->whereRaw('1 = 0');
            } else {
                $q->whereIn('category_id', $offersIds);
            }
        }

        if ($request->filled('min_price')) {
            $minMinor = (int) round((float) $request->query('min_price') * 100);
            $q->where('price_minor', '>=', $minMinor);
        }

        if ($request->filled('max_price')) {
            $maxMinor = (int) round((float) $request->query('max_price') * 100);
            $q->where('price_minor', '<=', $maxMinor);
        }

        if ($request->query('in_stock') == 1) {
            $q->where('stock', '>', 0);
        }

        // Sorting
        $sort = $request->query('sort', '');
        switch ($sort) {
            case 'price_asc':
                $q->orderBy('price_minor', 'asc');
                break;
            case 'price_desc':
                $q->orderBy('price_minor', 'desc');
                break;
            case 'popularity':
                $q->withCount(['orderItems as order_count'])
                  ->orderBy('order_count', 'desc');
                break;
            case 'rating':
                $q->withAvg('reviews as avg_rating', 'rating')
                  ->orderByRaw('avg_rating IS NULL ASC')
                  ->orderBy('avg_rating', 'desc');
                break;
            default:
                $q->orderBy('id', 'desc'); // newest first
                break;
        }

        if ($typeFilter !== null) {
            $products = $q->orderBy('name')->get(['id', 'slug', 'name', 'price_minor', 'currency', 'image', 'type']);

            return response()->json([
                'success' => true,
                'data' => $products
            ]);
        }

        $perPage = (int) ($request->query('per_page', 10));
        $products = $q->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $products
        ]);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
    {
        $this->authorize('create', \App\Models\Product::class);

        $this->mergeEmptyOfferEndsAt($request);
        $data = $request->validate($this->productRules(false));
        $data = $this->normalizePcComponentPayload($data, false);
        $data = $this->normalizeOfferEndsAtForCategory($data, null);

        if ($request->hasFile('image')) {
            $data['image'] = $this->storeProductImage($request);
        }

        $product = Product::create($data);
        $product->load('category');
        $this->upsertPcSpecIfComponent($product);

        Log::info('[Product] Created product: ' . $product->name . ' (ID: ' . $product->id . ')');
        SecurityAudit::adminAction('product_created', (int) auth()->id(), ['product_id' => $product->id]);
        ChatbotService::refreshKnowledge();

        if ($product->category && Category::nameLooksLikeOffers($product->category->name)) {
            \App\Services\NotificationService::notifyNewOffers($product->id, $product->name);
        }

        return response()->json([
            'success' => true,
            'message' => 'Product created',
            'data' => $product
        ], 201);
    }

    /**
     * Display the specified resource.
     */
    public function show(string $identifier)
    {
        $product = Product::with('category')
            ->where('slug', $identifier)
            ->orWhere('id', $identifier)
            ->first();

        if (!$product) {
            return response()->json([
                'success' => false,
                'message' => 'Product not found'
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $product
        ]);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, string $id)
    {
        //
        $product = Product::find($id);

        if (! $product) {
            return response()->json([
                'success' => false,
                'message' => 'Product not found',
            ], 404);
        }

        $this->authorize('update', $product);

        $this->mergeEmptyOfferEndsAt($request);
        $data = $request->validate($this->productRules(true));
        $data = $this->normalizePcComponentPayload($data, true, $product);
        $data = $this->normalizeOfferEndsAtForCategory($data, $product);

        $oldCategory = $product->category;
        $wasOffer = $oldCategory && Category::nameLooksLikeOffers($oldCategory->name);

        if ($request->hasFile('image')) {
            if ($product->image) {
                Storage::disk('public')->delete($product->image);
            }
            $data['image'] = $this->storeProductImage($request);
        }

        $product->update($data);

        // Refresh relation for current category after update
        $product->load('category');
        $this->upsertPcSpecIfComponent($product);

        $isNowOffer = $product->category && Category::nameLooksLikeOffers($product->category->name);
        if (!$wasOffer && $isNowOffer) {
            \App\Services\NotificationService::notifyNewOffers($product->id, $product->name);
        }

        Log::info('[Product] Updated product: ' . $product->name . ' (ID: ' . $product->id . ')');
        SecurityAudit::adminAction('product_updated', (int) auth()->id(), ['product_id' => $product->id]);
        ChatbotService::refreshKnowledge();

        return response()->json([
            'success' => true,
            'message' => 'Product updated',
            'data' => $product
        ]);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(string $id)
    {
        //
         $product = Product::find($id);

        if (! $product) {
            return response()->json([
                'success' => false,
                'message' => 'Product not found',
            ], 404);
        }

        $this->authorize('delete', $product);

        if ($product->image) {
        Storage::disk('public')->delete($product->image);
    }

        Log::info('[Product] Deleted product: ' . $product->name . ' (ID: ' . $product->id . ')');
        SecurityAudit::adminAction('product_deleted', (int) auth()->id(), ['product_id' => $product->id]);
        $product->delete();
        ChatbotService::refreshKnowledge();

        return response()->json([
            'success' => true,
            'message' => 'Product deleted'
        ]);
    }

    /**
     * Get the price range for products.
     */
    public function getPriceRange()
    {
        $minMinor = (int) (Product::min('price_minor') ?? 0);
        $maxMinor = (int) (Product::max('price_minor') ?? 0);

        return response()->json([
            'success' => true,
            'data' => [
                'min_price' => $minMinor / 100.0,
                'max_price' => $maxMinor / 100.0,
            ],
        ]);
    }

    private function storeProductImage(Request $request): string
    {
        $file = $request->file('image');
        $ext = strtolower((string) ($file->getClientOriginalExtension() ?: 'bin'));
        $ext = in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) ? $ext : 'bin';
        $name = Str::uuid()->toString().'.'.$ext;

        return $file->storeAs('products', $name, 'public');
    }

    private function productRules(bool $isUpdate): array
    {
        $prefix = $isUpdate ? 'sometimes|' : '';
        $types = implode(',', Product::PC_TYPES);

        return [
            'category_id' => $prefix . 'required|exists:categories,id',
            'name' => $prefix . 'required|string|min:2|max:255',
            'description' => $prefix . 'nullable|string',
            'price_minor' => $prefix.'required|integer|min:0',
            'stock' => $prefix . 'required|integer|min:0',
            'is_pc_component' => $prefix . 'boolean',
            'type' => $prefix . 'nullable|in:' . $types . '|required_if:is_pc_component,1',
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'offer_ends_at' => $prefix . 'nullable|date',
        ];
    }

    private function mergeEmptyOfferEndsAt(Request $request): void
    {
        if ($request->has('offer_ends_at') && $request->input('offer_ends_at') === '') {
            $request->merge(['offer_ends_at' => null]);
        }
    }

    /**
     * Only offers-type categories may keep an end date; others clear it.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function normalizeOfferEndsAtForCategory(array $data, ?Product $existing = null): array
    {
        $catId = isset($data['category_id']) ? (int) $data['category_id'] : (int) ($existing?->category_id ?? 0);
        $cat = $catId ? Category::find($catId) : null;
        if (! $cat || ! Category::nameLooksLikeOffers($cat->name)) {
            $data['offer_ends_at'] = null;

            return $data;
        }

        if (array_key_exists('offer_ends_at', $data) && ($data['offer_ends_at'] === '' || $data['offer_ends_at'] === null)) {
            $data['offer_ends_at'] = null;
        }

        return $data;
    }

    private function normalizePcComponentPayload(array $data, bool $isUpdate, ?Product $product = null): array
    {
        // If type wasn't sent from frontend, try to infer it from selected category name.
        if ((!array_key_exists('type', $data) || $data['type'] === null || $data['type'] === '')
            && array_key_exists('category_id', $data)
            && !empty($data['category_id'])) {
            $cat = Category::find((int) $data['category_id']);
            $catName = strtolower((string) ($cat?->name ?? ''));
            $inferred = null;
            if (str_contains($catName, 'mother')) $inferred = 'motherboard';
            elseif (str_contains($catName, 'cpu') || str_contains($catName, 'processeur') || str_contains($catName, 'processor')) $inferred = 'cpu';
            elseif (str_contains($catName, 'gpu') || str_contains($catName, 'graphic') || str_contains($catName, 'carte graphique')) $inferred = 'gpu';
            elseif (str_contains($catName, 'ram') || str_contains($catName, 'mémoire') || str_contains($catName, 'memoire') || str_contains($catName, 'memory')) $inferred = 'ram';
            elseif (str_contains($catName, 'psu') || str_contains($catName, 'power supply') || str_contains($catName, 'alimentation')) $inferred = 'psu';
            elseif (str_contains($catName, 'storage') || str_contains($catName, 'ssd') || str_contains($catName, 'hdd') || str_contains($catName, 'stockage')) $inferred = 'storage';
            elseif (str_contains($catName, 'case') || str_contains($catName, 'boitier') || str_contains($catName, 'boîtier')) $inferred = 'case';
            elseif (str_contains($catName, 'cool') || str_contains($catName, 'refroid')) $inferred = 'cooling';

            if ($inferred !== null) {
                $data['type'] = $inferred;
                $data['is_pc_component'] = true;
            }
        }

        $hasType = array_key_exists('type', $data);
        if ($hasType && $data['type'] !== null && $data['type'] !== '') {
            $data['type'] = strtolower((string) $data['type']);
            $data['is_pc_component'] = true;
        } elseif ($hasType && $data['type'] === null) {
            $data['is_pc_component'] = false;
        } elseif (!$isUpdate && !array_key_exists('is_pc_component', $data)) {
            $data['is_pc_component'] = false;
        }

        $nextIsPc = array_key_exists('is_pc_component', $data)
            ? (bool) $data['is_pc_component']
            : (bool) ($product?->is_pc_component ?? false);

        $nextType = array_key_exists('type', $data)
            ? $data['type']
            : ($product?->type ?? null);

        if ($nextIsPc && ($nextType === null || $nextType === '')) {
            throw ValidationException::withMessages([
                'type' => ['type is required when product is marked as PC component'],
            ]);
        }

        if (!$nextIsPc) {
            $data['type'] = null;
        }

        return $data;
    }

    private function validatedTypeFilter(Request $request): string|false|null
    {
        if (!$request->filled('type')) {
            return null;
        }

        $type = strtolower((string) $request->query('type'));
        if (!in_array($type, Product::PC_TYPES, true)) {
            return false;
        }

        return $type;
    }

    private function applyBuilderFilters($query, Request $request, ?string $typeFilter): void
    {
        if ($typeFilter !== null) {
            $query->pcComponent()
                ->type($typeFilter);
            return;
        }

        if ($request->boolean('pc_builder')) {
            $query->pcComponent();
        }
    }

    /**
     * Auto-fill PC specs for newly added/edited PC components.
     * This reduces "cannot fully verify compatibility" warnings.
     */
    private function upsertPcSpecIfComponent(Product $product): void
    {
        if (!($product->is_pc_component) || empty($product->type)) {
            return;
        }

        $spec = $this->inferSpecFromProduct($product);
        if (empty(array_filter($spec, fn ($v) => $v !== null && $v !== ''))) {
            return;
        }

        PcComponentSpec::updateOrCreate(
            ['product_id' => $product->id],
            $spec
        );
    }

    private function inferSpecFromProduct(Product $product): array
    {
        $type = strtolower((string) ($product->type ?? ''));
        $name = strtolower((string) ($product->name ?? ''));
        $desc = strtolower((string) ($product->description ?? ''));
        $text = trim($name . ' ' . $desc);

        $spec = [
            'socket' => null,
            'ram_type' => null,
            'wattage' => null,
            'power_consumption' => null,
            'form_factor' => null,
            'cooling_type' => null,
        ];

        $has = fn (string $needle): bool => str_contains($text, $needle);

        if ($type === 'cpu') {
            if ($has('lga1700') || $has('intel 12') || $has('intel 13') || $has('intel 14') || $has('i3-1') || $has('i5-1') || $has('i7-1') || $has('i9-1')) {
                $spec['socket'] = 'LGA1700';
            } elseif ($has('am5') || $has('ryzen 7 7') || $has('ryzen 9 7') || $has('ryzen 8000') || $has('ryzen 9000')) {
                $spec['socket'] = 'AM5';
            } elseif ($has('am4') || $has('ryzen 3') || $has('ryzen 5') || $has('ryzen 7') || $has('ryzen 9')) {
                $spec['socket'] = 'AM4';
            }
            if ($spec['socket'] === null) {
                if (preg_match('/intel\s*core\s*i[3579]\s*[- ]?\s*1\d{3,4}/i', $text)) $spec['socket'] = 'LGA1700';
                elseif (preg_match('/intel\s*core\s*i[3579]/i', $text)) $spec['socket'] = 'LGA1700';
                elseif (preg_match('/ryzen\s*(9|7|5|3)\s*(7|8|9)\d{3}/i', $text)) $spec['socket'] = 'AM5';
                elseif (preg_match('/ryzen\s*(9|7|5|3)\s*\d{4}/i', $text)) $spec['socket'] = 'AM4';
            }
            if (preg_match('/(\d{2,3})\s*w/i', $text, $m)) {
                $spec['power_consumption'] = (int) $m[1];
            }
        }

        if ($type === 'motherboard') {
            if ($has('lga1700') || $has('b760') || $has('z690') || $has('z790') || $has('h610')) {
                $spec['socket'] = 'LGA1700';
            } elseif ($has('am5') || $has('b650') || $has('x670') || $has('a620')) {
                $spec['socket'] = 'AM5';
            } elseif ($has('am4') || $has('b550') || $has('b450') || $has('x570') || $has('a520')) {
                $spec['socket'] = 'AM4';
            }

            if ($has('ddr5')) $spec['ram_type'] = 'DDR5';
            elseif ($has('ddr4')) $spec['ram_type'] = 'DDR4';

            if ($has('e-atx') || $has('eatx')) $spec['form_factor'] = 'E-ATX';
            elseif ($has('micro-atx') || $has('m-atx') || $has('matx')) $spec['form_factor'] = 'mATX';
            elseif ($has('mini-itx') || $has('itx')) $spec['form_factor'] = 'ITX';
            else $spec['form_factor'] = 'ATX';

            if ($spec['socket'] === null && $spec['ram_type'] === 'DDR4') $spec['socket'] = 'LGA1700';
        }

        if ($type === 'ram') {
            if ($has('ddr5')) $spec['ram_type'] = 'DDR5';
            elseif ($has('ddr4')) $spec['ram_type'] = 'DDR4';
        }

        if ($type === 'gpu') {
            if (preg_match('/(\d{2,3})\s*w/i', $text, $m)) {
                $spec['power_consumption'] = (int) $m[1];
            } elseif ($has('5090')) $spec['power_consumption'] = 450;
            elseif ($has('5080')) $spec['power_consumption'] = 360;
            elseif ($has('5070')) $spec['power_consumption'] = 250;
            elseif ($has('4070')) $spec['power_consumption'] = 200;
            elseif ($has('4060')) $spec['power_consumption'] = 115;
            elseif ($has('7700')) $spec['power_consumption'] = 245;
            elseif ($has('7600')) $spec['power_consumption'] = 165;
            elseif ($has('6600')) $spec['power_consumption'] = 132;
        }

        if ($type === 'psu') {
            if (preg_match('/(\d{3,4})\s*w/i', $text, $m)) {
                $spec['wattage'] = (int) $m[1];
            }
        }

        if ($type === 'case') {
            if ($has('e-atx') || $has('eatx')) $spec['form_factor'] = 'E-ATX';
            elseif ($has('micro-atx') || $has('m-atx') || $has('matx')) $spec['form_factor'] = 'mATX';
            elseif ($has('mini-itx') || $has('itx')) $spec['form_factor'] = 'ITX';
            else $spec['form_factor'] = 'ATX';
        }

        if ($type === 'cooling') {
            if ($has('aio') || $has('liquid') || $has('water')) $spec['cooling_type'] = 'liquid';
            else $spec['cooling_type'] = 'air';
            $spec['power_consumption'] = $spec['cooling_type'] === 'liquid' ? 15 : 8;
        }

        return $spec;
    }
}
