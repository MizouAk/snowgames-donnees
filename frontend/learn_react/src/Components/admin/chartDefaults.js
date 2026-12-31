/** Shared Chart.js presentation (datasets still built in Admin). */

export const modernTooltip = {
  enabled: true,
  backgroundColor: 'rgba(15, 23, 42, 0.94)',
  titleColor: '#f8fafc',
  bodyColor: '#e2e8f0',
  borderColor: 'rgba(148, 163, 184, 0.25)',
  borderWidth: 1,
  padding: 12,
  cornerRadius: 10,
  displayColors: true,
  boxPadding: 6,
  titleFont: { size: 13, weight: '600' },
  bodyFont: { size: 12 },
  animation: { duration: 180 },
};

export const animationDefaults = {
  duration: 780,
  easing: 'easeOutQuart',
};

export function monthOverMonthTrend(monthlyArr) {
  if (!Array.isArray(monthlyArr) || monthlyArr.length < 2) {
    return { pct: null, dir: 'flat' };
  }
  const m = new Date().getMonth();
  if (m < 1) return { pct: null, dir: 'flat' };
  const curr = Number(monthlyArr[m]) || 0;
  const prev = Number(monthlyArr[m - 1]) || 0;
  if (prev === 0 && curr === 0) return { pct: 0, dir: 'flat' };
  if (prev === 0) return { pct: null, dir: 'up' };
  const pct = Math.round(((curr - prev) / prev) * 1000) / 10;
  if (pct > 0.5) return { pct, dir: 'up' };
  if (pct < -0.5) return { pct, dir: 'down' };
  return { pct: 0, dir: 'flat' };
}

export function lineAreaGradient(ctx, chartArea, top, bottom) {
  if (!chartArea) return top;
  const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  return g;
}

export function barGradient(ctx, chartArea, c1, c2) {
  if (!chartArea) return c1;
  const g = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
  g.addColorStop(0, c2);
  g.addColorStop(1, c1);
  return g;
}
