import React from 'react';
import { Loader2, Search, X } from 'lucide-react';

export interface SearchPillInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  loading?: boolean;
  onClear?: () => void;
  containerClassName?: string;
}

/**
 * Clean themed search input with leading search icon and clear button.
 */
export const SearchPillInput = React.forwardRef<HTMLInputElement, SearchPillInputProps>(
  (
    {
      value,
      loading = false,
      onClear,
      placeholder = 'Search...',
      className = '',
      containerClassName = '',
      ...rest
    },
    ref,
  ) => {
    const hasValue = typeof value === 'string' ? value.length > 0 : Boolean(value);

    return (
      <div className={`relative flex items-center w-full min-w-0 ${containerClassName}`.trim()}>
        <Search
          aria-hidden="true"
          className="w-4 h-4 text-[var(--zapp-muted)] absolute left-4 pointer-events-none shrink-0"
        />
        <input
          ref={ref}
          type="search"
          value={value}
          placeholder={placeholder}
          className={`zapp-input w-full min-h-[44px] pl-10 pr-10 rounded-full text-sm placeholder:text-[var(--zapp-muted)] ${className}`.trim()}
          {...rest}
        />
        {loading && (
          <Loader2
            aria-hidden="true"
            className={`w-4 h-4 animate-spin text-[var(--zapp-accent)] absolute pointer-events-none ${
              hasValue && onClear ? 'right-10' : 'right-3.5'
            }`}
          />
        )}
        {hasValue && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search"
            className="absolute right-1.5 w-8 h-8 rounded-full flex items-center justify-center text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  },
);

SearchPillInput.displayName = 'SearchPillInput';
