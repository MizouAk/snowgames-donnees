<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
@php
    $spaAssetsDir = trim((string) config('spa.assets_url_prefix'), '/');
    $spaPrefix = isset($spaPrefix) && is_string($spaPrefix) && $spaPrefix !== ''
        ? $spaPrefix
        : '/'.$spaAssetsDir;
    $spaIco = public_path($spaAssetsDir.'/favicon.ico');
    $spaPng = public_path($spaAssetsDir.'/logo192.png');
    $spaManifest = public_path($spaAssetsDir.'/manifest.json');
    $vIco = is_file($spaIco) ? filemtime($spaIco) : 1;
    $vPng = is_file($spaPng) ? filemtime($spaPng) : $vIco;
    $vManifest = is_file($spaManifest) ? filemtime($spaManifest) : $vIco;
@endphp
    <link rel="icon" type="image/png" sizes="192x192" href="{{ asset($spaPrefix.'/logo192.png') }}?v={{ $vPng }}" />
    <link rel="icon" href="{{ asset($spaPrefix.'/favicon.ico') }}?v={{ $vIco }}" sizes="any" type="image/x-icon" />
    <link rel="shortcut icon" href="{{ asset($spaPrefix.'/favicon.ico') }}?v={{ $vIco }}" type="image/x-icon" />
    <link rel="alternate icon" type="image/png" sizes="32x32" href="{{ asset($spaPrefix.'/logo192.png') }}?v={{ $vPng }}" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#000000" />
    <meta name="description" content="{{ $metaDescription ?? 'SnowGames' }}" />
    <script type="application/ld+json">
        {!! json_encode([
            '@context' => 'https://schema.org',
            '@type' => 'Organization',
            'name' => 'SnowGames',
            'url' => url('/'),
            'logo' => asset($spaPrefix.'/logo192.png').'?v='.$vPng,
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) !!}
    </script>
    <link rel="apple-touch-icon" href="{{ asset($spaPrefix.'/logo192.png') }}?v={{ $vPng }}" />
    <link rel="manifest" href="{{ asset($spaPrefix.'/manifest.json') }}?v={{ $vManifest }}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" integrity="sha512-DTOQO9RWCH3ppGqcWaEA1BIZOC6xxalwEsw9c2QQeAIftl+Vegovlnee1c9QX4TctnWMn13TZye+giMm8e2LwA==" crossorigin="anonymous" referrerpolicy="no-referrer" />
    <title>{{ $metaTitle ?? 'SnowGames' }}</title>
@foreach ($spaStyles as $href)
    <link rel="stylesheet" href="{{ $href }}" nonce="{{ $nonce }}" />
@endforeach
</head>
<body>
    <noscript>You need to enable JavaScript to run this app.</noscript>
    <div id="root"></div>
    <script nonce="{{ $nonce }}">
        window.__CSP_NONCE__ = @json($nonce);
    </script>
@foreach ($spaScripts as $src)
    <script src="{{ $src }}" defer nonce="{{ $nonce }}"></script>
@endforeach
</body>
</html>
