<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PcComponentSpec extends Model
{
    protected $fillable = [
        'product_id',
        'socket',
        'ram_type',
        'wattage',
        'power_consumption',
        'form_factor',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
