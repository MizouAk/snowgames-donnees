import './Navbar.css';
import { Link, useNavigate, useLocation } from 'react-router-dom';

import SearchIcon from '../Component/Icones';
import Button from '../Component/Buttons';
import { navLinks } from '../Component/Links';
import { useState, useEffect, useRef, useCallback } from 'react';
import { MenuIcon } from '../Component/Icones';
import { PanierIcon } from '../Component/Icones';
import { NotificationIcon } from '../Component/Icones';
import { api, API_ORIGIN, fetchAPI, resolveProductImage } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { getPromoCartQuantityCount, canUsePromoCart, removeObsoletePromoCartKeys } from '../utils/promoCart';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useTranslation } from 'react-i18next';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

function Navbar() {
    const [showMenu,       setShowMenu]       = useState(false);
    const [searchInput,    setSearchInput]    = useState('');
    const [suggestions,    setSuggestions]    = useState([]);
    const [showSugg,       setShowSugg]       = useState(false);
    const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
    const [searching,      setSearching]      = useState(false);
    const [cartCount,      setCartCount]      = useState(0);
    const [promoCartCount, setPromoCartCount] = useState(0);
    const [notificationCount, setNotificationCount] = useState(0);
    const lastUnreadCountRef = useRef(null);
    const [notificationsList, setNotificationsList] = useState([]);
    const [notificationsLoading, setNotificationsLoading] = useState(false);
    const [notificationsError, setNotificationsError] = useState(null);
    const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
    const [snackbarOpen, setSnackbarOpen] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');
    const navigate  = useNavigate();
    const location = useLocation();
    const hideSearch =
        location.pathname === '/login'
        || location.pathname === '/register'
        || location.pathname === '/auth/google'
        || location.pathname === '/auth/google/complete';
    const debounce  = useRef(null);
    const searchRef = useRef(null);
    const searchInputRef = useRef(null);
    const notificationsRef = useRef(null);
    const { t, i18n } = useTranslation();
    const { user, setUser, logout: sessionLogout } = useAuth();

    const changeLanguage = async (lng) => {
        i18n.changeLanguage(lng);
        document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr';
        document.documentElement.lang = lng;

        // Update user language on backend if logged in
        if (user) {
            try {
                await fetchAPI(api.userSettings, {
                    method: 'PUT',
                    body: JSON.stringify({ language: lng }),
                });
                setUser({ ...user, language: lng });
            } catch (err) {
                console.error('Failed to update language on backend:', err);
            }
        }
    };

    const fetchNotificationCount = useCallback(async () => {
        try {
            const data = await fetchAPI(api.unreadNotificationsCount);
            if (data?.success) {
                const newCount = data.data.unread_count;
                const prev = lastUnreadCountRef.current;
                if (prev !== null && newCount > prev) {
                    setSnackbarMessage(t('notifications.newNotification', 'You have a new notification!'));
                    setSnackbarOpen(true);
                }
                lastUnreadCountRef.current = newCount;
                setNotificationCount(newCount);
            }
        } catch (err) {
            console.error('Error fetching notification count:', err);
        }
    }, [t]);

    useEffect(() => {
        if (!user) {
            lastUnreadCountRef.current = null;
        }
    }, [user, fetchNotificationCount]);

    // Fetch cart count when user logs in
    useEffect(() => {
        if (user) {
            fetchCartCount();
            if (user.role === 'client') {
                fetchNotificationCount();
            }
        } else {
            setCartCount(0);
            setNotificationCount(0);
        }
    }, [user, fetchNotificationCount]);

    // Listen for cart updates
    useEffect(() => {
        const handleCartUpdate = () => {
            if (user) {
                fetchCartCount();
            }
        };

        window.addEventListener('cartUpdated', handleCartUpdate);
        return () => window.removeEventListener('cartUpdated', handleCartUpdate);
    }, [user, fetchNotificationCount]);

    useEffect(() => {
        removeObsoletePromoCartKeys();
    }, []);

    useEffect(() => {
        const refreshPromo = () => setPromoCartCount(canUsePromoCart() ? getPromoCartQuantityCount() : 0);
        refreshPromo();
        window.addEventListener('promoCartUpdated', refreshPromo);
        return () => window.removeEventListener('promoCartUpdated', refreshPromo);
    }, [user]);

    // Listen for notification updates
    useEffect(() => {
        const handleNotificationUpdate = () => {
            if (user && user.role === 'client') {
                fetchNotificationCount();
            }
        };

        window.addEventListener('notificationsUpdated', handleNotificationUpdate);
        return () => window.removeEventListener('notificationsUpdated', handleNotificationUpdate);
    }, [user, fetchNotificationCount]);

    // Real-time notification updates via Laravel Echo / Pusher
    useEffect(() => {
        if (!user || user.role !== 'client') return;

        window.Pusher = Pusher;
        const echo = new Echo({
            broadcaster: 'pusher',
            key: process.env.REACT_APP_PUSHER_APP_KEY || 'local',
            cluster: process.env.REACT_APP_PUSHER_APP_CLUSTER || 'mt1',
            wsHost: process.env.REACT_APP_PUSHER_HOST || window.location.hostname,
            wsPort: process.env.REACT_APP_PUSHER_PORT || 6001,
            wssPort: process.env.REACT_APP_PUSHER_PORT || 6001,
            forceTLS: process.env.REACT_APP_PUSHER_APP_USE_TLS === 'true',
            enabledTransports: ['ws', 'wss'],
            disableStats: true,
            authorizer: (channel, options) => {
                return {
                    authorize: (socketId, callback) => {
                        fetchAPI(`${API_ORIGIN}/broadcasting/auth`, {
                            method: 'POST',
                            body: JSON.stringify({ socket_id: socketId, channel_name: channel.name }),
                        })
                            .then((data) => callback(null, data))
                            .catch((error) => callback(error, null));
                    }
                };
            }
        });

        const privateChannel = echo.private(`notifications.${user.id}`);

        privateChannel.listen('.order-status-updated', payload => {
            setNotificationCount(prev => prev + 1);
            setNotificationsList(current => [{
                id: `evt-${Date.now()}`,
                type: 'order_status',
                title: payload.title,
                message: payload.message,
                data: { order_id: payload.order_id },
                created_at: payload.created_at,
                is_read: false
            }, ...current]);
            window.dispatchEvent(new Event('notificationsUpdated'));
        });

        // Public offer broadcasts disabled server-side (see routes/channels.php) — use authenticated surfaces only.

        return () => {
            privateChannel.stopListening('.order-status-updated');
            echo.disconnect();
        };
    }, [user, fetchNotificationCount]);

    // Sync unread badge when the user returns to the tab (no periodic polling)
    useEffect(() => {
        if (!user || user.role !== 'client') return;

        const syncCount = () => {
            if (document.visibilityState === 'visible') {
                fetchNotificationCount();
            }
        };

        document.addEventListener('visibilitychange', syncCount);
        window.addEventListener('focus', syncCount);
        return () => {
            document.removeEventListener('visibilitychange', syncCount);
            window.removeEventListener('focus', syncCount);
        };
    }, [user, fetchNotificationCount]);

    // Auto-refresh notification list when count changes (new notifications detected)
    useEffect(() => {
        if (user && user.role === 'client' && notificationCount > 0 && showNotificationsDropdown) {
            // Fetch fresh notification list when count updates and dropdown is visible
            fetchNotificationsList();
        }
    }, [notificationCount, user, showNotificationsDropdown]);

    useEffect(() => {
        const close = (e) => {
            if (notificationsRef.current && !notificationsRef.current.contains(e.target)) {
                setShowNotificationsDropdown(false);
            }
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const fetchCartCount = async () => {
        try {
            const data = await fetchAPI(api.cart);
            if (data?.data?.items) {
                const count = data.data.items.reduce((sum, item) => sum + item.quantity, 0);
                setCartCount(count);
            }
        } catch (err) {
            console.error('Error fetching cart count:', err);
        }
    };

    const fetchNotificationsList = async () => {
        setNotificationsLoading(true);
        setNotificationsError(null);

        try {
            const data = await fetchAPI(api.notifications);
            const items = data?.data?.data || data?.data || [];
            setNotificationsList(Array.isArray(items) ? items : items.data || []);
        } catch (err) {
            setNotificationsError(err.message || 'Unable to load notifications');
            console.error('Error fetching notifications list:', err);
        } finally {
            setNotificationsLoading(false);
        }
    };

    const handleMarkNotificationRead = async (id) => {
        try {
            await fetchAPI(api.markNotificationRead(id), { method: 'PUT' });
            setNotificationsList((current) =>
                current.map((n) => (n.id === id ? { ...n, is_read: true } : n))
            );
            setNotificationCount((prev) => Math.max(0, prev - 1));
            window.dispatchEvent(new Event('notificationsUpdated'));
        } catch (err) {
            console.error('Error marking notification as read:', err);
        }
    };

    const getRelativeTime = (createdAt) => {
        const date = new Date(createdAt);
        const diff = Math.floor((Date.now() - date.getTime()) / 1000);
        if (diff < 60) return `${diff} sec ago`;
        if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
        return `${Math.floor(diff / 86400)} d ago`;
    };

    const toggleNotificationsDropdown = () => {
        const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;
        if (isMobile) {
            setShowNotificationsDropdown(false);
            navigate('/notifications');
            return;
        }

        setShowNotificationsDropdown((prev) => {
            if (prev) {
                return false;
            }
            fetchNotificationsList();
            return true;
        });
    };

    const handleSearch = (e) => {
        e.preventDefault();
        const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;

        if (isMobile && !mobileSearchOpen) {
            setMobileSearchOpen(true);
            setTimeout(() => searchInputRef.current?.focus(), 0);
            return;
        }

        if (searchInput.trim()) {
            navigate(`/shop?search=${encodeURIComponent(searchInput)}`);
            setSearchInput('');
            setSuggestions([]);
            setShowSugg(false);
            if (typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches) {
                setMobileSearchOpen(false);
            }
        }
    };

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        clearTimeout(debounce.current);
        if (val.trim().length < 2) {
            setSuggestions([]);
            setShowSugg(false);
            return;
        }
        setSearching(true);
        debounce.current = setTimeout(async () => {
            try {
                const res  = await fetch(api.products + '?search=' + encodeURIComponent(val) + '&per_page=6');
                const data = await res.json();
                const list = data?.data?.data || [];
                setSuggestions(list);
                setShowSugg(list.length > 0);
            } catch {
                setSuggestions([]);
            } finally {
                setSearching(false);
            }
        }, 350);
    };

    const handleSuggClick = (product) => {
        navigate('/product/' + (product.slug || product.id));
        setSearchInput('');
        setSuggestions([]);
        setShowSugg(false);
        if (typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches) {
            setMobileSearchOpen(false);
        }
    };

    // Close suggestions when clicking outside
    useEffect(() => {
        const close = (e) => {
            if (searchRef.current && !searchRef.current.contains(e.target)) {
                setShowSugg(false);
                if (typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches) {
                    setMobileSearchOpen(false);
                }
            }
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    useEffect(() => {
        if (hideSearch) {
            setMobileSearchOpen(false);
            setShowSugg(false);
        }
    }, [hideSearch]);

    const handleLogout = async () => {
        try {
            await sessionLogout();
        } catch (err) {
            console.error('Logout API error:', err);
        } finally {
            window.dispatchEvent(new Event('promoCartUpdated'));
            setShowMenu(false);
            navigate('/');
        }
    };

    return (
        <>
            <nav>
            <Box component="h1" onClick={() => navigate('/')} sx={{ cursor: 'pointer', margin: 0 }}>
                {t('nav.brand', 'Snow')}
                <span className="nav-subtitle">{t('nav.brandSuffix', 'Games')}</span>
            </Box>
            {hideSearch ? (
                <div className="nav-search-spacer" aria-hidden="true" />
            ) : (
            <div className={`search-wrapper ${mobileSearchOpen ? 'mobile-open' : ''}`} ref={searchRef}>
                <form className={`catalog-search ${mobileSearchOpen ? 'mobile-expanded' : 'mobile-collapsed'}`} onSubmit={handleSearch}>
                    <input
                        ref={searchInputRef}
                        type="text"
                        placeholder={t('nav.searchPlaceholder')}
                        className='catalog-input'
                        value={searchInput}
                        onChange={handleSearchChange}
                        onFocus={() => suggestions.length > 0 && setShowSugg(true)}
                        autoComplete="off"
                    />
                    <button type="submit" className="catalog-btn"><SearchIcon /></button>
                </form>
                {showSugg && (
                    <div className="search-suggestions">
                        {searching && <div className="sugg-loading">{t('common.loading')}</div>}
                        {suggestions.map(p => (
                            <div
                                key={p.id}
                                className="sugg-item"
                                onMouseDown={() => handleSuggClick(p)}
                            >
                                {resolveProductImage(p) && (
                                    <img src={resolveProductImage(p)} alt={p.name} className="sugg-img" onError={(e) => { e.currentTarget.hidden = true; }} />
                                )}
                                <div className="sugg-info">
                                    <span className="sugg-name">{p.name}</span>
                                    <span className="sugg-price">{parseFloat(p.price).toFixed(2)} MAD</span>
                                </div>
                            </div>
                        ))}
                        <div className="sugg-footer" onMouseDown={handleSearch}>
                            {t('nav.seeAllResults', 'See all results for')} &ldquo;{searchInput}&rdquo;
                        </div>
                    </div>
                )}
            </div>
            )}

            {/* Compact right-side actions */}
            <div className="nav-right-actions">
                {/* Language Toggle */}
                <div className="language-toggle">
                    <button
                        className={`lang-btn ${i18n.language === 'fr' ? 'active' : ''}`}
                        onClick={() => changeLanguage('fr')}
                    >
                        FR
                    </button>
                    <button
                        className={`lang-btn ${i18n.language === 'en' ? 'active' : ''}`}
                        onClick={() => changeLanguage('en')}
                    >
                        EN
                    </button>
                    <button
                        className={`lang-btn ${i18n.language === 'ar' ? 'active' : ''}`}
                        onClick={() => changeLanguage('ar')}
                    >
                        AR
                    </button>
                </div>
                {user && user.role === 'client' && (
                    <div className="notification-button-container" ref={notificationsRef}>
                        <button
                            className="notification-btn"
                            onClick={toggleNotificationsDropdown}
                            aria-label={t('nav.notifications', 'Notifications')}
                            aria-expanded={showNotificationsDropdown}
                            type="button"
                        >
                            <NotificationIcon />
                            {notificationCount > 0 && <span className="notification-badge">{notificationCount}</span>}
                        </button>

                        {showNotificationsDropdown && (
                            <div
                                className="notification-dropdown slide-fade-in"
                            >
                                <div className="notification-dropdown-header">
                                    <h4>{t('notifications.title', 'Notifications')}</h4>
                                    <button className="mark-all-read" onClick={async () => {
                                        try {
                                            await fetchAPI(api.markAllNotificationsRead, { method: 'PUT' });
                                        } catch {
                                            /* ignore */
                                        }
                                        setNotificationCount(0);
                                        setNotificationsList(current => current.map(n => ({ ...n, is_read: true })));
                                        window.dispatchEvent(new Event('notificationsUpdated'));
                                    }}>
                                        {t('notifications.markAllRead', 'Mark all as read')}
                                    </button>
                                </div>
                                {notificationsLoading ? (
                                    <div className="dropdown-spinner">
                                        <CircularProgress size={24} />
                                        <span>{t('common.loading', 'Loading...')}</span>
                                    </div>
                                ) : notificationsError ? (
                                    <div className="dropdown-error">{notificationsError}</div>
                                ) : notificationsList.length === 0 ? (
                                    <div className="dropdown-empty">{t('notifications.noNotifications', 'No notifications')}</div>
                                ) : (
                                    <div className="dropdown-items">
                                        {notificationsList.map(notification => (
                                            <button
                                                key={notification.id}
                                                className={`dropdown-item ${notification.is_read ? '' : 'unread-item'}`}
                                                onClick={() => {
                                                    if (!notification.is_read) {
                                                        handleMarkNotificationRead(notification.id);
                                                    }
                                                    if (notification.type === 'order_status') {
                                                        navigate('/orders');
                                                    } else if (notification.type === 'new_offer') {
                                                        navigate('/snow-offers');
                                                    }
                                                    setShowNotificationsDropdown(false);
                                                }}
                                                type="button"
                                                aria-label={notification.title}
                                            >
                                                <div className="notification-meta">
                                                    <strong>{notification.title || t('notifications.general', 'Update')}</strong>
                                                    <small>{getRelativeTime(notification.created_at || notification.updated_at)}</small>
                                                </div>
                                                <p>{notification.message || notification.body || ''}</p>
                                                {!notification.is_read && <span className="dot-unread" />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
                {canUsePromoCart() && (
                    <div
                        className="cart-button-container promo-deals-nav nav-deals-btn"
                        onClick={() => navigate('/promo-cart')}
                        title={t('nav.promoCart')}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                navigate('/promo-cart');
                            }
                        }}
                    >
                        <Button name={<span className="promo-nav-glyph" aria-hidden>🏷️</span>} className="cart-btn promo-nav-btn" />
                        {promoCartCount > 0 && <span className="cart-badge promo-cart-badge">{promoCartCount}</span>}
                    </div>
                )}
                {user && user.role !== 'admin' && (
                    <div className="cart-button-container nav-cart-btn" onClick={() => navigate('/cart')}>
                        <Button name={<PanierIcon />} className="cart-btn" />
                        {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
                    </div>
                )}
                <Button className="menuIcon" name={<MenuIcon />}
                    onClick={() => {
                        setShowMenu(!showMenu)
                    }}
                />
            </div>

            {showMenu && (
                <>
                    {/* Backdrop overlay */}
                    <div
                        className="menu-backdrop"
                        onClick={() => setShowMenu(false)}
                    ></div>

                    {/* Mobile menu sidebar */}
                    <div className="mobile-menu">
                        <div className="menu-header">
                            <h2>{t('nav.menu', 'Menu')}</h2>
                            <button
                                className="close-menu-btn"
                                onClick={() => setShowMenu(false)}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Language Toggle Mobile */}
                        <div className="menu-section">
                            <h3 className="menu-section-title">{t('settings.language', 'Language')}</h3>
                            <div className="menu-language-toggle">
                                <button
                                    className={`menu-lang-btn ${i18n.language === 'fr' ? 'active' : ''}`}
                                    onClick={() => changeLanguage('fr')}
                                >
                                    🇫🇷 Français
                                </button>
                                <button
                                    className={`menu-lang-btn ${i18n.language === 'en' ? 'active' : ''}`}
                                    onClick={() => changeLanguage('en')}
                                >
                                    🇬🇧 English
                                </button>
                                <button
                                    className={`menu-lang-btn ${i18n.language === 'ar' ? 'active' : ''}`}
                                    onClick={() => changeLanguage('ar')}
                                >
                                    🇸🇦 العربية
                                </button>
                            </div>
                        </div>

                        {/* Navigation links */}
                        <nav className="menu-nav">
                            <h3 className="menu-section-title">Navigation</h3>
                            <ul className="menu-links">
                                {navLinks.map(link => (
                                    <li key={link.title}>
                                        <Link
                                            to={link.path}
                                            onClick={() => setShowMenu(false)}
                                        >
                                            {t(`nav.${link.title.toLowerCase()}`)}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </nav>

                        {/* User section */}
                        <div className="menu-section">
                            <h3 className="menu-section-title">{t('common.account', 'Compte')}</h3>
                            {user ? (
                                <div className="menu-user-section">
                                    <div className="menu-user-info">
                                        <p className="menu-username">{user.name}</p>
                                        <p className="menu-email">{user.email}</p>
                                    </div>
                                    <button
                                        className="menu-btn menu-logout"
                                        onClick={() => {
                                            handleLogout();
                                            setShowMenu(false);
                                        }}
                                    >
                                        {t('nav.logout')}
                                    </button>
                                    <button
                                        className="menu-btn menu-settings"
                                        onClick={() => {
                                            navigate('/settings');
                                            setShowMenu(false);
                                        }}
                                    >
                                        {t('nav.settings')}
                                    </button>
                                    {user.role === 'admin' && (
                                        <button
                                            className="menu-btn menu-admin"
                                            onClick={() => {
                                                navigate('/admin');
                                                setShowMenu(false);
                                            }}
                                        >
                                            {t('admin.dashboard', 'Admin Panel')}
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <button
                                    className="menu-btn menu-login"
                                    onClick={() => {
                                        navigate('/login');
                                        setShowMenu(false);
                                    }}
                                >
                                    {t('nav.login')}
                                </button>
                            )}
                        </div>

                        {/* Quick links section */}
                        <div className="menu-section">
                            <h3 className="menu-section-title">{t('common.quickLinks', 'Courants')}</h3>
                            <ul className="menu-quick-links">
                                {canUsePromoCart() && (
                                    <li className="menu-quick-item-deals">
                                        <button
                                            type="button"
                                            className="menu-quick-link"
                                            onClick={() => {
                                                navigate('/promo-cart');
                                                setShowMenu(false);
                                            }}
                                        >
                                            {t('nav.promoCart')} {promoCartCount > 0 ? `(${promoCartCount})` : ''}
                                        </button>
                                    </li>
                                )}
                                {user && user.role !== 'admin' && (
                                    <li className="menu-quick-item-cart">
                                        <button
                                            className="menu-quick-link menu-cart-btn"
                                            onClick={() => {
                                                navigate('/cart');
                                                setShowMenu(false);
                                            }}
                                        >
                                            <span className="menu-cart-icon">
                                                <PanierIcon />
                                                {cartCount > 0 && <span className="menu-cart-badge">{cartCount}</span>}
                                            </span>
                                        </button>
                                    </li>
                                )}
                                {user && (
                                    <li>
                                        <button
                                            className="menu-quick-link"
                                            onClick={() => {
                                                navigate(user.role === 'admin' ? '/admin/orders' : '/orders');
                                                setShowMenu(false);
                                            }}
                                        >
                                            {user.role === 'admin' ? t('admin.orders', 'Toutes les commandes') : t('nav.orders')}
                                        </button>
                                    </li>
                                )}
                            </ul>
                        </div>
                    </div>
                </>
            )}

        </nav>

        <Snackbar
            open={snackbarOpen}
            autoHideDuration={6000}
            onClose={() => setSnackbarOpen(false)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        >
            <Alert onClose={() => setSnackbarOpen(false)} severity="info" sx={{ width: '100%' }}>
                {snackbarMessage}
            </Alert>
        </Snackbar>
        </>
    );
}
export default Navbar;
