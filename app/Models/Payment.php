<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use InvalidArgumentException;

class Payment extends Model
{
    public const STATUS_PENDING = 'pending';

    public const STATUS_AUTHORIZED = 'authorized';

    public const STATUS_PAID = 'paid';

    public const STATUS_FAILED = 'failed';

    public const STATUS_REFUNDED = 'refunded';

    protected $fillable = [
        'order_id',
        'user_id',
        'status',
        'idempotency_key',
        'psp_reference',
        'amount_minor',
        'currency',
    ];

    /**
     * @var array<string, list<string>>
     */
    private const ALLOWED = [
        // WHY: Some PSPs skip an explicit "authorized" callback; paid is still a terminal money state.
        self::STATUS_PENDING => [self::STATUS_AUTHORIZED, self::STATUS_FAILED, self::STATUS_PAID],
        self::STATUS_AUTHORIZED => [self::STATUS_PAID, self::STATUS_FAILED],
        self::STATUS_PAID => [self::STATUS_REFUNDED],
        self::STATUS_FAILED => [],
        self::STATUS_REFUNDED => [],
    ];

    public function order()
    {
        return $this->belongsTo(Order::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    /**
     * WHY: PSP webhooks must not invent states; only enumerated edges are legal.
     */
    public function transition(string $to, ?string $pspReference = null): void
    {
        $from = (string) $this->status;
        $allowed = self::ALLOWED[$from] ?? [];
        if (! in_array($to, $allowed, true)) {
            throw new InvalidArgumentException("Illegal payment transition {$from} → {$to}");
        }
        $this->status = $to;
        if ($pspReference !== null && $pspReference !== '') {
            $this->psp_reference = $pspReference;
        }
        $this->save();
    }
}
