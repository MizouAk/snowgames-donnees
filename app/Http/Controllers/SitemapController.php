<?php

namespace App\Http\Controllers;

use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class SitemapController extends Controller
{
    private const CACHE_TTL_SECONDS = 3600;
    private const URLS_PER_SITEMAP = 5000;
    private const VERSION_CACHE_KEY = 'sitemap:version';

    public function index(Request $request): Response
    {
        $version = $this->currentVersion();
        [$xml, $fresh] = $this->rememberXml("sitemap:index:v{$version}", function (): string {
            $totalProducts = Product::query()->whereNotNull('slug')->where('slug', '!=', '')->count();
            $chunks = max(1, (int) ceil($totalProducts / self::URLS_PER_SITEMAP));
            $now = now()->toAtomString();

            if ($chunks === 1) {
                return $this->buildSingleSitemapXml($now);
            }

            return $this->buildSitemapIndexXml($chunks, $now);
        });

        if ($fresh) {
            $this->maybePingGoogle();
        }

        return $this->xmlResponse($xml, $request);
    }

    public function main(Request $request): Response
    {
        $version = $this->currentVersion();
        [$xml] = $this->rememberXml(
            "sitemap:main:v{$version}",
            fn (): string => $this->buildMainSitemapXml(now()->toAtomString())
        );

        return $this->xmlResponse($xml, $request);
    }

    public function products(Request $request, int $page): Response
    {
        if ($page < 1) {
            abort(404);
        }

        $version = $this->currentVersion();
        [$xml] = $this->rememberXml("sitemap:products:{$page}:v{$version}", function () use ($page): string {
            return $this->buildProductsSitemapXml($page);
        });

        return $this->xmlResponse($xml, $request);
    }

    private function buildSingleSitemapXml(string $now): string
    {
        $writer = $this->makeWriter();
        $writer->startElement('urlset');
        $writer->writeAttribute('xmlns', 'http://www.sitemaps.org/schemas/sitemap/0.9');
        $writer->writeAttribute('xmlns:image', 'http://www.google.com/schemas/sitemap-image/1.1');

        $this->appendHomepageUrl($writer, $now);

        Product::query()
            ->select(['id', 'slug', 'updated_at', 'image', 'name', 'description'])
            ->whereNotNull('slug')
            ->where('slug', '!=', '')
            ->orderBy('id')
            ->chunkById(500, function ($products) use ($writer): void {
                foreach ($products as $product) {
                    $this->appendProductUrl($writer, $product);
                }
            });

        $writer->endElement();
        $writer->endDocument();

        return $writer->outputMemory();
    }

    private function buildSitemapIndexXml(int $chunks, string $now): string
    {
        $writer = $this->makeWriter();
        $writer->startElement('sitemapindex');
        $writer->writeAttribute('xmlns', 'http://www.sitemaps.org/schemas/sitemap/0.9');

        $this->appendSitemapIndexEntry($writer, url('/sitemap-main.xml'), $now);

        for ($page = 1; $page <= $chunks; $page++) {
            $this->appendSitemapIndexEntry($writer, url('/sitemaps/products/'.$page.'.xml'), $now);
        }

        $writer->endElement();
        $writer->endDocument();

        return $writer->outputMemory();
    }

    private function buildMainSitemapXml(string $now): string
    {
        $writer = $this->makeWriter();
        $writer->startElement('urlset');
        $writer->writeAttribute('xmlns', 'http://www.sitemaps.org/schemas/sitemap/0.9');
        $this->appendHomepageUrl($writer, $now);
        $writer->endElement();
        $writer->endDocument();

        return $writer->outputMemory();
    }

    private function buildProductsSitemapXml(int $page): string
    {
        $writer = $this->makeWriter();
        $writer->startElement('urlset');
        $writer->writeAttribute('xmlns', 'http://www.sitemaps.org/schemas/sitemap/0.9');
        $writer->writeAttribute('xmlns:image', 'http://www.google.com/schemas/sitemap-image/1.1');

        $products = Product::query()
            ->select(['slug', 'updated_at', 'image', 'name', 'description'])
            ->whereNotNull('slug')
            ->where('slug', '!=', '')
            ->orderBy('id')
            ->forPage($page, self::URLS_PER_SITEMAP)
            ->get();

        if ($products->isEmpty()) {
            abort(404);
        }

        foreach ($products as $product) {
            $this->appendProductUrl($writer, $product);
        }

        $writer->endElement();
        $writer->endDocument();

        return $writer->outputMemory();
    }

    private function makeWriter(): \XMLWriter
    {
        $writer = new \XMLWriter();
        $writer->openMemory();
        $writer->startDocument('1.0', 'UTF-8');

        return $writer;
    }

    private function appendHomepageUrl(\XMLWriter $writer, string $lastmod): void
    {
        $writer->startElement('url');
        $writer->writeElement('loc', url('/'));
        $writer->writeElement('lastmod', $lastmod);
        $writer->writeElement('changefreq', 'daily');
        $writer->writeElement('priority', '1.0');
        $writer->endElement();
    }

    private function appendProductUrl(\XMLWriter $writer, Product $product): void
    {
        $slug = trim((string) $product->slug);
        if ($slug === '') {
            return;
        }

        $loc = url('/product/'.rawurlencode($slug));
        $lastmod = $product->updated_at?->toAtomString();
        $imageLoc = $this->normalizeImageUrl($product->image_url ?? null);

        $writer->startElement('url');
        $writer->writeElement('loc', $loc);
        if ($lastmod) {
            $writer->writeElement('lastmod', $lastmod);
        }
        $writer->writeElement('changefreq', 'weekly');
        $writer->writeElement('priority', '0.8');

        if ($imageLoc !== null) {
            $writer->startElement('image:image');
            $writer->writeElement('image:loc', $imageLoc);

            $title = trim((string) ($product->name ?? ''));
            if ($title !== '') {
                $writer->writeElement('image:title', $title);
            }

            $caption = trim((string) ($product->description ?? ''));
            if ($caption !== '') {
                $writer->writeElement('image:caption', Str::limit($caption, 200));
            }

            $writer->endElement();
        }

        $writer->endElement();
    }

    private function normalizeImageUrl(?string $value): ?string
    {
        $raw = trim((string) $value);
        if ($raw === '') {
            return null;
        }

        $candidate = preg_match('/^https?:\/\//i', $raw) ? $raw : url('/'.ltrim($raw, '/'));
        if (! preg_match('/^https?:\/\//i', $candidate)) {
            return null;
        }

        return filter_var($candidate, FILTER_VALIDATE_URL) ? $candidate : null;
    }

    private function appendSitemapIndexEntry(\XMLWriter $writer, string $loc, string $lastmod): void
    {
        $writer->startElement('sitemap');
        $writer->writeElement('loc', $loc);
        $writer->writeElement('lastmod', $lastmod);
        $writer->endElement();
    }

    private function currentVersion(): int
    {
        try {
            $version = (int) Cache::get(self::VERSION_CACHE_KEY, 1);
            if ($version < 1) {
                Cache::forever(self::VERSION_CACHE_KEY, 1);
                return 1;
            }

            return $version;
        } catch (\Throwable) {
            // If cache backend is unavailable, keep sitemap serving.
            return 1;
        }
    }

    private function rememberXml(string $key, callable $builder): array
    {
        $cached = null;

        try {
            $cached = Cache::get($key);
            if (is_string($cached) && $cached !== '') {
                return [$cached, false];
            }

            $xml = (string) $builder();
            Cache::put($key, $xml, self::CACHE_TTL_SECONDS);

            return [$xml, true];
        } catch (\Throwable) {
            if (is_string($cached) && $cached !== '') {
                return [$cached, false];
            }

            return [$this->fallbackSitemapXml(), true];
        }
    }

    private function fallbackSitemapXml(): string
    {
        $writer = $this->makeWriter();
        $writer->startElement('urlset');
        $writer->writeAttribute('xmlns', 'http://www.sitemaps.org/schemas/sitemap/0.9');
        $this->appendHomepageUrl($writer, now()->toAtomString());
        $writer->endElement();
        $writer->endDocument();

        return $writer->outputMemory();
    }

    private function xmlResponse(string $xml, Request $request): Response
    {
        $headers = [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Cache-Control' => 'public, max-age=900',
            'Vary' => 'Accept-Encoding',
        ];

        $headers['Content-Length'] = (string) strlen($xml);
        return response($xml, 200, $headers);
    }

    private function maybePingGoogle(): void
    {
        try {
            if (! (bool) config('services.google.sitemap_ping', false)) {
                return;
            }

            $cooldownKey = 'sitemap:google-ping:last';
            if (Cache::has($cooldownKey)) {
                return;
            }

            Cache::put($cooldownKey, 1, now()->addMinutes(60));

            $sitemapUrl = route('sitemap');
            Http::timeout(4)->get('https://www.google.com/ping', ['sitemap' => $sitemapUrl]);
        } catch (\Throwable) {
            // Never fail sitemap delivery because of cache/ping errors.
        }
    }
}
