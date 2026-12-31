import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import { api, getCategoriesCached, resolveProductImage } from '../config/api';
import ScrollReveal from './ScrollReveal';
import './ProductSlider.css';

function ProductSlider() {
  const { t } = useTranslation();
  const [products, setProducts]   = useState([]);
  const [current,  setCurrent]    = useState(0);
  const [fading,   setFading]     = useState(false);
  const [offersCategoryId, setOffersCategoryId] = useState(null);
  const [slideAspectRatio, setSlideAspectRatio] = useState(16 / 9);
  const timerRef  = useRef(null);
  const navigate  = useNavigate();

  // First fetch categories to find Offers category
  useEffect(() => {
    const fetchOffersCategory = async () => {
      try {
        const categories = await getCategoriesCached();
        const offersCategory = categories.find((cat) => {
          const n = (cat.name || '').toLowerCase().trim();
          return n === 'offers' || n === 'offres' || n.includes('offer') || n.includes('offre');
        });
        if (offersCategory) {
          setOffersCategoryId(offersCategory.id);
        }
      } catch (err) {
        console.error('Error fetching categories:', err);
      }
    };
    fetchOffersCategory();
  }, []);

  // Then fetch products from Offers category
  useEffect(() => {
    if (!offersCategoryId) return;

    fetch(api.products + `?category_id=${offersCategoryId}&per_page=20`)
      .then(r => r.json())
      .then(data => {
        const list = (data?.data?.data || []).filter((p) => resolveProductImage(p));
        setProducts(list.slice(0, 12));
      })
      .catch(() => {});
  }, [offersCategoryId]);

  const goTo = (index) => {
    setFading(true);
    setTimeout(() => {
      setCurrent(index);
      setFading(false);
    }, 250);
  };

  useEffect(() => {
    if (products.length < 2) return;
    timerRef.current = setInterval(() => {
      setFading(true);
      setTimeout(() => {
        setCurrent(prev => (prev + 1) % products.length);
        setFading(false);
      }, 250);
    }, 2000);
    return () => clearInterval(timerRef.current);
  }, [products]);

  if (products.length === 0) return null;

  const product = products[current];

  const handleImgLoad = (e) => {
    const { naturalWidth, naturalHeight } = e.target;
    if (naturalWidth > 0 && naturalHeight > 0) {
      setSlideAspectRatio(naturalWidth / naturalHeight);
    }
  };

  return (
    <ScrollReveal as="section" className="product-slider" threshold={0.12}>
      <Box
        component="div"
        className={'ps-slide' + (fading ? ' ps-fade' : '')}
        onClick={() => navigate('/product/' + (product.slug || product.id))}
        sx={{
          aspectRatio: String(slideAspectRatio),
          maxHeight: 'min(85vh, 720px)',
        }}
      >
        <img
          key={product.id}
          src={resolveProductImage(product)}
          alt={product.name}
          className="ps-img"
          onLoad={handleImgLoad}
        />
        <div className="ps-overlay" />
        <div className="ps-info">
          <p className="ps-category">{product.category?.name}</p>
          <p className="ps-name">{product.name}</p>
          <p className="ps-price">{parseFloat(product.price).toFixed(2)} MAD</p>
          <span className="ps-btn">{t('products.viewDetails')}</span>
        </div>
      </Box>

      {/* Dots */}
      <div className="ps-dots">
        {products.map((_, i) => (
          <button
            key={i}
            className={'ps-dot' + (i === current ? ' ps-dot-active' : '')}
            onClick={() => { clearInterval(timerRef.current); goTo(i); }}
            aria-label={'Slide ' + (i + 1)}
          />
        ))}
      </div>
    </ScrollReveal>
  );
}

export default ProductSlider;
