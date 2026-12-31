import React from 'react';

const VARIANT_CLASS = {
  primary: 'btn-admin btn-admin-primary',
  success: 'btn-admin btn-admin-success',
  danger: 'btn-admin btn-admin-danger',
  warning: 'btn-admin btn-admin-warning',
  outline: 'btn-admin btn-admin-outline',
  ghost: 'btn-admin btn-admin-ghost',
};

/**
 * @param {{ variant?: keyof VARIANT_CLASS, iconClass?: string, children: React.ReactNode, className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>} props
 */
export default function AdminButton({
  variant = 'primary',
  iconClass,
  children,
  className = '',
  type = 'button',
  ...rest
}) {
  const v = VARIANT_CLASS[variant] || VARIANT_CLASS.primary;
  return (
    <button type={type} className={`${v} ${className}`.trim()} {...rest}>
      {iconClass ? <i className={`${iconClass} btn-admin-ico`.trim()} aria-hidden /> : null}
      {children}
    </button>
  );
}
