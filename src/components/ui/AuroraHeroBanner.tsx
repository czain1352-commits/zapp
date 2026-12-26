import React from 'react';

export interface AuroraHeroBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  ribbons?: boolean;
  bordered?: boolean;
  radius?: 'none' | '2xl' | '3xl';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const RADIUS_CLASSES = {
  none: '',
  '2xl': 'rounded-2xl',
  '3xl': 'rounded-2xl sm:rounded-3xl',
};

const PADDING_CLASSES = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6 sm:p-8',
};

/**
 * Clean solid themed header banner matching the active color theme.
 * Keeps white foreground text readable in both Light and Dark modes.
 */
export const AuroraHeroBanner: React.FC<AuroraHeroBannerProps> = ({
  ribbons: _ribbons,
  bordered = false,
  radius = '2xl',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  return (
    <div
      className={`relative overflow-hidden zapp-aurora-banner text-white ${RADIUS_CLASSES[radius]} ${PADDING_CLASSES[padding]} ${
        bordered ? 'border border-white/15' : ''
      } ${className}`.trim()}
      {...rest}
    >
      <div className="relative z-10">{children}</div>
    </div>
  );
};
