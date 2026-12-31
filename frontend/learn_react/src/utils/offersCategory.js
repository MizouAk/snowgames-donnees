/**
 * Mirrors backend Category::nameLooksLikeOffers for client-side filtering.
 */
export function categoryNameLooksLikeOffers(name) {
  if (!name || typeof name !== 'string') return false;
  const n = name.toLowerCase().trim();
  const compact = n.replace(/\s+/g, '');
  const exact = ['offers', 'offres', 'offer', 'promotions', 'promos'];
  if (exact.includes(n) || ['offers', 'offres'].includes(compact)) return true;
  return n.includes('offer') || n.includes('offre');
}
