import React from 'react';
import { Loader2 } from 'lucide-react';

export type NeonPillButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon';
export type NeonPillButtonSize = 'sm' | 'md' | 'lg';

export interface NeonPillButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: NeonPillButtonVariant;
  size?: NeonPillButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

const SIZE_CLASSES: Record<NeonPillButtonSize, string> = {
  sm: 'min-h-[38px] px-4 text-xs gap-1.5',
  md: 'min-h-[44px] px-5 text-sm gap-2',
  lg: 'min-h-[48px] px-6 text-sm sm:text-base gap-2',
};

const ICON_SIZE_CLASSES: Record<NeonPillButtonSize, string> = {
  sm: 'w-9 h-9',
  md: 'w-10 h-10 sm:w-11 sm:h-11',
  lg: 'w-12 h-12',
};

/**
 * Clean themed button and circular icon action button.
 */
export const NeonPillButton = React.forwardRef<HTMLButtonElement, NeonPillButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      fullWidth = false,
      leadingIcon,
      trailingIcon,
      disabled,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref,
  ) => {
    const isIcon = variant === 'icon';

    const variantClass =
      variant === 'primary'
        ? 'zapp-pill-primary font-semibold'
        : variant === 'secondary'
          ? 'zapp-pill-secondary font-semibold'
          : variant === 'ghost'
            ? 'bg-transparent text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card-hover)] font-semibold transition-colors'
            : variant === 'danger'
              ? 'bg-rose-600 hover:bg-rose-700 text-white border border-transparent font-semibold transition-colors'
              : 'zapp-icon-circle';

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={`inline-flex items-center justify-center rounded-full whitespace-nowrap shrink-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent disabled:opacity-50 disabled:cursor-not-allowed ${
          isIcon ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size]
        } ${fullWidth ? 'w-full' : ''} ${variantClass} ${className}`.trim()}
        {...rest}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          leadingIcon && <span className="inline-flex shrink-0">{leadingIcon}</span>
        )}
        {children}
        {!loading && trailingIcon && <span className="inline-flex shrink-0">{trailingIcon}</span>}
      </button>
    );
  },
);

NeonPillButton.displayName = 'NeonPillButton';
