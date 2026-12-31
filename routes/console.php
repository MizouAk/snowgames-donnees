<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('products:fix-types {--apply : Persist changes (default is dry-run)}', function () {
    $keywords = [
        'cpu' => [
            'cpu', 'processor', 'processeur', 'ryzen', 'intel core', 'i3-', 'i5-', 'i7-', 'i9-', 'threadripper'
        ],
        'gpu' => [
            'gpu', 'graphics card', 'graphic card', 'carte graphique', 'geforce', 'rtx', 'gtx', 'radeon', 'rx ', 'arc a'
        ],
        'ram' => [
            'ram', 'memory', 'memoire', 'mémoire', 'ddr3', 'ddr4', 'ddr5', 'so-dimm', 'sodimm'
        ],
        'storage' => [
            'ssd', 'hdd', 'nvme', 'm.2', 'storage', 'stockage', 'sata', '7200rpm', '5400rpm', 'tb', 'gb'
        ],
        'motherboard' => [
            'motherboard', 'mainboard', 'carte mere', 'carte mère', 'lga1700', 'am4', 'am5', 'b450', 'b550', 'b650', 'b760', 'z690', 'z790'
        ],
        'psu' => [
            'psu', 'power supply', 'alimentation', '80+ bronze', '80+ gold', '80+ platinum', '650w', '750w', '850w'
        ],
        'case' => [
            'case', 'chassis', 'boitier', 'boîtier', 'airflow', 'atx tower', 'mid tower', 'full tower'
        ],
    ];

    $normalize = static function (?string $text): string {
        $text = Str::lower((string) ($text ?? ''));
        $text = str_replace(['é', 'è', 'ê', 'ë', 'à', 'â', 'ä', 'î', 'ï', 'ô', 'ö', 'ù', 'û', 'ü', 'ç', 'œ'], ['e', 'e', 'e', 'e', 'a', 'a', 'a', 'i', 'i', 'o', 'o', 'u', 'u', 'u', 'c', 'oe'], $text);
        return preg_replace('/\s+/u', ' ', trim($text)) ?? '';
    };

    $detect = static function (string $name, string $category) use ($keywords): array {
        $scores = array_fill_keys(array_keys($keywords), 0);

        foreach ($keywords as $type => $tokens) {
            foreach ($tokens as $token) {
                if ($token !== '' && str_contains($name, $token)) {
                    $scores[$type] += 2;
                }
                if ($token !== '' && str_contains($category, $token)) {
                    $scores[$type] += 3;
                }
            }
        }

        arsort($scores);
        $topType = array_key_first($scores);
        $topScore = $scores[$topType] ?? 0;
        $secondScore = array_values($scores)[1] ?? 0;
        $isConfident = $topScore >= 3 && ($topScore - $secondScore) >= 2;

        return [
            'type' => $isConfident ? $topType : null,
            'score' => $topScore,
        ];
    };

    $rows = DB::table('products')
        ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
        ->select('products.id', 'products.name', 'products.type', 'categories.name as category_name')
        ->get();

    $updates = [];
    $ambiguous = 0;

    foreach ($rows as $row) {
        $name = $normalize($row->name);
        $category = $normalize($row->category_name);
        $result = $detect($name, $category);
        $inferred = $result['type'];

        if (!$inferred) {
            $ambiguous++;
            continue;
        }

        if ($row->type !== $inferred) {
            $updates[] = [
                'id' => $row->id,
                'from' => $row->type,
                'to' => $inferred,
                'name' => $row->name,
            ];
        }
    }

    $this->info('Products scanned: ' . $rows->count());
    $this->info('Rows requiring type correction: ' . count($updates));
    $this->info('Ambiguous rows skipped: ' . $ambiguous);

    foreach (array_slice($updates, 0, 40) as $item) {
        $this->line("#{$item['id']} {$item['name']} [{$item['from']} => {$item['to']}]");
    }

    if (!count($updates)) {
        $this->info('No corrections needed.');
        return;
    }

    if (!$this->option('apply')) {
        $this->comment('Dry-run only. Re-run with --apply to persist updates.');
        return;
    }

    DB::transaction(function () use ($updates) {
        foreach ($updates as $item) {
            DB::table('products')->where('id', $item['id'])->update(['type' => $item['to']]);
        }
    });

    $this->info('Type corrections applied successfully.');
})->purpose('Safely infer and fix product types from name/category');
