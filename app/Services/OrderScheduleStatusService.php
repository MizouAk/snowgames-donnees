<?php

namespace App\Services;

use App\Models\Order;
use Illuminate\Support\Facades\DB;

class OrderScheduleStatusService
{
    /**
     * Move orders to shipped/delivered when scheduled calendar dates are reached.
     *
     * @param  string|null  $explicitDateYmd  Y-m-d for tests; null uses today (app timezone) and catches up (ship/delivery <= today).
     * @return array{shipped: int, delivered: int, dateYmd: string}
     */
    public function applyDueStatuses(?string $explicitDateYmd = null): array
    {
        $useExact = $explicitDateYmd !== null && $explicitDateYmd !== '';
        $today = now()->toDateString();
        $dateYmd = $useExact ? (string) $explicitDateYmd : $today;

        $shipped = 0;
        $delivered = 0;

        DB::transaction(function () use ($dateYmd, $useExact, &$shipped, &$delivered) {
            $shipDateQuery = function ($q) use ($dateYmd, $useExact) {
                if ($useExact) {
                    $q->whereDate('scheduled_ship_date', '=', $dateYmd);
                } else {
                    $q->whereDate('scheduled_ship_date', '<=', $dateYmd);
                }
            };
            $deliveryDateQuery = function ($q) use ($dateYmd, $useExact) {
                if ($useExact) {
                    $q->whereDate('scheduled_delivery_date', '=', $dateYmd);
                } else {
                    $q->whereDate('scheduled_delivery_date', '<=', $dateYmd);
                }
            };

            $toShip = Order::query()
                ->with('user')
                ->whereIn('status', ['confirmed', 'paid'])
                ->whereNotNull('scheduled_ship_date')
                ->where($shipDateQuery)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            foreach ($toShip as $order) {
                $order->status = 'shipped';
                $order->save();
                $shipped++;
                $this->notifySafe($order, 'shipped');
            }

            $toDeliver = Order::query()
                ->with('user')
                ->where('status', 'shipped')
                ->whereNotNull('scheduled_delivery_date')
                ->where($deliveryDateQuery)
                ->where(function ($q) use ($dateYmd) {
                    $q->whereNull('scheduled_ship_date')
                        ->orWhere(function ($q2) use ($dateYmd) {
                            $q2->where(function ($q3) use ($dateYmd) {
                                $q3->whereRaw('DATE(scheduled_delivery_date) > DATE(scheduled_ship_date)')
                                    ->whereDate('scheduled_ship_date', '<', $dateYmd);
                            })->orWhere(function ($q3) use ($dateYmd) {
                                $q3->whereRaw('DATE(scheduled_delivery_date) = DATE(scheduled_ship_date)')
                                    ->whereDate('scheduled_delivery_date', '<=', $dateYmd);
                            });
                        });
                })
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            foreach ($toDeliver as $order) {
                $order->status = 'delivered';
                $order->save();
                $delivered++;
                $this->notifySafe($order, 'delivered');
            }
        });

        return [
            'shipped' => $shipped,
            'delivered' => $delivered,
            'dateYmd' => $dateYmd,
        ];
    }

    private function notifySafe(Order $order, string $status): void
    {
        try {
            NotificationService::notifyOrderStatusUpdate(
                (int) $order->user_id,
                (int) $order->id,
                $status,
                $order->user?->language ?? 'en'
            );
        } catch (\Throwable $e) {
            report($e);
        }
    }
}
