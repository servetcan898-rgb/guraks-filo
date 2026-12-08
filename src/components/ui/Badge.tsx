import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'default';
}

export const Badge = ({ children, variant = 'default' }: BadgeProps) => {
  const variants = {
    success: 'bg-green-500/10 text-green-500 border-green-500/20',
    warning: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
    danger: 'bg-red-500/10 text-red-500 border-red-500/20',
    info: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
    default: 'bg-foreground/5 text-foreground border-border'
  };

  return (
    <span className={`px-2.5 py-1 text-xs font-extrabold rounded-lg border ${variants[variant]}`}>
      {children}
    </span>
  );
};
