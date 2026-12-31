<?php

namespace App\Support;

use Illuminate\Contracts\Filesystem\Filesystem;

/**
 * Resolves paths under storage/app/public for GET /api/public-disk/{path}.
 *
 * Handles: bare filenames → products/, and Linux vs Windows: case-insensitive basename match
 * inside products/ (DB or CSV typos e.g. I vs l in UUID-like names).
 */
final class PublicDiskPathResolver
{
    public static function resolve(Filesystem $disk, string $rawPath): ?string
    {
        $path = str_replace(['..', "\0"], '', $rawPath);
        $path = ltrim($path, '/');
        if ($path === '') {
            return null;
        }

        if (! $disk->exists($path) && ! str_contains($path, '/') && $disk->exists('products/'.$path)) {
            $path = 'products/'.$path;
        }

        if ($disk->exists($path)) {
            return $path;
        }

        return self::caseInsensitiveFileInDirectory($disk, $path);
    }

    private static function caseInsensitiveFileInDirectory(Filesystem $disk, string $path): ?string
    {
        $dir = dirname($path);
        $base = basename($path);
        if ($base === '' || $base === '.' || $base === '..') {
            return null;
        }

        if ($dir === '.' || $dir === '') {
            return null;
        }

        if (! str_starts_with(str_replace('\\', '/', $dir), 'products')) {
            return null;
        }

        $dir = str_replace('\\', '/', $dir);

        try {
            $files = $disk->files($dir);
        } catch (\Throwable) {
            return null;
        }

        $baseLower = strtolower($base);
        $extWanted = strtolower(pathinfo($base, PATHINFO_EXTENSION));

        $scored = [];
        foreach ($files as $candidate) {
            $candidate = str_replace('\\', '/', $candidate);
            $cBase = basename($candidate);
            if (strtolower(pathinfo($cBase, PATHINFO_EXTENSION)) !== $extWanted) {
                continue;
            }
            if (strcasecmp($cBase, $base) === 0) {
                return $candidate;
            }
            $cLower = strtolower($cBase);
            if (strlen($cLower) > 255 || strlen($baseLower) > 255) {
                continue;
            }
            $distance = levenshtein($cLower, $baseLower);
            $maxTypos = strlen($baseLower) >= 28 ? 2 : 1;
            if ($distance <= $maxTypos) {
                $scored[$candidate] = $distance;
            }
        }

        if ($scored === []) {
            return null;
        }

        $min = min($scored);
        $best = array_keys(array_filter($scored, static fn (int $d): bool => $d === $min));

        return count($best) === 1 ? $best[0] : null;
    }
}
