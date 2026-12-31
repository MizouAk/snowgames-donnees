<?php

namespace Tests\Unit;

use App\Services\PricingService;
use PHPUnit\Framework\TestCase;

final class PricingServiceTest extends TestCase
{
    public function test_montant_avec_frais_et_remise_en_centimes(): void
    {
        $ligne = PricingService::lineTotalMinor(1299, 2);
        $base = PricingService::subtotalFromLineTotals([$ligne, 401]);
        self::assertSame(2999, $base);
        $taxe = PricingService::taxFromSubtotalMinor($base, 2000);
        self::assertSame(599, $taxe);
        $total = PricingService::orderTotalMinor($base, $taxe, 150, 50);
        self::assertSame(3698, $total);
        self::assertSame('36.98', PricingService::formatMinorForDisplay($total));
    }

    public function test_un_centime_reste_visible(): void
    {
        self::assertSame('0.01', PricingService::formatMinorForDisplay(1));
        self::assertSame('-0.01', PricingService::formatMinorForDisplay(-1));
    }
}
