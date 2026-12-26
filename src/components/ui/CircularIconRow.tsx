import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface CircularIconRowProps {
  icon: React.ReactNode;
  iconBg?: string;
  label: string;
  subtitle?: string;
  valueText?: string;
  badgeCount?: number;
  active?: boolean;
  disabled?: boolean;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Clean list row for Settings and navigation hubs.
 */
export const CircularIconRow: React.FC<CircularIconRowProps> = ({
  icon,
  iconBg = 'bg-[var(--zapp-primary)] text-[var(--zapp-button-text)]',
  label,
  subtitle,
  valueText,
  badgeCount,
  active = false,
  disabled = false,
  trailing,
  showChevron = true,
  onClick,
  className = '',
}) => {
  const interactive = typeof onClick === 'function' && !disabled;

  const content = (
    <>
      <span
        aria-hidden="true"
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`text-sm font-semibold truncate ${
              active ? 'text-[var(--zapp-accent)]' : 'text-[var(--zapp-text)]'
            }`}
          >
            {label}
          </span>
          {typeof badgeCount === 'number' && badgeCount > 0 && (
            <span
              className="min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center tabular-nums shrink-0"
              style={{
                backgroundColor: 'var(--zapp-badge)',
                color: 'var(--zapp-badge-text)',
              }}
            >
              {badgeCount}
            </span>
          )}
        </span>
        {subtitle && (
          <span className="block text-xs text-[var(--zapp-muted)] truncate mt-0.5">
            {subtitle}
          </span>
        )}
      </span>

      {valueText && (
        <span className="text-xs font-medium text-[var(--zapp-muted)] whitespace-nowrap shrink-0">
          {valueText}
        </span>
      )}

      {trailing ? (
        <span className="shrink-0">{trailing}</span>
      ) : showChevron && interactive ? (
        <ChevronRight
          aria-hidden="true"
          className="w-4 h-4 text-[var(--zapp-muted)] shrink-0"
        />
      ) : null}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`w-full min-h-[58px] px-3.5 py-2.5 flex items-center gap-3.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--zapp-primary)] disabled:opacity-50 ${
          active
            ? 'bg-[var(--zapp-card-hover)]'
            : 'hover:bg-[var(--zapp-card-hover)]'
        } ${className}`.trim()}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`w-full min-h-[58px] px-3.5 py-2.5 flex items-center gap-3.5 ${className}`.trim()}
    >
      {content}
    </div>
  );
};
