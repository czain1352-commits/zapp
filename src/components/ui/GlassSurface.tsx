import React from 'react';

export type GlassSurfaceVariant = 'base' | 'elevated' | 'subtle';
export type GlassSurfaceRadius = 'lg' | 'xl' | '2xl' | '3xl';
export type GlassSurfacePadding = 'none' | 'sm' | 'md' | 'lg';

export interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: GlassSurfaceVariant;
  radius?: GlassSurfaceRadius;
  padding?: GlassSurfacePadding;
  interactive?: boolean;
  featured?: boolean;
  as?: 'div' | 'section' | 'article' | 'aside';
}

const RADIUS_MAP: Record<GlassSurfaceRadius, string> = {
  lg: 'rounded-xl',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  '3xl': 'rounded-2xl',
};

const PADDING_MAP: Record<GlassSurfacePadding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5 sm:p-6',
};

/**
 * Clean solid card container styled consistently by the active theme.
 */
export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  variant = 'base',
  radius = '2xl',
  padding = 'none',
  interactive = false,
  featured = false,
  as: Tag = 'div',
  className = '',
  children,
  ...rest
}) => {
  const variantClass =
    variant === 'elevated'
      ? 'zapp-glass-elevated'
      : variant === 'subtle'
        ? 'bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-[var(--zapp-text)]'
        : 'zapp-glass';

  const featuredClass = featured ? 'border-[var(--zapp-primary)]' : '';

  const interactiveClass = interactive
    ? 'cursor-pointer hover:bg-[var(--zapp-card-hover)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)]'
    : '';

  return (
    <Tag
      className={`${variantClass} ${RADIUS_MAP[radius]} ${PADDING_MAP[padding]} ${featuredClass} ${interactiveClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </Tag>
  );
};
