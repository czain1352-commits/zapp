import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { NeonPillButton } from './NeonPillButton';

export interface SheetModalFrameProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  leading?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  ariaLabel?: string;
  zIndexClass?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * Clean responsive modal / bottom-sheet container matching the active theme.
 */
export const SheetModalFrame: React.FC<SheetModalFrameProps> = ({
  open,
  onClose,
  title,
  subtitle,
  leading,
  headerActions,
  footer,
  maxWidthClass = 'sm:max-w-md',
  ariaLabel,
  zIndexClass = 'z-50',
  bodyClassName = 'p-4',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-black/50 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title || 'Dialog'}
      onClick={onClose}
    >
      <div
        className={`bg-[var(--zapp-card)] border border-[var(--zapp-border)] text-[var(--zapp-text)] shadow-xl w-full ${maxWidthClass} max-h-[88dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden zapp-enter`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span
            className="w-10 h-1 rounded-full bg-[var(--zapp-border)]"
            aria-hidden="true"
          />
        </div>

        {(title || leading || headerActions) && (
          <div className="px-5 pt-2.5 sm:pt-4 pb-3.5 flex items-center justify-between gap-3 border-b border-[var(--zapp-border)] shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {leading}
              {(title || subtitle) && (
                <div className="min-w-0">
                  {title && (
                    <h2 className="text-base font-bold tracking-tight truncate font-display">
                      {title}
                    </h2>
                  )}
                  {subtitle && (
                    <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                      {subtitle}
                    </p>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              <NeonPillButton
                variant="icon"
                size="sm"
                onClick={onClose}
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </NeonPillButton>
            </div>
          </div>
        )}

        <div className={`flex-1 overflow-y-auto overscroll-contain ${bodyClassName}`.trim()}>
          {children}
        </div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-[var(--zapp-border)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
