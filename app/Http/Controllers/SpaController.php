<?php

namespace App\Http\Controllers;

use App\Support\SpaManifest;
use Illuminate\Http\Request;
use Illuminate\View\View;

class SpaController extends Controller
{
    public function __invoke(Request $request): View|\Illuminate\Http\Response
    {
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
            'metaTitle' => 'SnowGames',
            'metaDescription' => 'SnowGames',
        ]);
    }
}
