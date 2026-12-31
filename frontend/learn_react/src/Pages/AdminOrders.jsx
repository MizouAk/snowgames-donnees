import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import 'bootstrap/dist/css/bootstrap.min.css';
import { api, fetchAPI, resolveProductImage } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { imgFallback, PLACEHOLDER_IMG } from '../utils/placeholder';
import AdminSidebar from '../Components/admin/AdminSidebar';
import AdminButton from '../Components/admin/AdminButton';
import ToastStack from '../Components/admin/ToastStack';
import './AdminOrders.css';
import './Admin.css';

function AdminOrders() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const [sessionChecked, setSessionChecked] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [statusUpdating, setStatusUpdating] = useState({});
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderPage, setOrderPage] = useState(1);
  const [orderPageSize, setOrderPageSize] = useState(10);
  const [orderItemsExpanded, setOrderItemsExpanded] = useState(() => new Set());
  const [scheduleByOrder, setScheduleByOrder] = useState({});

  useEffect(() => {
    if (orders.length === 0) return;
    setScheduleByOrder((prev) => {
      const next = { ...prev };
      orders.forEach((o) => {
        next[o.id] = {
          ship: o.scheduled_ship_date ? String(o.scheduled_ship_date).slice(0, 10) : '',
          delivery: o.scheduled_delivery_date ? String(o.scheduled_delivery_date).slice(0, 10) : '',
        };
      });
      return next;
    });
  }, [orders]);

  const setScheduleField = (orderId, key, value) => {
    setScheduleByOrder((prev) => ({
      ...prev,
      [orderId]: {
        ship: key === 'ship' ? value : (prev[orderId]?.ship ?? ''),
        delivery: key === 'delivery' ? value : (prev[orderId]?.delivery ?? ''),
      },
    }));
  };

  const toggleOrderItemsPanel = (orderId) => {
    setOrderItemsExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const pushToast = useCallback(
    (message, type = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => dismissToast(id), 6500);
    },
    [dismissToast]
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'admin') {
      navigate('/403');
    }
    setSessionChecked(true);
  }, [navigate, user, authLoading]);

  useEffect(() => {
    if (user && user.role === 'admin') {
      fetchAllOrders();
    }
  }, [user]);

  const fetchAllOrders = async () => {
    try {
      setLoading(true);
      const data = await fetchAPI(`${api.adminOrders}?per_page=200`, {
        method: 'GET',
      });
      const payload = data?.data;
      const list = Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
          ? payload
          : [];
      setOrders(list);
      setError(null);
    } catch (err) {
      setError('Error loading orders: ' + err.message);
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const saveOrderSchedule = async (orderId) => {
    setStatusUpdating((prev) => ({ ...prev, [orderId]: true }));
    try {
      const s = scheduleByOrder[orderId] || { ship: '', delivery: '' };
      const res = await fetchAPI(api.adminOrderSchedule(orderId), {
        method: 'POST',
        body: JSON.stringify({
          scheduled_ship_date: s.ship || null,
          scheduled_delivery_date: s.delivery || null,
        }),
      });
      const updated = res?.data;
      if (updated && Number(updated.id) === Number(orderId)) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
      }
      setError(null);
      pushToast(t('admin.scheduleSavedToast'), 'success');
    } catch (err) {
      console.error('Error saving schedule:', err);
      setError(`Error saving schedule: ${err.message}. Please check your connection and try again.`);
      pushToast(t('admin.orderStatusErrorToast'), 'danger');
    } finally {
      setStatusUpdating((prev) => ({ ...prev, [orderId]: false }));
    }
  };

  const handleAdminCancel = async (orderId) => {
    if (!window.confirm(t('admin.confirmCancelOrder'))) return;
    setStatusUpdating((prev) => ({ ...prev, [orderId]: true }));
    try {
      const res = await fetchAPI(api.adminCancelOrder(orderId), {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const updated = res?.data;
      if (updated && Number(updated.id) === Number(orderId)) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
      }
      setError(null);
      pushToast(t('admin.orderCancelledToast'), 'success');
    } catch (err) {
      console.error('Error cancelling order:', err);
      setError(`Error cancelling order: ${err.message}. Please check your connection and try again.`);
      pushToast(t('admin.orderStatusErrorToast'), 'danger');
    } finally {
      setStatusUpdating((prev) => ({ ...prev, [orderId]: false }));
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status?.toLowerCase()) {
      case 'pending':
        return 'badge-pending';
      case 'confirmed':
        return 'badge-confirmed';
      case 'paid':
        return 'badge-paid';
      case 'shipped':
        return 'badge-shipped';
      case 'delivered':
        return 'badge-delivered';
      case 'cancelled':
        return 'badge-cancelled';
      default:
        return 'badge-pending';
    }
  };

  const getStatusLabel = (status) => {
    const map = {
      pending: t('admin.pending'),
      confirmed: t('admin.confirmed'),
      paid: t('admin.paid'),
      shipped: t('admin.shipped'),
      delivered: t('admin.delivered'),
      cancelled: t('admin.cancelled'),
    };
    return map[status?.toLowerCase()] || status;
  };

  const pendingCount = orders.filter((o) => o.status === 'pending').length;

  const filteredOrders = useMemo(() => {
    let list = orders;
    const q = orderSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (o) =>
          String(o.id).includes(q) ||
          (o.user?.name || '').toLowerCase().includes(q) ||
          (o.user?.email || '').toLowerCase().includes(q) ||
          (o.address || '').toLowerCase().includes(q)
      );
    }
    if (orderStatusFilter !== 'all') {
      list = list.filter((o) => (o.status || '').toLowerCase() === orderStatusFilter);
    }
    return list;
  }, [orders, orderSearch, orderStatusFilter]);

  const orderTotalPages = Math.max(1, Math.ceil(filteredOrders.length / orderPageSize) || 1);

  const pagedOrders = useMemo(() => {
    const start = (orderPage - 1) * orderPageSize;
    return filteredOrders.slice(start, start + orderPageSize);
  }, [filteredOrders, orderPage, orderPageSize]);

  useEffect(() => {
    setOrderPage(1);
  }, [orderSearch, orderStatusFilter, orderPageSize]);

  useEffect(() => {
    setOrderPage((p) => Math.min(p, orderTotalPages));
  }, [orderTotalPages]);

  if (!sessionChecked) {
    return (
      <div className="admin-shell">
        <AdminSidebar
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
          active="orders"
          user={null}
          t={t}
          navigate={navigate}
          badges={{ orders: 0, lowStock: 0 }}
        />
        <Box component="main" className="admin-shell__main d-flex align-items-center justify-content-center" sx={{ minHeight: '60vh' }}>
          <CircularProgress size={48} sx={{ color: '#3b82f6' }} />
        </Box>
      </div>
    );
  }

  if (!user || user.role !== 'admin') return null;

  if (loading) {
    return (
      <div className="admin-shell">
        <AdminSidebar
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
          active="orders"
          user={user}
          t={t}
          navigate={navigate}
          badges={{ orders: 0, lowStock: 0 }}
        />
        <Box component="main" className="admin-shell__main d-flex align-items-center justify-content-center" sx={{ minHeight: '60vh' }}>
          <CircularProgress size={48} sx={{ color: '#3b82f6' }} />
        </Box>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <AdminSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
        active="orders"
        user={user}
        t={t}
        navigate={navigate}
        badges={{ orders: pendingCount, lowStock: 0 }}
      />

      <main className="admin-shell__main">
        <header className="admin-page-head">
          <div>
            <h1 className="admin-page-head__title">{t('admin.orderManagement')}</h1>
            <p className="admin-page-head__sub">{t('admin.totalOrdersCount', { count: orders.length })}</p>
          </div>
          <AdminButton variant="outline" iconClass="fas fa-sync-alt" onClick={fetchAllOrders}>
            {t('admin.refresh')}
          </AdminButton>
        </header>

        <div className="admin-stat-grid mb-4">
          <div className="admin-stat-card admin-stat-card--blue">
            <div className="admin-stat-card__top">
              <div className="admin-stat-card__icon">
                <i className="fas fa-receipt" />
              </div>
            </div>
            <p className="admin-stat-card__value">{orders.length}</p>
            <p className="admin-stat-card__label">{t('admin.totalOrders')}</p>
          </div>
          <div className="admin-stat-card admin-stat-card--orange">
            <div className="admin-stat-card__top">
              <div className="admin-stat-card__icon">
                <i className="fas fa-clock" />
              </div>
            </div>
            <p className="admin-stat-card__value">{orders.filter((o) => o.status === 'pending').length}</p>
            <p className="admin-stat-card__label">{t('admin.pending')}</p>
          </div>
          <div className="admin-stat-card admin-stat-card--cyan">
            <div className="admin-stat-card__top">
              <div className="admin-stat-card__icon">
                <i className="fas fa-money-check-alt" />
              </div>
            </div>
            <p className="admin-stat-card__value">{orders.filter((o) => o.status === 'paid').length}</p>
            <p className="admin-stat-card__label">{t('admin.paid')}</p>
          </div>
          <div className="admin-stat-card admin-stat-card--purple">
            <div className="admin-stat-card__top">
              <div className="admin-stat-card__icon">
                <i className="fas fa-truck" />
              </div>
            </div>
            <p className="admin-stat-card__value">{orders.filter((o) => o.status === 'shipped').length}</p>
            <p className="admin-stat-card__label">{t('admin.shipped')}</p>
          </div>
          <div className="admin-stat-card admin-stat-card--green">
            <div className="admin-stat-card__top">
              <div className="admin-stat-card__icon">
                <i className="fas fa-check-circle" />
              </div>
            </div>
            <p className="admin-stat-card__value">{orders.filter((o) => o.status === 'delivered').length}</p>
            <p className="admin-stat-card__label">{t('admin.delivered')}</p>
          </div>
          <div className="admin-stat-card admin-stat-card--red">
            <div className="admin-stat-card__top">
              <div className="admin-stat-card__icon">
                <i className="fas fa-ban" />
              </div>
            </div>
            <p className="admin-stat-card__value">{orders.filter((o) => o.status === 'cancelled').length}</p>
            <p className="admin-stat-card__label">{t('admin.cancelled')}</p>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger rounded-3 shadow-sm mb-3" role="alert">
            <i className="fas fa-exclamation-triangle me-2" aria-hidden />
            {error}
          </div>
        )}

        {orders.length === 0 ? (
          <div className="products-table-card">
            <div className="admin-empty py-5">
              <i className="fas fa-inbox admin-empty__icon" />
              <p className="mb-0">{t('admin.noOrdersFound')}</p>
            </div>
          </div>
        ) : (
          <div className="products-table-card mb-4">
            <div className="table-card-header flex-wrap gap-3">
              <h2 className="mb-0">{t('admin.ordersList')}</h2>
              <Box className="admin-toolbar__filters" sx={{ marginLeft: 'auto' }}>
                <div className="admin-field admin-field--grow">
                  <i className="fas fa-search" aria-hidden />
                  <input
                    type="search"
                    placeholder={t('admin.searchOrders')}
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    aria-label={t('admin.filterByStatus')}
                  >
                    <option value="all">{t('admin.allStatuses')}</option>
                    <option value="pending">{t('admin.pending')}</option>
                    <option value="confirmed">{t('admin.confirmed')}</option>
                    <option value="paid">{t('admin.paid')}</option>
                    <option value="shipped">{t('admin.shipped')}</option>
                    <option value="delivered">{t('admin.delivered')}</option>
                    <option value="cancelled">{t('admin.cancelled')}</option>
                  </select>
                </div>
                <div className="admin-field">
                  <select
                    value={String(orderPageSize)}
                    onChange={(e) => setOrderPageSize(Number(e.target.value))}
                    aria-label={t('admin.rowsPerPage')}
                  >
                    <option value="10">10</option>
                    <option value="25">25</option>
                    <option value="50">50</option>
                  </select>
                </div>
              </Box>
            </div>
            {filteredOrders.length === 0 ? (
              <div className="admin-empty py-5">
                <i className="fas fa-filter admin-empty__icon" />
                <p className="mb-0">{t('admin.noOrdersFound')}</p>
              </div>
            ) : (
              <>
                <div className="table-scroll admin-orders-table-wrap">
                  <table className="admin-orders-data-table">
                    <thead>
                      <tr>
                        <th>{t('admin.colId')}</th>
                        <th>{t('admin.colClient')}</th>
                        <th>{t('admin.colTotal')}</th>
                        <th>{t('admin.colStatus')}</th>
                        <th>{t('admin.colDate')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedOrders.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <span className="admin-orders-id">#{order.id}</span>
                          </td>
                          <td>
                            <div className="client-info">
                              <p className="client-name">{order.user?.name || 'N/A'}</p>
                              <p className="client-email">{order.user?.email || 'N/A'}</p>
                            </div>
                          </td>
                          <td>
                            <span className="total-amount">{order.total} DH</span>
                          </td>
                          <td>
                            <span className={`status-badge ${getStatusBadgeClass(order.status)}`}>{getStatusLabel(order.status)}</span>
                          </td>
                          <td className="admin-orders-date">{new Date(order.created_at).toLocaleDateString('en-GB')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="admin-orders-cards">
                  {pagedOrders.map((order) => (
                    <div key={order.id} className="admin-order-mobile-card">
                      <div className="admin-order-mobile-card__top">
                        <span className="admin-orders-id">#{order.id}</span>
                        <span className={`status-badge ${getStatusBadgeClass(order.status)}`}>{getStatusLabel(order.status)}</span>
                      </div>
                      <p className="client-name mb-1">{order.user?.name || 'N/A'}</p>
                      <p className="client-email mb-2">{order.user?.email || 'N/A'}</p>
                      <div className="admin-order-mobile-card__row">
                        <span className="admin-orders-date">{new Date(order.created_at).toLocaleDateString('en-GB')}</span>
                        <span className="total-amount">{order.total} DH</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="admin-pagination">
                  <span>
                    {t('admin.showingRange', {
                      from: filteredOrders.length === 0 ? 0 : (orderPage - 1) * orderPageSize + 1,
                      to: Math.min(orderPage * orderPageSize, filteredOrders.length),
                      total: filteredOrders.length,
                    })}
                  </span>
                  <div className="admin-pagination__controls">
                    <button
                      type="button"
                      className="admin-page-btn"
                      disabled={orderPage <= 1}
                      onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                    >
                      {t('common.prev')}
                    </button>
                    <Box component="span" sx={{ fontWeight: 700, color: 'var(--admin-text, #0f172a)' }}>
                      {orderPage} / {orderTotalPages}
                    </Box>
                    <button
                      type="button"
                      className="admin-page-btn"
                      disabled={orderPage >= orderTotalPages}
                      onClick={() => setOrderPage((p) => Math.min(orderTotalPages, p + 1))}
                    >
                      {t('common.next')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {orders.length > 0 && filteredOrders.length > 0 && (
          <div className="admin-orders-details">
            <h2>{t('admin.orderDetails')}</h2>
            <p className="admin-orders-auto-hint">{t('admin.ordersAutoStatusHint')}</p>
            {filteredOrders.map((order) => (
              <div key={order.id} className="order-detail-card">
                <div className="detail-header">
                  <h3>
                    {t('admin.orderNumber', { id: order.id })} — {getStatusLabel(order.status)}
                  </h3>
                  <span className="detail-date">
                    {new Date(order.created_at).toLocaleDateString('en-GB', {
                      weekday: 'long',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                </div>

                <div className="order-detail-customer-row">
                  <div className="detail-customer">
                    <div className="customer-info">
                      <h4>{order.user?.name}</h4>
                      <p>{order.user?.email}</p>
                      <p>
                        {t('admin.address')}: {order.address}
                      </p>
                      <p>
                        {t('admin.phone')}: {order.phone}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`order-detail-items-trigger${orderItemsExpanded.has(order.id) ? ' is-open' : ''}`}
                    id={`order-items-trigger-${order.id}`}
                    aria-expanded={orderItemsExpanded.has(order.id)}
                    aria-controls={`order-items-panel-${order.id}`}
                    aria-label={
                      orderItemsExpanded.has(order.id)
                        ? t('admin.orderHideProducts', { count: (order.items || []).length })
                        : t('admin.orderShowProducts', { count: (order.items || []).length })
                    }
                    onClick={() => toggleOrderItemsPanel(order.id)}
                  >
                    <span className="order-detail-items-trigger__icon" aria-hidden>
                      <i className="fas fa-box-open" />
                    </span>
                    <span className="order-detail-items-trigger__count" aria-hidden>
                      {(order.items || []).length}
                    </span>
                    <span className="order-detail-items-trigger__label">{t('admin.items')}</span>
                    <span className="order-detail-items-trigger__chev" aria-hidden>
                      <i className={`fas fa-chevron-${orderItemsExpanded.has(order.id) ? 'up' : 'down'}`} />
                    </span>
                  </button>
                </div>

                {orderItemsExpanded.has(order.id) ? (
                  <div className="detail-items" id={`order-items-panel-${order.id}`} role="region" aria-labelledby={`order-items-trigger-${order.id}`}>
                    <h4>{t('admin.items')}</h4>
                    {(order.items || []).length === 0 ? (
                      <p className="order-detail-no-items mb-0">{t('admin.orderNoLineItems')}</p>
                    ) : (
                      (order.items || []).map((item) => (
                        <div key={item.id} className="detail-item">
                          <img src={(item.product && resolveProductImage(item.product)) || PLACEHOLDER_IMG} alt={item.product?.name || ''} onError={imgFallback} />
                          <div className="item-details">
                            <h5>{item.product?.name}</h5>
                            <p className="category">{item.product?.category?.name}</p>
                            <p className="meta">
                              {t('admin.qty')}: {item.quantity} × {item.price} MAD
                            </p>
                          </div>
                          <div className="item-subtotal">{item.subtotal} DH</div>
                        </div>
                      ))
                    )}
                  </div>
                ) : null}

                {order.status !== 'cancelled' && order.status !== 'delivered' ? (
                  <div className="admin-order-schedule">
                    <h4 className="admin-order-schedule__title">{t('admin.scheduleTitle')}</h4>
                    <p className="admin-order-schedule__hint">{t('admin.scheduleHintAuto')}</p>
                    <div className="admin-order-schedule__fields">
                      <label className="admin-order-schedule__field">
                        <span>{t('admin.scheduledShipDate')}</span>
                        <input
                          type="date"
                          value={scheduleByOrder[order.id]?.ship || ''}
                          onChange={(e) => setScheduleField(order.id, 'ship', e.target.value)}
                          disabled={statusUpdating[order.id]}
                        />
                      </label>
                      <label className="admin-order-schedule__field">
                        <span>{t('admin.scheduledDeliveryDate')}</span>
                        <input
                          type="date"
                          value={scheduleByOrder[order.id]?.delivery || ''}
                          onChange={(e) => setScheduleField(order.id, 'delivery', e.target.value)}
                          disabled={statusUpdating[order.id]}
                        />
                      </label>
                      <AdminButton
                        variant="outline"
                        disabled={statusUpdating[order.id]}
                        onClick={() => saveOrderSchedule(order.id)}
                      >
                        {t('admin.saveSchedule')}
                      </AdminButton>
                    </div>
                  </div>
                ) : null}

                <div className="detail-footer">
                  <span className="footer-total">
                    {t('admin.colTotal')}: <strong>{order.total} MAD</strong>
                  </span>
                  <div className="detail-footer__actions">
                    {order.status !== 'cancelled' && order.status !== 'delivered' ? (
                      <AdminButton
                        variant="danger"
                        disabled={Boolean(statusUpdating[order.id])}
                        onClick={() => handleAdminCancel(order.id)}
                      >
                        {t('admin.cancelOrderAdmin')}
                      </AdminButton>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default AdminOrders;
