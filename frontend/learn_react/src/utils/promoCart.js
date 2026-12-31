/** Legacy single key — optional one-time migration into current client bucket. */
const LEGACY_STORAGE_KEY = 'snowPromoCart';

/** Set by AuthProvider — avoids trusting localStorage for identity. */
let _authUser = null;
export function setPromoCartAuthUser(user) {
  _authUser = user || null;
}

function currentClientUser() {
  if (_authUser?.id && _authUser.role === 'client') {
    return _authUser;
  }
  return null;
}

/**
 * Deals cart storage: logged-in clients only (per user id).
 * Guests and admins: no key (no deals cart).
 */
export function getPromoCartStorageKey() {
  const u = currentClientUser();
  if (!u?.id) {
    return null;
  }
  return `snowPromoCart_user_${u.id}`;
}

/** Deals cart UI and mutations are only for logged-in clients. */
export function canUsePromoCart() {
  return getPromoCartStorageKey() !== null;
}

function readRaw() {
  const key = getPromoCartStorageKey();
  if (!key) return [];
  try {
    let raw = localStorage.getItem(key);
    if (!raw) {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        raw = legacy;
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getPromoCartItems() {
  return readRaw();
}

export function getPromoCartQuantityCount() {
  return getPromoCartItems().reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
}

export function setPromoCartItems(items) {
  const key = getPromoCartStorageKey();
  if (!key) return;
  localStorage.setItem(key, JSON.stringify(items));
  window.dispatchEvent(new Event('promoCartUpdated'));
}

export function addToPromoCart(product, qty = 1) {
  if (!canUsePromoCart()) return;
  const items = getPromoCartItems();
  const q = Math.max(1, Math.min(Number(qty) || 1, Number(product?.stock) || 100));
  const idx = items.findIndex((i) => Number(i.product_id) === Number(product.id));
  if (idx >= 0) {
    const nextQty = Math.min(
      Number(items[idx].quantity || 0) + q,
      Number(product?.stock) || 100
    );
    items[idx] = {
      ...items[idx],
      quantity: nextQty,
      product: { ...product },
    };
  } else {
    items.push({
      product_id: product.id,
      quantity: q,
      product: { ...product },
    });
  }
  setPromoCartItems(items);
}

export function updatePromoCartQuantity(productId, quantity) {
  if (!canUsePromoCart()) return;
  const items = getPromoCartItems();
  const idx = items.findIndex((i) => Number(i.product_id) === Number(productId));
  if (idx < 0) return;
  const maxStock = Number(items[idx].product?.stock) || 100;
  const q = Math.max(1, Math.min(Number(quantity) || 1, maxStock));
  items[idx].quantity = q;
  setPromoCartItems(items);
}

export function removePromoCartItem(productId) {
  if (!canUsePromoCart()) return;
  const next = getPromoCartItems().filter((i) => Number(i.product_id) !== Number(productId));
  setPromoCartItems(next);
}

export function clearPromoCart() {
  const key = getPromoCartStorageKey();
  if (!key) return;
  localStorage.removeItem(key);
  window.dispatchEvent(new Event('promoCartUpdated'));
}

/** Remove old shared guest bucket from this browser (one-time cleanup). */
export function removeObsoletePromoCartKeys() {
  try {
    localStorage.removeItem('snowPromoCart_guest');
  } catch {
    /* ignore */
  }
}
