/**
 * Paginate through admin orders (existing API) for dashboard insights.
 * Uses GET /api/admin/orders with cookie session + CSRF (via fetchAPI).
 */
import { fetchAPI } from '../config/api';

export async function fetchAllAdminOrdersForInsights(adminOrdersUrl, maxPages = 40) {
  const all = [];
  let page = 1;
  let lastPage = 1;

  do {
    const url = `${adminOrdersUrl.replace(/\/$/, '')}?per_page=100&page=${page}`;
    try {
      const json = await fetchAPI(url);
      const payload = json.data;
      const rows = Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
          ? payload
          : [];
      all.push(...rows);
      lastPage = Number(payload?.last_page) || 1;
    } catch {
      break;
    }
    page += 1;
  } while (page <= lastPage && page <= maxPages);

  return all;
}

/**
 * @param {Array<{ user?: { id: number, name?: string, email?: string, role?: string }, total?: string|number, status?: string }>} orders
 */
export function aggregateUsersFromOrders(orders) {
  const map = new Map();
  for (const o of orders || []) {
    const u = o.user;
    if (!u?.id) continue;
    const id = u.id;
    if (!map.has(id)) {
      map.set(id, {
        id,
        name: u.name || '—',
        email: u.email || '',
        role: u.role || 'client',
        orderCount: 0,
        cancelledCount: 0,
        totalSpent: 0,
      });
    }
    const row = map.get(id);
    row.orderCount += 1;
    if (String(o.status || '').toLowerCase() === 'cancelled') {
      row.cancelledCount += 1;
    } else {
      row.totalSpent += parseFloat(o.total) || 0;
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
    return b.totalSpent - a.totalSpent;
  });
}

export function countPendingOrders(orders) {
  return (orders || []).filter((o) => String(o.status || '').toLowerCase() === 'pending').length;
}
