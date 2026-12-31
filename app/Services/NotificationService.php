<?php

namespace App\Services;

use App\Events\OrderStatusUpdated;
use App\Events\NewOfferCreated;
use App\Models\Notification;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\Log;

class NotificationService
{
    /**
     * Create a notification for a user.
     */
    public static function create(array $data): Notification
    {
        return Notification::create($data);
    }

    /**
     * Notify user about order status change.
     */
    public static function notifyOrderStatusUpdate(int $userId, int $orderId, string $newStatus, string $language = 'en'): void
    {
        $statusMessages = [
            'en' => [
                'pending' => 'Your order has been placed and is being processed.',
                'confirmed' => 'Your order has been confirmed.',
                'shipped' => 'Your order has been shipped.',
                'delivered' => 'Your order has been delivered.',
                'cancelled' => 'Your order has been cancelled.',
            ],
            'fr' => [
                'pending' => 'Votre commande a été passée et est en cours de traitement.',
                'confirmed' => 'Votre commande a été confirmée.',
                'shipped' => 'Votre commande a été expédiée.',
                'delivered' => 'Votre commande a été livrée.',
                'cancelled' => 'Votre commande a été annulée.',
            ],
            'ar' => [
                'pending' => 'تم تقديم طلبك وهو قيد المعالجة.',
                'confirmed' => 'تم تأكيد طلبك.',
                'shipped' => 'تم شحن طلبك.',
                'delivered' => 'تم تسليم طلبك.',
                'cancelled' => 'تم إلغاء طلبك.',
            ],
        ];

        $titles = [
            'en' => 'Order Status Update',
            'fr' => 'Mise à jour du statut de la commande',
            'ar' => 'تحديث حالة الطلب',
        ];

        $message = $statusMessages[$language][$newStatus] ?? 'Your order status has been updated.';
        $title = $titles[$language] ?? 'Order Status Update';

        self::create([
            'user_id' => $userId,
            'type' => 'order_status',
            'title' => $title,
            'message' => $message,
            'data' => ['order_id' => $orderId, 'status' => $newStatus],
        ]);

        event(new OrderStatusUpdated($userId, $orderId, $newStatus, $title, $message));

        Log::info("Notification created for user {$userId}: Order {$orderId} status changed to {$newStatus}");
    }

    /**
     * Notify all clients about new offers.
     */
    public static function notifyNewOffers(int $productId, string $productName): void
    {
        $productSlug = Product::query()->whereKey($productId)->value('slug');
        $clients = User::where('role', 'client')->get();

        foreach ($clients as $client) {
            self::create([
                'user_id' => $client->id,
                'type' => 'new_offer',
                'title' => 'New Offer Available!',
                'message' => "Check out our new offer: {$productName}",
                'data' => ['product_id' => $productId, 'product_slug' => $productSlug],
            ]);
        }

        event(new NewOfferCreated($productId, $productName, 'New Offer Available!', "Check out our new offer: {$productName}", $productSlug));

        Log::info('Notifications sent to '.$clients->count()." clients about new offer: {$productName}");
    }

    /**
     * Get user's unread notifications count.
     */
    public static function getUnreadCount(int $userId): int
    {
        return Notification::where('user_id', $userId)
            ->where('is_read', false)
            ->count();
    }
}
