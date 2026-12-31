import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import './Collections.css'
import { api, getCategoriesCached, resolveProductImage } from '../config/api';

// Skeleton card shown while loading
function SkeletonCard() {
  return (
    <div className="collection-card skeleton-card" aria-hidden="true">
      <div className="collection-img-wrapper skeleton-img"></div>
      <div className="skeleton-text"></div>
    </div>
  );
}

function Collections() {
  const [categories, setCategories] = useState([]);
  const [imagesMap, setImagesMap] = useState({}); // { categoryId: imageUrl }
  const [loadingCats, setLoadingCats] = useState(true);
  const navigate = useNavigate();
  const observerRef = useRef(null);
  const loadedRef = useRef(new Set());

  // Step 1: Fetch categories (fast - just text)
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const list = await getCategoriesCached();
        if (list && Array.isArray(list)) {
          setCategories(list.slice(0, 12));
        }
      } catch (err) {
        console.error('Error fetching categories:', err);
        setCategories([]);
      } finally {
        setLoadingCats(false);
      }
    };
    fetchCategories();
  }, []);

  // Step 2: Progressively load images for each visible category card
  const loadImageForCategory = useCallback(async (categoryId) => {
    if (loadedRef.current.has(categoryId)) return;
    loadedRef.current.add(categoryId);

    try {
      const res = await fetch(
        `${api.products}?category_id=${categoryId}&per_page=1`,
        { credentials: 'include' }
      );
      const data = await res.json();
      const first = data?.data?.data?.[0];
      const img = first ? resolveProductImage(first) : '';
      if (img) {
        setImagesMap(prev => ({ ...prev, [categoryId]: img }));
      }
    } catch {
      // leave skeleton if fail
    }
  }, []);

  // Step 3: IntersectionObserver - load image only when card enters viewport
  useEffect(() => {
    if (categories.length === 0) return;

    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const catId = Number(entry.target.dataset.catId);
            loadImageForCategory(catId);
          }
        });
      },
      { rootMargin: '100px', threshold: 0.1 }
    );

    const cards = document.querySelectorAll('[data-cat-id]');
    cards.forEach(card => observerRef.current.observe(card));

    return () => observerRef.current?.disconnect();
  }, [categories, loadImageForCategory]);

  const handleCategoryClick = (categoryId) => {
    navigate(`/shop?category_id=${categoryId}`);
  };

  return (
    <section className="collections">
      <h2 className="collections-title">Collections Populaires</h2>

      <div className="collections-grid">
        {loadingCats
          ? Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)
          : categories.length === 0
            ? <Box component="p" sx={{ textAlign: 'center', color: '#666', padding: '20px', gridColumn: '1/-1' }}>
                Aucune catégorie disponible
              </Box>
            : categories.map((category) => (
                <div
                  key={category.id}
                  className="collection-card"
                  data-cat-id={category.id}
                  onClick={() => handleCategoryClick(category.id)}
                >
                  <div className={`collection-img-wrapper ${!imagesMap[category.id] ? 'skeleton-img' : ''}`}>
                    {imagesMap[category.id] && (
                      <img
                        src={imagesMap[category.id]}
                        alt={category.name}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                  </div>
                  <p className="collection-name">{category.name}</p>
                </div>
              ))
        }
      </div>
    </section>
  );
}

export default Collections;
