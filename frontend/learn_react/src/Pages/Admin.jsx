/* eslint-disable unicode-bom */
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { Bar, Line, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import 'bootstrap/dist/css/bootstrap.min.css';
import { api, fetchAPI, resolveProductImage } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { categoryNameLooksLikeOffers } from '../utils/offersCategory';
import AdminSidebar from '../Components/admin/AdminSidebar';
import AdminButton from '../Components/admin/AdminButton';
import StatCard from '../Components/admin/StatCard';
import ConfirmModal from '../Components/admin/ConfirmModal';
import ToastStack from '../Components/admin/ToastStack';
import {
  fetchAllAdminOrdersForInsights,
  aggregateUsersFromOrders,
  countPendingOrders,
} from '../utils/adminOrderAggregates';
import {
  modernTooltip,
  animationDefaults,
  monthOverMonthTrend,
  lineAreaGradient,
  barGradient,
} from '../Components/admin/chartDefaults';
import './Admin.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

function Admin() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const rawView = searchParams.get('view');
  const view = ['charts', 'products', 'categories', 'users'].includes(rawView) ? rawView : 'charts';

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [chartStats, setChartStats] = useState(null);
  const [reviewStats, setReviewStats] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    stock: '',
    category_id: '',
    image: null,
    type: '',
    offer_ends_at: '',
  });
  const PC_TYPES = ['motherboard', 'cpu', 'gpu', 'ram', 'psu', 'storage', 'case', 'cooling'];
  const [catShowForm, setCatShowForm] = useState(false);
  const [catEditingId, setCatEditingId] = useState(null);
  const [catFormData, setCatFormData] = useState({ name: '' });
  const [catError, setCatError] = useState(null);

  const [insightOrders, setInsightOrders] = useState([]);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminUsersLoading, setAdminUsersLoading] = useState(false);
  const welcomeRef = useRef(false);
  const [productView, setProductView] = useState('grid');
  const [userMenuFor, setUserMenuFor] = useState(null);
  const [productKebabFor, setProductKebabFor] = useState(null);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const pushToast = useCallback(
    (msg, type = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, message: msg, type }]);
      setTimeout(() => dismissToast(id), 7200);
    },
    [dismissToast]
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'admin') {
      navigate('/403');
    }
  }, [navigate, user, authLoading]);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchAPI(api.adminProducts + '?per_page=500');
      setProducts(data.data?.data || data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch(api.categories);
      const data = await res.json();
      if (res.ok) setCategories(data.data || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const fetchChartStats = useCallback(async () => {
    try {
      const data = await fetchAPI(api.adminChartStats);
      setChartStats(data.data);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const fetchReviewStats = useCallback(async () => {
    try {
      const data = await fetchAPI(api.adminReviewStats);
      setReviewStats(data.data);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (user && user.role === 'admin') {
      fetchProducts();
      fetchCategories();
      fetchChartStats();
      fetchReviewStats();
    }
  }, [user, fetchProducts, fetchCategories, fetchChartStats, fetchReviewStats]);

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    let cancelled = false;
    (async () => {
      try {
        setInsightsLoading(true);
        const list = await fetchAllAdminOrdersForInsights(api.adminOrders);
        if (!cancelled) setInsightOrders(list);
      } catch (e) {
        console.error(e);
        if (!cancelled) setInsightOrders([]);
      } finally {
        if (!cancelled) setInsightsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    let cancelled = false;

    (async () => {
      try {
        setAdminUsersLoading(true);
        const data = await fetchAPI(`${api.adminUsers}?per_page=1000`);
        const rows = data?.data?.data || data?.data || [];
        if (!cancelled) setAdminUsers(Array.isArray(rows) ? rows : []);
      } catch (e) {
        console.error(e);
        if (!cancelled) setAdminUsers([]);
      } finally {
        if (!cancelled) setAdminUsersLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const onDocClick = (e) => {
      const el = e.target;
      if (!(el instanceof Element)) return;
      if (el.closest('.admin-kebab') || el.closest('.admin-user-menu')) return;
      setUserMenuFor(null);
      setProductKebabFor(null);
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'admin' || welcomeRef.current || insightsLoading) return;
    welcomeRef.current = true;
    const key = 'admin_dash_toast_' + new Date().toDateString();
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    const pend = countPendingOrders(insightOrders);
    const low = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
    if (pend > 0) pushToast(t('admin.pendingOrdersToast', { count: pend }), 'warning');
    if (low > 0) pushToast(t('admin.lowStockToast', { count: low }), 'info');
  }, [user, insightsLoading, insightOrders, products, pushToast, t]);

  const handleInputChange = (e) => {
    const { name, value, files } = e.target;
    setFormData((prev) => ({ ...prev, [name]: files ? files[0] : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    const form = new FormData();
    Object.entries(formData).forEach(([key, val]) => {
      if (key === 'offer_ends_at') return;
      if (val !== null && val !== '') form.append(key, val);
    });
    form.append('offer_ends_at', formData.offer_ends_at || '');
    form.append('is_pc_component', formData.type ? '1' : '0');
    if (editingId) form.append('_method', 'PUT');
    try {
      const url = editingId ? api.updateProduct(editingId) : api.adminProducts;
      const data = await fetchAPI(url, { method: 'POST', body: form });
      setMessage({ type: 'success', text: data.message || 'Product saved successfully' });
      pushToast(data.message || t('admin.productSavedToast'), 'success');
      setShowForm(false);
      setEditingId(null);
      setFormData({
        name: '',
        description: '',
        price: '',
        stock: '',
        category_id: '',
        image: null,
        type: '',
        offer_ends_at: '',
      });
      fetchProducts();
    } catch (err) {
      console.error(err);
      setMessage({ type: 'error', text: err.message || 'Failed to save product' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (product) => {
    setEditingId(product.id);
    setFormData({
      name: product.name,
      description: product.description || '',
      price: product.price,
      stock: product.stock,
      category_id: product.category_id,
      image: null,
      type: product.type || '',
      offer_ends_at: product.offer_ends_at ? new Date(product.offer_ends_at).toISOString().slice(0, 16) : '',
    });
    setShowForm(true);
  };

  const runDeleteProduct = async (id) => {
    try {
      await fetchAPI(api.deleteProduct(id), { method: 'DELETE' });
      fetchProducts();
      pushToast(t('admin.productDeletedToast'), 'success');
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = (id) => {
    setConfirm({
      title: t('admin.confirmDelete'),
      message: t('admin.confirmDeleteProduct'),
      variant: 'danger',
      confirmLabel: t('admin.deleteProduct'),
      onConfirm: () => runDeleteProduct(id),
    });
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({ name: '', description: '', price: '', stock: '', category_id: '', image: null, type: '', offer_ends_at: '' });
  };

  const resetCatForm = () => {
    setCatShowForm(false);
    setCatEditingId(null);
    setCatFormData({ name: '' });
    setCatError(null);
  };

  const handleCatSubmit = async (e) => {
    e.preventDefault();
    setCatError(null);
    try {
      const url = catEditingId ? api.updateCategory(catEditingId) : api.adminCategories;
      const method = catEditingId ? 'PUT' : 'POST';
      await fetchAPI(url, {
        method,
        body: JSON.stringify(catFormData),
      });
      resetCatForm();
      fetchCategories();
      pushToast(t('admin.categorySavedToast'), 'success');
    } catch (err) {
      setCatError(err.message || 'Network error');
    }
  };

  const handleCatEdit = (cat) => {
    setCatEditingId(cat.id);
    setCatFormData({ name: cat.name });
    setCatShowForm(true);
  };

  const runDeleteCategory = async (id) => {
    try {
      await fetchAPI(api.deleteCategory(id), { method: 'DELETE' });
      fetchCategories();
      pushToast(t('admin.categoryDeletedToast'), 'success');
    } catch (err) {
      console.error(err);
    }
  };

  const handleCatDelete = (id) => {
    setConfirm({
      title: t('admin.confirmDelete'),
      message: t('admin.confirmDeleteCategory'),
      variant: 'danger',
      confirmLabel: t('admin.deleteCategory'),
      onConfirm: () => runDeleteCategory(id),
    });
  };

  const monthlyOrders = chartStats?.monthly_orders || new Array(12).fill(0);
  const monthlyRevenue = chartStats?.monthly_revenue || new Array(12).fill(0);
  const orderMom = monthOverMonthTrend(monthlyOrders);
  const revenueMom = monthOverMonthTrend(monthlyRevenue);
  const trendOrders = { dir: orderMom.dir, pct: orderMom.pct };

  const userAggregates = useMemo(() => aggregateUsersFromOrders(insightOrders), [insightOrders]);
  const userRoleFilterOptions = useMemo(
    () => [
      { value: 'all', label: t('admin.filterAllUsers', 'All') },
      { value: 'admin', label: t('admin.filterAdmin', 'Admin') },
      { value: 'client', label: t('admin.filterClient', 'Client') },
      { value: 'with_orders', label: t('admin.filterWithOrders', 'With orders') },
      { value: 'without_orders', label: t('admin.filterWithoutOrders', 'Without orders') },
      { value: 'most_canceled', label: t('admin.filterMostCanceled', 'Most canceled') },
    ],
    [t]
  );
  const filteredUsers = useMemo(() => {
    let rows = [...adminUsers];
    const q = userSearch.trim().toLowerCase();
    if (q) rows = rows.filter((r) => (r.name || '').toLowerCase().includes(q) || (r.email || '').toLowerCase().includes(q));
    if (roleFilter === 'admin') {
      rows = rows.filter((r) => (r.role || '').toLowerCase() === 'admin');
    } else if (roleFilter === 'client') {
      rows = rows.filter((r) => {
        const role = (r.role || '').toLowerCase();
        return role === 'client' || role === 'customer' || role === 'user';
      });
    } else if (roleFilter === 'with_orders') {
      rows = rows.filter((r) => Number(r.orderCount || 0) > 0);
    } else if (roleFilter === 'without_orders') {
      rows = rows.filter((r) => Number(r.orderCount || 0) === 0);
    } else if (roleFilter === 'most_canceled') {
      rows = rows
        .filter((r) => Number(r.cancelledCount || 0) > 0)
        .sort((a, b) => {
          const byCanceled = Number(b.cancelledCount || 0) - Number(a.cancelledCount || 0);
          if (byCanceled !== 0) return byCanceled;
          return Number(b.orderCount || 0) - Number(a.orderCount || 0);
        });
    }
    return rows;
  }, [adminUsers, userSearch, roleFilter]);

  const copyEmail = useCallback(
    async (email) => {
      if (!email) return;
      try {
        await navigator.clipboard.writeText(email);
        pushToast(t('admin.emailCopied'), 'success');
      } catch {
        pushToast(t('common.error'), 'danger');
      }
    },
    [pushToast, t]
  );

  const userInitials = (name) => {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
    return (name?.[0] || '?').toUpperCase();
  };

  const rolePillClass = (role) => {
    const r = (role || '').toLowerCase();
    if (r === 'admin') return 'admin-role-pill admin-role-pill--admin';
    if (r === 'customer' || r === 'user') return 'admin-role-pill admin-role-pill--customer';
    return 'admin-role-pill admin-role-pill--other';
  };

  const roleDisplay = (role) => {
    const r = (role || '').toLowerCase();
    if (r === 'admin') return t('admin.roleAdmin');
    if (r === 'client' || r === 'customer' || r === 'user') return t('admin.roleCustomer');
    return role || '—';
  };

  const topCustomers = useMemo(() => userAggregates.slice(0, 5), [userAggregates]);
  const podium = useMemo(() => (chartStats?.top_products || []).slice(0, 3), [chartStats]);
  const statsBooting = !chartStats || !reviewStats;

  if (!user || user.role !== 'admin') return null;

  const selectedCategory = categories.find((c) => String(c.id) === String(formData.category_id));
  const isOffersCategorySelected = Boolean(selectedCategory && categoryNameLooksLikeOffers(selectedCategory.name));

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const topProducts = (chartStats?.top_products || []).map((p) => [p.name, p.total_qty]);
  const ratingDist = reviewStats?.rating_distribution || {};
  const ratingValues = ['1', '2', '3', '4', '5'].map((r) => ratingDist[r] || 0);
  const pmBreak = chartStats?.payment_method_breakdown || { cod: 0, online: 0, unspecified: 0 };
  const paymentMethodValues = [pmBreak.cod || 0, pmBreak.online || 0, pmBreak.unspecified || 0];

  const baseScales = (yLabel) => ({
    y: {
      ticks: { color: '#94a3b8', callback: (v) => (yLabel ? `${v} MAD` : v) },
      grid: { color: 'rgba(148,163,184,0.12)', drawBorder: false },
      border: { display: false },
    },
    x: {
      ticks: { color: '#94a3b8' },
      grid: { color: 'rgba(148,163,184,0.08)', drawBorder: false },
      border: { display: false },
    },
  });

  const chartCommon = {
    responsive: true,
    maintainAspectRatio: true,
    animation: animationDefaults,
    plugins: {
      legend: { display: false },
      tooltip: modernTooltip,
    },
  };

  const barOpts = (yLabel) => ({
    ...chartCommon,
    scales: baseScales(yLabel),
  });

  const lineOpts = (yLabel) => ({
    ...chartCommon,
    scales: baseScales(yLabel),
    elements: { line: { tension: 0.42 } },
  });

  const doughOpts = {
    ...chartCommon,
    plugins: {
      ...chartCommon.plugins,
      legend: {
        position: 'bottom',
        labels: { color: '#94a3b8', padding: 14, usePointStyle: true },
      },
    },
    cutout: '58%',
  };

  const lowStockProducts = products.filter((p) => p.stock > 0 && p.stock <= 5);
  const pendingCount = countPendingOrders(insightOrders);

  return (
    <div className="admin-shell">
      <AdminSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
        active={view === 'charts' || view === 'products' || view === 'categories' || view === 'users' ? view : 'charts'}
        user={user}
        t={t}
        navigate={navigate}
        badges={{ orders: pendingCount, lowStock: lowStockProducts.length }}
      />

      <div className="admin-shell__main">
        {view === 'charts' && (
          <>
            <header className="admin-page-head">
              <div>
                <h1 className="admin-page-head__title">{t('admin.statistics')}</h1>
                <p className="admin-page-head__sub">{t('admin.storeOverview')}</p>
              </div>
            </header>

            {(pendingCount > 0 || lowStockProducts.length > 0) && (
              <div className="admin-hint-strip">
                {pendingCount > 0 && (
                  <button
                    type="button"
                    className="admin-hint-chip admin-hint-chip--warn"
                    onClick={() => navigate('/admin/orders')}
                  >
                    <i className="fas fa-clock" aria-hidden />
                    {t('admin.pendingOrdersBadge', { count: pendingCount })}
                  </button>
                )}
                {lowStockProducts.length > 0 && (
                  <span className="admin-hint-chip admin-hint-chip--muted">
                    <i className="fas fa-boxes" aria-hidden />
                    {t('admin.lowStockToast', { count: lowStockProducts.length })}
                  </span>
                )}
              </div>
            )}

            <div className="admin-stat-grid">
              <StatCard
                iconClass="fas fa-cubes"
                tone="blue"
                value={loading ? '…' : products.length}
                label={t('admin.products')}
                loading={loading && products.length === 0}
              />
              <StatCard
                iconClass="fas fa-folder"
                tone="green"
                value={categories.length}
                label={t('admin.categories')}
              />
              <StatCard
                iconClass="fas fa-ban"
                tone="red"
                value={products.filter((p) => p.stock === 0).length}
                label={t('admin.outOfStock')}
              />
              <StatCard
                iconClass="fas fa-exclamation-triangle"
                tone="orange"
                value={lowStockProducts.length}
                label={t('common.lowStock')}
              />
              <StatCard
                iconClass="fas fa-shopping-bag"
                tone="purple"
                value={chartStats?.total_orders ?? '—'}
                label={t('admin.orders')}
                trend={trendOrders}
                trendLabels={{ up: t('admin.trendUp'), down: t('admin.trendDown'), flat: t('admin.trendNeutral') }}
                loading={statsBooting}
              />
              <StatCard
                iconClass="fas fa-star-half-alt"
                tone="slate"
                value={reviewStats?.total_reviews ?? '—'}
                label={t('admin.reviews')}
                loading={statsBooting}
              />
              <StatCard
                iconClass="fas fa-chart-bar"
                tone="blue"
                value={reviewStats?.global_average ?? '—'}
                label={t('admin.avgRating')}
                loading={statsBooting}
              />
            </div>

            <div className="admin-dash-section">
              <p className="admin-dash-section__label">{t('admin.insightsSection')}</p>
            </div>
            <div className="admin-insight-row">
              <div className="admin-panel">
                <div className="admin-panel__head">
                  <h2 className="admin-panel__title">{t('admin.topCustomers')}</h2>
                  <p className="admin-panel__sub">{t('admin.topCustomersSub')}</p>
                </div>
                <div className="admin-panel__body p-0">
                  {insightsLoading ? (
                    <div className="table-loading">
                      <CircularProgress size={36} sx={{ color: '#3b82f6' }} />
                    </div>
                  ) : topCustomers.length === 0 ? (
                    <div className="admin-empty">
                      <div className="admin-empty__icon">
                        <i className="fas fa-user-friends" />
                      </div>
                      <p className="mb-0">{t('admin.noCustomerInsights')}</p>
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th className="ps-4">{t('admin.colName')}</th>
                            <th>{t('admin.colOrders')}</th>
                            <th className="pe-4 text-end">{t('admin.colSpent')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topCustomers.map((row) => (
                            <tr key={row.id}>
                              <td className="ps-4">
                                <div className="fw-semibold">{row.name}</div>
                                <div className="small text-muted">{row.email}</div>
                              </td>
                              <td>{row.orderCount}</td>
                              <td className="pe-4 text-end fw-semibold">{row.totalSpent.toFixed(2)} MAD</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="admin-panel">
                <div className="admin-panel__head">
                  <h2 className="admin-panel__title">{t('admin.bestSelling')}</h2>
                  <p className="admin-panel__sub">{t('admin.bestSellingSub')}</p>
                </div>
                <div className="admin-panel__body">
                  {podium.length === 0 ? (
                    <div className="admin-empty">
                      <div className="admin-empty__icon">
                        <i className="fas fa-chart-line" />
                      </div>
                      <p className="mb-0">{t('admin.noChartData')}</p>
                    </div>
                  ) : (
                    <div className="admin-podium">
                      {podium.map((p, idx) => (
                        <div key={p.name} className="admin-podium__card">
                          <div className={`admin-podium__rank admin-podium__rank--${idx + 1}`}>
                            {t('admin.rankTop', { n: idx + 1 })}
                          </div>
                          <p className="admin-podium__name">{p.name}</p>
                          <p className="admin-podium__meta mb-0">
                            {p.total_qty} {t('admin.unitsSold')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {lowStockProducts.length > 0 && (
              <div className="low-stock-section">
                <div className="low-stock-header">
                  <h2 className="low-stock-title">{t('admin.lowStockWarnings')}</h2>
                  <p className="low-stock-subtitle">{t('admin.needsRestocking', { count: lowStockProducts.length })}</p>
                </div>
                <div className="low-stock-grid">
                  {lowStockProducts
                    .sort((a, b) => a.stock - b.stock)
                    .map((product) => (
                      <div key={product.id} className="low-stock-card">
                        <div className="low-stock-card-header">
                          {resolveProductImage(product) && (
                            <img
                              src={resolveProductImage(product)}
                              alt={product.name}
                              className="low-stock-img"
                              onError={(e) => {
                                e.currentTarget.hidden = true;
                              }}
                            />
                          )}
                          <div className="low-stock-info">
                            <h4>{product.name}</h4>
                            <p className="low-stock-category">{product.category?.name || 'N/A'}</p>
                          </div>
                        </div>
                        <div className="low-stock-footer">
                          <div className="stock-indicator">
                            <span className={`stock-badge ${product.stock <= 2 ? 'critical' : 'warning'}`}>
                              {t('admin.onlyLeft', { count: product.stock })}
                            </span>
                          </div>
                          <AdminButton variant="primary" iconClass="fas fa-edit" className="btn-sm py-1" onClick={() => handleEdit(product)}>
                            {t('admin.restock')}
                          </AdminButton>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="admin-dash-section">
              <p className="admin-dash-section__label">{t('admin.chartsSection')}</p>
            </div>
            <div className="admin-charts-grid admin-charts-grid--bento">
              {topProducts.length > 0 ? (
                <div className="admin-chart-surface admin-charts-grid__full">
                  <div className="admin-chart-surface__head">
                    <h3 className="admin-chart-surface__title">{t('admin.mostOrderedProducts')}</h3>
                    <p className="admin-chart-surface__desc">{t('admin.chartMostOrderedDesc')}</p>
                  </div>
                  <Bar
                    data={{
                      labels: topProducts.map(([n]) => (n.length > 22 ? `${n.slice(0, 20)}…` : n)),
                      datasets: [
                        {
                          data: topProducts.map(([, v]) => v),
                          borderRadius: 10,
                          borderSkipped: false,
                          maxBarThickness: 48,
                          backgroundColor: (ctx) => {
                            const { chart } = ctx;
                            const { ctx: c, chartArea } = chart;
                            if (!chartArea) return 'rgba(59,130,246,0.85)';
                            return barGradient(c, chartArea, 'rgba(59,130,246,0.95)', 'rgba(37,99,235,0.25)');
                          },
                        },
                      ],
                    }}
                    options={barOpts(false)}
                  />
                </div>
              ) : (
                <div className="admin-chart-surface admin-charts-grid__full">
                  <div className="admin-empty text-secondary">
                    <i className="fas fa-chart-bar admin-empty__icon" />
                    <p>{t('admin.noChartData')}</p>
                  </div>
                </div>
              )}

              <div className="admin-chart-surface">
                <div className="admin-chart-surface__head">
                  <h3 className="admin-chart-surface__title">{t('admin.ordersPerMonth')}</h3>
                  <p className="admin-chart-surface__desc">{t('admin.chartOrdersMonthDesc', { year: chartStats?.year || new Date().getFullYear() })}</p>
                </div>
                <Line
                  data={{
                    labels: monthNames,
                    datasets: [
                      {
                        data: monthlyOrders,
                        borderColor: '#34d399',
                        backgroundColor: (context) => {
                          const { chart } = context;
                          const { ctx, chartArea } = chart;
                          if (!chartArea) return 'rgba(16,185,129,0.15)';
                          return lineAreaGradient(ctx, chartArea, 'rgba(52,211,153,0.35)', 'rgba(16,185,129,0.02)');
                        },
                        fill: true,
                        tension: 0.42,
                        pointRadius: 4,
                        pointBackgroundColor: '#10b981',
                        pointBorderColor: '#ecfdf5',
                        pointBorderWidth: 2,
                        borderWidth: 2,
                      },
                    ],
                  }}
                  options={lineOpts(false)}
                />
              </div>

              <div className="admin-chart-surface admin-charts-grid__full">
                <div className="admin-chart-surface__head">
                  <h3 className="admin-chart-surface__title">{t('admin.monthlyRevenue')}</h3>
                  <p className="admin-chart-surface__desc">{t('admin.chartRevenueDesc')}</p>
                </div>
                <Bar
                  data={{
                    labels: monthNames,
                    datasets: [
                      {
                        data: monthlyRevenue,
                        borderRadius: 10,
                        borderSkipped: false,
                        maxBarThickness: 36,
                        backgroundColor: (ctx) => {
                          const { chart } = ctx;
                          const { ctx: c, chartArea } = chart;
                          if (!chartArea) return 'rgba(139,92,246,0.85)';
                          return barGradient(c, chartArea, 'rgba(167,139,250,0.95)', 'rgba(109,40,217,0.2)');
                        },
                      },
                    ],
                  }}
                  options={barOpts(true)}
                />
                {(revenueMom.pct !== null || revenueMom.dir !== 'flat') && (
                  <p className="small text-secondary mt-2 mb-0">
                    <span className={`me-1 ${revenueMom.dir === 'up' ? 'text-success' : revenueMom.dir === 'down' ? 'text-danger' : 'text-muted'}`}>
                      {revenueMom.dir === 'up' ? '↑' : revenueMom.dir === 'down' ? '↓' : '→'}
                    </span>
                    {t('admin.revenueMomHint')}
                  </p>
                )}
              </div>

              <div className="admin-chart-surface">
                <div className="admin-chart-surface__head">
                  <h3 className="admin-chart-surface__title">{t('admin.paymentMethodChartTitle')}</h3>
                  <p className="admin-chart-surface__desc">{t('admin.paymentMethodChartDesc')}</p>
                </div>
                <Doughnut
                  data={{
                    labels: [
                      t('admin.paymentChartCod'),
                      t('admin.paymentChartCard'),
                      t('admin.paymentChartOther'),
                    ],
                    datasets: [
                      {
                        data: paymentMethodValues,
                        backgroundColor: ['#0d9488', '#3b82f6', '#64748b'],
                        borderWidth: 2,
                        borderColor: '#0f172a',
                        hoverOffset: 6,
                      },
                    ],
                  }}
                  options={doughOpts}
                />
              </div>

              <div className="admin-chart-surface">
                <div className="admin-chart-surface__head">
                  <h3 className="admin-chart-surface__title">{t('admin.ratingDistribution', { count: reviewStats?.total_reviews ?? 0 })}</h3>
                  <p className="admin-chart-surface__desc">{t('admin.chartRatingDesc')}</p>
                </div>
                <Doughnut
                  data={{
                    labels: ['1★', '2★', '3★', '4★', '5★'],
                    datasets: [
                      {
                        data: ratingValues,
                        backgroundColor: ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6'],
                        borderWidth: 2,
                        borderColor: '#0f172a',
                        hoverOffset: 6,
                      },
                    ],
                  }}
                  options={doughOpts}
                />
              </div>

              {reviewStats?.top_products?.length > 0 && (
                <div className="admin-chart-surface">
                  <div className="admin-chart-surface__head">
                    <h3 className="admin-chart-surface__title">{t('admin.topRatedProducts')}</h3>
                    <p className="admin-chart-surface__desc">{t('admin.chartTopRatedDesc')}</p>
                  </div>
                  <Bar
                    data={{
                      labels: reviewStats.top_products.map((p) => (p.name.length > 20 ? `${p.name.slice(0, 18)}…` : p.name)),
                      datasets: [
                        {
                          data: reviewStats.top_products.map((p) => parseFloat(p.avg_rating)),
                          borderRadius: 10,
                          borderSkipped: false,
                          maxBarThickness: 40,
                          backgroundColor: (ctx) => {
                            const { chart } = ctx;
                            const { ctx: c, chartArea } = chart;
                            if (!chartArea) return 'rgba(234,179,8,0.85)';
                            return barGradient(c, chartArea, 'rgba(250,204,21,0.95)', 'rgba(202,138,4,0.2)');
                          },
                        },
                      ],
                    }}
                    options={{
                      ...barOpts(false),
                      scales: {
                        ...barOpts(false).scales,
                        y: { ...barOpts(false).scales.y, min: 0, max: 5 },
                      },
                    }}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {view === 'users' && (
          <>
            <header className="admin-page-head">
              <div>
                <h1 className="admin-page-head__title">{t('admin.users')}</h1>
                <p className="admin-page-head__sub">{t('admin.usersPageSub')}</p>
              </div>
            </header>

            <div className="products-table-card mb-3">
              <div className="table-card-header flex-wrap gap-3">
                <h2 className="mb-0">{t('admin.usersList')}</h2>
                <Box className="admin-toolbar__filters" sx={{ marginLeft: 'auto' }}>
                  <div className="admin-field admin-field--grow">
                    <i className="fas fa-search" aria-hidden />
                    <input
                      type="search"
                      placeholder={t('admin.searchUsers')}
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label={t('admin.colRole')}>
                      {userRoleFilterOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </Box>
              </div>
              {adminUsersLoading ? (
                <div className="table-loading">
                  <CircularProgress size={40} sx={{ color: '#3b82f6' }} />
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="admin-empty py-5">
                  <i className="fas fa-users admin-empty__icon" />
                  <p className="mb-0">{t('admin.noUsersMatch')}</p>
                </div>
              ) : (
                <div className="table-scroll admin-users-table-wrap">
                  <table className="admin-users-table">
                    <thead>
                      <tr>
                        <th>{t('admin.colName')}</th>
                        <th>{t('admin.colRole')}</th>
                        <th>{t('admin.colOrders')}</th>
                        <th>{t('admin.colSpent')}</th>
                        <Box component="th" className="admin-users-actions-head" sx={{ width: 72 }} aria-label={t('admin.quickActions')}>
                          <span className="visually-hidden">{t('admin.quickActions')}</span>
                        </Box>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((row) => (
                        <tr key={row.id}>
                          <td data-label={t('admin.colName')}>
                            <div className="admin-user-cell">
                              <div className="admin-user-avatar">{userInitials(row.name)}</div>
                              <Box sx={{ minWidth: 0 }}>
                                <Box sx={{ fontWeight: 700, color: 'var(--admin-text)' }}>{row.name}</Box>
                                <Box sx={{ fontSize: 13, color: 'var(--admin-muted)', marginTop: 0.25 }}>{row.email}</Box>
                              </Box>
                            </div>
                          </td>
                          <td data-label={t('admin.colRole')}>
                            <span className={rolePillClass(row.role)}>{roleDisplay(row.role)}</span>
                          </td>
                          <Box component="td" data-label={t('admin.colOrders')} sx={{ fontWeight: 600 }}>{row.orderCount}</Box>
                          <Box component="td" data-label={t('admin.colSpent')} sx={{ fontWeight: 800 }}>{row.totalSpent.toFixed(2)} MAD</Box>
                          <Box component="td" data-label={t('admin.quickActions')} sx={{ position: 'relative' }}>
                            <div className="admin-user-menu">
                              <button
                                type="button"
                                className="admin-kebab__btn"
                                aria-expanded={userMenuFor === row.id}
                                aria-haspopup="true"
                                aria-label={t('admin.quickActions')}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setUserMenuFor((cur) => (cur === row.id ? null : row.id));
                                }}
                              >
                                <i className="fas fa-ellipsis-h" aria-hidden />
                              </button>
                              {userMenuFor === row.id ? (
                                <div className="admin-kebab__menu">
                                  <button type="button" onClick={() => copyEmail(row.email)}>
                                    <i className="fas fa-copy" aria-hidden />
                                    {t('admin.copyEmail')}
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </Box>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {view === 'products' && (
          <>
            <header className="admin-page-head">
              <div>
                <h1 className="admin-page-head__title">{t('admin.productManagement')}</h1>
                <p className="admin-page-head__sub">{t('admin.totalProductsCount', { count: products.length })}</p>
              </div>
              <AdminButton
                variant="primary"
                iconClass="fas fa-plus"
                onClick={() => {
                  setShowForm(true);
                  setEditingId(null);
                  setFormData({ name: '', description: '', price: '', stock: '', category_id: '', image: null, type: '', offer_ends_at: '' });
                }}
              >
                {t('admin.addProduct')}
              </AdminButton>
            </header>

            {showForm && (
              <div className="admin-modal-backdrop" onClick={resetForm}>
                <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <h2>{editingId ? t('admin.editProduct') : t('admin.newProduct')}</h2>
                    <button type="button" className="modal-close" onClick={resetForm}>
                      &times;
                    </button>
                  </div>
                  {message && <div className={`message ${message.type}`}>{message.text}</div>}
                  <form className="product-form" onSubmit={handleSubmit}>
                    <div className="form-grid">
                      <div className="form-field">
                        <label>{t('admin.productName')}</label>
                        <input type="text" name="name" placeholder="e.g. Mechanical RGB Keyboard" value={formData.name} onChange={handleInputChange} required />
                      </div>
                      <div className="form-field">
                        <label>{t('admin.colCategory')}</label>
                        <select name="category_id" value={formData.category_id} onChange={handleInputChange} required>
                          <option value="">Select...</option>
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label>{t('admin.priceMad')}</label>
                        <input type="number" name="price" placeholder="0.00" value={formData.price} onChange={handleInputChange} step="0.01" required />
                      </div>
                      <div className="form-field">
                        <label>{t('admin.stockLabel')}</label>
                        <input type="number" name="stock" placeholder="0" value={formData.stock} onChange={handleInputChange} required />
                      </div>
                      <div className="form-field">
                        <label>PC Builder Type (optional)</label>
                        <select name="type" value={formData.type} onChange={handleInputChange}>
                          <option value="">Not a PC component</option>
                          {PC_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </div>
                      {isOffersCategorySelected && (
                        <div className="form-field form-field-full">
                          <label>{t('admin.offerEndsAt')}</label>
                          <input type="datetime-local" name="offer_ends_at" value={formData.offer_ends_at} onChange={handleInputChange} />
                          <p className="form-hint">{t('admin.offerEndsAtHint')}</p>
                        </div>
                      )}
                    </div>
                    <div className="form-field form-field-full">
                      <label>{t('admin.description')}</label>
                      <textarea name="description" placeholder="Product description..." value={formData.description} onChange={handleInputChange} rows={3} />
                    </div>
                    <div className="form-field form-field-full">
                      <label>{t('admin.productImage')}</label>
                      <input type="file" name="image" accept="image/*" onChange={handleInputChange} />
                      {formData.image && <p className="file-name">&#10003; {formData.image.name}</p>}
                    </div>
                    <div className="form-actions">
                      <button type="button" className="btn-cancel" onClick={resetForm}>
                        {t('common.cancel')}
                      </button>
                      <button type="submit" className="btn-save" disabled={submitting}>
                        {submitting ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : editingId ? t('admin.saveChanges') : t('admin.create')}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            <div className="products-table-card">
              <div className="table-card-header flex-wrap gap-3">
                <h2 className="mb-0">{t('admin.productsList')}</h2>
                <div className="admin-seg" role="group" aria-label={t('admin.productsList')}>
                  <button
                    type="button"
                    className={`admin-seg__btn${productView === 'grid' ? ' is-on' : ''}`}
                    onClick={() => setProductView('grid')}
                  >
                    <i className="fas fa-th-large me-1" aria-hidden />
                    {t('admin.viewGrid')}
                  </button>
                  <button
                    type="button"
                    className={`admin-seg__btn${productView === 'table' ? ' is-on' : ''}`}
                    onClick={() => setProductView('table')}
                  >
                    <i className="fas fa-list me-1" aria-hidden />
                    {t('admin.viewTable')}
                  </button>
                </div>
              </div>
              {loading ? (
                <div className="table-loading">
                  <CircularProgress size={40} sx={{ color: '#3b82f6' }} />
                </div>
              ) : products.length === 0 ? (
                <div className="admin-empty py-5">
                  <i className="fas fa-box-open admin-empty__icon" />
                  <p className="mb-0">{t('admin.noProductsYet')}</p>
                </div>
              ) : productView === 'grid' ? (
                <div className="admin-product-grid">
                  {products.map((product) => (
                    <article key={product.id} className="admin-product-card">
                      <div className="admin-product-card__row">
                        <div className="admin-product-card__media">
                          {resolveProductImage(product) ? (
                            <img
                              src={resolveProductImage(product)}
                              alt={product.name}
                              onError={(e) => {
                                e.currentTarget.hidden = true;
                              }}
                            />
                          ) : (
                            <div className="admin-product-card__media-placeholder" aria-hidden>
                              <i className="fas fa-image" />
                            </div>
                          )}
                        </div>
                        <div className="admin-product-card__body">
                          <h3 className="admin-product-card__title">{product.name}</h3>
                          <div className="admin-product-card__meta">
                            <span className="cat-badge">{product.category?.name || 'N/A'}</span>
                            <span className="admin-product-card__id">#{product.id}</span>
                          </div>
                          <span className={'stock-badge ' + (product.stock === 0 ? 'stock-out' : product.stock <= 5 ? 'stock-low' : 'stock-ok')}>
                            {product.stock === 0 ? t('admin.outOfStock') : t('admin.units', { count: product.stock })}
                          </span>
                        </div>
                        <div className="admin-product-card__aside">
                          <span className="admin-product-card__price">{parseFloat(product.price).toFixed(2)} MAD</span>
                          <div className="admin-kebab">
                            <button
                              type="button"
                              className="admin-kebab__btn"
                              aria-expanded={productKebabFor === product.id}
                              aria-label={t('admin.quickActions')}
                              onClick={(e) => {
                                e.stopPropagation();
                                setProductKebabFor((cur) => (cur === product.id ? null : product.id));
                              }}
                            >
                              <i className="fas fa-ellipsis-h" aria-hidden />
                            </button>
                            {productKebabFor === product.id ? (
                              <div className="admin-kebab__menu">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProductKebabFor(null);
                                    handleEdit(product);
                                  }}
                                >
                                  <i className="fas fa-edit" aria-hidden />
                                  {t('common.edit')}
                                </button>
                                <button
                                  type="button"
                                  className="danger"
                                  onClick={() => {
                                    setProductKebabFor(null);
                                    handleDelete(product.id);
                                  }}
                                >
                                  <i className="fas fa-trash-alt" aria-hidden />
                                  {t('common.delete')}
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="products-table">
                    <thead>
                      <tr>
                        <th>{t('admin.colProduct')}</th>
                        <th>{t('admin.colCategory')}</th>
                        <th>{t('admin.colPrice')}</th>
                        <th>{t('admin.colStock')}</th>
                        <th>{t('admin.colActions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map((product) => (
                        <tr key={product.id}>
                          <td>
                            <div className="product-cell">
                              {resolveProductImage(product) && (
                                <img
                                  className="product-thumb"
                                  src={resolveProductImage(product)}
                                  alt={product.name}
                                  onError={(e) => {
                                    e.currentTarget.hidden = true;
                                  }}
                                />
                              )}
                              <div>
                                <p className="product-name">{product.name}</p>
                                <p className="product-id">ID #{product.id}</p>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="cat-badge">{product.category?.name || 'N/A'}</span>
                          </td>
                          <td className="price-cell">{parseFloat(product.price).toFixed(2)} MAD</td>
                          <td>
                            <span className={'stock-badge ' + (product.stock === 0 ? 'stock-out' : product.stock <= 5 ? 'stock-low' : 'stock-ok')}>
                              {product.stock === 0 ? t('admin.outOfStock') : t('admin.units', { count: product.stock })}
                            </span>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button type="button" className="btn-edit" onClick={() => handleEdit(product)}>
                                <i className="fas fa-edit me-1" aria-hidden />
                                {t('common.edit')}
                              </button>
                              <button type="button" className="btn-delete" onClick={() => handleDelete(product.id)} aria-label="Delete">
                                <i className="fas fa-trash-alt" aria-hidden />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {view === 'categories' && (
          <>
            <header className="admin-page-head">
              <div>
                <h1 className="admin-page-head__title">{t('admin.categoryManagement')}</h1>
                <p className="admin-page-head__sub">{t('admin.totalCategoriesCount', { count: categories.length })}</p>
              </div>
              <AdminButton
                variant="primary"
                iconClass="fas fa-plus"
                onClick={() => {
                  setCatShowForm(true);
                  setCatEditingId(null);
                  setCatFormData({ name: '' });
                }}
              >
                {t('admin.addCategory')}
              </AdminButton>
            </header>

            {catShowForm && (
              <div className="admin-modal-backdrop" onClick={resetCatForm}>
                <Box className="admin-modal" sx={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <h2>{catEditingId ? t('admin.editCategory') : t('admin.addCategory')}</h2>
                    <button type="button" className="modal-close" onClick={resetCatForm}>
                      &times;
                    </button>
                  </div>
                  <form className="product-form" onSubmit={handleCatSubmit}>
                    <div className="form-field form-field-full">
                      <label>{t('admin.categoryName')}</label>
                      <input
                        type="text"
                        value={catFormData.name}
                        onChange={(e) => setCatFormData({ name: e.target.value })}
                        placeholder="e.g. Keyboards"
                        required
                        minLength={2}
                      />
                    </div>
                    {catError && (
                      <Box component="p" sx={{ color: '#ef4444', fontSize: '13px', margin: '0 0 8px' }}>
                        {catError}
                      </Box>
                    )}
                    <div className="form-actions">
                      <button type="button" className="btn-cancel" onClick={resetCatForm}>
                        {t('common.cancel')}
                      </button>
                      <button type="submit" className="btn-save">
                        {catEditingId ? t('admin.saveChanges') : t('admin.create')}
                      </button>
                    </div>
                  </form>
                </Box>
              </div>
            )}

            <div className="products-table-card">
              <div className="table-card-header">
                <h2>{t('admin.categoriesList')}</h2>
              </div>
              {categories.length === 0 ? (
                <div className="admin-empty py-5">
                  <i className="fas fa-folder-open admin-empty__icon" />
                  <p className="mb-0">{t('admin.noCategoriesYet')}</p>
                </div>
              ) : (
                <div className="admin-cat-grid">
                  {categories.map((cat) => (
                    <article key={cat.id} className="admin-cat-card">
                      <div className="admin-cat-card__top">
                        <span className="admin-cat-card__icon">
                          <i className="fas fa-folder" aria-hidden />
                        </span>
                        <span className="admin-cat-card__id">#{cat.id}</span>
                      </div>
                      <h3 className="admin-cat-card__name">{cat.name}</h3>
                      <p className="admin-cat-card__hint">{t('admin.categoryProductsHint')}</p>
                      <div className="admin-cat-card__actions">
                        <button type="button" className="btn-edit" onClick={() => handleCatEdit(cat)}>
                          <i className="fas fa-edit me-1" aria-hidden />
                          {t('common.edit')}
                        </button>
                        <button type="button" className="btn-delete" onClick={() => handleCatDelete(cat.id)} aria-label="Delete">
                          <i className="fas fa-trash-alt" aria-hidden />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title || ''}
        message={confirm?.message || ''}
        confirmLabel={confirm?.confirmLabel}
        cancelLabel={t('common.cancel')}
        variant={confirm?.variant || 'danger'}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.onConfirm?.();
        }}
      />
    </div>
  );
}

export default Admin;
