<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class OrderStatusUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $userId;
    public int $orderId;
    public string $status;
    public string $title;
    public string $message;
    public string $created_at;

    public function __construct(int $userId, int $orderId, string $status, string $title, string $message)
    {
        $this->userId = $userId;
        $this->orderId = $orderId;
        $this->status = $status;
        $this->title = $title;
        $this->message = $message;
        $this->created_at = now()->toDateTimeString();
    }

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('notifications.' . $this->userId);
    }

    public function broadcastAs(): string
    {
        return 'order-status-updated';
    }

    public function broadcastWith(): array
    {
        return [
            'order_id' => $this->orderId,
            'status' => $this->status,
            'title' => $this->title,
            'message' => $this->message,
            'created_at' => $this->created_at,
        ];
    }
}
