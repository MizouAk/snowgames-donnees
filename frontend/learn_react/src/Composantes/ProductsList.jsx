// ProductsList.jsx

import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import CircularProgress from '@mui/material/CircularProgress';
import { useTranslation } from 'react-i18next';
import ProductCard from "../Composantes/ProductCard";
import "./ProductsList.css";
import { api } from "../config/api";

function ProductsList({
  search = '',
  categoryId = '',
  minPrice = '',
  maxPrice = '',
  sortBy = '',
  excludeOffers = false,
  offersOnly = false,
  productCartTarget = 'default',
}) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: 12
  });

  const currentPage = parseInt(searchParams.get('page') || '1');

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        setError(null);

        // Build query string with all filters
        let url = api.products;
        const params = new URLSearchParams();

        if (search) {
          params.append('search', search);
        }
        if (categoryId) {
          params.append('category_id', categoryId);
          console.log('[ProductsList] Filtering by categories:', categoryId);
        }
        if (minPrice) {
          params.append('min_price', minPrice);
        }
        if (maxPrice) {
          params.append('max_price', maxPrice);
        }
        if (sortBy) {
          params.append('sort', sortBy);
        }
        if (excludeOffers) {
          params.append('exclude_offers', '1');
        }
        if (offersOnly) {
          params.append('offers_only', '1');
        }

        params.append('page', currentPage);
        params.append('per_page', 12);

        if (params.toString()) {
          url += `?${params.toString()}`;
        }

        const response = await fetch(url, {
          credentials: 'include' // Include cookies for CORS
        });
        if (!response.ok) {
          throw new Error('Failed to fetch products');
        }
        const json = await response.json();
        setProducts(json.data.data);
        setPagination({
          current_page: json.data.current_page,
          last_page: json.data.last_page,
          total: json.data.total,
          per_page: json.data.per_page
        });
      } catch (err) {
        setError(err.message);
        console.error('Error fetching products:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [search, categoryId, minPrice, maxPrice, sortBy, currentPage, excludeOffers, offersOnly]);

  const handlePageChange = (page) => {
    const params = new URLSearchParams();
    if (search) {
      params.append('search', search);
    }
    if (categoryId) {
      params.append('category_id', categoryId);
    }
    if (minPrice) {
      params.append('min_price', minPrice);
    }
    if (maxPrice) {
      params.append('max_price', maxPrice);
    }
    if (sortBy) {
      params.append('sort', sortBy);
    }
    if (excludeOffers) {
      params.append('exclude_offers', '1');
    }
    if (offersOnly) {
      params.append('offers_only', '1');
    }
    params.append('page', page);
    setSearchParams(params);
    window.scrollTo(0, 0);
  };

  if (loading) return <div className="products-list-loading"><CircularProgress size={42} sx={{ color: '#1e40af' }} /></div>;
  if (error) return <div className="products-list-error">{t('common.error')}: {error}</div>;
  if (products.length === 0) return <div className="products-list-empty">{t('common.noProductsFound')}</div>;

  return (
    <div className="products-section">
      <div className="products-list">
        {products.map(product => (
          <ProductCard key={product.id} product={product} cartTarget={productCartTarget} />
        ))}
      </div>

      {pagination.last_page > 1 && (
        <div className="pagination">
          <button
            className="pagination-prev"
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage === 1}
          >
            &laquo; {t('common.prev')}
          </button>

          {Array.from({ length: pagination.last_page }, (_, i) => i + 1).map((page) => (
            <button
              key={page}
              className={`pagination-btn ${currentPage === page ? 'active' : ''}`}
              onClick={() => handlePageChange(page)}
            >
              {page}
            </button>
          ))}

          <button
            className="pagination-next"
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage === pagination.last_page}
          >
            {t('common.next')} &raquo;
          </button>
        </div>
      )}
    </div>
  );
}

export default ProductsList;
