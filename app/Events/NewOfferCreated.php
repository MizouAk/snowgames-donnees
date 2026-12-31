<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class NewOfferCreated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $productId;
    public string $productName;
    public string $title;
    public string $message;
    public string $created_at;
    public ?string $productSlug;

    public function __construct(int $productId, string $productName, string $title, string $message, ?string $productSlug = null)
    {
        $this->productId = $productId;
        $this->productName = $productName;
        $this->title = $title;
        $this->message = $message;
        $this->created_at = now()->toDateTimeString();
        $this->productSlug = $productSlug;
    }

    public function broadcastOn(): Channel
    {
        return new Channel('public-notifications');
    }

    public function broadcastAs(): string
    {
        return 'new-offer-created';
    }

    public function broadcastWith(): array
    {
        return [
            'product_id' => $this->productId,
            'product_slug' => $this->productSlug,
            'product_name' => $this->productName,
            'title' => $this->title,
            'message' => $this->message,
            'created_at' => $this->created_at,
        ];
    }
}
