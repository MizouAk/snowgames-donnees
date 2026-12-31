<?php

namespace App\Console\Commands;

use App\Services\OrderScheduleStatusService;
use Illuminate\Console\Command;

class ApplyScheduledOrderStatuses extends Command
{
    protected $signature = 'orders:apply-scheduled-statuses {--date= : Y-m-d (default: today, app timezone)}';

    protected $description = 'Move orders to shipped/delivered when scheduled dates are reached (also runs when order APIs are hit).';

    public function handle(OrderScheduleStatusService $service): int
    {
        $explicit = $this->option('date');
        $explicit = ($explicit !== null && $explicit !== '') ? (string) $explicit : null;

        $result = $service->applyDueStatuses($explicit);

        $this->info("Date {$result['dateYmd']}: shipped={$result['shipped']}, delivered={$result['delivered']}");

        return self::SUCCESS;
    }
}
