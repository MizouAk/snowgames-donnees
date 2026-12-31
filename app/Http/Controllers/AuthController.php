<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Web (session) OAuth entrypoints. WHY: Stateful OAuth + PKCE ties the callback to this browser
 * and prevents CSRF on the authorization start without Socialite stateless().
 */
class AuthController extends Controller
{
    private const GOOGLE_STATE_COOKIE = 'google_oauth_state';
    private const GOOGLE_VERIFIER_COOKIE = 'google_oauth_code_verifier';

    /**
     * Must match the URL Google redirects to, and the session cookie host.
     * On local loopback, derive from the request so localhost vs 127.0.0.1 cannot desync.
     */
    private function googleRedirectUri(Request $request): string
    {
        $fromEnv = trim((string) config('services.google.redirect', ''));

        // Prefer explicit configuration first; this must exactly match Google Console.
        if ($fromEnv !== '') {
            return $fromEnv;
        }

        $host = $request->getHost();
        $loopback = in_array($host, ['localhost', '127.0.0.1', '[::1]'], true);

        if (app()->environment('local') && $loopback) {
            return $request->getSchemeAndHttpHost().'/auth/google/callback';
        }

        return rtrim((string) config('app.url'), '/').'/auth/google/callback';
    }

    private function base64UrlEncode(string $binary): string
    {
        return rtrim(strtr(base64_encode($binary), '+/', '-_'), '=');
    }

    public function redirectToGoogle(Request $request)
    {
        $clientId = (string) config('services.google.client_id');
        if ($clientId === '') {
            abort(503, 'Google OAuth is not configured');
        }

        // WHY: PKCE verifier stays server-side; only the challenge goes to Google.
        $codeVerifier = $this->base64UrlEncode(random_bytes(32));
        $codeChallenge = $this->base64UrlEncode(hash('sha256', $codeVerifier, true));
        $state = $this->base64UrlEncode(random_bytes(16));

        $request->session()->put('google_oauth_code_verifier', $codeVerifier);
        $request->session()->put('google_oauth_state', $state);
        // Primary server-side continuity: avoids relying solely on browser session persistence.
        Cache::put('oauth:google:pkce:'.$state, $codeVerifier, now()->addMinutes(10));

        $query = http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => $this->googleRedirectUri($request),
            'response_type' => 'code',
            'scope' => 'openid profile email',
            'state' => $state,
            'code_challenge' => $codeChallenge,
            'code_challenge_method' => 'S256',
            'access_type' => 'online',
            'prompt' => 'select_account',
        ]);

        $cookieMinutes = 10;
        $appUrl = (string) config('app.url', '');
        $secureCookie = $request->isSecure() || str_starts_with(strtolower($appUrl), 'https://');
        $sameSite = 'lax';

        return redirect()->away('https://accounts.google.com/o/oauth2/v2/auth?'.$query)
            // Fallback when session cookie is dropped between OAuth start and callback.
            ->withCookie(cookie(self::GOOGLE_STATE_COOKIE, $state, $cookieMinutes, '/', null, $secureCookie, true, false, $sameSite))
            ->withCookie(cookie(self::GOOGLE_VERIFIER_COOKIE, $codeVerifier, $cookieMinutes, '/', null, $secureCookie, true, false, $sameSite));
    }

    public function handleGoogleCallback(Request $request)
    {
        $frontend = rtrim((string) config('services.frontend_url', 'http://localhost:3000'), '/');
        $forgetStateCookie = cookie()->forget(self::GOOGLE_STATE_COOKIE, '/');
        $forgetVerifierCookie = cookie()->forget(self::GOOGLE_VERIFIER_COOKIE, '/');

        if ($request->query('error')) {
            return redirect()->away($frontend.'/login?error=google_denied')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        $stateFromQuery = (string) $request->query('state', '');
        if ($stateFromQuery === '') {
            return redirect()->away($frontend.'/login?error=google_state')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        $cachedVerifier = (string) Cache::pull('oauth:google:pkce:'.$stateFromQuery, '');

        $codeVerifier = $cachedVerifier;
        if ($codeVerifier === '') {
            $codeVerifier = (string) $request->session()->pull('google_oauth_code_verifier', '');
        }
        if ($codeVerifier === '') {
            $codeVerifier = (string) $request->cookie(self::GOOGLE_VERIFIER_COOKIE, '');
        }

        $expectedState = (string) $request->session()->pull('google_oauth_state', '');
        if ($expectedState === '') {
            $expectedState = (string) $request->cookie(self::GOOGLE_STATE_COOKIE, '');
        }

        // Prefer strict state matching when available; otherwise allow PKCE verifier fallback.
        if ($expectedState !== '' && ! hash_equals($expectedState, $stateFromQuery)) {
            return redirect()->away($frontend.'/login?error=google_state')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }
        if ($expectedState === '' && $cachedVerifier === '' && $codeVerifier === '') {
            return redirect()->away($frontend.'/login?error=google_state')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        if ($codeVerifier === '') {
            return redirect()->away($frontend.'/login?error=google_pkce')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        $code = (string) $request->query('code', '');
        if ($code === '') {
            return redirect()->away($frontend.'/login?error=google_code')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        $tokenResponse = Http::asForm()->post('https://oauth2.googleapis.com/token', [
            'client_id' => config('services.google.client_id'),
            'client_secret' => config('services.google.client_secret'),
            'code' => $code,
            'code_verifier' => $codeVerifier,
            'grant_type' => 'authorization_code',
            'redirect_uri' => $this->googleRedirectUri($request),
        ]);

        if (! $tokenResponse->successful()) {
            report('Google token exchange failed: '.$tokenResponse->body());

            return redirect()->away($frontend.'/login?error=google_token')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        $accessToken = (string) data_get($tokenResponse->json(), 'access_token', '');
        if ($accessToken === '') {
            return redirect()->away($frontend.'/login?error=google_token')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        $userinfo = Http::withToken($accessToken)
            ->get('https://www.googleapis.com/oauth2/v3/userinfo')
            ->json();

        $googleId = (string) ($userinfo['sub'] ?? '');
        $email = strtolower(trim((string) ($userinfo['email'] ?? '')));
        $verified = (bool) ($userinfo['email_verified'] ?? false);

        if ($email === '' || $googleId === '') {
            return redirect()->away($frontend.'/login?error=google_no_email')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        if (! $verified) {
            // WHY: Unverified Google emails are trivial to claim and must not become accounts.
            return redirect()->away($frontend.'/login?error=google_unverified')
                ->withCookie($forgetStateCookie)
                ->withCookie($forgetVerifierCookie);
        }

        $name = (string) ($userinfo['name'] ?? $userinfo['given_name'] ?? 'Player');

        $byGoogle = User::where('google_id', $googleId)->first();
        if ($byGoogle) {
            $user = $byGoogle;
        } else {
            $byEmail = User::where('email', $email)->first();
            if ($byEmail) {
                // WHY: Silent linking lets anyone with a Google account matching an existing email ATO the account.
                if ($byEmail->google_id === null || $byEmail->google_id === '') {
                    return redirect()->away($frontend.'/login?error=google_link_required')
                        ->withCookie($forgetStateCookie)
                        ->withCookie($forgetVerifierCookie);
                }
                if ((string) $byEmail->google_id !== $googleId) {
                    return redirect()->away($frontend.'/login?error=google_identity_mismatch')
                        ->withCookie($forgetStateCookie)
                        ->withCookie($forgetVerifierCookie);
                }
                $user = $byEmail;
            } else {
                $user = User::forceCreate([
                    'name' => $name,
                    'email' => $email,
                    'password' => Hash::make(Str::random(48)),
                    'google_id' => $googleId,
                    'role' => 'client',
                    'language' => 'en',
                ]);
            }
        }

        $user->tokens()->delete();

        $exchange = Str::random(64);
        Cache::put(
            'oauth:google:'.hash('sha256', $exchange),
            $user->id,
            now()->addMinutes(5)
        );

        return redirect()->away($frontend.'/auth/google/complete?exchange='.urlencode($exchange))
            ->withCookie($forgetStateCookie)
            ->withCookie($forgetVerifierCookie);
    }
}
