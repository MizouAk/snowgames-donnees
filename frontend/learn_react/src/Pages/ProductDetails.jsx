import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { imgFallback, PLACEHOLDER_IMG } from "../utils/placeholder";
import CircularProgress from '@mui/material/CircularProgress';
import Rating from '@mui/material/Rating';
import "./ProductDetails.css";
import { api, fetchAPI, resolveProductImage } from "../config/api";
import { useAuth } from "../context/AuthContext";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";

function ProductDetails() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { user } = useAuth();
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [recommendedProducts, setRecommendedProducts] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewStats, setReviewStats] = useState(null);
  const [userReview, setUserReview] = useState({ rating: 5, comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState({ type: '', text: '' });

  const fetchReviews = useCallback(async () => {
    try {
      const res = await fetch(api.reviewsByProduct(slug));
      if (res.ok) {
        const data = await res.json();
        setReviews(data.data?.reviews || []);
        setReviewStats(data.data?.stats || null);
      }
    } catch (err) {
      console.error('Error fetching reviews:', err);
    }
  }, [slug]);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(api.productById(slug), {
          credentials: 'include'
        });
        if (!response.ok) {
          if (response.status === 404) {
            navigate('/404');
            return;
          } else if (response.status === 403) {
            navigate('/403');
            return;
          }
          throw new Error('Error loading product');
        }
        const json = await response.json();
        setProduct(json.data);
        // Fetch recommended products from same category
        if (json.data.category_id) {
          fetchRecommendedProducts(json.data.category_id, json.data.id);
        }
      } catch (err) {
        setError(err.message);
        console.error('Error fetching product:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
    fetchReviews();
  }, [slug, navigate, fetchReviews]);

  const fetchRecommendedProducts = async (categoryId, productId) => {
    try {
      const response = await fetch(`${api.products}?category_id=${categoryId}`, {
        credentials: 'include'
      });
      if (response.ok) {
        const json = await response.json();
        // Filter out current product and get up to 5 recommended products
        const recommended = json.data.data
          .filter(p => p.id !== productId)
          .slice(0, 5);
        setRecommendedProducts(recommended);
      }
    } catch (err) {
      console.error('Error fetching recommended products:', err);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      setReviewMsg({ type: 'error', text: t('productDetails.loginToReview') });
      return;
    }
    setSubmittingReview(true);
    setReviewMsg({ type: '', text: '' });
    try {
      await fetchAPI(api.submitReview(slug), {
        method: 'POST',
        body: JSON.stringify({ rating: userReview.rating, comment: userReview.comment }),
      });
      setReviewMsg({ type: 'success', text: t('productDetails.reviewPublished') });
      setUserReview({ rating: 5, comment: '' });
      fetchReviews();
    } catch (err) {
      setReviewMsg({ type: 'error', text: err.message || t('productDetails.reviewError') });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleAddToCart = async () => {
    if (!user) {
      console.log('Please login first');
      window.scrollTo(0, 0);
      return;
    }

    setAdding(true);

    try {
      await fetchAPI(api.addToCart, {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          quantity: quantity,
        }),
      });
      setQuantity(1);
      window.dispatchEvent(new Event('cartUpdated'));
    } catch (err) {
      console.error('Error adding to cart:', err);
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <Navbar />

      {loading && (
        <div className="pd-loading">
          <CircularProgress size={52} sx={{ color: '#3b82f6' }} />
        </div>
      )}

      {error && <p className="pd-error">{t('productDetails.error')}: {error}</p>}

      {product && !loading && (
        <>
          {/* ── Product Detail ── */}
          <section className="pd-section">
            {/* Breadcrumb */}
            <div className="pd-breadcrumb">
              <span onClick={() => navigate('/')} className="pd-crumb">{t('productDetails.breadcrumbHome')}</span>
              <span className="pd-crumb-sep">›</span>
              <span onClick={() => navigate('/shop')} className="pd-crumb">{t('productDetails.breadcrumbShop')}</span>
              <span className="pd-crumb-sep">›</span>
              <span className="pd-crumb pd-crumb-active">{product.name}</span>
            </div>

            <div className="pd-grid">
              {/* Left: Image */}
              <div className="pd-image-wrap">
                <div className="pd-image-bg">
                  <img src={resolveProductImage(product) || PLACEHOLDER_IMG} alt={product.name} className="pd-img" onError={imgFallback} />
                </div>
                {product.stock === 0 && (
                  <div className="pd-oos-overlay">{t('productDetails.outOfStockOverlay')}</div>
                )}
              </div>

              {/* Right: Info */}
              <div className="pd-info">
                {/* Category badge */}
                {product.category && (
                  <span className="pd-cat-badge">{product.category.name}</span>
                )}

                <h1 className="pd-name">{product.name}</h1>

                {/* Price */}
                <div className="pd-price-block">
                  <span className="pd-price">{parseFloat(product.price).toFixed(2)} DH</span>
                  {product.stock > 0 && (
                    <span className="pd-stock-pill">{t('productDetails.inStock', { count: product.stock })}</span>
                  )}
                </div>

                {/* Description */}
                <div className="pd-desc">
                  <p>{product.description || t('productDetails.noDescription')}</p>
                </div>

                <hr className="pd-divider" />

                {/* Cart controls or OOS */}
                {product.stock > 0 ? (
                  <div className="pd-cart-row">
                    <div className="pd-qty">
                      <button
                        className="pd-qty-btn"
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      >−</button>
                      <input
                        type="number"
                        className="pd-qty-input"
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, Math.min(product.stock, parseInt(e.target.value) || 1)))}
                        min="1"
                        max={product.stock}
                      />
                      <button
                        className="pd-qty-btn"
                        onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                      >+</button>
                    </div>

                    <button
                      className="pd-add-btn"
                      onClick={handleAddToCart}
                      disabled={adding}
                    >
                      {adding ? (
                        <><CircularProgress size={16} color="inherit" sx={{ marginRight: 1 }} /> {t('productDetails.addingToCart')}</>
                      ) : (
                        t('products.addToCart')
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="pd-oos-msg">
                    <strong>{t('productDetails.oosTitle')}</strong>
                    <p>{t('productDetails.oosMessage')}</p>
                  </div>
                )}

                {/* Trust badges */}
                <div className="pd-badges">
                  <div className="pd-badge">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                    {t('productDetails.deliveryBadge')}
                  </div>
                  <div className="pd-badge">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                    {t('productDetails.secureBadge')}
                  </div>
                  <div className="pd-badge">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg>
                    {t('productDetails.returnBadge')}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ── Related Products ── */}
          {recommendedProducts.length > 0 && (
            <section className="pd-related">
              <h2 className="pd-related-title">{t('productDetails.relatedTitle')}</h2>
              <div className="pd-related-grid">
                {recommendedProducts.map(rp => (
                  <div
                    key={rp.id}
                    className="pd-rec-card"
                    onClick={() => navigate(`/product/${rp.slug || rp.id}`)}
                  >
                    <div className="pd-rec-img-wrap">
                      <img src={resolveProductImage(rp) || PLACEHOLDER_IMG} alt={rp.name} className="pd-rec-img" onError={imgFallback} />
                    </div>
                    <div className="pd-rec-body">
                      <p className="pd-rec-name">{rp.name}</p>
                      <div className="pd-rec-rating">
                        <Rating
                          value={parseFloat(rp.average_rating || 0)}
                          precision={0.5}
                          readOnly
                          size="small"
                        />
                      </div>
                      <p className="pd-rec-price">{parseFloat(rp.price).toFixed(2)} DH</p>
                      {rp.stock > 0 ? (
                        <button className="pd-rec-btn">{t('productDetails.viewDetails')}</button>
                      ) : (
                        <span className="pd-rec-oos">{t('productDetails.outOfStockShort')}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          {/* ── Reviews Section ── */}
          <section className="pd-reviews">
            <h2 className="pd-reviews-title">{t('productDetails.customerReviews', { count: reviews.length })}</h2>

            {/* Average */}
            {reviewStats && reviewStats.count > 0 && (
              <div className="pd-reviews-avg">
                <Rating value={parseFloat(reviewStats.average)} precision={0.5} readOnly size="large" />
                <span className="pd-reviews-avg-num">{parseFloat(reviewStats.average).toFixed(1)} / 5</span>
                <span className="pd-reviews-avg-count">{t('productDetails.reviewsCount', { count: reviewStats.count })}</span>
              </div>
            )}

            {/* Submit form */}
            <div className="pd-review-form-wrap">
              <h3 className="pd-review-form-title">{t('productDetails.leaveReview')}</h3>
              {!user && <p className="pd-review-login">{t('productDetails.loginRequired')}</p>}
              {user && (
                <form className="pd-review-form" onSubmit={handleSubmitReview}>
                  <div className="pd-review-rating-row">
                    <label>{t('productDetails.ratingLabel')}</label>
                    <Rating
                      value={userReview.rating}
                      onChange={(e, val) => setUserReview({ ...userReview, rating: val })}
                      size="large"
                    />
                  </div>
                  <textarea
                    className="pd-review-textarea"
                    value={userReview.comment}
                    onChange={(e) => setUserReview({ ...userReview, comment: e.target.value })}
                    placeholder={t('productDetails.reviewPlaceholder')}
                    rows={4}
                  />
                  {reviewMsg.text && (
                    <p className={`pd-review-msg ${reviewMsg.type}`}>{reviewMsg.text}</p>
                  )}
                  <button type="submit" className="pd-review-submit" disabled={submittingReview}>
                    {submittingReview ? <CircularProgress size={16} color="inherit" sx={{ marginRight: 1 }} /> : null}
                    {t('productDetails.submitReview')}
                  </button>
                </form>
              )}
            </div>

            {/* Reviews list */}
            {reviews.length > 0 ? (
              <div className="pd-reviews-list">
                {reviews.map(r => (
                  <div key={r.id} className="pd-review-item">
                    <div className="pd-review-header">
                      <span className="pd-review-author">{r.user?.name || t('productDetails.anonymous')}</span>
                      <Rating value={r.rating} readOnly size="small" />
                      <span className="pd-review-date">{new Date(r.created_at).toLocaleDateString(i18n.language)}</span>
                    </div>
                    {r.comment && <p className="pd-review-comment">{r.comment}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="pd-reviews-empty">{t('productDetails.noReviews')}</p>
            )}
          </section>
        </>
      )}

      <Footer />
    </>
  );
}

export default ProductDetails;
