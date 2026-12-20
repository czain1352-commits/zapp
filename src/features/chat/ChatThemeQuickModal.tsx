import React, { useMemo, useState } from 'react';
import { Check, Image as ImageIcon, Palette, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { CHAT_PATTERNS } from '../../theme/backgroundPresets';
import { CHAT_THEME_PRESETS, getChatThemePresetById } from '../../theme/chatThemePresets';
import { useZappTheme } from '../../theme/ThemeProvider';
import { ChatInterfacePreview } from '../personalization/ThemeStudioPanels';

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
    chatTheme,
    applyChatThemePreset,
    resetChatThemeToApp,
    updateChatAppearance,
  } = useZappTheme();

  const [modeFilter, setModeFilter] = useState<'all' | 'dark' | 'light'>('all');
  const [previewId, setPreviewId] = useState<string | null>(null);

  const filteredPresets = useMemo(() => {
    return CHAT_THEME_PRESETS.filter((preset) => {
      if (modeFilter === 'dark') return preset.isDark;
      if (modeFilter === 'light') return !preset.isDark;
      return true;
    });
  }, [modeFilter]);

  const previewPreset = previewId ? getChatThemePresetById(previewId) : undefined;
  const livePreviewTheme = previewPreset || chatTheme;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Change chat theme"
      className="fixed inset-0 z-[95] bg-black/65 flex items-center justify-center p-4 zapp-enter"
      onClick={onClose}
    >
      <div
        className="zapp-card w-full max-w-xl max-h-[90vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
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
                Chats only · Main app theme stays unchanged
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat theme selector"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Live Chat Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold truncate">
                {previewPreset ? `Previewing: ${previewPreset.name}` : `Active: ${chatTheme.name}`}
              </p>
              {previewPreset && (
                <button
                  type="button"
                  onClick={() => {
                    applyChatThemePreset(previewPreset.id);
                    setPreviewId(null);
                  }}
                  className="zapp-btn-primary h-7 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Check className="w-3 h-3" />
                  Apply
                </button>
              )}
            </div>
            <ChatInterfacePreview
              theme={livePreviewTheme}
              useGradient={state.chatAppearance.useBubbleGradient}
              wallpaper={previewPreset ? undefined : state.chatAppearance.defaultWallpaper}
              compact
            />
          </div>

          {/* Filter & Match App Theme */}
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
              onClick={() => {
                resetChatThemeToApp();
                setPreviewId(null);
              }}
              className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                chatTheme.isUsingAppTheme
                  ? 'border border-[var(--zapp-primary)] text-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                  : 'zapp-btn-secondary'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Match App
            </button>
          </div>

          {/* 8 Scoped Chat Theme Presets */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {filteredPresets.map((preset) => {
              const isActive =
                state.chatAppearance.activeChatThemeId === preset.id &&
                !state.chatAppearance.useCustomBubbleColors;
              const isPreviewing = previewId === preset.id;
              return (
                <div
                  key={preset.id}
                  className={`p-2 rounded-2xl border text-left transition-colors space-y-1.5 ${
                    isActive
                      ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                      : isPreviewing
                        ? 'border-[var(--zapp-accent)] bg-[var(--zapp-surface)]'
                        : 'border-[var(--zapp-border)] bg-[var(--zapp-card)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewId(preset.id)}
                    className="w-full h-11 rounded-xl p-1.5 flex items-end justify-between relative overflow-hidden border border-black/15"
                    style={{ backgroundColor: preset.background }}
                  >
                    <span
                      className="h-3 w-8 rounded-md"
                      style={{ backgroundColor: preset.incomingBubble }}
                    />
                    <span
                      className="h-3 w-10 rounded-md"
                      style={{
                        background: `linear-gradient(135deg, ${preset.outgoingStart}, ${preset.outgoingEnd})`,
                      }}
                    />
                    {isActive && (
                      <span
                        className="absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-white"
                        style={{ backgroundColor: preset.outgoingStart }}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                  <p className="text-[11px] font-semibold truncate">{preset.name}</p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewId(preset.id)}
                      className="zapp-btn-secondary flex-1 h-7 rounded-lg text-[10px] font-semibold whitespace-nowrap"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      disabled={isActive}
                      onClick={() => {
                        applyChatThemePreset(preset.id);
                        setPreviewId(null);
                      }}
                      className={`flex-1 h-7 rounded-lg text-[10px] font-semibold whitespace-nowrap ${
                        isActive
                          ? 'border border-[var(--zapp-primary)] text-[var(--zapp-primary)] cursor-default'
                          : 'zapp-btn-primary'
                      }`}
                    >
                      {isActive ? 'Active' : 'Apply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Chat Bubble & Pattern Quick Controls */}
          <div className="pt-3 border-t border-[var(--zapp-border)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold">Gradient Message Bubbles</p>
                <p className="text-[11px] text-[var(--zapp-muted)]">
                  Subtle gradient blend on sent messages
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
                Chat Studio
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
