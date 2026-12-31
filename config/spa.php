<?php

$spaBuildPath = env('SPA_BUILD_PATH');
if (is_string($spaBuildPath) && trim($spaBuildPath) !== '') {
    $trimmed = trim($spaBuildPath);
    $resolvedBuildPath = str_starts_with($trimmed, '/') ? $trimmed : base_path($trimmed);
} else {
    $publicSpa = base_path('public/spa');
    $frontendBuild = base_path('frontend/learn_react/build');
    $resolvedBuildPath = is_file($publicSpa.DIRECTORY_SEPARATOR.'asset-manifest.json')
        ? $publicSpa
        : $frontendBuild;
}

return [

    /*
    |--------------------------------------------------------------------------
    | React build directory (after `npm run build` in frontend/learn_react)
    |--------------------------------------------------------------------------
    |
    | Defaults to public/spa when asset-manifest.json exists there (Railway postbuild);
    | otherwise frontend/learn_react/build. Override with SPA_BUILD_PATH.
    |
    */
    'build_path' => $resolvedBuildPath,

    /*
    |--------------------------------------------------------------------------
    | Public URL prefix where postbuild copies static assets (see postbuild script)
    |--------------------------------------------------------------------------
    */
    'assets_url_prefix' => env('SPA_ASSETS_URL_PREFIX', '/spa'),

    /*
    |--------------------------------------------------------------------------
    | connect-src tokens for document CSP (space-separated origins / keywords)
    |--------------------------------------------------------------------------
    |
    | If empty, defaults include APP_URL origin and common local dev API hosts.
    |
    */
    'csp_connect_src' => env('SPA_CSP_CONNECT_SRC', ''),

    /*
    | style-src-attr: "none" blocks inline style attributes (Framer Motion, some libraries).
    | Set to "unsafe-inline" only if you need those (style <style> tags still use nonce via Emotion).
    | Allowed values: none | unsafe-inline
    */
    'csp_style_src_attr' => env('CSP_STYLE_SRC_ATTR', 'none'),

];
