<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Services\CompatibilityService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PcBuilderController extends Controller
{
    public function compatibility(Request $request, CompatibilityService $compatibilityService)
    {
        $rules = [];
        foreach (Product::PC_TYPES as $type) {
            $rules[$type] = [
                'nullable',
                'integer',
                Rule::exists('products', 'id')->where(fn ($q) => $q->where('is_pc_component', true)->where('type', $type)),
            ];
        }

        $validated = $request->validate($rules);

        $selectedIds = collect($validated)
            ->filter(fn ($v) => $v !== null)
            ->map(fn ($v) => (int) $v);

        if ($selectedIds->isEmpty()) {
            return response()->json([
                'success' => true,
                'data' => [
                    'global_status' => 'compatible',
                    'estimated_total_power' => null,
                    'checks' => [],
                    'component_status' => [],
                    'suggestions' => [],
                ],
            ]);
        }

        $products = Product::query()
            ->with('pcSpec')
            ->whereIn('id', $selectedIds->values())
            ->get()
            ->keyBy('id');

        $components = [];
        foreach (Product::PC_TYPES as $type) {
            $id = $validated[$type] ?? null;
            if ($id && $products->has($id)) {
                $components[$type] = $products->get($id);
            }
        }

        return response()->json([
            'success' => true,
            'data' => $compatibilityService->check($components),
        ]);
    }
}
