import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Share, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { GlassSurface, NeonPillButton, SheetModalFrame } from './ui';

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
      <NeonPillButton
        variant={variant === 'full' ? 'primary' : 'secondary'}
        size="sm"
        leadingIcon={<Download className="w-3.5 h-3.5" />}
        onClick={() => void handleClick()}
      >
        Install App
      </NeonPillButton>

      <SheetModalFrame
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Add Zapp to Home Screen"
        ariaLabel="Add Zapp to Home Screen"
        leading={
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
              color: 'var(--zapp-button-text)',
            }}
          >
            <Smartphone className="w-4 h-4" />
          </div>
        }
        maxWidthClass="sm:max-w-sm"
        bodyClassName="p-5 space-y-4"
      >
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

        <NeonPillButton
          variant="primary"
          size="md"
          fullWidth
          onClick={() => setShowGuide(false)}
        >
          Got it
        </NeonPillButton>
      </SheetModalFrame>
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
        <GlassSurface
          variant="elevated"
          radius="2xl"
          padding="sm"
          className="zapp-enter flex items-start gap-2 text-xs shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5 zapp-icon-accent shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">Offline — Cached view</p>
            <p className="text-[11px] text-[var(--zapp-muted)]">
              Calls, uploads, push alerts, and server verification pause until you reconnect.
            </p>
          </div>
        </GlassSurface>
      )}

      {updateReady && (
        <GlassSurface
          variant="elevated"
          radius="2xl"
          padding="sm"
          className="zapp-enter flex items-center justify-between gap-3 text-xs shadow-lg"
        >
          <span className="font-medium inline-flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 zapp-icon-accent shrink-0" />
            New Zapp version ready
          </span>
          <NeonPillButton
            size="sm"
            variant="primary"
            onClick={() => {
              const fn = (window as unknown as { __ZAPP_APPLY_SW_UPDATE__?: () => Promise<void> })
                .__ZAPP_APPLY_SW_UPDATE__;
              if (fn) {
                void fn();
              } else {
                window.location.reload();
              }
            }}
          >
            Update
          </NeonPillButton>
        </GlassSurface>
      )}
    </div>
  );
};
