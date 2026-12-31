<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class WebhookController extends Controller
{
    /**
     * WHY: PSP callbacks must be authenticated and idempotent; never trust client-supplied amounts.
     */
    public function payment(Request $request)
    {
        $secret = (string) config('security.psp_webhook_secret');
        if ($secret === '') {
            abort(503, 'Webhook not configured');
        }

        $raw = $request->getContent();
        $sig = (string) $request->header('X-Webhook-Signature', '');
        $expected = hash_hmac('sha256', $raw, $secret);
        if (! hash_equals($expected, $sig)) {
            abort(401, 'Invalid signature');
        }

        $payload = $request->json()->all();
        $reference = (string) ($payload['psp_reference'] ?? $payload['reference'] ?? '');
        $orderId = (int) ($payload['order_id'] ?? 0);
        $event = (string) ($payload['event'] ?? '');

        if ($orderId < 1) {
            return response()->json(['success' => false, 'message' => 'Missing order_id'], 422);
        }

        DB::transaction(function () use ($reference, $orderId, $event) {
            $payment = Payment::query()->where('order_id', $orderId)->lockForUpdate()->first();
            if (! $payment) {
                abort(404, 'Payment not found');
            }

            if ($payment->status === Payment::STATUS_PAID) {
                return;
            }

            if ($reference !== '' && ($payment->psp_reference === null || $payment->psp_reference === '')) {
                $payment->psp_reference = $reference;
                $payment->save();
            } elseif ($reference !== '' && $payment->psp_reference !== $reference) {
                abort(409, 'Reference mismatch');
            }

            if ($event === 'payment.paid' || $event === 'paid') {
                if ($payment->status !== Payment::STATUS_PAID) {
                    $payment->transition(Payment::STATUS_PAID);
                }
                $order = Order::query()->whereKey($payment->order_id)->lockForUpdate()->first();
                if ($order && $order->status === 'pending') {
                    $order->status = 'paid';
                    $order->save();
                }
            }

            if ($event === 'payment.failed' || $event === 'failed') {
                if (in_array($payment->status, [Payment::STATUS_PENDING, Payment::STATUS_AUTHORIZED], true)) {
                    $payment->transition(Payment::STATUS_FAILED);
                }
            }
        });

        return response()->json(['success' => true]);
    }
}
