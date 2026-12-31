<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminUserController extends Controller
{
    // GET /api/admin/users
    public function index(Request $request)
    {
        $perPage = (int) $request->query('per_page', 500);
        $perPage = max(1, min($perPage, 1000));

        $orderAgg = Order::query()
            ->select('user_id')
            ->selectRaw('COUNT(*) as order_count')
            ->selectRaw("SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_count")
            ->selectRaw("SUM(CASE WHEN status <> 'cancelled' THEN total_minor ELSE 0 END) as spent_minor")
            ->groupBy('user_id');

        $users = User::query()
            ->leftJoinSub($orderAgg, 'oa', function ($join) {
                $join->on('oa.user_id', '=', 'users.id');
            })
            ->select([
                'users.id',
                'users.name',
                'users.email',
                'users.role',
            ])
            ->selectRaw('COALESCE(oa.order_count, 0) as order_count')
            ->selectRaw('COALESCE(oa.cancelled_count, 0) as cancelled_count')
            ->selectRaw('COALESCE(oa.spent_minor, 0) as spent_minor')
            ->orderBy('users.id', 'desc')
            ->paginate($perPage);

        $users->getCollection()->transform(function ($row) {
            return [
                'id' => (int) $row->id,
                'name' => (string) ($row->name ?? '—'),
                'email' => (string) ($row->email ?? ''),
                'role' => (string) ($row->role ?? 'client'),
                'orderCount' => (int) ($row->order_count ?? 0),
                'cancelledCount' => (int) ($row->cancelled_count ?? 0),
                'totalSpent' => round(((int) ($row->spent_minor ?? 0)) / 100, 2),
            ];
        });

        return response()->json([
            'success' => true,
            'data' => $users,
        ]);
    }
}
