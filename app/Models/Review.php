<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** @property-read OrderItem|null $orderItem */

class Review extends Model
{
    protected $fillable = ['product_id', 'user_id', 'order_item_id', 'rating', 'comment'];

    public function orderItem()
    {
        return $this->belongsTo(OrderItem::class);
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
