<?php

use Illuminate\Console\Scheduling\Schedule;
use Fruitcake\Cors\CorsService;
use Illuminate\Foundation\Application;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
     web: __DIR__.'/../routes/web.php',
    api: __DIR__.'/../routes/api.php',
    commands: __DIR__.'/../routes/console.php',
    health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Railway / reverse proxies terminate TLS and forward HTTP with X-Forwarded-Proto.
        // TrustProxies must run before ForceProductionSecurity so $request->secure() is correct.
        $middleware->trustProxies(
            at: '*',
            headers: Request::HEADER_X_FORWARDED_FOR
                | Request::HEADER_X_FORWARDED_HOST
                | Request::HEADER_X_FORWARDED_PORT
                | Request::HEADER_X_FORWARDED_PROTO
                | Request::HEADER_X_FORWARDED_AWS_ELB
        );

        $middleware->statefulApi();

        $middleware->append(\App\Http\Middleware\ForceProductionSecurity::class);

        $middleware->prependToGroup('api', [
            \App\Http\Middleware\DisableBearerOnSPA::class,
        ]);

        $middleware->alias([
            'is_admin' => \App\Http\Middleware\IsAdmin::class,
            'internal.knowledge' => \App\Http\Middleware\VerifyInternalApiKey::class,
            'session.security' => \App\Http\Middleware\VerifySessionVersion::class,
            'csp.document' => \App\Http\Middleware\CspNonceMiddleware::class,
        ]);

        $middleware->appendToGroup('api', [
            \App\Http\Middleware\SecurityHeaders::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Laravel's HandleCors only decorates normal pipeline responses. Errors that become
        // exception responses (401, 419, 422, etc.) would otherwise lack ACAO and the browser
        // reports a misleading "CORS" / "Failed to fetch" on credentialed requests.
        $exceptions->respond(function (SymfonyResponse $response, \Throwable $e, Request $request) {
            if (! $request->is('api/*')) {
                return $response;
            }

            $service = new CorsService(config('cors'));

            return $service->addActualRequestHeaders($response, $request);
        });

        $exceptions->render(function (\Throwable $e, Request $request) {
            if (! $request->is('api/*') || config('app.debug')) {
                return null;
            }

            if ($e instanceof ValidationException
                || $e instanceof AuthenticationException) {
                return null;
            }

            if ($e instanceof AuthorizationException) {
                return response()->json([
                    'success' => false,
                    'message' => 'Forbidden.',
                ], 403);
            }

            if ($e instanceof HttpExceptionInterface) {
                $status = $e->getStatusCode();

                return response()->json([
                    'success' => false,
                    'message' => 'Request could not be completed.',
                ], $status >= 400 && $status < 600 ? $status : 500);
            }

            report($e);

            return response()->json([
                'success' => false,
                'message' => 'Server error.',
            ], 500);
        });
    })
    ->withSchedule(function (Schedule $schedule): void {
        // WHY: Ship/deliver transitions need schedule:run (cron). Hourly catches servers without 08:00 cron alignment.
        $schedule->command('orders:apply-scheduled-statuses')->hourly();
    })
    ->create();
