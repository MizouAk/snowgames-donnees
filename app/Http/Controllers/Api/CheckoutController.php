<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\CheckoutPromoRequest;
use App\Http\Requests\Api\CheckoutRequest;
use App\Models\Category;
use App\Services\CheckoutService;
use Illuminate\Support\Str;

class CheckoutController extends Controller
{
    public function __construct(
        private readonly CheckoutService $checkoutService
    ) {}

    private function success($data = null, ?string $message = null, int $status = 200)
    {
        $payload = ['success' => true];
        if ($message !== null) {
            $payload['message'] = $message;
        }
        if ($data !== null) {
            $payload['data'] = $data;
        }

        return response()->json($payload, $status);
    }

    public function checkout(CheckoutRequest $request)
    {
        $data = $request->validated();
        $userId = (int) auth()->id();
        // WHY: Idempotency prevents duplicate orders/payments on double-submit or flaky networks.
        $idempotencyKey = (string) ($request->header('Idempotency-Key') ?: Str::uuid()->toString());

        [$order] = $this->checkoutService->checkoutCart(
            $userId,
            (string) $data['address'],
            (string) $data['phone'],
            $idempotencyKey
        );

        return $this->success($order, 'Order created', 201);
    }

    public function checkoutPromo(CheckoutPromoRequest $request)
    {
        $data = $request->validated();
        $userId = (int) auth()->id();
        $offersIds = Category::offersCategoryIds();
        if ($offersIds === []) {
            return response()->json([
                'success' => false,
                'message' => 'No promotional categories are configured.',
            ], 422);
        }

        $idempotencyKey = (string) ($request->header('Idempotency-Key') ?: Str::uuid()->toString());

        [$order] = $this->checkoutService->checkoutPromo(
            $userId,
            $data['items'],
            (string) $data['address'],
            (string) $data['phone'],
            $offersIds,
            $idempotencyKey
        );

        return $this->success($order, 'Promotional order created', 201);
    }
}
