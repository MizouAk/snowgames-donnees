import React from 'react';

/**
 * @param {{
 *   iconClass: string,
 *   tone?: 'blue'|'green'|'purple'|'orange'|'red'|'slate',
 *   value: React.ReactNode,
 *   label: string,
 *   trend?: { dir: 'up'|'down'|'flat', pct: number|null },
 *   trendLabels?: { up: string, down: string, flat: string },
 *   loading?: boolean,
 * }} props
 */
export default function StatCard({
  iconClass,
  tone = 'blue',
  value,
  label,
  trend,
  trendLabels,
  loading,
}) {
  const trendArrow = () => {
    if (!trend) return null;
    if (trend.dir === 'up') return '↑';
    if (trend.dir === 'down') return '↓';
    return '→';
  };

  const trendPctLabel = () => {
    if (!trend) return null;
    if (trend.dir === 'flat' || trend.pct === null) return trendLabels?.flat || '—';
    const sign = trend.dir === 'up' ? '+' : '';
    return `${sign}${trend.pct}%`;
  };

  return (
    <div className={`admin-stat-card admin-stat-card--${tone}`}>
      <div className="admin-stat-card__top">
        <div className="admin-stat-card__icon" aria-hidden>
          <i className={iconClass} />
        </div>
        {trend ? (
          <span className={`admin-stat-trend admin-stat-trend--${trend.dir}`}>
            <span className="admin-stat-trend__arrow">{trendArrow()}</span>
            <span className="admin-stat-trend__pct">{trendPctLabel()}</span>
          </span>
        ) : null}
      </div>
      {loading ? (
        <div className="placeholder-glow">
          <span className="placeholder col-6 rounded admin-stat-skeleton-value" />
          <span className="placeholder col-10 rounded mt-2 admin-stat-skeleton-label" />
        </div>
      ) : (
        <>
          <p className="admin-stat-card__value">{value}</p>
          <p className="admin-stat-card__label">{label}</p>
        </>
      )}
    </div>
  );
}
