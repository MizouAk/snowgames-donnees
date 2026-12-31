<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\ProductPageController;
use App\Http\Controllers\SitemapController;
use App\Http\Controllers\SpaController;
use App\Http\Middleware\CspNonceMiddleware;
use Illuminate\Support\Facades\Route;

Route::get('/welcome', function () {
    return view('welcome');
});

Route::get('/auth/google', [AuthController::class, 'redirectToGoogle'])->name('google.redirect');
Route::get('/auth/google/callback', [AuthController::class, 'handleGoogleCallback'])->name('google.callback');
Route::get('/sitemap.xml', [SitemapController::class, 'index'])->name('sitemap');
Route::get('/sitemap-main.xml', [SitemapController::class, 'main'])->name('sitemap.main');
Route::get('/sitemaps/products/{page}.xml', [SitemapController::class, 'products'])
    ->whereNumber('page')
    ->name('sitemap.products');

Route::middleware([CspNonceMiddleware::class])->group(function () {
    Route::get('/product/{id}', [ProductPageController::class, 'redirectLegacy'])->whereNumber('id');
    Route::get('/product/{slug}', [ProductPageController::class, 'show']);
    Route::get('/', SpaController::class);
    Route::fallback(SpaController::class);
});
