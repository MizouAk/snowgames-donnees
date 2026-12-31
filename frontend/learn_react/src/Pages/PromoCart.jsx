import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../Composantes/Navbar';
import Footer from '../Composantes/Footer';
import { api, fetchAPI, resolveProductImage } from '../config/api';
import { imgFallback, PLACEHOLDER_IMG } from '../utils/placeholder';
import {
  getPromoCartItems,
  updatePromoCartQuantity,
  removePromoCartItem,
  clearPromoCart,
} from '../utils/promoCart';
import { formatOfferEndsAt, isOfferExpired } from '../utils/formatOfferEnd';
import DeleteIcon from '@mui/icons-material/Delete';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import './Cart.css';
import './PromoCart.css';
import { useAuth } from '../context/AuthContext';

function PromoCart() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [error, setError] = useState(null);
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutData, setCheckoutData] = useState({ address: '', phone: '' });
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  /** null = checking; true = client may see cart; false = redirecting away */
  const [promoAccess, setPromoAccess] = useState(null);

  const syncFromStorage = () => {
    setItems(getPromoCartItems());
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setPromoAccess(false);
      navigate('/login?next=' + encodeURIComponent('/promo-cart'), { replace: true });
      return;
    }
    if (user.role === 'admin') {
      setPromoAccess(false);
      navigate('/admin', { replace: true });
      return;
    }
    if (user.role !== 'client') {
      setPromoAccess(false);
      navigate('/', { replace: true });
      return;
    }
    setPromoAccess(true);
  }, [navigate, user, authLoading]);

  useEffect(() => {
    if (!user || user.role !== 'client') return;
    syncFromStorage();
    const onUpdate = () => syncFromStorage();
    window.addEventListener('promoCartUpdated', onUpdate);
    return () => window.removeEventListener('promoCartUpdated', onUpdate);
  }, [user]);

  const total = items.reduce(
    (sum, row) => sum + Number(row.product?.price || 0) * Number(row.quantity || 0),
    0
  );

  const handleRemoveItem = (productId) => {
    removePromoCartItem(productId);
    syncFromStorage();
  };

  const handleUpdateQuantity = (productId, newQuantity) => {
    const row = items.find((i) => Number(i.product_id) === Number(productId));
    const maxStock = row?.product?.stock ?? 999;
    let q = parseInt(newQuantity, 10);
    if (Number.isNaN(q) || q < 1) q = 1;
    if (q > maxStock) q = maxStock;
    updatePromoCartQuantity(productId, q);
    syncFromStorage();
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    if (!checkoutData.address || !checkoutData.phone) return;
    if (items.length === 0) return;

    setCheckoutLoading(true);
    setError(null);
    try {
      const payload = {
        address: checkoutData.address,
        phone: checkoutData.phone,
        items: items.map((row) => ({
          product_id: row.product_id,
          quantity: row.quantity,
        })),
      };
      await fetchAPI(api.checkoutPromo, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      clearPromoCart();
      syncFromStorage();
      window.dispatchEvent(new Event('promoCartUpdated'));
      navigate('/orders');
    } catch (err) {
      setError(err.message || t('promoCart.checkoutError'));
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (promoAccess !== true) {
    return (
      <>
        <Navbar />
        <div className="cart-container page-container promo-cart-page">
          <Box className="table-loading" sx={{ padding: '48px 24px', textAlign: 'center' }}>
            <CircularProgress size={40} sx={{ color: '#ea580c' }} />
          </Box>
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="cart-container page-container promo-cart-page">
        <div className="promo-cart-banner">
          <h1>{t('promoCart.title')}</h1>
          <p>{t('promoCart.subtitle')}</p>
          <Link to="/snow-offers" className="promo-cart-link-offers">
            {t('promoCart.continueDeals')}
          </Link>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {items.length === 0 ? (
          <div className="cart-empty">
            <p>{t('promoCart.empty')}</p>
            <button type="button" onClick={() => navigate('/snow-offers')} className="btn-continue-shopping">
              {t('nav.snowoffers')}
            </button>
          </div>
        ) : (
          <div className="cart-content">
            <div className="cart-items">
              {items.map((row) => {
                const endAt = row.product?.offer_ends_at;
                const endLabel = endAt ? formatOfferEndsAt(endAt, i18n.language) : null;
                const expired = endAt && isOfferExpired(endAt);
                return (
                <div key={row.product_id} className="promo-cart-line">
                  {endLabel && (
                    <div className={`promo-cart-item-deadline ${expired ? 'expired' : ''}`}>
                      {expired
                        ? t('products.offerExpired', 'Offer ended')
                        : t('products.offerValidUntil', { date: endLabel })}
                    </div>
                  )}
                  <div className="cart-item promo-cart-item">
                  <img
                    src={(row.product && resolveProductImage(row.product)) || PLACEHOLDER_IMG}
                    alt={row.product?.name}
                    onError={imgFallback}
                  />
                  <div className="item-info">
                    <h3
                      className="item-name clickable"
                      onClick={() => navigate(`/product/${row.product?.slug || row.product_id}`)}
                    >
                      {row.product?.name}
                    </h3>
                    <p className="item-category">{row.product?.category?.name}</p>
                    <p className="item-price">{Number(row.product?.price).toFixed(2)} DH</p>
                  </div>
                  <div className="item-quantity">
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(row.product_id, row.quantity - 1)}
                      disabled={row.quantity <= 1}
                      className="qty-btn"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      value={row.quantity}
                      onChange={(e) => handleUpdateQuantity(row.product_id, e.target.value)}
                      min="1"
                      max={row.product?.stock ?? 1}
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateQuantity(row.product_id, row.quantity + 1)}
                      disabled={row.quantity >= (row.product?.stock ?? 0)}
                      className="qty-btn"
                    >
                      +
                    </button>
                  </div>
                  <div className="item-subtotal">
                    {(Number(row.product?.price) * Number(row.quantity)).toFixed(2)} DH
                  </div>
                  <button
                    type="button"
                    className="btn-remove"
                    onClick={() => handleRemoveItem(row.product_id)}
                    title={t('cart.remove')}
                    aria-label={t('cart.remove')}
                  >
                    <DeleteIcon />
                  </button>
                  </div>
                </div>
              );
              })}
            </div>

            <div className="cart-summary promo-cart-summary">
              <h2>{t('checkout.orderSummary')}</h2>
              <div className="summary-row">
                <span>{t('cart.total')}:</span>
                <span className="summary-value">{total.toFixed(2)} DH</span>
              </div>

              {!user ? (
                <p className="promo-cart-login-hint">{t('promoCart.loginToCheckout')}</p>
              ) : user.role === 'admin' ? (
                <div className="admin-notice">
                  <p>⚠️ {t('cart.adminNotice', 'Administrators cannot place orders.')}</p>
                </div>
              ) : (
                <>
                  {!showCheckout ? (
                    <button type="button" className="btn-checkout promo-checkout-btn" onClick={() => setShowCheckout(true)}>
                      {t('promoCart.checkoutDeals')}
                    </button>
                  ) : (
                    <form className="checkout-form" onSubmit={handleCheckout}>
                      <h3>{t('cart.deliveryInfo', 'Delivery information')}</h3>
                      <input
                        type="text"
                        placeholder={t('checkout.address')}
                        value={checkoutData.address}
                        onChange={(e) => setCheckoutData({ ...checkoutData, address: e.target.value })}
                        required
                      />
                      <input
                        type="tel"
                        placeholder={t('checkout.phone')}
                        value={checkoutData.phone}
                        onChange={(e) => setCheckoutData({ ...checkoutData, phone: e.target.value })}
                        required
                      />
                      <div className="checkout-actions">
                        <button type="submit" className="btn-confirm-order" disabled={checkoutLoading}>
                          {checkoutLoading ? (
                            <CircularProgress size={22} sx={{ color: '#fff' }} />
                          ) : (
                            t('checkout.placeOrder')
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn-cancel-checkout"
                          onClick={() => setShowCheckout(false)}
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}

              <button type="button" className="btn-continue-shopping" onClick={() => navigate('/shop')}>
                {t('cart.continueShopping')}
              </button>
            </div>
          </div>
        )}
      </div>
      <Footer />
    </>
  );
}

export default PromoCart;
