<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Support\SpaManifest;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

class ProductPageController extends Controller
{
    public function show(string $slug, Request $request): View|Response
    {
        $product = Product::query()->where('slug', $slug)->first();
        if (! $product) {
            abort(404);
        }

        $manifest = SpaManifest::entrypoints();
        if ($manifest['error'] !== null) {
            return response($manifest['error']."\n", 503, ['Content-Type' => 'text/plain; charset=UTF-8']);
        }

        $nonce = (string) $request->attributes->get('csp_nonce', '');

        return view('spa', [
            'nonce' => $nonce,
            'spaStyles' => $manifest['styles'],
            'spaScripts' => $manifest['scripts'],
            'spaPrefix' => '/'.trim((string) config('spa.assets_url_prefix'), '/'),
            'metaTitle' => $product->name.' | My Store',
            'metaDescription' => (string) ($product->description ?: $product->name),
        ]);
    }

    public function redirectLegacy(int $id)
    {
        $product = Product::query()->findOrFail($id);

        return redirect('/product/'.$product->slug, 301);
    }
}
