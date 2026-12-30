<?php

namespace App\Console\Commands;

use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class SyncProductsFromCsv extends Command
{
    protected $signature = 'products:sync-from-csv
        {path : Path to CSV (headers: id,category_id,name,description,price_minor,currency,stock,offer_ends_at,image,type,is_pc_component,created_at,updated_at)}
        {--images-only : Only update the image column}';

    protected $description = 'Update products from a CSV export (matches rows by id).';

    public function handle(): int
    {
        $path = $this->argument('path');
        if (! is_string($path) || ! is_readable($path)) {
            $this->error("File not readable: {$path}");

            return self::FAILURE;
        }

        $handle = fopen($path, 'rb');
        if ($handle === false) {
            $this->error('Could not open CSV.');

            return self::FAILURE;
        }

        $header = fgetcsv($handle);
        if ($header === false || $header === []) {
            fclose($handle);
            $this->error('Missing CSV header row.');

            return self::FAILURE;
        }

        $header = array_map(static fn ($h) => is_string($h) ? trim($h) : '', $header);
        $col = array_flip($header);

        foreach (['id', 'image'] as $required) {
            if (! isset($col[$required])) {
                fclose($handle);
                $this->error("CSV must include column: {$required}");

                return self::FAILURE;
            }
        }

        $imagesOnly = (bool) $this->option('images-only');
        $updated = 0;
        $missing = 0;
        $skipped = 0;

        DB::beginTransaction();
        try {
            while (($row = fgetcsv($handle)) !== false) {
                if ($row === [null] || $row === []) {
                    continue;
                }
                if (count($row) !== count($header)) {
                    $this->warn('Skipping row: column count '.count($row).' does not match header '.count($header));
                    $skipped++;

                    continue;
                }

                $id = (int) ($row[$col['id']] ?? 0);
                if ($id < 1) {
                    $skipped++;

                    continue;
                }

                if (! DB::table('products')->where('id', $id)->exists()) {
                    $missing++;

                    continue;
                }

                if ($imagesOnly) {
                    DB::table('products')->where('id', $id)->update([
                        'image' => $this->csvString($row[$col['image']] ?? null),
                        'updated_at' => now(),
                    ]);
                    $updated++;

                    continue;
                }

                $payload = [
                    'category_id' => (int) ($row[$col['category_id']] ?? 0),
                    'name' => $this->csvString($row[$col['name']] ?? ''),
                    'description' => $this->csvString($row[$col['description']] ?? ''),
                    'price_minor' => (int) ($row[$col['price_minor']] ?? 0),
                    'currency' => $this->csvString($row[$col['currency']] ?? 'MAD') ?: 'MAD',
                    'stock' => (int) ($row[$col['stock']] ?? 0),
                    'offer_ends_at' => $this->csvDateTime($row[$col['offer_ends_at']] ?? null),
                    'image' => $this->csvString($row[$col['image']] ?? null),
                    'type' => $this->csvString($row[$col['type']] ?? null),
                    'is_pc_component' => (int) ($row[$col['is_pc_component']] ?? 0) ? 1 : 0,
                ];

                if (isset($col['updated_at'])) {
                    $payload['updated_at'] = $this->csvCarbon($row[$col['updated_at']] ?? null) ?? now();
                } else {
                    $payload['updated_at'] = now();
                }

                if (isset($col['created_at'])) {
                    $c = $this->csvCarbon($row[$col['created_at']] ?? null);
                    if ($c !== null) {
                        $payload['created_at'] = $c;
                    }
                }

                DB::table('products')->where('id', $id)->update($payload);
                $updated++;
            }
            DB::commit();
        } catch (\Throwable $e) {
            DB::rollBack();
            fclose($handle);
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        fclose($handle);

        $this->info("Updated {$updated} product row(s). Missing product id in DB: {$missing}. Skipped malformed rows: {$skipped}.");

        return self::SUCCESS;
    }

    private function csvString($v): ?string
    {
        if ($v === null) {
            return null;
        }
        $s = trim((string) $v);
        if ($s === '' || strtoupper($s) === 'NULL') {
            return null;
        }

        return $s;
    }

    private function csvDateTime(mixed $v): ?string
    {
        $s = $this->csvString($v);
        if ($s === null) {
            return null;
        }

        try {
            return Carbon::parse($s)->format('Y-m-d H:i:s');
        } catch (\Throwable) {
            return null;
        }
    }

    private function csvCarbon(mixed $v): ?Carbon
    {
        $s = $this->csvString($v);
        if ($s === null) {
            return null;
        }

        try {
            return Carbon::parse($s);
        } catch (\Throwable) {
            return null;
        }
    }
}
