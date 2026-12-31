import React from 'react';

/**
 * @param {{ toasts: Array<{ id: string, type?: 'info'|'success'|'warning'|'danger', message: string }>, onDismiss: (id: string) => void }} props
 */
export default function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="admin-toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`admin-toast admin-toast--${t.type || 'info'}`}
          role="status"
        >
          <i className={`admin-toast__icon fas ${t.type === 'danger' ? 'fa-exclamation-circle' : t.type === 'success' ? 'fa-check-circle' : t.type === 'warning' ? 'fa-bell' : 'fa-info-circle'}`} aria-hidden />
          <span className="admin-toast__msg">{t.message}</span>
          <button type="button" className="admin-toast__close" onClick={() => onDismiss(t.id)} aria-label="Close">
            <i className="fas fa-times" />
          </button>
        </div>
      ))}
    </div>
  );
}
