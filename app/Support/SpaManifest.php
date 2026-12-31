<?php

namespace App\Support;

use Illuminate\Support\Facades\File;

final class SpaManifest
{
    /**
     * @return array{styles: list<string>, scripts: list<string>, error: string|null}
     */
    public static function entrypoints(): array
    {
        $dir = rtrim((string) config('spa.build_path'), DIRECTORY_SEPARATOR);
        $path = $dir.DIRECTORY_SEPARATOR.'asset-manifest.json';

        if (! File::isFile($path)) {
            return [
                'styles' => [],
                'scripts' => [],
                'error' => 'SPA build not found. Run: cd frontend/learn_react && npm install && npm run build',
            ];
        }

        /** @var array<string, mixed>|null $manifest */
        $manifest = json_decode(File::get($path), true);
        if (! is_array($manifest)) {
            return ['styles' => [], 'scripts' => [], 'error' => 'Invalid asset-manifest.json'];
        }

        $entrypoints = $manifest['entrypoints'] ?? null;
        if (! is_array($entrypoints)) {
            return ['styles' => [], 'scripts' => [], 'error' => 'asset-manifest.json missing entrypoints'];
        }

        $prefix = '/'.trim((string) config('spa.assets_url_prefix'), '/');

        $styles = [];
        $scripts = [];

        foreach ($entrypoints as $entry) {
            if (! is_string($entry)) {
                continue;
            }
            if (str_starts_with($entry, 'http://') || str_starts_with($entry, 'https://')) {
                $url = $entry;
            } elseif (str_starts_with($entry, '/')) {
                $url = $entry;
            } else {
                $url = $prefix.'/'.ltrim($entry, '/');
            }
            if (str_ends_with($entry, '.css')) {
                $styles[] = $url;
            }
            if (str_ends_with($entry, '.js')) {
                $scripts[] = $url;
            }
        }

        return ['styles' => $styles, 'scripts' => $scripts, 'error' => null];
    }
}
