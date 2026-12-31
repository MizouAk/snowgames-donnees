<?php

namespace App\Services;

/**
 * Integer-only money domain. WHY: Floats are non-deterministic for fintech totals.
 */
class PricingService
{
    public static function lineTotalMinor(int $unitPriceMinor, int $quantity): int
    {
        return $unitPriceMinor * $quantity;
    }

    /**
     * @param  array<int, int>  $lineTotalsMinor
     */
    public static function subtotalFromLineTotals(array $lineTotalsMinor): int
    {
        return array_sum($lineTotalsMinor);
    }

    /**
     * Tax in minor units using basis points (10000 = 100%). WHY: Integer division matches spec (no banker's rounding here).
     */
    public static function taxFromSubtotalMinor(int $subtotalMinor, int $taxBps): int
    {
        if ($taxBps <= 0) {
            return 0;
        }

        return intdiv($subtotalMinor * $taxBps, 10000);
    }

    public static function orderTotalMinor(
        int $subtotalMinor,
        int $taxMinor,
        int $shippingMinor,
        int $discountMinor,
    ): int {
        return $subtotalMinor + $taxMinor + $shippingMinor - $discountMinor;
    }

    /**
     * Display string for JSON only (major.minor), no float intermediate.
     *
     * Avoids abs($minor): abs(PHP_INT_MIN) is a float in PHP, which breaks intdiv() (TypeError).
     */
    public static function formatMinorForDisplay(int $minor): string
    {
        $neg = $minor < 0;
        if ($neg) {
            if ($minor === PHP_INT_MIN) {
                throw new \InvalidArgumentException('price_minor is out of the supported formatting range.');
            }
            $minor = -$minor;
        }

        $whole = intdiv($minor, 100);
        $frac = $minor % 100;

        return ($neg ? '-' : '').$whole.'.'.str_pad((string) $frac, 2, '0', STR_PAD_LEFT);
    }
}
