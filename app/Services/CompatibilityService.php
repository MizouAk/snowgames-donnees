<?php

namespace App\Services;

use App\Models\Product;
use Illuminate\Support\Collection;

class CompatibilityService
{
    public function check(array $components): array
    {
        $checks = [];
        $componentStatus = [];

        $cpu = $components['cpu'] ?? null;
        $motherboard = $components['motherboard'] ?? null;
        $ram = $components['ram'] ?? null;
        $gpu = $components['gpu'] ?? null;
        $psu = $components['psu'] ?? null;

        $this->checkCpuMotherboard($checks, $componentStatus, $cpu, $motherboard);
        $this->checkRamMotherboard($checks, $componentStatus, $ram, $motherboard);
        $estimatedTotalPower = $this->checkPsuPower($checks, $componentStatus, $cpu, $gpu, $psu);

        return [
            'global_status' => $this->resolveGlobalStatus($checks),
            'estimated_total_power' => $estimatedTotalPower,
            'checks' => $checks,
            'component_status' => $componentStatus,
            'suggestions' => $this->buildSuggestions($components),
        ];
    }

    private function checkCpuMotherboard(array &$checks, array &$componentStatus, ?Product $cpu, ?Product $motherboard): void
    {
        if (!$cpu || !$motherboard) {
            return;
        }

        $cpuSocket = $this->normalized($cpu->pcSpec?->socket) ?? $this->normalized($this->inferSocketFromProduct($cpu, 'cpu'));
        $mbSocket = $this->normalized($motherboard->pcSpec?->socket) ?? $this->normalized($this->inferSocketFromProduct($motherboard, 'motherboard'));

        if (!$cpuSocket || !$mbSocket) {
            $this->addCheck(
                $checks,
                $componentStatus,
                'cpu_motherboard',
                'warning',
                'Cannot fully verify CPU and motherboard compatibility because socket specs are missing.',
                ['cpu', 'motherboard']
            );
            return;
        }

        if ($cpuSocket !== $mbSocket) {
            $this->addCheck(
                $checks,
                $componentStatus,
                'cpu_motherboard',
                'incompatible',
                "Socket mismatch: CPU uses {$cpuSocket}, motherboard uses {$mbSocket}.",
                ['cpu', 'motherboard']
            );
            return;
        }

        $this->addCheck(
            $checks,
            $componentStatus,
            'cpu_motherboard',
            'compatible',
            "Sockets match ({$cpuSocket}).",
            ['cpu', 'motherboard']
        );
    }

    private function inferSocketFromProduct(Product $product, string $type): ?string
    {
        $text = strtolower(trim(($product->name ?? '') . ' ' . ($product->description ?? '')));
        if ($text === '') return null;

        if ($type === 'cpu') {
            if (str_contains($text, 'lga1700') || preg_match('/intel\s*core\s*i[3579]/i', $text)) {
                return 'LGA1700';
            }
            if (str_contains($text, 'am5') || preg_match('/ryzen\s*(9|7|5|3)\s*(7|8|9)\d{3}/i', $text)) {
                return 'AM5';
            }
            if (str_contains($text, 'am4') || preg_match('/ryzen\s*(9|7|5|3)\s*\d{4}/i', $text)) {
                return 'AM4';
            }
            return null;
        }

        if ($type === 'motherboard') {
            if (str_contains($text, 'lga1700') || str_contains($text, 'b760') || str_contains($text, 'z790') || str_contains($text, 'z690')) {
                return 'LGA1700';
            }
            if (str_contains($text, 'am5') || str_contains($text, 'b650') || str_contains($text, 'x670')) {
                return 'AM5';
            }
            if (str_contains($text, 'am4') || str_contains($text, 'b550') || str_contains($text, 'x570') || str_contains($text, 'b450')) {
                return 'AM4';
            }
        }

        return null;
    }

    private function checkRamMotherboard(array &$checks, array &$componentStatus, ?Product $ram, ?Product $motherboard): void
    {
        if (!$ram || !$motherboard) {
            return;
        }

        $ramType = $this->normalized($ram->pcSpec?->ram_type) ?? $this->normalized($this->inferRamTypeFromProduct($ram, 'ram'));
        $mbRamType = $this->normalized($motherboard->pcSpec?->ram_type) ?? $this->normalized($this->inferRamTypeFromProduct($motherboard, 'motherboard'));

        if (!$ramType || !$mbRamType) {
            $this->addCheck(
                $checks,
                $componentStatus,
                'ram_motherboard',
                'warning',
                'Cannot fully verify RAM and motherboard compatibility because RAM type specs are missing.',
                ['ram', 'motherboard']
            );
            return;
        }

        if ($ramType !== $mbRamType) {
            $this->addCheck(
                $checks,
                $componentStatus,
                'ram_motherboard',
                'incompatible',
                "RAM type mismatch: RAM is {$ramType}, motherboard supports {$mbRamType}.",
                ['ram', 'motherboard']
            );
            return;
        }

        $this->addCheck(
            $checks,
            $componentStatus,
            'ram_motherboard',
            'compatible',
            "RAM type is compatible ({$ramType}).",
            ['ram', 'motherboard']
        );
    }

    private function inferRamTypeFromProduct(Product $product, string $type): ?string
    {
        $text = strtolower(trim(($product->name ?? '') . ' ' . ($product->description ?? '')));
        if ($text === '') {
            return null;
        }

        if (str_contains($text, 'ddr5')) return 'DDR5';
        if (str_contains($text, 'ddr4')) return 'DDR4';

        // Motherboard chipset-based fallback for common consumer platforms.
        if ($type === 'motherboard') {
            if (str_contains($text, 'b760') || str_contains($text, 'z790') || str_contains($text, 'z690')) return 'DDR5';
        }

        return null;
    }

    private function checkPsuPower(array &$checks, array &$componentStatus, ?Product $cpu, ?Product $gpu, ?Product $psu): ?int
    {
        if (!$psu) {
            return null;
        }

        $psuWattage = (int) ($psu->pcSpec?->wattage ?? $this->inferWattageFromProduct($psu) ?? 0);
        $cpuPower = (int) ($cpu?->pcSpec?->power_consumption ?? ($cpu ? $this->inferPowerConsumptionFromProduct($cpu, 'cpu') : 0) ?? 0);
        $gpuPower = (int) ($gpu?->pcSpec?->power_consumption ?? ($gpu ? $this->inferPowerConsumptionFromProduct($gpu, 'gpu') : 0) ?? 0);
        $estimatedTotalPower = ($cpuPower + $gpuPower) > 0 ? ($cpuPower + $gpuPower + 100) : null;

        if ($estimatedTotalPower === null || $psuWattage <= 0) {
            $this->addCheck(
                $checks,
                $componentStatus,
                'psu_power',
                'warning',
                'Cannot fully estimate PSU compatibility because wattage/power specs are missing.',
                ['psu', 'cpu', 'gpu']
            );
            return null;
        }

        if ($psuWattage < $estimatedTotalPower) {
            $this->addCheck(
                $checks,
                $componentStatus,
                'psu_power',
                'incompatible',
                "PSU wattage is too low: {$psuWattage}W, estimated need is {$estimatedTotalPower}W.",
                ['psu', 'cpu', 'gpu']
            );
            return $estimatedTotalPower;
        }

        if ($psuWattage < (int) ceil($estimatedTotalPower * 1.15)) {
            $this->addCheck(
                $checks,
                $componentStatus,
                'psu_power',
                'warning',
                "PSU is close to the limit: {$psuWattage}W for estimated {$estimatedTotalPower}W.",
                ['psu', 'cpu', 'gpu']
            );
            return $estimatedTotalPower;
        }

        $this->addCheck(
            $checks,
            $componentStatus,
            'psu_power',
            'compatible',
            "PSU headroom looks good: {$psuWattage}W for estimated {$estimatedTotalPower}W.",
            ['psu', 'cpu', 'gpu']
        );

        return $estimatedTotalPower;
    }

    private function inferWattageFromProduct(Product $product): ?int
    {
        $text = strtolower(trim(($product->name ?? '') . ' ' . ($product->description ?? '')));
        if ($text === '') {
            return null;
        }
        if (preg_match('/(\d{3,4})\s*w/i', $text, $m)) {
            return (int) $m[1];
        }
        return null;
    }

    private function inferPowerConsumptionFromProduct(Product $product, string $type): ?int
    {
        $text = strtolower(trim(($product->name ?? '') . ' ' . ($product->description ?? '')));
        if ($text === '') {
            return null;
        }

        // Prefer explicit watt values if present
        if (preg_match('/(\d{2,3})\s*w/i', $text, $m)) {
            return (int) $m[1];
        }

        if ($type === 'cpu') {
            if (str_contains($text, '14900') || str_contains($text, '13900')) return 253;
            if (str_contains($text, '12900') || str_contains($text, '14700') || str_contains($text, '13700')) return 190;
            if (str_contains($text, '14600') || str_contains($text, '13600')) return 181;
            if (str_contains($text, '12400') || str_contains($text, '13400')) return 117;
            if (str_contains($text, '9900x3d') || str_contains($text, '9950') || str_contains($text, '7950')) return 170;
            if (str_contains($text, '9700') || str_contains($text, '7700')) return 105;
            if (str_contains($text, '7600')) return 88;
        }

        if ($type === 'gpu') {
            if (str_contains($text, '5090')) return 575;
            if (str_contains($text, '5080')) return 360;
            if (str_contains($text, '5070')) return 250;
            if (str_contains($text, '5060')) return 180;
            if (str_contains($text, '4090')) return 450;
            if (str_contains($text, '4080')) return 320;
            if (str_contains($text, '4070')) return 200;
            if (str_contains($text, '4060')) return 115;
            if (str_contains($text, '7900')) return 355;
            if (str_contains($text, '7800')) return 263;
            if (str_contains($text, '7700')) return 245;
            if (str_contains($text, '7600')) return 165;
            if (str_contains($text, '6600')) return 132;
        }

        return null;
    }

    private function addCheck(
        array &$checks,
        array &$componentStatus,
        string $type,
        string $status,
        string $message,
        array $affectedComponents
    ): void {
        $checks[] = [
            'type' => $type,
            'status' => $status,
            'message' => $message,
            'affected_components' => $affectedComponents,
        ];

        foreach ($affectedComponents as $componentType) {
            $existing = $componentStatus[$componentType] ?? 'compatible';
            $componentStatus[$componentType] = $this->mostSevere($existing, $status);
        }
    }

    private function resolveGlobalStatus(array $checks): string
    {
        $current = 'compatible';
        foreach ($checks as $check) {
            $current = $this->mostSevere($current, $check['status']);
        }

        return $current;
    }

    private function mostSevere(string $left, string $right): string
    {
        $levels = ['compatible' => 0, 'warning' => 1, 'incompatible' => 2];
        return ($levels[$right] ?? 0) > ($levels[$left] ?? 0) ? $right : $left;
    }

    private function normalized(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $v = trim(strtolower($value));
        return $v === '' ? null : $v;
    }

    private function buildSuggestions(array $components): array
    {
        $suggestions = [];
        $cpu = $components['cpu'] ?? null;
        $motherboard = $components['motherboard'] ?? null;
        $ram = $components['ram'] ?? null;
        $cpuSocket = $cpu?->pcSpec?->socket;
        $motherboardSocket = $motherboard?->pcSpec?->socket;
        $ramType = $ram?->pcSpec?->ram_type;
        $motherboardRamType = $motherboard?->pcSpec?->ram_type;

        if ($cpu && $cpuSocket && $motherboard && $this->normalized($cpuSocket) !== $this->normalized($motherboardSocket)) {
            $suggestions['motherboard'] = $this->findBySpec('motherboard', 'socket', $cpuSocket);
        }

        if ($motherboard && $motherboardSocket && $cpu && $this->normalized($cpuSocket) !== $this->normalized($motherboardSocket)) {
            $suggestions['cpu'] = $this->findBySpec('cpu', 'socket', $motherboardSocket);
        }

        if ($ram && $ramType && $motherboard && $motherboardRamType && $this->normalized($ramType) !== $this->normalized($motherboardRamType)) {
            $suggestions['ram'] = $this->findBySpec('ram', 'ram_type', $motherboardRamType);
        }

        return $suggestions;
    }

    private function findBySpec(string $type, string $field, string $value): array
    {
        return Product::query()
            ->pcComponent()
            ->type($type)
            ->whereHas('pcSpec', function ($q) use ($field, $value) {
                $q->whereRaw("LOWER($field) = LOWER(?)", [$value]);
            })
            ->with('pcSpec')
            ->limit(5)
            ->get(['id', 'name', 'price_minor', 'type', 'image'])
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'price' => PricingService::formatMinorForDisplay((int) $p->price_minor),
                'type' => $p->type,
                'image' => $p->image,
            ])
            ->all();
    }
}
