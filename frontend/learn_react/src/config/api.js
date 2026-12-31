// API Configuration — session cookies (httpOnly) + CSRF for mutating requests (Sanctum SPA)
function normalizeLoopbackApiUrl(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const defaultDevBase = 'http://127.0.0.1:8000/api';

  if (typeof window === 'undefined' || !window.location?.hostname) {
    const base = (trimmed || defaultDevBase).replace(/\/$/, '');
    return base.endsWith('/api') ? base : `${base}/api`;
  }

  const pageHost = window.location.hostname;
  const loopback = new Set(['localhost', '127.0.0.1', '0.0.0.0']);

  // Same-host production: never use a baked-in REACT_APP_API_URL that points at loopback — images and /api would
  // load from 127.0.0.1:8000 while the page is on e.g. snowgames.lol (everything breaks).
  if (!loopback.has(pageHost)) {
    let chosen = trimmed;
    if (chosen) {
      try {
        const urlStr = chosen.endsWith('/api') ? chosen : `${chosen.replace(/\/$/, '')}/api`;
        if (loopback.has(new URL(urlStr).hostname)) {
          chosen = '';
        }
      } catch {
        chosen = '';
      }
    }
    const base = (
      chosen || `${window.location.protocol}//${window.location.host}/api`
    ).replace(/\/$/, '');
    return base.endsWith('/api') ? base : `${base}/api`;
  }

  const base = (trimmed || defaultDevBase).replace(/\/$/, '');
  try {
    const u = new URL(base.endsWith('/api') ? base : `${base}/api`);
    if (loopback.has(u.hostname) && u.hostname !== pageHost) {
      u.hostname = pageHost;
    }
    const s = u.toString().replace(/\/$/, '');
    return s.endsWith('/api') ? s : `${s}/api`;
  } catch {
    return base.endsWith('/api') ? base : `${base}/api`;
  }
}

const resolvedApiBase = normalizeLoopbackApiUrl(process.env.REACT_APP_API_URL);

// API Configuration — session cookies (httpOnly) + CSRF for mutating requests (Sanctum SPA)
export const API_BASE_URL = resolvedApiBase;
export const API_ORIGIN = resolvedApiBase.replace(/\/api\/?$/, '');
export const API_SANCTUM_CSRF = `${API_ORIGIN}/sanctum/csrf-cookie`;

/**
 * Serve a file from storage/app/public via GET /api/public-disk/{path} (routes/api.php).
 * Works without `php artisan storage:link` — plain /storage/ URLs 404 when public/storage is missing.
 */
export function publicDiskApiUrl(relPath) {
  const clean = String(relPath || '')
    .replace(/^\/+/, '')
    .replace(/\.\./g, '')
    .replace(/^storage\/?/, '');
  if (!clean) return '';
  const encoded = clean.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  const base = API_BASE_URL.replace(/\/$/, '');
  return `${base}/public-disk/${encoded}`;
}

/**
 * Normalize product image for <img src>: always use the public-disk API (same base as /api).
 * Handles /storage/…, absolute URLs to /storage/, or bare paths like products/foo.jpg.
 */
export function resolveProductImageUrl(raw) {
  if (raw == null) return '';
  const s = String(raw).trim();
  if (!s) return '';

  if (s.startsWith('/storage/')) {
    return publicDiskApiUrl(s.slice('/storage/'.length));
  }

  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (u.pathname.startsWith('/storage/')) {
        return publicDiskApiUrl(u.pathname.slice('/storage/'.length));
      }
      // Misconfigured APIs sometimes emit full URLs with /products/… (disk path) but no /storage/ prefix.
      if (u.pathname.startsWith('/products/')) {
        return publicDiskApiUrl(u.pathname.replace(/^\/+/, ''));
      }
      if (typeof window !== 'undefined' && window.location?.hostname) {
        const pageHost = window.location.hostname;
        const loopback = new Set(['localhost', '127.0.0.1', '0.0.0.0']);
        if (loopback.has(pageHost) && loopback.has(u.hostname) && u.hostname !== pageHost) {
          u.hostname = pageHost;
          return u.toString();
        }
      }
      return s;
    } catch {
      return s;
    }
  }

  return publicDiskApiUrl(s);
}

/**
 * Prefer the `image` column (path under storage/app/public) — it matches the file on disk.
 * Some environments expose a broken `image_url` (e.g. https://host/products/uuid.jpg); using it first hid the good `image` value.
 */
export function resolveProductImage(product) {
  if (!product) return '';
  const im = product.image != null ? String(product.image).trim() : '';
  if (im) {
    if (/^https?:\/\//i.test(im)) return resolveProductImageUrl(im);
    const clean = im.replace(/^\/+/, '');
    // Legacy rows may store only "filename.jpg" while files are in products/.
    // Ensure URLs resolve to /storage/products/{filename} when no directory exists.
    const relative = clean.includes('/') ? clean : `products/${clean}`;
    return resolveProductImageUrl(`/storage/${relative}`);
  }
  return resolveProductImageUrl(product.image_url);
}

/**
 * WebGL textures need CORS. Laravel's /storage/* is often served as static files without CORS.
 * Use API route GET /api/public-disk/{path} (see routes/api.php) which adds Access-Control-Allow-Origin.
 */
export function storageUrlForWebGL(url) {
  if (!url || typeof url !== 'string') return null;
  const s = url.trim();
  if (!s) return null;

  let rel = null;
  if (s.startsWith('/storage/')) {
    rel = s.slice('/storage/'.length);
  } else if (/^https?:\/\//i.test(s)) {
    try {
      const pathname = new URL(s).pathname;
      if (pathname.startsWith('/storage/')) {
        rel = pathname.slice('/storage/'.length);
      } else if (pathname.startsWith('/products/')) {
        rel = pathname.replace(/^\/+/, '');
      }
    } catch {
      return null;
    }
  } else {
    rel = s.replace(/^\/?storage\/?/, '');
  }

  rel = (rel || '').replace(/^\/+/, '').replace(/\.\./g, '');
  if (!rel) return null;

  return publicDiskApiUrl(rel);
}

export const api = {
  register: `${API_BASE_URL}/register`,
  login: `${API_BASE_URL}/login`,
  googleOAuthExchange: `${API_BASE_URL}/oauth/google-exchange`,
  /** Full browser redirect to Laravel → Google (not under /api) */
  googleAuth: `${API_ORIGIN}/auth/google`,
  user: `${API_BASE_URL}/user`,
  logout: `${API_BASE_URL}/logout`,
  forgotPasswordSendCode: `${API_BASE_URL}/forgot-password/send-code`,
  forgotPasswordVerifyCode: `${API_BASE_URL}/forgot-password/verify-code`,
  forgotPasswordReset: `${API_BASE_URL}/forgot-password/reset`,

  storeStats: `${API_BASE_URL}/stats/store`,

  products: `${API_BASE_URL}/products`,
  productsAccessories: `${API_BASE_URL}/products?is_pc_component=0&per_page=200`,
  productsByType: (type) => `${API_BASE_URL}/products?type=${encodeURIComponent(type)}`,
  pcBuilderCompatibility: `${API_BASE_URL}/pc-builder/compatibility`,
  productById: (id) => `${API_BASE_URL}/products/${id}`,
  productPriceRange: `${API_BASE_URL}/products/price-range`,

  categories: `${API_BASE_URL}/categories`,
  categoryById: (id) => `${API_BASE_URL}/categories/${id}`,

  cart: `${API_BASE_URL}/cart`,
  addToCart: `${API_BASE_URL}/cart/add`,
  addBuildToCart: `${API_BASE_URL}/cart/add-build`,
  updateCart: `${API_BASE_URL}/cart/update`,
  removeFromCart: (productId) => `${API_BASE_URL}/cart/remove/${productId}`,
  clearCart: `${API_BASE_URL}/cart/clear`,

  orders: `${API_BASE_URL}/orders`,
  orderById: (id) => `${API_BASE_URL}/orders/${id}`,
  orderCashOnDelivery: (id) => `${API_BASE_URL}/orders/${id}/cash-on-delivery`,
  orderPayOnline: (id) => `${API_BASE_URL}/orders/${id}/pay-online`,
  checkout: `${API_BASE_URL}/checkout`,
  checkoutPromo: `${API_BASE_URL}/checkout/promo`,
  cancelOrder: (id) => `${API_BASE_URL}/orders/${id}/cancel`,

  reviewsByProduct: (productId) => `${API_BASE_URL}/products/${productId}/reviews`,
  submitReview: (productId) => `${API_BASE_URL}/products/${productId}/reviews`,

  adminOrders: `${API_BASE_URL}/admin/orders`,
  adminUsers: `${API_BASE_URL}/admin/users`,
  adminChartStats: `${API_BASE_URL}/admin/orders/chart-stats`,
  /** Manual status changes are limited; prefer adminOrderSchedule + adminCancelOrder. */
  updateOrderStatus: (id) => `${API_BASE_URL}/admin/orders/${id}/status`,
  adminOrderSchedule: (id) => `${API_BASE_URL}/admin/orders/${id}/schedule`,
  adminCancelOrder: (id) => `${API_BASE_URL}/admin/orders/${id}/cancel`,

  adminReviewStats: `${API_BASE_URL}/admin/reviews/stats`,

  userSettings: `${API_BASE_URL}/user/settings`,
  userSessions: `${API_BASE_URL}/user/sessions`,
  userSessionsRevokeOthers: `${API_BASE_URL}/user/sessions/revoke-others`,
  userSessionsLogoutAll: `${API_BASE_URL}/user/sessions/logout-all`,
  userSessionById: (sessionId) => `${API_BASE_URL}/user/sessions/${encodeURIComponent(sessionId)}`,

  chat: `${API_BASE_URL}/chat`,

  notifications: `${API_BASE_URL}/notifications`,
  markNotificationRead: (id) => `${API_BASE_URL}/notifications/${id}/read`,
  markAllNotificationsRead: `${API_BASE_URL}/notifications/mark-all-read`,
  unreadNotificationsCount: `${API_BASE_URL}/notifications/unread-count`,

  adminProducts: `${API_BASE_URL}/admin/products`,
  adminProductById: (id) => `${API_BASE_URL}/admin/products/${id}`,
  updateProduct: (id) => `${API_BASE_URL}/admin/products/${id}`,
  deleteProduct: (id) => `${API_BASE_URL}/admin/products/${id}`,
  adminCategories: `${API_BASE_URL}/admin/categories`,
  adminCategoryById: (id) => `${API_BASE_URL}/admin/categories/${id}`,
  updateCategory: (id) => `${API_BASE_URL}/admin/categories/${id}`,
  deleteCategory: (id) => `${API_BASE_URL}/admin/categories/${id}`,
};

let categoriesCache = null;
let categoriesPromise = null;

export const getCategoriesCached = async () => {
  if (categoriesCache) return categoriesCache;
  if (categoriesPromise) return categoriesPromise;

  categoriesPromise = fetch(api.categories, { credentials: 'include' })
    .then((response) => response.json())
    .then((json) => {
      categoriesCache = json.data || [];
      return categoriesCache;
    })
    .catch((error) => {
      categoriesPromise = null;
      throw error;
    });

  return categoriesPromise;
};

export function getCookie(name) {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(';').shift();
  return null;
}

let csrfPrimed = false;

export async function ensureSanctumCsrf() {
  await fetch(API_SANCTUM_CSRF, {
    method: 'GET',
    credentials: 'include',
    mode: 'cors',
    cache: 'no-cache',
  });
  csrfPrimed = true;
}

function xsrfHeaders() {
  const raw = getCookie('XSRF-TOKEN');
  if (!raw) return {};
  return { 'X-XSRF-TOKEN': decodeURIComponent(raw) };
}

/**
 * Authenticated JSON API helper — uses cookie session + CSRF (no Bearer / localStorage).
 */
export const fetchAPI = async (url, options = {}) => {
  const method = (options.method || 'GET').toUpperCase();
  const headers = {
    Accept: 'application/json',
    ...options.headers,
  };

  const hasBody = options.body !== undefined && options.body !== null;
  if (hasBody && !headers['Content-Type'] && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET' && method !== 'HEAD') {
    if (!csrfPrimed) {
      await ensureSanctumCsrf();
    }
    Object.assign(headers, xsrfHeaders());
    if (!headers['X-XSRF-TOKEN']) {
      await ensureSanctumCsrf();
      Object.assign(headers, xsrfHeaders());
    }
  }

  let response;
  try {
    response = await fetch(url, {
      mode: 'cors',
      cache: 'no-cache',
      credentials: 'include',
      ...options,
      headers,
    });
  } catch (error) {
    console.error('fetchAPI network error:', url, error?.message || error);
    throw error;
  }

  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent('auth:session-expired'));
  }

  if (!response.ok) {
    const errorData = await response.text().then((text) => {
      try {
        return JSON.parse(text);
      } catch {
        return { message: text || `HTTP error! status: ${response.status}` };
      }
    });
    const err = new Error(errorData?.message || `HTTP error! status: ${response.status}`);
    err.status = response.status;
    err.payload = errorData;
    throw err;
  }

  if (response.status === 204 || response.headers.get('Content-Length') === '0') {
    return null;
  }

  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    console.warn('fetchAPI: non-JSON response');
    return text;
  }
};
