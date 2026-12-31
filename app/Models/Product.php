<?php

namespace App\Models;

use App\Services\PricingService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

use App\Models\Review;
use App\Models\OrderItem;
use App\Models\CartItem;
use App\Models\PcComponentSpec;

class Product extends Model
{
    public const PC_TYPES = ['cpu', 'gpu', 'ram', 'storage', 'motherboard', 'psu', 'case', 'cooling'];

    protected $fillable = [
        'category_id',
        'name',
        'slug',
        'description',
        'price_minor',
        'currency',
        'stock',
        'offer_ends_at',
        'image',
        'type',
        'is_pc_component',
    ];

    protected $appends = ['image_url', 'price'];

    protected $casts = [
        'is_pc_component' => 'boolean',
        'offer_ends_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (Product $product): void {
            if ($product->slug && ! $product->isDirty('name')) {
                return;
            }

            $product->slug = static::generateUniqueSlug($product->name, $product->id);
        });

        static::saved(function (): void {
            static::bumpSitemapVersion();
        });

        static::deleted(function (): void {
            static::bumpSitemapVersion();
        });
    }

    /**
     * WHY: Legacy API consumers expect a human "price" string; authoritative value is price_minor (integer).
     */
    public function getPriceAttribute(): string
    {
        return PricingService::formatMinorForDisplay((int) ($this->attributes['price_minor'] ?? 0));
    }

    public function scopePcComponent($query)
    {
        return $query->where('is_pc_component', true);
    }

    public function scopeType($query, ?string $type)
    {
        if ($type === null || $type === '') {
            return $query;
        }

        return $query->where('type', strtolower($type));
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function orderItems()
    {
        return $this->hasMany(OrderItem::class);
    }

    public function cartItems()
    {
        return $this->hasMany(CartItem::class);
    }

    public function reviews()
    {
        return $this->hasMany(Review::class);
    }

    public function pcSpec()
    {
        return $this->hasOne(PcComponentSpec::class);
    }

    /**
     * Admin uploads always use storeAs('products', …). Legacy rows may store only the filename;
     * normalize so JSON and Storage::delete() use the real path under storage/app/public.
     */
    public function getImageAttribute(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        $path = str_replace('\\', '/', $value);
        $path = ltrim($path, '/');
        if ($path !== '' && ! str_contains($path, '/')) {
            return 'products/'.$path;
        }

        return $path;
    }

    /**
     * Same-origin path only — the SPA resolves it with API_ORIGIN (avoids APP_URL / loopback mismatches).
     */
    public function getImageUrlAttribute(): ?string
    {
        if (! $this->image) {
            return null;
        }

        $path = str_replace('\\', '/', (string) $this->image);

        return '/storage/'.ltrim($path, '/');
    }

    public static function generateUniqueSlug(string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name);
        if ($base === '') {
            $base = 'product';
        }

        $slug = $base;
        $counter = 1;

        while (static::query()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = $base.'-'.$counter;
            $counter++;
        }

        return $slug;
    }

    private static function bumpSitemapVersion(): void
    {
        $key = 'sitemap:version';
        if (! Cache::has($key)) {
            Cache::forever($key, 1);
        }
        Cache::increment($key);
    }
}
