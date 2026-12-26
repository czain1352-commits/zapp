import React from 'react';
import { Check, Grid } from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import { NeonPillButton, SheetModalFrame } from '../../components/ui';
import { CHAT_PATTERNS } from '../../theme/backgroundPresets';
import { useZappTheme } from '../../theme/ThemeProvider';

export const ChatWallpaperModal: React.FC<{
  chatId: string;
  chatTitle: string;
  onClose: () => void;
}> = ({ chatTitle, onClose }) => {
  const { state, chatTheme, setChatPattern } = useZappTheme();

  return (
    <SheetModalFrame
      open
      onClose={onClose}
      title="Chat Background"
      subtitle={chatTitle}
      ariaLabel="Chat background pattern"
      maxWidthClass="max-w-sm"
      zIndexClass="z-[96]"
      leading={
        <div className="w-9 h-9 rounded-full bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
          <Grid className="w-4 h-4" style={{ color: 'var(--zapp-accent)' }} />
        </div>
      }
      footer={
        <div className="flex justify-end">
          <NeonPillButton variant="primary" size="sm" onClick={onClose}>
            Done
          </NeonPillButton>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          className="relative h-28 rounded-xl border overflow-hidden p-3 flex flex-col justify-end gap-1.5"
          style={{
            backgroundColor: chatTheme.background,
            borderColor: 'var(--zapp-border)',
          }}
        >
          <WallpaperCanvas pattern={state.chatAppearance.pattern} scope="absolute" />
          <div className="relative z-10 flex justify-start">
            <span
              className="px-3 py-1 rounded-lg rounded-bl-sm border text-xs"
              style={{
                backgroundColor: chatTheme.incomingBubble,
                borderColor: 'var(--zapp-border)',
                color: chatTheme.incomingText,
              }}
            >
              Clean and easy to read
            </span>
          </div>
          <div className="relative z-10 flex justify-end">
            <span
              className="px-3 py-1 rounded-lg rounded-br-sm text-xs font-medium"
              style={{
                backgroundColor: chatTheme.outgoingStart,
                color: chatTheme.outgoingText,
              }}
            >
              Sounds good!
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {CHAT_PATTERNS.map((pat) => {
            const active = state.chatAppearance.pattern === pat.id;
            return (
              <button
                key={pat.id}
                type="button"
                onClick={() => setChatPattern(pat.id)}
                className="min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors bg-[var(--zapp-card)] hover:bg-[var(--zapp-card-hover)]"
                style={{
                  borderColor: active ? 'var(--zapp-primary)' : 'var(--zapp-border)',
                  boxShadow: active ? '0 0 0 1px var(--zapp-primary)' : undefined,
                  color: active ? 'var(--zapp-accent)' : 'var(--zapp-text)',
                }}
              >
                {active && <Check className="w-3.5 h-3.5" />}
                {pat.label}
              </button>
            );
          })}
        </div>
      </div>
    </SheetModalFrame>
  );
};
