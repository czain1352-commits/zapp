import React, { useMemo, useState } from 'react';
import { Check, Image as ImageIcon, RotateCcw, Upload, X } from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import {
  BACKGROUND_CATEGORIES,
  BACKGROUND_PRESETS,
  compressBackgroundImage,
} from '../../theme/backgroundPresets';
import { useZappTheme } from '../../theme/ThemeProvider';
import { BackgroundCategory, BackgroundConfig } from '../../theme/themeTypes';

export const ChatWallpaperModal: React.FC<{
  chatId: string;
  chatTitle: string;
  onClose: () => void;
}> = ({ chatId, chatTitle, onClose }) => {
  const { state, chatTheme, setChatWallpaper, resetChatWallpaper } = useZappTheme();
  const initialConfig: BackgroundConfig =
    state.chatAppearance.perChatWallpapers[chatId] || state.chatAppearance.defaultWallpaper;

  const [draft, setDraft] = useState<BackgroundConfig>({ ...initialConfig });
  const [category, setCategory] = useState<BackgroundCategory | 'All'>('All');
  const [error, setError] = useState('');

  const filtered = useMemo(
    () =>
      BACKGROUND_PRESETS.filter((b) =>
        category === 'All' ? true : b.category === category,
      ),
    [category],
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const url = await compressBackgroundImage(file);
      setDraft((prev) => ({
        ...prev,
        customImageDataUrl: url,
        presetId: null,
        gradientEnabled: false,
      }));
    } catch {
      setError('Could not process that image file.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div className="zapp-card rounded-3xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl zapp-enter">
        <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ImageIcon className="w-5 h-5 zapp-icon-accent shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">Chat Wallpaper</h3>
              <p className="text-[11px] text-[var(--zapp-muted)] truncate">{chatTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Preview */}
          <div
            className="relative h-32 rounded-2xl border overflow-hidden p-3 flex flex-col justify-end gap-1.5"
            style={{ backgroundColor: chatTheme.background, borderColor: chatTheme.border }}
          >
            <WallpaperCanvas
              config={draft}
              pattern={state.chatAppearance.pattern}
              scope="absolute"
            />
            <div className="relative z-10 flex justify-start">
              <span
                className="px-3 py-1 rounded-xl text-[11px]"
                style={{
                  backgroundColor: chatTheme.incomingBubble,
                  color: chatTheme.incomingText,
                }}
              >
                Wallpaper preview
              </span>
            </div>
            <div className="relative z-10 flex justify-end">
              <span
                className="px-3 py-1 rounded-xl text-[11px] font-medium"
                style={{
                  background: chatTheme.useGradient
                    ? `linear-gradient(135deg, ${chatTheme.outgoingStart}, ${chatTheme.outgoingEnd})`
                    : chatTheme.outgoingStart,
                  color: chatTheme.outgoingText,
                }}
              >
                Saved just for {chatTitle}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="zapp-btn-primary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Photo
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleUpload(e)}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  gradientEnabled: !prev.gradientEnabled,
                  customImageDataUrl: null,
                }))
              }
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold ${
                draft.gradientEnabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
              }`}
            >
              Gradient {draft.gradientEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetChatWallpaper(chatId);
                onClose();
              }}
              className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Use Default
            </button>
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          {draft.gradientEnabled && (
            <div className="flex items-center gap-4 p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]">
              <label className="flex items-center gap-2 text-xs">
                <span>Start</span>
                <input
                  type="color"
                  value={draft.gradientColorA}
                  onChange={(e) => setDraft((p) => ({ ...p, gradientColorA: e.target.value }))}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center gap-2 text-xs">
                <span>End</span>
                <input
                  type="color"
                  value={draft.gradientColorB}
                  onChange={(e) => setDraft((p) => ({ ...p, gradientColorB: e.target.value }))}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
            </div>
          )}

          {/* Adjustments */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span>Bright</span>
                <span className="font-mono">{draft.brightness}%</span>
              </div>
              <input
                type="range"
                min={40}
                max={150}
                value={draft.brightness}
                onChange={(e) => setDraft((p) => ({ ...p, brightness: Number(e.target.value) }))}
                className="w-full accent-[var(--zapp-primary)]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span>Blur</span>
                <span className="font-mono">{draft.blur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={draft.blur}
                onChange={(e) => setDraft((p) => ({ ...p, blur: Number(e.target.value) }))}
                className="w-full accent-[var(--zapp-primary)]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span>Opacity</span>
                <span className="font-mono">{draft.opacity}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={draft.opacity}
                onChange={(e) => setDraft((p) => ({ ...p, opacity: Number(e.target.value) }))}
                className="w-full accent-[var(--zapp-primary)]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['All', ...BACKGROUND_CATEGORIES] as const)
              .filter((c) => c !== 'Custom Wallpapers')
              .map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    category === cat ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  {cat}
                </button>
              ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {filtered.map((bg) => {
              const active =
                !draft.customImageDataUrl && !draft.gradientEnabled && draft.presetId === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      presetId: bg.id,
                      customImageDataUrl: null,
                      gradientEnabled: false,
                    }))
                  }
                  className={`p-1.5 rounded-xl border text-left ${
                    active
                      ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/30'
                      : 'border-[var(--zapp-border)]'
                  }`}
                >
                  <div
                    className="h-12 rounded-lg mb-1"
                    style={{
                      background:
                        bg.cssBackground === 'transparent' ? chatTheme.background : bg.cssBackground,
                    }}
                  />
                  <p className="text-[11px] font-semibold truncate">{bg.name}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--zapp-border)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setChatWallpaper(chatId, draft);
              onClose();
            }}
            className="zapp-btn-primary h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            Apply Wallpaper
          </button>
        </div>
      </div>
    </div>
  );
};
