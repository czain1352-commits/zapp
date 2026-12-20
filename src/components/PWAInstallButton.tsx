import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          variant === 'full'
            ? 'zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0'
            : 'zapp-btn-secondary min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
          <div className="zapp-enter zapp-card w-full max-w-sm rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
                    color: 'var(--zapp-button-text)',
                  }}
                >
                  <Smartphone className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold font-display">Add Zapp to Home Screen</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="zapp-btn-secondary w-8 h-8 rounded-xl flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-sm text-[var(--zapp-muted)] space-y-2.5 leading-relaxed">
                <p>
                  1. Open this link in <strong className="text-[var(--zapp-text)]">Safari</strong>.
                </p>
                <p className="inline-flex items-center gap-1.5 flex-wrap">
                  2. Tap the <strong className="text-[var(--zapp-text)]">Share</strong> icon <Share className="w-4 h-4 inline zapp-icon-accent" /> at the bottom.
                </p>
                <p>
                  3. Tap <strong className="text-[var(--zapp-text)]">Add to Home Screen</strong> → <strong className="text-[var(--zapp-text)]">Add</strong>.
                </p>
              </div>
            ) : (
              <div className="text-sm text-[var(--zapp-muted)] space-y-2.5 leading-relaxed">
                <p>
                  1. Open the <strong className="text-[var(--zapp-text)]">published link</strong> directly in <strong className="text-[var(--zapp-text)]">Chrome</strong>.
                </p>
                <p>
                  2. Tap the <strong className="text-[var(--zapp-text)]">⋮</strong> menu in the top-right corner of Chrome.
                </p>
                <p>
                  3. Tap <strong className="text-[var(--zapp-text)]">Add to Home screen</strong> or <strong className="text-[var(--zapp-text)]">Install app</strong>.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="zapp-btn-primary w-full h-10 rounded-xl text-xs font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    const handleUpdate = () => setUpdateReady(true);
    window.addEventListener('zapp:sw-update', handleUpdate);
    return () => window.removeEventListener('zapp:sw-update', handleUpdate);
  }, []);

  if (isOnline && !updateReady) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 right-4 sm:right-auto z-50 flex flex-col gap-2 max-w-sm">
      {!isOnline && (
        <div
          role="status"
          className="zapp-enter zapp-card flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5 zapp-icon-accent shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">Offline — Cached view</p>
            <p className="text-[11px] text-[var(--zapp-muted)]">
              Calls, uploads, push alerts, and server verification pause until you reconnect.
            </p>
          </div>
        </div>
      )}

      {updateReady && (
        <div
          role="status"
          className="zapp-enter zapp-card flex items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-xs shadow-lg"
        >
          <span className="font-medium inline-flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 zapp-icon-accent shrink-0" />
            New Zapp version ready
          </span>
          <button
            type="button"
            onClick={() => {
              const fn = (window as unknown as { __ZAPP_APPLY_SW_UPDATE__?: () => Promise<void> })
                .__ZAPP_APPLY_SW_UPDATE__;
              if (fn) {
                void fn();
              } else {
                window.location.reload();
              }
            }}
            className="zapp-btn-primary h-7 px-3 rounded-lg text-[11px] font-semibold shrink-0"
          >
            Update
          </button>
        </div>
      )}
    </div>
  );
};
