<?php

namespace App\Models;

use App\Services\PricingService;
use Illuminate\Database\Eloquent\Model;

class OrderItem extends Model
{
    protected $fillable = [
        'order_id',
        'product_id',
        'quantity',
        'unit_price_minor',
        'line_total_minor',
        'currency',
    ];

    protected $appends = ['price'];

    public function getPriceAttribute(): string
    {
        return PricingService::formatMinorForDisplay((int) ($this->attributes['unit_price_minor'] ?? 0));
    }

    public function order()
    {
        return $this->belongsTo(Order::class);
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
