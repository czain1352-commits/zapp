import React, { useMemo, useState } from 'react';
import { Check, Image as ImageIcon, Moon, Palette, SlidersHorizontal, Sun, X } from 'lucide-react';
import { CHAT_PATTERNS } from '../../theme/backgroundPresets';
import { THEME_PRESETS, useZappTheme } from '../../theme/ThemeProvider';

interface ChatThemeQuickModalProps {
  hasActiveChat: boolean;
  onOpenChatWallpaper?: () => void;
  onOpenFullThemeSettings?: () => void;
  onClose: () => void;
}

export const ChatThemeQuickModal: React.FC<ChatThemeQuickModalProps> = ({
  hasActiveChat,
  onOpenChatWallpaper,
  onOpenFullThemeSettings,
  onClose,
}) => {
  const {
    state,
    isDark,
    activeThemeLabel,
    toggleDarkLight,
    applyThemePreset,
    updateChatAppearance,
  } = useZappTheme();

  const [modeFilter, setModeFilter] = useState<'all' | 'dark' | 'light'>('all');

  const filteredPresets = useMemo(() => {
    return THEME_PRESETS.filter((preset) => {
      if (modeFilter === 'dark') return preset.isDark;
      if (modeFilter === 'light') return !preset.isDark;
      return true;
    });
  }, [modeFilter]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Change chat theme"
      className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 zapp-enter"
      onClick={onClose}
    >
      <div
        className="zapp-card w-full max-w-lg max-h-[88vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">Chat Theme</h2>
              <p className="text-xs text-[var(--zapp-muted)] truncate">
                Active: {activeThemeLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme selector"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Quick Mode & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'light', label: 'Light' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModeFilter(tab.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    modeFilter === tab.id
                      ? 'zapp-btn-primary'
                      : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleDarkLight}
              className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 zapp-icon-accent" />
                  Switch to Light
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 zapp-icon-accent" />
                  Switch to Dark
                </>
              )}
            </button>
          </div>

          {/* Preset Swatch Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {filteredPresets.map((preset) => {
              const isSelected =
                state.themeMode !== 'custom' && state.activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyThemePreset(preset.id)}
                  className={`group p-2.5 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/30 bg-[var(--zapp-surface)]'
                      : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/50 bg-[var(--zapp-surface)]/50'
                  }`}
                >
                  <div
                    className="h-11 rounded-xl mb-2 p-2 flex items-end justify-between relative overflow-hidden"
                    style={{ backgroundColor: preset.palette.background }}
                  >
                    <span
                      className="h-3.5 w-10 rounded-md"
                      style={{ backgroundColor: preset.palette.receivedBubble }}
                    />
                    <span
                      className="h-3.5 w-12 rounded-md"
                      style={{
                        background: `linear-gradient(135deg, ${preset.palette.primary}, ${preset.palette.secondary})`,
                      }}
                    />
                    {isSelected && (
                      <span
                        className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-white shadow"
                        style={{ backgroundColor: preset.palette.primary }}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold truncate">{preset.name}</p>
                  <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                    {preset.isDark ? 'Dark' : 'Light'}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Chat Bubble & Pattern Quick Controls */}
          <div className="pt-3 border-t border-[var(--zapp-border)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold">Gradient Message Bubbles</p>
                <p className="text-[11px] text-[var(--zapp-muted)]">
                  Smooth accent blend on sent messages
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.chatAppearance.useBubbleGradient}
                onClick={() =>
                  updateChatAppearance({
                    useBubbleGradient: !state.chatAppearance.useBubbleGradient,
                  })
                }
                className={`h-8 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  state.chatAppearance.useBubbleGradient
                    ? 'zapp-btn-primary'
                    : 'zapp-btn-secondary'
                }`}
              >
                {state.chatAppearance.useBubbleGradient ? 'On' : 'Off'}
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold">Chat Background Pattern</p>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CHAT_PATTERNS.map((pat) => {
                  const active = state.chatAppearance.pattern === pat.id;
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => updateChatAppearance({ pattern: pat.id })}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                      }`}
                    >
                      {pat.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {hasActiveChat && onOpenChatWallpaper && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChatWallpaper();
                }}
                className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ImageIcon className="w-3.5 h-3.5 zapp-icon-accent" />
                Wallpaper
              </button>
            )}
            {onOpenFullThemeSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullThemeSettings();
                }}
                className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 zapp-icon-accent" />
                More Themes
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="zapp-btn-primary h-9 px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
