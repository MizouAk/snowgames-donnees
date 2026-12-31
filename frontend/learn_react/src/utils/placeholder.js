// Generic product placeholder used as onError fallback for <img> tags
export const PLACEHOLDER_IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300' viewBox='0 0 300 300'%3E%3Crect width='300' height='300' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='14' fill='%23a0aec0'%3ENo Image%3C/text%3E%3C/svg%3E";

export const imgFallback = (e) => {
  e.currentTarget.onerror = null; // prevent infinite loop
  e.currentTarget.src = PLACEHOLDER_IMG;
};
