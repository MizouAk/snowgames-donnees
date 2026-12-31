import createCache from '@emotion/cache';

const nonce =
  typeof window !== 'undefined' && window.__CSP_NONCE__
    ? String(window.__CSP_NONCE__)
    : undefined;

/**
 * Emotion cache with CSP nonce (set by Laravel spa.blade.php before bundles load).
 * When nonce is missing (e.g. CRA dev server), cache is created without nonce.
 */
export const emotionCache = createCache({
  key: 'css',
  nonce: nonce || undefined,
  prepend: true,
});
