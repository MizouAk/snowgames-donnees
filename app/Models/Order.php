<?php

namespace App\Models;

use App\Services\PricingService;
use Illuminate\Database\Eloquent\Model;

class Order extends Model
{
    protected $fillable = [
        'user_id',
        'customer_order_seq',
        'total_minor',
        'currency',
        'status',
        'payment_method',
        'scheduled_ship_date',
        'scheduled_delivery_date',
        'address',
        'phone',
    ];

    protected $casts = [
        'scheduled_ship_date' => 'date',
        'scheduled_delivery_date' => 'date',
    ];

    protected $appends = ['total'];

    /**
     * WHY: Legacy clients expect a decimal-ish string total; canonical money is total_minor (integer).
     */
    public function getTotalAttribute(): string
    {
        return PricingService::formatMinorForDisplay((int) ($this->attributes['total_minor'] ?? 0));
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class);
    }
}
