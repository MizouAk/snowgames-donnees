import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, getCategoriesCached } from '../config/api';
import { categoryNameLooksLikeOffers } from '../utils/offersCategory';
import './ShopFilters.css';

const VISIBLE_CATEGORY_COUNT = 4;

function ShopFilters() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [priceRange, setPriceRange] = useState({ min: 0, max: 10000 });
  const [maxPrice, setMaxPrice] = useState(10000);
  const [sortBy, setSortBy] = useState('');

  useEffect(() => {
    // Fetch categories
    const fetchCategories = async () => {
      try {
        const list = await getCategoriesCached();
        setCategories(list || []);
      } catch (err) {
        console.error('Error fetching categories:', err);
      }
    };

    // Fetch price range
    const fetchPriceRange = async () => {
      try {
        const response = await fetch(api.productPriceRange, { credentials: 'include' });
        const json = await response.json();
        if (json.success && json.data) {
          const maxPrice = json.data.max_price;
          setMaxPrice(maxPrice);
          setPriceRange(prev => ({ ...prev, max: maxPrice }));
        }
      } catch (err) {
        console.error('Error fetching price range:', err);
      }
    };

    fetchCategories();
    fetchPriceRange();
  }, []);

  const shopCategories = categories.filter((c) => !categoryNameLooksLikeOffers(c.name));

  // Remove offers categories from the URL (shop no longer lists them here)
  useEffect(() => {
    if (!categories.length) return;
    const offersIds = new Set(
      categories.filter((c) => categoryNameLooksLikeOffers(c.name)).map((c) => String(c.id))
    );
    if (offersIds.size === 0) return;
    const raw = searchParams.get('category_id') || '';
    const parts = raw.split(',').filter(Boolean);
    const next = parts.filter((id) => !offersIds.has(id));
    if (next.length === parts.length) return;
    const params = new URLSearchParams(searchParams);
    if (next.length) params.set('category_id', next.join(','));
    else params.delete('category_id');
    params.delete('page');
    setSearchParams(params);
    setSelectedCategories(next);
  }, [categories, searchParams, setSearchParams]);

  // Load filters from URL on mount
  useEffect(() => {
    const categoryIds = searchParams.get('category_id') || '';
    if (categoryIds) {
      setSelectedCategories(categoryIds.split(',').filter(Boolean));
    }

    const minPrice = searchParams.get('min_price');
    const maxPriceParam = searchParams.get('max_price');
    if (minPrice || maxPriceParam) {
      setPriceRange({
        min: minPrice ? parseInt(minPrice) : 0,
        max: maxPriceParam ? parseInt(maxPriceParam) : maxPrice
      });
    }

    const sort = searchParams.get('sort');
    if (sort) {
      setSortBy(sort);
    }
  }, [maxPrice, searchParams]);

  const handleCategoryToggle = (categoryId) => {
    const updated = selectedCategories.includes(categoryId.toString())
      ? selectedCategories.filter(id => id !== categoryId.toString())
      : [...selectedCategories, categoryId.toString()];

    setSelectedCategories(updated);
    updateURL({ categories: updated });
  };

  const handlePriceChange = (type, value) => {
    const updated = { ...priceRange, [type]: parseInt(value) };
    setPriceRange(updated);
  };

  const applyPriceFilter = () => {
    updateURL({ priceRange });
  };

  const handleSortChange = (value) => {
    setSortBy(value);
    updateURL({ sort: value });
  };

  const updateURL = ({ categories, priceRange: price, sort }) => {
    const params = new URLSearchParams(searchParams);

    // Update categories
    if (categories !== undefined) {
      if (categories.length > 0) {
        params.set('category_id', categories.join(','));
      } else {
        params.delete('category_id');
      }
    }

    // Update price range
    if (price !== undefined) {
      if (price.min > 0) {
        params.set('min_price', price.min);
      } else {
        params.delete('min_price');
      }

      if (price.max < maxPrice) {
        params.set('max_price', price.max);
      } else {
        params.delete('max_price');
      }
    }

    // Update sort
    if (sort !== undefined) {
      if (sort) {
        params.set('sort', sort);
      } else {
        params.delete('sort');
      }
    }

    params.delete('page'); // Reset to first page when filters change
    setSearchParams(params);
  };

  const clearAllFilters = () => {
    setSelectedCategories([]);
    setPriceRange({ min: 0, max: maxPrice });
    setSortBy('');
    setSearchParams({});
  };

  const hasActiveFilters = selectedCategories.length > 0 || priceRange.min > 0 || priceRange.max < maxPrice || sortBy;

  return (
    <div className="shop-filters">
      <div className="filters-header">
        <h3>{t('common.filters')}</h3>
        {hasActiveFilters && (
          <button className="clear-filters-btn" onClick={clearAllFilters}>
            {t('common.clearAll')}
          </button>
        )}
      </div>

      {/* Sort */}
      <div className="filter-section">
        <h4 className="filter-title">{t('common.sortBy')}</h4>
        <select
          className="sort-select"
          value={sortBy}
          onChange={(e) => handleSortChange(e.target.value)}
        >
          <option value="">{t('common.newest')}</option>
          <option value="price_asc">{t('common.priceAsc')}</option>
          <option value="price_desc">{t('common.priceDesc')}</option>
          <option value="popularity">{t('common.popularity')}</option>
          <option value="rating">{t('common.rating')}</option>
        </select>
      </div>

      {/* Price Range */}
      <div className="filter-section">
        <h4 className="filter-title">{t('common.priceRange')}</h4>
        <div className="price-inputs">
          <div className="price-input-group">
            <label>Min</label>
            <input
              type="number"
              value={priceRange.min}
              onChange={(e) => handlePriceChange('min', e.target.value)}
              min="0"
              max={priceRange.max}
            />
          </div>
          <div className="price-input-group">
            <label>Max</label>
            <input
              type="number"
              value={priceRange.max}
              onChange={(e) => handlePriceChange('max', e.target.value)}
              min={priceRange.min}
              max={maxPrice}
            />
          </div>
        </div>
        <div className="price-range-slider">
          <input
            type="range"
            min="0"
            max={maxPrice}
            step="100"
            value={priceRange.min}
            onChange={(e) => handlePriceChange('min', e.target.value)}
            className="range-min"
          />
          <input
            type="range"
            min="0"
            max={maxPrice}
            step="100"
            value={priceRange.max}
            onChange={(e) => handlePriceChange('max', e.target.value)}
            className="range-max"
          />
        </div>
        <div className="price-display">
          {priceRange.min} DH - {priceRange.max} DH
        </div>
        <button className="apply-price-btn" onClick={applyPriceFilter}>
          {t('common.apply')}
        </button>
      </div>

      {/* Categories (offers live on Snow Offers; show 4 first + expand) */}
      <div className="filter-section">
        <h4 className="filter-title">{t('categories.title')}</h4>
        <div className="category-list">
          {(showAllCategories ? shopCategories : shopCategories.slice(0, VISIBLE_CATEGORY_COUNT)).map((category) => (
            <label key={category.id} className="category-checkbox">
              <input
                type="checkbox"
                checked={selectedCategories.includes(category.id.toString())}
                onChange={() => handleCategoryToggle(category.id)}
              />
              <span>{category.name}</span>
              <span className="checkbox-mark"></span>
            </label>
          ))}
        </div>
        {shopCategories.length > VISIBLE_CATEGORY_COUNT && (
          <button
            type="button"
            className="category-expand-btn"
            onClick={() => setShowAllCategories((v) => !v)}
            aria-expanded={showAllCategories}
          >
            <span className="category-expand-icon" aria-hidden>{showAllCategories ? '▲' : '▼'}</span>
            <span className="category-expand-text">
              {showAllCategories ? t('categories.showLess') : t('categories.showMoreCategories', { count: shopCategories.length - VISIBLE_CATEGORY_COUNT })}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

export default ShopFilters;
