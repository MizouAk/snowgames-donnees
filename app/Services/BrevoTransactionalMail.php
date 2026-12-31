<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class BrevoTransactionalMail
{
    private const ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

    /**
     * Send a plain-text transactional email via Brevo API v3.
     *
     * @throws RuntimeException on configuration or HTTP/API errors
     */
    public static function sendText(string $to, string $subject, string $textContent): void
    {
        $apiKey = (string) config('services.brevo.api_key', '');
        if ($apiKey === '') {
            throw new RuntimeException('Brevo API key is not configured.');
        }

        $fromAddress = (string) config('mail.from.address', '');
        $fromName = (string) config('mail.from.name', config('app.name', 'App'));

        if ($fromAddress === '' || ! filter_var($fromAddress, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('MAIL_FROM_ADDRESS must be a valid verified sender in Brevo.');
        }

        $response = Http::timeout(45)
            ->withHeaders([
                'accept' => 'application/json',
                'api-key' => $apiKey,
            ])
            ->post(self::ENDPOINT, [
                'sender' => [
                    'name' => $fromName,
                    'email' => $fromAddress,
                ],
                'to' => [['email' => $to]],
                'subject' => $subject,
                'textContent' => $textContent,
            ]);

        if (! $response->successful()) {
            Log::warning('Brevo transactional email failed', [
                'status' => $response->status(),
                'body' => $response->body(),
            ]);
            throw new RuntimeException('Brevo API returned HTTP '.$response->status());
        }
    }
}
