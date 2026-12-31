import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../Composantes/Navbar';
import Footer from '../Composantes/Footer';
import { api, fetchAPI } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import CircularProgress from '@mui/material/CircularProgress';
import './Notifications.css';

function Notifications() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'client') {
      navigate('/');
      return;
    }
    fetchNotifications();
  }, [user, authLoading, navigate]);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const data = await fetchAPI(api.notifications);
      setNotifications(data.data.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load notifications');
      console.error('Error fetching notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  const markAsRead = async (id) => {
    try {
      await fetchAPI(api.markNotificationRead(id), { method: 'PUT' });
      setNotifications(notifications.map((notif) =>
        notif.id === id ? { ...notif, is_read: true } : notif
      ));
      window.dispatchEvent(new Event('notificationsUpdated'));
    } catch (err) {
      console.error('Error marking notification as read:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await fetchAPI(api.markAllNotificationsRead, { method: 'PUT' });
      setNotifications(notifications.map((notif) => ({ ...notif, is_read: true })));
      window.dispatchEvent(new Event('notificationsUpdated'));
    } catch (err) {
      console.error('Error marking all notifications as read:', err);
    }
  };

  const handleNotificationClick = (notification) => {
    if (!notification.is_read) {
      markAsRead(notification.id);
    }

    // Navigate based on notification type
    if (notification.type === 'order_status' && notification.data?.order_id) {
      navigate(`/orders`);
    } else if (notification.type === 'new_offer' && (notification.data?.product_slug || notification.data?.product_id)) {
      navigate(`/product/${notification.data.product_slug || notification.data.product_id}`);
    }
  };

  if (loading) return <><Navbar /><div className="container notifications-loading"><CircularProgress size={50} sx={{ color: '#3b82f6' }} /></div><Footer /></>;
  if (!user) return null;

  return (
    <>
      <Navbar />
      <div className="notifications-container">
        <h1 className="notifications-page-title">
          <strong>
            <span className="nav-subtitle">Snow</span> Notification
          </strong>
        </h1>

        {error && <div className="alert alert-error">{error}</div>}

        {notifications.length > 0 && (
          <div className="notifications-actions">
            <button className="btn-mark-all-read" onClick={markAllAsRead}>
              {t('notifications.markAllRead', 'Mark All as Read')}
            </button>
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="notifications-empty">
            <p>{t('notifications.empty', 'No notifications yet')}</p>
          </div>
        ) : (
          <div className="notifications-list">
            {notifications.map(notification => (
              <div
                key={notification.id}
                className={`notification-item ${!notification.is_read ? 'unread' : ''}`}
                onClick={() => handleNotificationClick(notification)}
              >
                <div className="notification-content">
                  <h3 className="notification-title">{notification.title}</h3>
                  <p className="notification-message">{notification.message}</p>
                  <span className="notification-date">
                    {new Date(notification.created_at).toLocaleDateString()}
                  </span>
                </div>
                {!notification.is_read && (
                  <div className="notification-unread-indicator"></div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <Footer />
    </>
  );
}

export default Notifications;
