import React, { useEffect, useState, useRef } from 'react';
import { notificationsAPI } from '../services/api';
import { TrackingSocket } from '../services/socket';
import { useAuthStore } from '../services/authStore';

export const NotificationCenter: React.FC = () => {
  const { user } = useAuthStore();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showPopup, setShowPopup] = useState(false);
  const [toasts, setToasts] = useState<any[]>([]);
  const popupRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    try {
      const res = await notificationsAPI.list();
      setNotifications(res.data);
    } catch (err) {
      console.error('[Notifications] Failed to load:', err);
    }
  };

  useEffect(() => {
    if (!user) return;

    fetchNotifications();

    // Subscribe to user room
    TrackingSocket.subscribeUser(user.id);
    const socket = TrackingSocket.connect();

    // Listen for new notifications
    const handleNewNotification = (notification: any) => {
      console.log('[NotificationCenter] WebSocket notification received:', notification);
      setNotifications((prev) => [notification, ...prev]);
      
      // Add a floating toast alert
      const toastId = Date.now().toString();
      setToasts((prev) => [...prev, { ...notification, toastId }]);

      // Remove toast after 4 seconds
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.toastId !== toastId));
      }, 4000);
    };

    socket.on('notification', handleNewNotification);

    return () => {
      socket.off('notification', handleNewNotification);
    };
  }, [user]);

  // Close popup if clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setShowPopup(false);
      }
    };
    if (showPopup) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showPopup]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await notificationsAPI.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
    } catch (err) {
      console.error('[Notifications] Mark as read failed:', err);
    }
  };

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }} ref={popupRef}>
      {/* Bell Icon & Unread Count */}
      <div className="notification-bell" onClick={() => setShowPopup(!showPopup)}>
        <span>🔔</span>
        {unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}
      </div>

      {/* Notifications Popover Dropdown */}
      {showPopup && (
        <div className="notifications-popup">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
            <h3 style={{ fontSize: '14px', margin: 0, color: 'var(--text-primary)' }}>Notifications</h3>
            {unreadCount > 0 && (
              <span style={{ fontSize: '11px', color: 'var(--primary)', cursor: 'pointer', fontWeight: '700' }} onClick={async () => {
                const unread = notifications.filter(n => !n.readAt);
                for (const n of unread) {
                  await handleMarkAsRead(n.id);
                }
              }}>
                Mark all read
              </span>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '300px', overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '16px 0', color: 'var(--text-secondary)', fontSize: '12px' }}>
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="notification-item"
                  style={{
                    backgroundColor: !n.readAt ? 'rgba(59, 130, 246, 0.05)' : 'transparent',
                    cursor: !n.readAt ? 'pointer' : 'default',
                    padding: '8px 4px',
                    borderRadius: '4px',
                    marginBottom: '4px'
                  }}
                  onClick={() => !n.readAt && handleMarkAsRead(n.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div className="notification-title">{n.title}</div>
                    {!n.readAt && <div style={{ width: '6px', height: '6px', backgroundColor: 'var(--primary)', borderRadius: '50%' }} />}
                  </div>
                  <div className="notification-body">{n.body}</div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', textAlign: 'right' }}>
                    {new Date(n.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Floating In-App Toast Container */}
      <div style={{
        position: 'fixed',
        top: '20px',
        right: '20px',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        pointerEvents: 'none'
      }}>
        {toasts.map((t) => (
          <div
            key={t.toastId}
            style={{
              pointerEvents: 'auto',
              background: 'rgba(30, 41, 59, 0.95)',
              borderLeft: '4px solid var(--primary)',
              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
              borderRadius: '6px',
              padding: '12px 16px',
              color: '#fff',
              minWidth: '280px',
              maxWidth: '350px',
              animation: 'slideIn 0.3s ease forwards',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              border: '1px solid rgba(255, 255, 255, 0.05)'
            }}
          >
            <div style={{ fontWeight: '700', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>🔔 {t.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setToasts((prev) => prev.filter((prevT) => prevT.toastId !== t.toastId));
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '14px',
                  lineHeight: 1
                }}
              >
                &times;
              </button>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{t.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
