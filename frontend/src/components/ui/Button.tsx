import type { ComponentProps, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'warning' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-on-primary border-primary hover:bg-slate-800 disabled:bg-slate-300 disabled:border-slate-300',
  accent:
    'bg-accent-strong text-on-accent border-accent-strong hover:bg-emerald-800 disabled:bg-emerald-300 disabled:border-emerald-300',
  secondary:
    'bg-white text-foreground border-border hover:bg-muted disabled:opacity-50',
  warning:
    'bg-amber-600 text-white border-amber-600 hover:bg-amber-700 disabled:opacity-50',
  danger:
    'bg-destructive text-on-destructive border-destructive hover:bg-red-700 disabled:opacity-50',
  ghost:
    'bg-transparent text-secondary border-transparent hover:bg-muted hover:text-foreground disabled:opacity-50',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-10 px-4 text-sm gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center rounded-md border font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
