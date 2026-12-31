import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../Composantes/Navbar';
import Footer from '../Composantes/Footer';
import { api, fetchAPI } from '../config/api';
import { useAuth } from '../context/AuthContext';
import CircularProgress from '@mui/material/CircularProgress';
import './OrderPayment.css';

function OrderPayment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/login');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchAPI(api.orderById(id));
        if (cancelled) return;
        const o = res?.data;
        if (!o) {
          setError(t('orders.paymentOrderNotFound'));
          return;
        }
        if (String(o.status).toLowerCase() !== 'pending') {
          setInfo(t('orders.paymentNotPending'));
        }
        setOrder(o);
      } catch (e) {
        if (!cancelled) {
          setError(e.message || t('orders.paymentLoadError'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, user, authLoading, navigate, t]);

  const handlePay = async () => {
    setError('');
    setPaying(true);
    try {
      await fetchAPI(api.orderPayOnline(id), { method: 'POST', body: JSON.stringify({}) });
      navigate('/orders', { replace: true });
    } catch (e) {
      setError(e.message || t('orders.paymentFailed'));
    } finally {
      setPaying(false);
    }
  };

  if (!user) return null;

  if (loading) {
    return (
      <>
        <Navbar />
        <div className="order-pay-spinner-wrap">
          <CircularProgress size={48} sx={{ color: '#2563eb' }} />
        </div>
        <Footer />
      </>
    );
  }

  const pending = order && String(order.status).toLowerCase() === 'pending';

  return (
    <>
      <Navbar />
      <div className="order-pay-page page-container">
        <div className="order-pay-card">
          <h1>{t('orders.paymentPageTitle')}</h1>
          <p className="order-pay-sub">{t('orders.paymentPageSubtitle')}</p>

          {error && <div className="order-pay-alert order-pay-alert-error">{error}</div>}
          {info && !error && <div className="order-pay-alert order-pay-alert-info">{info}</div>}

          {order && (
            <>
              <p className="order-pay-total">
                {t('orders.total')}: <span>{order.total} DH</span>
              </p>
              <div className="order-pay-actions">
                {pending ? (
                  <button
                    type="button"
                    className="order-pay-btn order-pay-btn-primary"
                    disabled={paying}
                    onClick={handlePay}
                  >
                    {paying ? t('orders.paymentProcessing') : t('orders.confirmPayment')}
                  </button>
                ) : null}
                <Link to="/orders" className="order-pay-btn order-pay-btn-ghost" style={{ textAlign: 'center', textDecoration: 'none' }}>
                  {t('orders.backToOrders')}
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}

export default OrderPayment;
