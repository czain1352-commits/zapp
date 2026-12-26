import React from 'react';

export interface NeonToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Clean accessible toggle switch using the active theme accent color.
 */
export const NeonToggleSwitch: React.FC<NeonToggleSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
  className = '',
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)] disabled:opacity-50 ${
        checked
          ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]'
          : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]'
      } ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
};
