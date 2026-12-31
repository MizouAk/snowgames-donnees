<?php

namespace Tests\Feature;

use Tests\TestCase;

class CspDocumentTest extends TestCase
{
    public function test_spa_route_sends_strict_csp_with_nonce_when_build_exists(): void
    {
        if (! is_file(public_path('spa/asset-manifest.json'))) {
            $this->markTestSkipped('Run npm run build in frontend/learn_react to populate public/spa.');
        }

        $response = $this->get('/');

        $response->assertOk();
        $csp = (string) $response->headers->get('Content-Security-Policy');
        $this->assertNotSame('', $csp);
        $this->assertStringContainsString("script-src 'self' 'nonce-", $csp);
        $this->assertStringContainsString("style-src-elem 'self' 'nonce-", $csp);
        $this->assertStringContainsString('style-src-attr', $csp);
        if (config('spa.csp_style_src_attr') === 'none') {
            $this->assertStringNotContainsString('unsafe-inline', $csp);
        }
        $response->assertSee('window.__CSP_NONCE__', false);
    }
}
