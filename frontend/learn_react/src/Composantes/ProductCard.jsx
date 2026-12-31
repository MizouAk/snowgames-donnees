import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { api, fetchAPI, resolveProductImage, resolveProductImageUrl } from "../config/api";
import { PLACEHOLDER_IMG } from "../utils/placeholder";
import { useAuth } from "../context/AuthContext";
import { imgFallback } from "../utils/placeholder";
import { addToPromoCart, canUsePromoCart } from "../utils/promoCart";
import { formatOfferEndsAt, isOfferExpired } from "../utils/formatOfferEnd";
import "./ProductCard.css";
import { useTranslation } from 'react-i18next';

function ProductCard({ product, cartTarget = 'default' }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [adding,   setAdding]   = useState(false);
    const [added,    setAdded]    = useState(false);
    const [cartErr,  setCartErr]  = useState('');
    const { t, i18n } = useTranslation();
    const offerEndLabel = product?.offer_ends_at
        ? formatOfferEndsAt(product.offer_ends_at, i18n.language)
        : null;
    const offerExpired = product?.offer_ends_at && isOfferExpired(product.offer_ends_at);

    const handleAddToCart = async (e) => {
        e.stopPropagation();
        if (cartTarget === 'promo') {
            if (!canUsePromoCart()) {
                setCartErr(t('promoCart.unavailable', 'Deals cart is not available for this account.'));
                setTimeout(() => setCartErr(''), 3000);
                return;
            }
            setAdding(true);
            setCartErr('');
            try {
                addToPromoCart(product, 1);
                setAdded(true);
                setTimeout(() => setAdded(false), 1800);
            } catch (err) {
                console.error(err);
                setCartErr(t('promoCart.addError', 'Could not update promotional cart'));
                setTimeout(() => setCartErr(''), 3000);
            } finally {
                setAdding(false);
            }
            return;
        }
        if (!user) return;
        setAdding(true);
        setCartErr('');
        try {
            await fetchAPI(api.addToCart, {
                method: 'POST',
                body: JSON.stringify({ product_id: product.id, quantity: 1 }),
            });
            setAdded(true);
            setTimeout(() => setAdded(false), 1800);
            window.dispatchEvent(new Event('cartUpdated'));
        } catch (err) {
            setCartErr(err.message || 'Cannot add to cart');
            setTimeout(() => setCartErr(''), 3000);
        } finally { setAdding(false); }
    };

    const isLow = product.stock > 0 && product.stock <= 5;
    const primaryImage = resolveProductImage(product);
    const fallbackImage =
        product?.image_url ? resolveProductImageUrl(product.image_url) : '';

    const handleImageError = (e) => {
        const current = e.currentTarget;
        if (fallbackImage && current.dataset.altTried !== '1' && current.src !== fallbackImage) {
            current.dataset.altTried = '1';
            current.src = fallbackImage;
            return;
        }
        imgFallback(e);
    };

    return (
        <div className="product-card" onClick={() => navigate(`/product/${product.slug || product.id}`)}>
            {cartTarget === 'promo' && offerEndLabel && (
                <div className={`pc-offer-deadline ${offerExpired ? 'pc-offer-deadline-expired' : ''}`}>
                    {offerExpired ? t('products.offerExpired', 'Offer ended') : t('products.offerValidUntil', { date: offerEndLabel })}
                </div>
            )}
            <div className="pc-img-wrapper">
                <img
                    src={primaryImage || PLACEHOLDER_IMG}
                    alt={product.name}
                    className="pc-img"
                    onError={handleImageError}
                />
                {product.stock === 0 && <span className="pc-badge pc-badge-oos">{t('products.outOfStock')}</span>}
                {isLow           && <span className="pc-badge pc-badge-low">{t('products.lowStock', 'Low stock')}</span>}
            </div>

            <div className="pc-body">
                <p className="pc-category">{product.category?.name || 'Gaming'}</p>
                <h3 className="pc-name">{product.name}</h3>

                {cartErr && (
                    <p className="pc-cart-err">{cartErr}</p>
                )}

                <div className="pc-footer">
                    <div className="pc-price-block">
                        <span className="pc-price">{parseFloat(product.price).toFixed(2)}</span>
                        <span className="pc-currency">MAD</span>
                    </div>
                    {product.stock > 0 ? (
                        <button
                            onClick={handleAddToCart}
                            disabled={
                                adding
                                || (cartTarget === 'default' && !user)
                                || (cartTarget === 'promo' && !canUsePromoCart())
                            }
                            className={'pc-add-btn' + (added ? ' pc-added' : '')}
                            title={cartTarget === 'promo' ? t('promoCart.addToPromoCart') : t('products.addToCart')}
                        >
                            {adding ? (
                                <span className="pc-btn-spinner" />
                            ) : added ? (
                                <span>&#10003;</span>
                            ) : (
                                <span>{cartTarget === 'promo' ? t('promoCart.addToPromoCart') : t('products.addToCart')}</span>
                            )}
                        </button>
                    ) : (
                        <span className="pc-oos-pill">{t('products.outOfStock')}</span>
                    )}
                </div>
            </div>
        </div>
    );
}

export default ProductCard;
