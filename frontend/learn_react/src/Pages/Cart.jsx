import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../Composantes/Navbar';
import Footer from '../Composantes/Footer';
import { api, fetchAPI, resolveProductImage } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { imgFallback, PLACEHOLDER_IMG } from '../utils/placeholder';
import DeleteIcon from '@mui/icons-material/Delete';
import CircularProgress from '@mui/material/CircularProgress';
import './Cart.css';

function Cart() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [total, setTotal] = useState(0);
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutData, setCheckoutData] = useState({ address: '', phone: '' });
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }
    fetchCart();
  }, [user, authLoading, navigate]);

  const fetchCart = async () => {
    try {
      setLoading(true);
      const data = await fetchAPI(api.cart);
      setCartItems(data.data.items || []);
      setTotal(parseFloat(data.data.total) || 0);
    } catch (err) {
      setError(err.message || 'Failed to load cart');
      console.error('Error fetching cart:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveItem = async (itemId) => {
    try {
      await fetchAPI(api.removeFromCart(cartItems.find((i) => i.id === itemId).product_id), {
        method: 'DELETE',
      });
      fetchCart();
      window.dispatchEvent(new Event('cartUpdated'));
    } catch (err) {
      console.error('Error removing item:', err);
    }
  };

  const handleUpdateQuantity = async (itemId, newQuantity) => {
    const cartItem = cartItems.find(item => item.id === itemId);
    const maxStock = cartItem?.product?.stock ?? 999;
    if (newQuantity < 1) newQuantity = 1;
    if (newQuantity > maxStock) newQuantity = maxStock;

    try {
      // Optimistic update
      const updatedItems = cartItems.map(item => {
        if (item.id === itemId) {
          const newSubtotal = (parseFloat(item.unit_price) * newQuantity).toFixed(2);
          return { ...item, quantity: newQuantity, subtotal: newSubtotal };
        }
        return item;
      });
      const newTotal = updatedItems.reduce((sum, item) => sum + parseFloat(item.subtotal), 0).toFixed(2);
      setCartItems(updatedItems);
      setTotal(newTotal);

      try {
        await fetchAPI(api.updateCart, {
          method: 'PUT',
          body: JSON.stringify({
            product_id: cartItem.product_id,
            quantity: newQuantity,
          }),
        });
        window.dispatchEvent(new Event('cartUpdated'));
      } catch (apiErr) {
        fetchCart();
        setError(apiErr.message || 'Failed to update quantity');
        setTimeout(() => setError(null), 3500);
      }
    } catch (err) {
      console.error('Error updating quantity:', err);
      fetchCart();
    }
  };

  const handleClearCart = async () => {
    const ok = window.confirm(t('cart.clearConfirm', 'Remove all items from your cart?'));
    if (!ok) return;

    try {
      await fetchAPI(api.clearCart, { method: 'DELETE' });
      setShowCheckout(false);
      await fetchCart();
      window.dispatchEvent(new Event('cartUpdated'));
    } catch (err) {
      setError(err.message || t('cart.clearError', 'Failed to clear cart'));
      console.error('Error clearing cart:', err);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();

    if (!checkoutData.address || !checkoutData.phone) {
      return;
    }

    setCheckoutLoading(true);

    try {
      await fetchAPI(api.checkout, {
        method: 'POST',
        body: JSON.stringify(checkoutData),
      });
      window.dispatchEvent(new Event('cartUpdated'));
      navigate('/orders');
    } catch (err) {
      console.error('Error during checkout:', err);
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (!user) return null;

  return (
    <>
      <Navbar />
      <div className="cart-container page-container">
        {loading && (
          <div className="fullscreen-spinner-overlay">
            <CircularProgress size={56} sx={{ color: '#3b82f6' }} />
          </div>
        )}
        <h1>{t('cart.title')}</h1>

        {error && <div className="alert alert-error">{error}</div>}

        {cartItems.length === 0 ? (
          <div className="cart-empty">
            <p>{t('cart.empty')}</p>
            <button onClick={() => navigate('/shop')} className="btn-continue-shopping">
              {t('cart.continueShopping')}
            </button>
          </div>
        ) : (
          <div className="cart-content">
            <div className="cart-items">
              {cartItems.map(item => (
                <div key={item.id} className="cart-item">
                  <img src={resolveProductImage(item.product) || PLACEHOLDER_IMG} alt={item.product.name} onError={imgFallback} />
                  <div className="item-info">
                    <h3
                      className="item-name clickable"
                      onClick={() => navigate(`/product/${item.product.slug || item.product.id}`)}
                    >
                      {item.product.name}
                    </h3>
                    <p className="item-category">{item.product.category?.name}</p>
                    <p className="item-price">{item.unit_price} DH</p>
                  </div>
                  <div className="item-quantity">
                    <button
                      onClick={() => handleUpdateQuantity(item.id, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      className="qty-btn"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        if (val && val > 0) {
                          handleUpdateQuantity(item.id, val);
                        }
                      }}
                      min="1"
                      max={item.product?.stock ?? 1}
                    />
                    <button
                      onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)}
                      disabled={item.quantity >= (item.product?.stock ?? 0)}
                      className="qty-btn"
                    >
                      +
                    </button>
                  </div>
                  <div className="item-subtotal">
                    {item.subtotal} DH
                  </div>
                  <button
                    className="btn-remove"
                    onClick={() => handleRemoveItem(item.id)}
                    title={t('cart.remove')}
                    aria-label={t('cart.remove')}
                  >
                    <DeleteIcon />
                  </button>
                </div>
              ))}
            </div>

            <div className="cart-summary">
              <h2>{t('checkout.orderSummary')}</h2>
              <div className="summary-row">
                <span>{t('cart.total')}:</span>
                <span className="summary-value">{total} DH</span>
              </div>

              <button
                className="btn-clear-cart"
                onClick={handleClearCart}
                type="button"
              >
                {t('cart.clearCart', 'Clear cart')}
              </button>

              {user && user.role === 'admin' ? (
                <div className="admin-notice">
                  <p>⚠️ {t('cart.adminNotice', 'Les administrateurs ne peuvent pas placer de commandes.')}</p>
                  <button
                    className="btn-view-orders"
                    onClick={() => navigate('/admin/orders')}
                  >
                    {t('cart.viewAllOrders', 'Voir toutes les commandes')}
                  </button>
                </div>
              ) : (
                <>
                  {!showCheckout ? (
                    <button
                      className="btn-checkout"
                      onClick={() => setShowCheckout(true)}
                    >
                      {t('cart.checkout')}
                    </button>
                  ) : (
                    <form className="checkout-form" onSubmit={handleCheckout}>
                      <h3>{t('cart.deliveryInfo', 'Informations de livraison')}</h3>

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
                        <button
                          type="submit"
                          className="btn-confirm-order"
                          disabled={checkoutLoading}
                        >
                          {checkoutLoading ? t('cart.processing', 'Traitement...') : t('checkout.placeOrder')}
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

                  <button
                    className="btn-view-orders"
                    onClick={() => navigate('/orders')}
                  >
                    {t('cart.viewOrders', 'Voir mes commandes')}
                  </button>
                </>
              )}

              <button
                className="btn-continue-shopping"
                onClick={() => navigate('/shop')}
              >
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

export default Cart;
