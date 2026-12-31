<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    protected $fillable = ['name'];

    public function products()
    {
        return $this->hasMany(Product::class);
    }

    /**
     * Whether the category name represents offers / promotions (EN/FR and similar).
     */
    public static function nameLooksLikeOffers(?string $name): bool
    {
        if (! is_string($name) || $name === '') {
            return false;
        }
        $n = mb_strtolower(trim($name), 'UTF-8');
        $compact = preg_replace('/\s+/u', '', $n) ?? $n;

        return in_array($n, ['offers', 'offres', 'offer', 'promotions', 'promos'], true)
            || in_array($compact, ['offers', 'offres'], true)
            || str_contains($n, 'offer')
            || str_contains($n, 'offre');
    }

    /**
     * @return list<int>
     */
    public static function offersCategoryIds(): array
    {
        return static::query()
            ->get(['id', 'name'])
            ->filter(fn (self $c) => static::nameLooksLikeOffers($c->name))
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }

    public function isOffersCategory(): bool
    {
        return static::nameLooksLikeOffers($this->name);
    }
}
