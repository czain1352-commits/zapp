import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { NeonPillButton } from './NeonPillButton';

export interface ScreenHeaderProps {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  transparent?: boolean;
  sticky?: boolean;
  className?: string;
}

/**
 * Clean solid single-row screen header respecting mobile safe areas.
 */
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  subtitle,
  onBack,
  backLabel = 'Back',
  leading,
  actions,
  transparent = false,
  sticky = true,
  className = '',
}) => {
  return (
    <header
      className={`${sticky ? 'sticky top-0 z-30' : ''} ${
        transparent
          ? 'bg-transparent border-b border-transparent'
          : 'zapp-nav border-b border-[var(--zapp-border)] bg-[var(--zapp-nav)]'
      } min-h-[56px] sm:min-h-[64px] px-4 sm:px-6 flex items-center justify-between gap-3 ${className}`.trim()}
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {onBack && (
          <NeonPillButton
            variant="icon"
            size="md"
            onClick={onBack}
            aria-label={backLabel}
            className="w-10 h-10 shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </NeonPillButton>
        )}
        {leading}
        {(title || subtitle) && (
          <div className="min-w-0">
            {title && (
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate leading-tight font-display">
                {title}
              </h1>
            )}
            {subtitle && (
              <p className="text-xs text-[var(--zapp-muted)] truncate leading-tight mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
};
