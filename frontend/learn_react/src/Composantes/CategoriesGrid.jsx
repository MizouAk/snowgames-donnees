import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, resolveProductImage } from '../config/api';
import ScrollReveal from './ScrollReveal';
import './CategoriesGrid.css';

let categoriesCache = null;
let categoryImagesCache = null;

function CategoriesGrid({ mode = 'all', showSeeMore = false, className = '', title, subtitle }) {
  const [categories, setCategories]  = useState([]);
  const [images,     setImages]      = useState({});  // { categoryId: imageUrl }
  const navigate = useNavigate();
  const { t } = useTranslation();

  // Step 1 — Fetch categories list (cached)
  useEffect(() => {
    if (categoriesCache) {
      setCategories(categoriesCache);
      return;
    }

    fetch(api.categories)
      .then(r => r.json())
      .then(data => {
        const list = data.data || [];
        categoriesCache = list;
        setCategories(list);
      })
      .catch(() => {});
  }, []);

  const normalize = (value) => (value || '').toLowerCase().replace(/\s+/g, '').trim();

  const filteredCategories = useMemo(() => {
    if (mode !== 'home') return categories;

    const byType = { pc: null, gpu: null, laptop: null };

    categories.forEach((cat) => {
      const name = normalize(cat.name);
      if (!byType.pc && ((name.includes('pc') && name.includes('gamer')) || name.includes('pcgaming'))) {
        byType.pc = cat;
        return;
      }
      if (!byType.gpu && ((name.includes('carte') && name.includes('graph')) || name.includes('cartegraphique'))) {
        byType.gpu = cat;
        return;
      }
      if (
        !byType.laptop &&
        ((name.includes('laptop') && name.includes('gaming')) || name.includes('laptopsgaming') || name.includes('laptopgaming'))
      ) {
        byType.laptop = cat;
      }
    });

    return [byType.pc, byType.gpu, byType.laptop].filter(Boolean);
  }, [categories, mode]);

  const getDisplayName = (cat) => {
    const name = normalize(cat.name);
    if (mode === 'home') {
      if ((name.includes('pc') && name.includes('gamer')) || name.includes('pcgaming')) {
        return 'Pc gamer';
      }
      if ((name.includes('carte') && name.includes('graph')) || name.includes('cartegraphique')) {
        return 'carte Graphic';
      }
      if ((name.includes('laptop') && name.includes('gaming')) || name.includes('laptopsgaming') || name.includes('laptopgaming')) {
        return 'Laptops Gaming';
      }
    }
    return cat.name;
  };

  // Step 2 — Fetch products once and derive first image per category (cached)
  useEffect(() => {
    if (filteredCategories.length === 0) return;

    if (categoryImagesCache) {
      const subset = {};
      filteredCategories.forEach((cat) => {
        if (categoryImagesCache[cat.id]) subset[cat.id] = categoryImagesCache[cat.id];
      });
      setImages((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(subset);
        if (prevKeys.length === nextKeys.length && prevKeys.every((k) => prev[k] === subset[k])) {
          return prev;
        }
        return subset;
      });
      return;
    }

    fetch(api.products + '?per_page=500')
      .then(r => r.json())
      .then(data => {
        const products = data?.data?.data || [];
        const firstImageByCategory = {};

        products.forEach((product) => {
          const catId = product.category_id;
          const img = resolveProductImage(product);
          if (catId && img && !firstImageByCategory[catId]) {
            firstImageByCategory[catId] = img;
          }
        });

        categoryImagesCache = firstImageByCategory;

        const subset = {};
        filteredCategories.forEach((cat) => {
          if (firstImageByCategory[cat.id]) subset[cat.id] = firstImageByCategory[cat.id];
        });
        setImages((prev) => {
          const prevKeys = Object.keys(prev);
          const nextKeys = Object.keys(subset);
          if (prevKeys.length === nextKeys.length && prevKeys.every((k) => prev[k] === subset[k])) {
            return prev;
          }
          return subset;
        });
      })
      .catch(() => {});
  }, [filteredCategories]);

  if (filteredCategories.length === 0) return null;

  return (
    <section className={`cat-grid-section ${className} ${mode === 'home' ? 'cat-grid-home' : ''}`.trim()}>
      <ScrollReveal className="cat-reveal-header" threshold={0.12}>
        <div className="cat-grid-header">
          <h2 className="cat-grid-title">{title || t('categories.title')}</h2>
          {subtitle !== '' && (
            <p className="cat-grid-sub">{subtitle || t('categories.subtitle')}</p>
          )}
        </div>
      </ScrollReveal>
      <div className="cat-grid">
        {filteredCategories.map((cat, index) => (
          <ScrollReveal
            key={cat.id}
            className="cat-reveal-item"
            delay={index * 110}
            threshold={0.12}
          >
            <div
              className="cat-card"
              onClick={() => navigate('/shop?category_id=' + cat.id)}
            >
              <div className="cat-card-img">
                {images[cat.id] ? (
                  <img src={images[cat.id]} alt={cat.name} />
                ) : (
                  <div className="cat-card-placeholder" />
                )}
                <div className="cat-card-overlay" />
              </div>
              <div className="cat-card-label">
                <span>{getDisplayName(cat)}</span>
                <svg className="cat-arrow" viewBox="0 0 20 20" fill="none">
                  <path d="M4 10h12M11 5l5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
            </div>
          </ScrollReveal>
        ))}
      </div>
      {showSeeMore && (
        <ScrollReveal className="cat-reveal-actions" delay={120} threshold={0.12}>
          <div className="cat-grid-actions">
            <button
              className="cat-see-more-btn"
              onClick={() => navigate('/snow-categories')}
              type="button"
            >
              {t('common.seeMore', 'See more')}
            </button>
          </div>
        </ScrollReveal>
      )}
    </section>
  );
}

export default CategoriesGrid;
