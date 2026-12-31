import React from 'react';
import AdminButton from './AdminButton';

/**
 * @param {{
 *   open: boolean,
 *   title: string,
 *   message: string,
 *   confirmLabel?: string,
 *   cancelLabel?: string,
 *   variant?: 'danger'|'primary',
 *   onConfirm: () => void,
 *   onClose: () => void,
 * }} props
 */
export default function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onClose,
}) {
  if (!open) return null;

  return (
    <div className="admin-modal-backdrop admin-modal-backdrop--confirm" role="presentation" onClick={onClose}>
      <div
        className="admin-modal admin-modal--confirm shadow-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-confirm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="admin-modal__head">
          <h2 id="admin-confirm-title" className="admin-modal__title">{title}</h2>
          <button type="button" className="admin-icon-btn" onClick={onClose} aria-label={cancelLabel}>
            <i className="fas fa-times" />
          </button>
        </div>
        <p className="admin-modal__body text-secondary mb-4">{message}</p>
        <div className="d-flex gap-2 justify-content-end">
          <AdminButton variant="outline" onClick={onClose}>
            {cancelLabel}
          </AdminButton>
          <AdminButton
            variant={variant === 'danger' ? 'danger' : 'primary'}
            iconClass="fas fa-check me-2"
            onClick={() => { onConfirm(); onClose(); }}
          >
            {confirmLabel}
          </AdminButton>
        </div>
      </div>
    </div>
  );
}
