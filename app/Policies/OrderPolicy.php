<?php

namespace App\Policies;

use App\Models\Order;
use App\Models\User;

class OrderPolicy
{
    public function viewAnyAdmin(User $user): bool
    {
        return $user->isAdmin();
    }

    public function view(User $user, Order $order): bool
    {
        return (int) $user->id === (int) $order->user_id || $user->isAdmin();
    }

    public function cancel(User $user, Order $order): bool
    {
        return (int) $user->id === (int) $order->user_id;
    }

    public function adminUpdate(User $user, Order $order): bool
    {
        return $user->isAdmin();
    }
}
