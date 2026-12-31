<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Broadcast;
use App\Support\PublicDiskPathResolver;
use App\Http\Controllers\Api\ApiAuthController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\WebhookController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PcBuilderController;
use App\Http\Controllers\Api\ChatbotController;
use App\Http\Controllers\Api\KnowledgeController;
use App\Http\Controllers\Api\StoreStatsController;
use App\Http\Controllers\Api\GoogleOAuthExchangeController;
use App\Http\Controllers\Api\UserSessionController;
use App\Http\Controllers\Api\AdminUserController;

//
// Broadcasting auth route for Websockets
Broadcast::routes(['middleware' => ['auth:sanctum', 'session.security']]);

// -- CORS preflight fallback (must be before auth middleware groups)
Route::options('{any}', function () {
    return response('', 204);
})->where('any', '.*');

// -- Public routes
Route::post('/register', [ApiAuthController::class, 'register'])->middleware('throttle:6,1');
Route::post('/login', [ApiAuthController::class, 'login'])->middleware('throttle:8,1');
Route::post('/forgot-password/send-code', [ApiAuthController::class, 'sendResetCode'])->middleware('throttle:4,1');
Route::post('/forgot-password/verify-code', [ApiAuthController::class, 'verifyResetCode'])->middleware('throttle:12,1');
Route::post('/forgot-password/reset', [ApiAuthController::class, 'resetPasswordWithCode'])->middleware('throttle:6,1');

Route::post('/oauth/google-exchange', [GoogleOAuthExchangeController::class, 'exchange'])
    ->middleware('throttle:12,1');

Route::post('/webhooks/payment', [WebhookController::class, 'payment'])
    ->middleware('throttle:120,1');

// -- Chatbot proxy (public, rate-limited)
Route::post('/chat', [ChatbotController::class, 'chat'])->middleware('throttle:20,1');

Route::get('/categories',      [CategoryController::class, 'index']);
Route::get('/categories/{id}', [CategoryController::class, 'show']);

Route::get('/products',      [ProductController::class, 'index']);
Route::get('/stats/store',   [StoreStatsController::class, 'index']);
Route::get('/products/price-range', [ProductController::class, 'getPriceRange']);
Route::get('/products/{identifier}', [ProductController::class, 'show']);
Route::post('/pc-builder/compatibility', [PcBuilderController::class, 'compatibility']);

/**
 * Serve public disk files with CORS so WebGL / canvas can use them as textures (e.g. PC Builder 3D review).
 * Path is relative to storage/app/public (e.g. products/mb_b760.jpg).
 */
Route::get('/public-disk/{path}', function (string $path) {
    $disk = Storage::disk('public');
    $resolved = PublicDiskPathResolver::resolve($disk, $path);
    if ($resolved === null) {
        abort(404);
    }
    $path = $resolved;
    $absolute = $disk->path($path);
    $mime = @mime_content_type($absolute) ?: 'application/octet-stream';

    return response()->file($absolute, [
        'Content-Type' => $mime,
        'Access-Control-Allow-Origin' => '*',
        'Cross-Origin-Resource-Policy' => 'cross-origin',
    ]);
})->where('path', '.*');

Route::get('/knowledge', [KnowledgeController::class, 'index'])
    ->middleware(['internal.knowledge', 'throttle:120,1']);

Route::get('/products/{identifier}/reviews', [ReviewController::class, 'index']);

// -- Authenticated user routes
Route::middleware(['auth:sanctum', 'session.security', 'throttle:180,1'])->group(function () {
    Route::get('/user', [ApiAuthController::class, 'me']);
    Route::post('/logout', [ApiAuthController::class, 'logout']);
    Route::put('/user/settings', [ApiAuthController::class, 'updateSettings']);

    Route::get('/user/sessions', [UserSessionController::class, 'index']);
    Route::delete('/user/sessions/{sessionId}', [UserSessionController::class, 'destroy'])
        ->where('sessionId', '[A-Za-z0-9_-]+');
    Route::post('/user/sessions/revoke-others', [UserSessionController::class, 'revokeOthers']);
    Route::post('/user/sessions/logout-all', [UserSessionController::class, 'logoutAllDevices']);

    Route::get('/cart',                       [CartController::class, 'index']);
    Route::post('/cart/add',                  [CartController::class, 'add']);
    Route::post('/cart/add-build',            [CartController::class, 'addBuild']);
    Route::put('/cart/update',                [CartController::class, 'updateQuantity']);
    Route::delete('/cart/remove/{productId}', [CartController::class, 'remove']);
    Route::delete('/cart/clear',              [CartController::class, 'clear']);

    Route::post('/checkout', [CheckoutController::class, 'checkout']);
    Route::post('/checkout/promo', [CheckoutController::class, 'checkoutPromo']);
    Route::get('/orders',                        [OrderController::class, 'index']);
    Route::get('/orders/{id}',                   [OrderController::class, 'show']);
    Route::post('/orders/{id}/cancel',           [OrderController::class, 'cancel']);
    Route::post('/orders/{id}/cash-on-delivery', [OrderController::class, 'chooseCashOnDelivery']);
    Route::post('/orders/{id}/pay-online',       [OrderController::class, 'completeOnlinePayment']);

    Route::post('/products/{identifier}/reviews', [ReviewController::class, 'store']);

    // Notifications
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::put('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
    Route::put('/notifications/mark-all-read', [NotificationController::class, 'markAllAsRead']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
});

// -- Admin routes
Route::prefix('admin')->middleware(['auth:sanctum', 'session.security', 'is_admin', 'throttle:120,1'])->group(function () {
    Route::post('/categories',        [CategoryController::class, 'store']);
    Route::put('/categories/{id}',    [CategoryController::class, 'update']);
    Route::delete('/categories/{id}', [CategoryController::class, 'destroy']);

    Route::get('/products',           [ProductController::class, 'index']);
    Route::get('/products/{id}',      [ProductController::class, 'show'])->whereNumber('id');
    Route::post('/products',          [ProductController::class, 'store']);
    Route::put('/products/{id}',      [ProductController::class, 'update'])->whereNumber('id');
    Route::delete('/products/{id}',   [ProductController::class, 'destroy'])->whereNumber('id');

    Route::get('/orders/chart-stats',      [OrderController::class, 'chartStats']);
    Route::get('/orders',                  [OrderController::class, 'allOrders']);
    Route::get('/users',                   [AdminUserController::class, 'index']);
    Route::post('/orders/{id}/schedule',   [OrderController::class, 'updateOrderSchedule']);
    Route::post('/orders/{id}/status',     [OrderController::class, 'updateStatus']);
    Route::post('/orders/{id}/cancel',     [OrderController::class, 'adminCancel']);

    Route::get('/reviews/stats', [ReviewController::class, 'adminStats']);
});
