import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * @param {{
 *   collapsed: boolean,
 *   onToggleCollapsed: () => void,
 *   active: 'charts'|'products'|'categories'|'users'|'orders'|'settings',
 *   user: { name?: string, email?: string, role?: string }|null,
 *   t: (k: string, o?: object) => string,
 *   navigate: (path: string) => void,
 *   badges?: { orders?: number, lowStock?: number },
 * }} props
 */
export default function AdminSidebar({
  collapsed,
  onToggleCollapsed,
  active,
  user,
  t,
  navigate,
  badges = {},
}) {
  const { logout: sessionLogout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRootRef = useRef(null);

  let resolvedActive = active;
  if (location.pathname.startsWith('/settings')) resolvedActive = 'settings';
  else if (location.pathname === '/admin/orders') resolvedActive = 'orders';

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  useEffect(() => {
    document.body.classList.toggle('admin-sidebar-lock', mobileOpen);
    return () => document.body.classList.remove('admin-sidebar-lock');
  }, [mobileOpen]);

  useEffect(() => {
    const onResize = () => {
      if (typeof window !== 'undefined' && window.innerWidth >= 992) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const close = (e) => {
      const el = e.target;
      if (!(el instanceof Element)) return;
      if (profileRootRef.current?.contains(el)) return;
      setProfileOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [profileOpen]);

  useEffect(() => {
    setProfileOpen(false);
  }, [collapsed]);

  const go = (path) => {
    navigate(path);
    setMobileOpen(false);
    setProfileOpen(false);
  };

  const handleLogout = useCallback(async () => {
    setProfileOpen(false);
    setMobileOpen(false);
    try {
      await sessionLogout();
    } catch (err) {
      console.error('Logout API error:', err);
    } finally {
      window.dispatchEvent(new Event('promoCartUpdated'));
      navigate('/');
    }
  }, [navigate, sessionLogout]);

  const initials = () => {
    const name = user?.name || '';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
    return (name[0] || 'A').toUpperCase();
  };

  /** Section title: always visible; when sidebar collapsed, show as a compact rail mark */
  const Section = ({ label }) => {
    const text = label;
    return (
      <div className="admin-side-nav__section" title={text}>
        {!collapsed ? <span className="admin-side-nav__section-text">{text}</span> : <span className="admin-side-nav__section-rail" aria-hidden />}
      </div>
    );
  };

  const Item = ({ id, icon, label, onClick, badge }) => (
    <button
      type="button"
      className={`admin-side-nav__btn${resolvedActive === id ? ' is-active' : ''}`}
      onClick={onClick}
      aria-current={resolvedActive === id ? 'page' : undefined}
    >
      <span className="admin-side-nav__ico">
        <i className={icon} aria-hidden />
      </span>
      {!collapsed ? <span className="admin-side-nav__txt">{label}</span> : null}
      {!collapsed && badge > 0 ? (
        <span className="admin-side-nav__badge" title={String(badge)}>
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </button>
  );

  const ProfileMenu = ({ attach }) => (
    <div
      className={`admin-sidebar-pro__profile-menu${attach === 'up' ? ' admin-sidebar-pro__profile-menu--up' : ''}`}
      role="menu"
    >
      <button type="button" className="admin-sidebar-pro__profile-item" role="menuitem" onClick={() => go('/settings')}>
        <i className="fas fa-sliders" aria-hidden />
        <span>{t('nav.settings')}</span>
      </button>
      <button type="button" className="admin-sidebar-pro__profile-item" role="menuitem" onClick={() => go('/')}>
        <i className="fas fa-store" aria-hidden />
        <span>{t('admin.openStorefront')}</span>
      </button>
      <div className="admin-sidebar-pro__profile-sep" role="separator" />
      <button type="button" className="admin-sidebar-pro__profile-item admin-sidebar-pro__profile-item--danger" role="menuitem" onClick={handleLogout}>
        <i className="fas fa-right-from-bracket" aria-hidden />
        <span>{t('nav.logout')}</span>
      </button>
    </div>
  );

  const renderProfileTrigger = () => (
    <button
      type="button"
      className="admin-sidebar-pro__profile-trigger"
      aria-expanded={profileOpen}
      aria-haspopup="menu"
      onClick={() => setProfileOpen((p) => !p)}
    >
      <span className="admin-sidebar-pro__avatar" aria-hidden>
        {initials()}
      </span>
      {!collapsed ? (
        <>
          <span className="admin-sidebar-pro__profile-meta">
            <span className="admin-sidebar-pro__user-name">{user?.name || '—'}</span>
            <span className="admin-sidebar-pro__user-email">{user?.email || ''}</span>
          </span>
          <span className="admin-sidebar-pro__profile-chevron" aria-hidden>
            <i className={`fas fa-chevron-${profileOpen ? 'up' : 'down'}`} />
          </span>
        </>
      ) : null}
    </button>
  );

  return (
    <>
      <button
        type="button"
        className="admin-sidebar-fab"
        onClick={() => setMobileOpen(true)}
        aria-label={t('admin.openMenu')}
      >
        <i className="fas fa-bars" aria-hidden />
      </button>

      {mobileOpen ? (
        <button
          type="button"
          className="admin-sidebar-pro__scrim"
          aria-label={t('common.close')}
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={`admin-sidebar-pro${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}
      >
        <div className="admin-sidebar-pro__brand">
          {!collapsed ? (
            <>
              <span className="admin-sidebar-pro__logo">
                <i className="fas fa-snowflake" aria-hidden />
              </span>
              <div className="admin-sidebar-pro__brand-text">
                <div className="admin-sidebar-pro__title">Snow</div>
                <div className="admin-sidebar-pro__subtitle">{t('admin.dashboard')}</div>
              </div>
            </>
          ) : (
            <span className="admin-sidebar-pro__logo">
              <i className="fas fa-snowflake" aria-hidden />
            </span>
          )}
          <div className="admin-sidebar-pro__brand-actions">
            <button
              type="button"
              className="admin-sidebar-pro__collapse"
              onClick={onToggleCollapsed}
              title={collapsed ? t('admin.expandSidebar') : t('admin.toggleSidebar')}
              aria-expanded={!collapsed}
            >
              <i className={`fas fa-angles-${collapsed ? 'right' : 'left'}`} aria-hidden />
            </button>
            <button
              type="button"
              className="admin-sidebar-pro__close-mobile"
              onClick={() => setMobileOpen(false)}
              title={t('common.close')}
              aria-label={t('common.close')}
            >
              <i className="fas fa-times" aria-hidden />
            </button>
          </div>
        </div>

        {!collapsed ? (
          <div className="admin-sidebar-pro__profile" ref={profileRootRef}>
            {renderProfileTrigger()}
            {profileOpen ? <ProfileMenu attach="down" /> : null}
          </div>
        ) : null}

        <nav className="admin-side-nav" aria-label={t('admin.dashboard')}>
          <Section label={t('admin.navDashboard')} />
          <Item
            id="charts"
            icon="fas fa-chart-pie"
            label={t('admin.statistics')}
            onClick={() => go('/admin?view=charts')}
          />

          <Section label={t('admin.navManagement')} />
          <Item
            id="users"
            icon="fas fa-users"
            label={t('admin.users')}
            onClick={() => go('/admin?view=users')}
          />
          <Item
            id="products"
            icon="fas fa-boxes-stacked"
            label={t('admin.products')}
            onClick={() => go('/admin?view=products')}
            badge={badges.lowStock || 0}
          />
          <Item
            id="categories"
            icon="fas fa-folder-tree"
            label={t('admin.categories')}
            onClick={() => go('/admin?view=categories')}
          />
          <Item
            id="orders"
            icon="fas fa-receipt"
            label={t('admin.orders')}
            onClick={() => go('/admin/orders')}
            badge={badges.orders || 0}
          />

          <Section label={t('admin.navSettings')} />
          <Item id="settings" icon="fas fa-gear" label={t('nav.settings')} onClick={() => go('/settings')} />
        </nav>

        <div className="admin-sidebar-pro__foot">
          {collapsed ? (
            <div className="admin-sidebar-pro__foot-profile" ref={profileRootRef}>
              {renderProfileTrigger()}
              {profileOpen ? <ProfileMenu attach="up" /> : null}
            </div>
          ) : null}

          <button type="button" className="admin-sidebar-pro__back" onClick={() => go('/')}>
            <i className="fas fa-arrow-left" aria-hidden />
            {!collapsed ? <span>{t('admin.backToSite')}</span> : null}
          </button>

          <button type="button" className="admin-sidebar-pro__logout" onClick={handleLogout} title={t('nav.logout')}>
            <i className="fas fa-right-from-bracket" aria-hidden />
            {!collapsed ? <span>{t('nav.logout')}</span> : null}
          </button>
        </div>
      </aside>
    </>
  );
}
