import React from 'react';

export interface SegmentedPillTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedPillTabsProps<T extends string = string> {
  items: readonly SegmentedPillTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  variant?: 'track' | 'chips';
  className?: string;
}

/**
 * Clean themed segmented tab switcher and filter chip bar.
 */
export function SegmentedPillTabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel = 'Filter options',
  fullWidth = false,
  size = 'md',
  variant = 'track',
  className = '',
}: SegmentedPillTabsProps<T>) {
  const isChips = variant === 'chips';
  const paddingClass = size === 'sm' ? 'px-3.5 min-h-[34px] text-xs' : 'px-4 min-h-[40px] text-xs sm:text-sm';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${
        isChips
          ? 'flex items-center gap-2 overflow-x-auto zapp-no-scrollbar'
          : `inline-flex items-center gap-1 p-1 rounded-full bg-[var(--zapp-surface)] border border-[var(--zapp-border)] ${fullWidth ? 'w-full' : ''}`
      } ${className}`.trim()}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={`${paddingClass} ${
              fullWidth && !isChips ? 'flex-1' : 'shrink-0'
            } rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)] disabled:opacity-45 ${
              active
                ? 'bg-[var(--zapp-button)] text-[var(--zapp-button-text)]'
                : isChips
                  ? 'bg-[var(--zapp-card)] border border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card-hover)]'
                  : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card-hover)]'
            }`}
          >
            {item.icon && <span className="inline-flex shrink-0">{item.icon}</span>}
            <span>{item.label}</span>
            {typeof item.count === 'number' && item.count > 0 && (
              <span
                className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center tabular-nums ${
                  active
                    ? 'bg-white/25 text-white'
                    : 'bg-[var(--zapp-accent-soft)] text-[var(--zapp-accent)]'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
