<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Services\SecurityAudit;
use Illuminate\Http\Request;
use App\Models\User;
use App\Services\BrevoTransactionalMail;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Carbon;

class ApiAuthController extends Controller
{
    private const RESET_CODE_EXPIRY_MINUTES = 15;
    private const RESEND_COOLDOWN_SECONDS = 60;
    private const MAX_VERIFY_ATTEMPTS = 5;
    private const VERIFY_LOCK_MINUTES = 15;

    public function register(RegisterRequest $request)
    {
        $data = $request->validated();

        $user = User::forceCreate([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'role' => 'client',
            'language' => $data['language'] ?? 'en',
        ]);

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $this->stampWebSession($request, $user);

        return response()->json([
            'message' => 'Account created',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'language' => $user->language,
            ],
        ], 201);
    }

    public function login(LoginRequest $request)
    {
        $data = $request->validated();

        $user = User::where('email', $data['email'])->first();

        if (! $user || empty($user->password) || ! Hash::check($data['password'], $user->password)) {
            SecurityAudit::loginFailed($data['email'], $request);

            return response()->json(['message' => 'Email or password incorrect'], 401);
        }

        $user->tokens()->delete();

        Auth::guard('web')->login($user, $request->boolean('remember'));
        $request->session()->regenerate();
        $this->stampWebSession($request, $user);

        SecurityAudit::loginSuccess($user->id, $request);

        return response()->json([
            'message' => 'Logged in',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'language' => $user->language,
            ],
        ], 200);
    }

    public function logout(Request $request)
    {
        $user = $request->user();
        if ($user) {
            $user->tokens()->delete();
        }

        Auth::guard('web')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Logged out']);
    }

    /** GET /api/user — current user (e.g. after Google OAuth token handoff) */
    public function me(Request $request)
    {
        $user = $request->user();

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'language' => $user->language,
            ],
        ]);
    }

    // PUT /api/user/settings
    public function updateSettings(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'name'                  => 'sometimes|string|min:2|max:255',
            'email'                 => 'sometimes|email|unique:users,email,' . $user->id,
            'current_password'      => 'required_with:password|string',
            'password'              => 'sometimes|string|min:8|confirmed',
            'language'              => 'sometimes|string|in:en,fr,ar',
        ]);

        if (isset($data['current_password'])) {
            if (!Hash::check($data['current_password'], $user->password)) {
                return response()->json(['success' => false, 'message' => 'Mot de passe actuel incorrect'], 422);
            }
        }

        if (isset($data['name'])) {
            $user->name = $data['name'];
        }
        if (isset($data['email'])) {
            $user->email = $data['email'];
        }
        if (isset($data['password'])) {
            $user->increment('session_version');
            $user->password = Hash::make($data['password']);
        }
        if (isset($data['language'])) {
            $user->language = $data['language'];
        }

        $user->save();

        if (isset($data['password'])) {
            $currentSid = $request->session()->getId();
            DB::table('sessions')->where('user_id', $user->id)->where('id', '!=', $currentSid)->delete();
            $user->refresh();
            $this->stampWebSession($request, $user);
            $user->tokens()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Paramètres mis à jour',
            'user'    => [
                'id'    => $user->id,
                'name'  => $user->name,
                'email' => $user->email,
                'role'  => $user->role,
                'language' => $user->language,
            ],
        ]);
    }

    public function sendResetCode(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email',
        ]);

        $email = strtolower(trim($data['email']));
        $lang = $this->resolveLang($request);
        $user = User::where('email', $email)->first();

        $ip = (string) $request->ip();
        $cooldownKey = $this->resendCooldownKey($email, $ip);
        $remaining = (int) Cache::get($cooldownKey, 0);
        if ($remaining > 0) {
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'cooldown', ['seconds' => $remaining]),
            ], 429);
        }

        // Avoid account enumeration: return success response regardless.
        if (! $user) {
            Cache::put($cooldownKey, self::RESEND_COOLDOWN_SECONDS, self::RESEND_COOLDOWN_SECONDS);
            return response()->json([
                'success' => true,
                'message' => $this->msg($lang, 'send_if_exists'),
            ]);
        }

        $code = (string) random_int(100000, 999999);
        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $email],
            [
                'token' => Hash::make($code),
                'created_at' => now(),
            ]
        );

        $body = $this->msg($lang, 'mail_body', [
            'code' => $code,
            'minutes' => self::RESET_CODE_EXPIRY_MINUTES,
        ]);
        $subject = $this->msg($lang, 'reset_subject');

        try {
            if (filled(config('services.brevo.api_key'))) {
                BrevoTransactionalMail::sendText($email, $subject, $body);
            } else {
                Mail::raw($body, function ($message) use ($email, $subject) {
                    $message->to($email)->subject($subject);
                });
            }
        } catch (\Throwable $e) {
            report($e);
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'send_failed'),
            ], 500);
        }

        Cache::put($cooldownKey, self::RESEND_COOLDOWN_SECONDS, self::RESEND_COOLDOWN_SECONDS);

        return response()->json([
            'success' => true,
            'message' => $this->msg($lang, 'send_success'),
        ]);
    }

    public function verifyResetCode(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email',
            'code' => 'required|digits:6',
        ]);

        $email = strtolower(trim($data['email']));
        $lang = $this->resolveLang($request);
        if ($this->isVerifyBlocked($email, (string) $request->ip())) {
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'too_many_attempts'),
            ], 429);
        }
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (! $record) {
            $this->registerVerifyFailure($email, (string) $request->ip());
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'invalid_or_expired'),
            ], 422);
        }

        $createdAt = Carbon::parse($record->created_at);
        if ($createdAt->addMinutes(self::RESET_CODE_EXPIRY_MINUTES)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            $this->registerVerifyFailure($email, (string) $request->ip());
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'expired'),
            ], 422);
        }

        if (! Hash::check($data['code'], $record->token)) {
            $this->registerVerifyFailure($email, (string) $request->ip());
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'invalid_or_expired'),
            ], 422);
        }

        $this->clearVerifyFailures($email, (string) $request->ip());

        return response()->json([
            'success' => true,
            'message' => $this->msg($lang, 'code_valid'),
        ]);
    }

    public function resetPasswordWithCode(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email',
            'code' => 'required|digits:6',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $email = strtolower(trim($data['email']));
        $lang = $this->resolveLang($request);
        if ($this->isVerifyBlocked($email, (string) $request->ip())) {
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'too_many_attempts'),
            ], 429);
        }
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (! $record) {
            $this->registerVerifyFailure($email, (string) $request->ip());
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'invalid_or_expired'),
            ], 422);
        }

        $createdAt = Carbon::parse($record->created_at);
        if ($createdAt->addMinutes(self::RESET_CODE_EXPIRY_MINUTES)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            $this->registerVerifyFailure($email, (string) $request->ip());
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'expired'),
            ], 422);
        }

        if (! Hash::check($data['code'], $record->token)) {
            $this->registerVerifyFailure($email, (string) $request->ip());
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'invalid_or_expired'),
            ], 422);
        }

        $user = User::where('email', $email)->first();
        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => $this->msg($lang, 'user_not_found'),
            ], 404);
        }

        $user->increment('session_version');
        $user->password = Hash::make($data['password']);
        $user->save();
        $user->tokens()->delete();

        DB::table('password_reset_tokens')->where('email', $email)->delete();
        $this->clearVerifyFailures($email, (string) $request->ip());

        DB::table('sessions')->where('user_id', $user->id)->delete();

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $user->refresh();
        $this->stampWebSession($request, $user);

        return response()->json([
            'success' => true,
            'message' => $this->msg($lang, 'reset_success'),
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'language' => $user->language,
            ],
        ]);
    }

    private function resendCooldownKey(string $email, string $ip): string
    {
        return 'forgot:cooldown:' . sha1($email . '|' . $ip);
    }

    private function attemptsEmailKey(string $email): string
    {
        return 'forgot:verify_attempts:email:' . sha1($email);
    }

    private function attemptsIpKey(string $ip): string
    {
        return 'forgot:verify_attempts:ip:' . sha1($ip);
    }

    private function isVerifyBlocked(string $email, string $ip): bool
    {
        $emailAttempts = (int) Cache::get($this->attemptsEmailKey($email), 0);
        $ipAttempts = (int) Cache::get($this->attemptsIpKey($ip), 0);
        return $emailAttempts >= self::MAX_VERIFY_ATTEMPTS || $ipAttempts >= self::MAX_VERIFY_ATTEMPTS;
    }

    private function registerVerifyFailure(string $email, string $ip): void
    {
        $emailKey = $this->attemptsEmailKey($email);
        $ipKey = $this->attemptsIpKey($ip);
        Cache::put($emailKey, ((int) Cache::get($emailKey, 0)) + 1, now()->addMinutes(self::VERIFY_LOCK_MINUTES));
        Cache::put($ipKey, ((int) Cache::get($ipKey, 0)) + 1, now()->addMinutes(self::VERIFY_LOCK_MINUTES));
    }

    private function clearVerifyFailures(string $email, string $ip): void
    {
        Cache::forget($this->attemptsEmailKey($email));
        Cache::forget($this->attemptsIpKey($ip));
    }

    private function resolveLang(Request $request): string
    {
        $lang = strtolower((string) ($request->input('language') ?: $request->header('X-Language') ?: $request->header('Accept-Language')));
        if (str_contains($lang, 'ar')) {
            return 'ar';
        }
        if (str_contains($lang, 'fr')) {
            return 'fr';
        }
        return 'en';
    }

    private function msg(string $lang, string $key, array $vars = []): string
    {
        $messages = [
            'reset_subject' => [
                'en' => 'Password reset code',
                'fr' => 'Code de reinitialisation',
                'ar' => 'رمز إعادة تعيين كلمة المرور',
            ],
            'send_if_exists' => [
                'en' => 'If that email exists, a reset code was sent.',
                'fr' => 'Si cet e-mail existe, un code de reinitialisation a ete envoye.',
                'ar' => 'إذا كان البريد الإلكتروني موجودا، فقد تم إرسال رمز إعادة التعيين.',
            ],
            'cooldown' => [
                'en' => 'Please wait {seconds}s before requesting a new code.',
                'fr' => 'Veuillez attendre {seconds}s avant de demander un nouveau code.',
                'ar' => 'يرجى الانتظار {seconds} ثانية قبل طلب رمز جديد.',
            ],
            'mail_body' => [
                'en' => 'Your password reset code is: {code}' . "\n\n" . 'This code expires in {minutes} minutes.',
                'fr' => 'Votre code de reinitialisation est : {code}' . "\n\n" . 'Ce code expire dans {minutes} minutes.',
                'ar' => 'رمز إعادة تعيين كلمة المرور الخاص بك هو: {code}' . "\n\n" . 'تنتهي صلاحية هذا الرمز خلال {minutes} دقيقة.',
            ],
            'send_failed' => [
                'en' => 'Unable to send reset code right now. Please try again.',
                'fr' => 'Impossible denvoyer le code maintenant. Veuillez reessayer.',
                'ar' => 'تعذر إرسال الرمز حاليا. يرجى المحاولة مرة أخرى.',
            ],
            'send_success' => [
                'en' => 'Reset code sent to your email.',
                'fr' => 'Code de reinitialisation envoye a votre e-mail.',
                'ar' => 'تم إرسال رمز إعادة التعيين إلى بريدك الإلكتروني.',
            ],
            'invalid_or_expired' => [
                'en' => 'Invalid or expired reset code.',
                'fr' => 'Code invalide ou expire.',
                'ar' => 'رمز غير صالح أو منتهي الصلاحية.',
            ],
            'expired' => [
                'en' => 'Reset code has expired.',
                'fr' => 'Le code a expire.',
                'ar' => 'انتهت صلاحية الرمز.',
            ],
            'code_valid' => [
                'en' => 'Reset code is valid.',
                'fr' => 'Le code est valide.',
                'ar' => 'الرمز صالح.',
            ],
            'too_many_attempts' => [
                'en' => 'Too many attempts. Please try again later.',
                'fr' => 'Trop de tentatives. Veuillez reessayer plus tard.',
                'ar' => 'محاولات كثيرة جدا. يرجى المحاولة لاحقا.',
            ],
            'user_not_found' => [
                'en' => 'User not found.',
                'fr' => 'Utilisateur introuvable.',
                'ar' => 'المستخدم غير موجود.',
            ],
            'reset_success' => [
                'en' => 'Password reset successfully.',
                'fr' => 'Mot de passe reinitialise avec succes.',
                'ar' => 'تمت إعادة تعيين كلمة المرور بنجاح.',
            ],
        ];

        $text = $messages[$key][$lang] ?? $messages[$key]['en'] ?? '';
        foreach ($vars as $k => $v) {
            $text = str_replace('{' . $k . '}', (string) $v, $text);
        }
        return $text;
    }

    private function stampWebSession(Request $request, User $user): void
    {
        $user->refresh();
        // WHY: Bound value must track users.session_version for VerifySessionVersion middleware.
        $request->session()->put('session_version', (int) $user->session_version);
    }
}
