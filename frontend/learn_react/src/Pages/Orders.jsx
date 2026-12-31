import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../Composantes/Navbar';
import Footer from '../Composantes/Footer';
import Invoice from '../Components/Invoice';
import { api, fetchAPI, resolveProductImage } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { imgFallback, PLACEHOLDER_IMG } from '../utils/placeholder';
import { useTranslation } from 'react-i18next';
import CircularProgress from '@mui/material/CircularProgress';
import './Orders.css';

/** YYYY-MM-DD from API date / ISO string (stable calendar day). */
function toCalendarYmd(value) {
  if (value == null || value === '') return null;
  const raw = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

/** Browser-local calendar day (customer-facing). */
function calendarTodayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Badge + delivery line follow admin ship/delivery dates on the client calendar so the UI
 * stays: confirmed/paid + delivery date before ship day → shipped + date until delivery day
 * → delivered with date hidden, even if the API status is temporarily ahead (cron/timezone).
 */
function getOrderSchedulePresentation(order) {
  const s = (order.status || '').toLowerCase();
  const ship = toCalendarYmd(order.scheduled_ship_date);
  const del = toCalendarYmd(order.scheduled_delivery_date);
  const today = calendarTodayYmd();

  if (s === 'cancelled') {
    return { effectiveStatus: order.status, deliveryDateYmd: del };
  }

  let effective = order.status;

  if (ship && del) {
    if (today.localeCompare(ship) < 0) {
      if (s === 'shipped' || s === 'delivered') {
        effective = order.payment_method === 'online' ? 'paid' : 'confirmed';
      }
    } else if (today.localeCompare(del) < 0) {
      if (s === 'delivered') effective = 'shipped';
      else if (s === 'confirmed' || s === 'paid') effective = 'shipped';
    } else if (['shipped', 'confirmed', 'paid', 'delivered'].includes(s)) {
      effective = 'delivered';
    }
  }

  return { effectiveStatus: effective, deliveryDateYmd: del };
}

function Orders() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const fetchOrders = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      const data = await fetchAPI(api.orders);
      const next = data.data.data || [];
      setOrders(next);
      setSelectedOrder((prev) => {
        if (!prev) return null;
        const hit = next.find((o) => Number(o.id) === Number(prev.id));
        return hit || prev;
      });
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Failed to load orders');
        console.error('Error fetching orders:', err);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }
    fetchOrders(false);
  }, [user, authLoading, navigate, fetchOrders]);

  /** Keep list in sync when admin changes status or delivery dates (no full-page reload). */
  useEffect(() => {
    if (authLoading || !user) return undefined;

    const silentRefresh = () => {
      if (document.visibilityState !== 'visible') return;
      fetchOrders(true);
    };

    const id = setInterval(silentRefresh, 30000);
    window.addEventListener('focus', silentRefresh);
    document.addEventListener('visibilitychange', silentRefresh);

    return () => {
      clearInterval(id);
      window.removeEventListener('focus', silentRefresh);
      document.removeEventListener('visibilitychange', silentRefresh);
    };
  }, [user, authLoading, fetchOrders]);

  const cancellOrder = async (orderId) => {
    try {
      await fetchAPI(api.cancelOrder(orderId), { method: 'POST', body: JSON.stringify({}) });
      setOrders(orders.map((order) =>
        order.id === orderId ? { ...order, status: 'cancelled' } : order
      ));
      window.dispatchEvent(new Event('cartUpdated'));
      setTimeout(() => {
        navigate('/shop');
      }, 10000);
    } catch (err) {
      console.error('Error cancelling order:', err);
    }
  };

  const chooseCashOnDelivery = async (orderId) => {
    try {
      const res = await fetchAPI(api.orderCashOnDelivery(orderId), {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const updated = res?.data;
      if (updated?.id) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
      }
    } catch (err) {
      console.error('Error choosing cash on delivery:', err);
    }
  };

  const getStatusBadgeClass = (status) => {
    switch(status?.toLowerCase()) {
      case 'pending':
        return 'badge-pending';
      case 'paid':
        return 'badge-paid';
      case 'confirmed':
        return 'badge-confirmed';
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
    const statusKey = status?.toLowerCase();
    return t(`orders.${statusKey}`, status);
  };

  const formatDeliveryDate = (value) => {
    if (!value) return '';
    const raw = String(value).slice(0, 10);
    return new Date(`${raw}T12:00:00`).toLocaleDateString(i18n.language || undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  /** Admin-set date; hidden when presentation is delivered. Pending copy when no date yet. */
  const getDeliveryDisplay = (order, pres) => {
    if ((order.status || '').toLowerCase() === 'cancelled') return null;
    if ((pres.effectiveStatus || '').toLowerCase() === 'delivered') return null;
    const ymd = pres.deliveryDateYmd || toCalendarYmd(order.scheduled_delivery_date);
    if (ymd) return { mode: 'date', text: formatDeliveryDate(ymd) };
    return { mode: 'pending', text: null };
  };

  const handleShowInvoice = (order) => {
    setSelectedOrder(order);
    setShowInvoice(true);
  };

  const handleCloseInvoice = () => {
    setShowInvoice(false);
    setSelectedOrder(null);
  };

  if (!user) return null;

  return (
    <>
      <Navbar />
      <div className="orders-container page-container">
        {loading && (
          <div className="fullscreen-spinner-overlay">
            <CircularProgress size={56} sx={{ color: '#3b82f6' }} />
          </div>
        )}
        <h1>{t('orders.title')}</h1>

        {error && <div className="alert alert-error">{error}</div>}

        {orders.length === 0 ? (
          <div className="orders-empty">
            <p>{t('orders.noOrdersYet')}</p>
            <button onClick={() => navigate('/shop')} className="btn-shop">
              {t('orders.startShopping')}
            </button>
          </div>
        ) : (
          <div className="orders-list">
            {orders.map((order) => {
              const pres = getOrderSchedulePresentation(order);
              const displayStatus = pres.effectiveStatus;
              const d = getDeliveryDisplay(order, pres);
              return (
              <div key={order.id} className="order-card">
                <div className="order-header">
                  <div className="order-number">
                    <h3>{t('orders.orderNumber')}{order.customer_order_seq ?? order.id}</h3>
                    <p className="order-date">{new Date(order.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className={`order-status ${getStatusBadgeClass(displayStatus)}`}>
                    {getStatusLabel(displayStatus)}
                  </div>
                </div>

                <div className="order-info">
                  <div className="info-group">
                    <label>{t('orders.deliveryAddress')}</label>
                    <p>{order.address}</p>
                  </div>
                  <div className="info-group">
                    <label>{t('orders.phone')}</label>
                    <p>{order.phone}</p>
                  </div>
                  {(() => {
                    if (!d) return null;
                    if (d.mode === 'date') {
                      return (
                        <div className="info-group estimated-delivery">
                          <label>{t('orders.deliveryDate')}</label>
                          <p className="delivery-time">{d.text}</p>
                        </div>
                      );
                    }
                    return (
                      <div className="info-group estimated-delivery">
                        <label>{t('orders.deliveryDate')}</label>
                        <p className="delivery-time delivery-time--muted">{t('orders.deliveryDatePending')}</p>
                      </div>
                    );
                  })()}
                </div>

                <div className="order-items">
                  <h4>{t('orders.items')} ({order.items?.length || 0})</h4>
                  {order.items && order.items.map(item => (
                    <div key={item.id} className="order-item">
                      <img src={resolveProductImage(item.product) || PLACEHOLDER_IMG} alt={item.product.name} onError={imgFallback} />
                      <div className="item-details">
                        <h5>{item.product.name}</h5>
                        <p className="item-category">{item.product.category?.name}</p>
                        <p className="item-meta">
                          {t('orders.quantity')}: <strong>{item.quantity}</strong> |
                          {t('products.price')}: <strong>{parseFloat(item.price).toFixed(2)} DH</strong>
                        </p>
                      </div>
                      <div className="item-price">
                        {(parseFloat(item.price) * item.quantity).toFixed(2)} DH
                      </div>
                    </div>
                  ))}
                </div>

                <div className="order-footer">
                  <div className="order-total">
                    <span>{t('orders.total')}:</span>
                    <span className="total-amount">{order.total} DH</span>
                  </div>
                  <div
                    className={`order-actions${
                      order.status?.toLowerCase() === 'pending' ? ' order-actions-pending' : ''
                    }`}
                  >
                    {['confirmed', 'shipped', 'delivered', 'paid'].includes(
                      (displayStatus || '').toLowerCase()
                    ) && (
                      <button
                        className="btn-invoice"
                        onClick={() => handleShowInvoice(order)}
                      >
                        {t('orders.receipt')}
                      </button>
                    )}
                    {order.status?.toLowerCase() === 'pending' && (
                      <>
                        <button
                          type="button"
                          className="btn-cod"
                          onClick={() => chooseCashOnDelivery(order.id)}
                        >
                          {t('orders.cashOnDelivery')}
                        </button>
                        <button
                          type="button"
                          className="btn-pay-online"
                          onClick={() => navigate(`/orders/${order.id}/payment`)}
                        >
                          {t('orders.payOnline')}
                        </button>
                        <button
                          type="button"
                          className="btn-cancel-order"
                          onClick={() => cancellOrder(order.id)}
                        >
                          {t('orders.cancelOrder')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
            })}
          </div>
        )}
      </div>
      <Footer />

      {showInvoice && selectedOrder && (
        <Invoice
          order={selectedOrder}
          statusForDisplay={getOrderSchedulePresentation(selectedOrder).effectiveStatus}
          onClose={handleCloseInvoice}
        />
      )}
    </>
  );
}

export default Orders;
