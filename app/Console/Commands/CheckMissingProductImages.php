<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class CheckMissingProductImages extends Command
{
    protected $signature = 'products:check-images-missing
        {--csv= : Optional export path relative to storage/app, e.g. reports/missing-images.csv}
        {--limit=200 : Max rows to print in terminal}';

    protected $description = 'List products whose image path does not exist in storage/app/public';

    public function handle(): int
    {
        $disk = Storage::disk('public');

        $rows = DB::table('products')
            ->select('id', 'name', 'image')
            ->orderBy('id')
            ->get();

        $missing = [];
        $checked = 0;
        $empty = 0;

        foreach ($rows as $row) {
            $checked++;
            $raw = trim((string) ($row->image ?? ''));
            if ($raw === '') {
                $empty++;
                continue;
            }

            $relative = $this->normalizeToPublicDiskPath($raw);
            if ($relative === null || ! $disk->exists($relative)) {
                $missing[] = [
                    'id' => (int) $row->id,
                    'name' => (string) $row->name,
                    'image' => $raw,
                    'expected' => $relative ?? '(unresolvable path)',
                ];
            }
        }

        $this->info('Products scanned: '.$checked);
        $this->info('Products with empty image value: '.$empty);
        $this->info('Products with missing image file: '.count($missing));

        if ($missing !== []) {
            $limit = max(1, (int) $this->option('limit'));
            $this->table(
                ['id', 'name', 'image', 'expected'],
                array_slice($missing, 0, $limit)
            );
        }

        $csvPath = trim((string) ($this->option('csv') ?? ''));
        if ($csvPath !== '') {
            $ok = $this->exportCsv($csvPath, $missing);
            if (! $ok) {
                return self::FAILURE;
            }
        }

        return self::SUCCESS;
    }

    private function normalizeToPublicDiskPath(string $value): ?string
    {
        $s = trim($value);
        if ($s === '') {
            return null;
        }

        if (preg_match('#^https?://#i', $s) === 1) {
            $path = parse_url($s, PHP_URL_PATH);
            if (! is_string($path) || $path === '') {
                return null;
            }
            $s = $path;
        }

        $s = str_replace('\\', '/', $s);
        $s = ltrim($s, '/');

        if (str_starts_with($s, 'storage/')) {
            $s = substr($s, strlen('storage/'));
        }

        if ($s === '') {
            return null;
        }

        if (! str_contains($s, '/')) {
            $s = 'products/'.$s;
        }

        return $s;
    }

    private function exportCsv(string $relativePath, array $rows): bool
    {
        $relativePath = ltrim(str_replace('\\', '/', $relativePath), '/');
        if ($relativePath === '') {
            $this->error('Invalid --csv path.');
            return false;
        }

        $absolute = storage_path('app/'.$relativePath);
        $directory = dirname($absolute);
        if (! is_dir($directory) && ! @mkdir($directory, 0775, true) && ! is_dir($directory)) {
            $this->error('Failed to create export directory: '.$directory);
            return false;
        }

        $handle = @fopen($absolute, 'wb');
        if ($handle === false) {
            $this->error('Failed to open CSV for writing: '.$absolute);
            return false;
        }

        fputcsv($handle, ['id', 'name', 'image', 'expected']);
        foreach ($rows as $row) {
            fputcsv($handle, [$row['id'], $row['name'], $row['image'], $row['expected']]);
        }
        fclose($handle);

        $this->info('CSV exported: '.$absolute);
        return true;
    }
}
