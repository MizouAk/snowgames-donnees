<?php

namespace Database\Seeders;

use App\Models\PcComponentSpec;
use App\Models\Product;
use Illuminate\Database\Seeder;

class PcComponentSpecsSeeder extends Seeder
{
    public function run(): void
    {
        $products = Product::query()
            ->pcComponent()
            ->get(['id', 'name', 'type']);

        foreach ($products as $product) {
            $spec = $this->inferSpec($product->type, $product->name);

            PcComponentSpec::updateOrCreate(
                ['product_id' => $product->id],
                $spec
            );
        }
    }

    private function inferSpec(?string $type, string $name): array
    {
        $n = strtolower($name);
        $spec = [
            'socket' => null,
            'ram_type' => null,
            'wattage' => null,
            'power_consumption' => null,
            'form_factor' => null,
        ];

        if ($type === 'cpu') {
            if (str_contains($n, 'ryzen')) {
                $spec['socket'] = str_contains($n, '7600') ? 'AM5' : 'AM4';
                $spec['power_consumption'] = 65;
            } elseif (str_contains($n, 'i7-12700')) {
                $spec['socket'] = 'LGA1700';
                $spec['power_consumption'] = 180;
            } elseif (str_contains($n, 'i5-12400')) {
                $spec['socket'] = 'LGA1700';
                $spec['power_consumption'] = 117;
            }
        }

        if ($type === 'motherboard') {
            if (str_contains($n, 'am4') || str_contains($n, 'b550')) {
                $spec['socket'] = 'AM4';
                $spec['ram_type'] = 'DDR4';
                $spec['form_factor'] = 'ATX';
            } elseif (str_contains($n, 'lga1700') || str_contains($n, 'b760')) {
                $spec['socket'] = 'LGA1700';
                $spec['ram_type'] = 'DDR5';
                $spec['form_factor'] = 'ATX';
            }
        }

        if ($type === 'ram') {
            $spec['ram_type'] = str_contains($n, 'ddr5') ? 'DDR5' : 'DDR4';
        }

        if ($type === 'gpu') {
            if (str_contains($n, '4070')) {
                $spec['power_consumption'] = 200;
            } elseif (str_contains($n, '4060')) {
                $spec['power_consumption'] = 115;
            } elseif (str_contains($n, '3060')) {
                $spec['power_consumption'] = 170;
            } elseif (str_contains($n, '7700')) {
                $spec['power_consumption'] = 245;
            } elseif (str_contains($n, '7600')) {
                $spec['power_consumption'] = 165;
            } elseif (str_contains($n, '6600')) {
                $spec['power_consumption'] = 132;
            } else {
                $spec['power_consumption'] = 180;
            }
        }

        if ($type === 'psu') {
            if (preg_match('/(\d{3,4})w/i', $name, $m)) {
                $spec['wattage'] = (int) $m[1];
            } else {
                $spec['wattage'] = 650;
            }
        }

        if ($type === 'case') {
            $spec['form_factor'] = str_contains($n, 'atx') ? 'ATX' : 'Mid Tower';
        }

        if ($type === 'cooling') {
            $spec['form_factor'] = str_contains($n, '240') ? 'AIO 240mm' : 'Air Cooler';
            $spec['power_consumption'] = str_contains($n, 'aio') || str_contains($n, 'watercooling') ? 15 : 8;
        }

        return $spec;
    }
}
