import React from 'react';
import { Check, Layers, Monitor, Moon, Palette, SlidersHorizontal, Sun, TreePine } from 'lucide-react';
import { NeonPillButton, SheetModalFrame } from '../../components/ui';
import { useZappTheme } from '../../theme/ThemeProvider';
import { MATERIAL_THEMES } from '../../theme/materialThemes';
import { SIMPLE_THEMES } from '../../theme/themePresets';
import { AppearanceMode } from '../../theme/themeTypes';

interface ChatThemeQuickModalProps {
  hasActiveChat: boolean;
  onOpenChatWallpaper?: () => void;
  onOpenFullThemeSettings?: () => void;
  onClose: () => void;
}

export const ChatThemeQuickModal: React.FC<ChatThemeQuickModalProps> = ({
  onOpenFullThemeSettings,
  onClose,
}) => {
  const {
    activeTheme,
    appearanceMode,
    isWoodenNature,
    isMaterialSkin,
    visualSkin,
    isDark,
    setVisualSkin,
    applySimpleTheme,
    setThemeMode,
  } = useZappTheme();

  const isAnyMaterial = isWoodenNature || isMaterialSkin;
  const extraMaterials = MATERIAL_THEMES.filter((t) => t.id !== 'wooden-nature');

  const modes: Array<{ id: AppearanceMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <SheetModalFrame
      open
      onClose={onClose}
      title="Themes"
      subtitle="Switch material skins or pick a clean color theme"
      ariaLabel="Choose theme"
      maxWidthClass="max-w-md"
      zIndexClass="z-[95]"
      leading={
        <div className="w-9 h-9 rounded-full bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
          <Palette className="w-4 h-4" style={{ color: 'var(--zapp-accent)' }} />
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-2">
          {onOpenFullThemeSettings ? (
            <NeonPillButton
              variant="secondary"
              size="sm"
              leadingIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
              onClick={() => {
                onClose();
                onOpenFullThemeSettings();
              }}
            >
              All Themes
            </NeonPillButton>
          ) : (
            <span />
          )}

          <NeonPillButton variant="primary" size="sm" onClick={onClose}>
            Done
          </NeonPillButton>
        </div>
      }
    >
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setVisualSkin(isWoodenNature ? 'original' : 'wooden-nature')}
          className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border-2 flex items-center justify-between gap-2 text-left transition-colors ${
            isWoodenNature
              ? 'wn-gold-btn'
              : 'wn-wood-plank border-[#382013] text-[#fff7e6]'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <TreePine className={`w-4 h-4 shrink-0 ${isWoodenNature ? 'text-[#382013]' : 'text-[#ffca45]'}`} />
            <span className="min-w-0">
              <span className="block text-xs font-bold truncate">Wooden Nature</span>
              <span className={`block text-[11px] truncate ${isWoodenNature ? 'text-[#382013]/85' : 'text-[#ffe8ad]'}`}>
                {isWoodenNature ? 'Active · Tap to use Original Zapp' : 'Carved wood, parchment & gold'}
              </span>
            </span>
          </span>
          {isWoodenNature && <Check className="w-4 h-4 shrink-0" />}
        </button>

        {/* Material Universe Quick Switcher */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--zapp-text-muted)]">
              <Layers className="w-3.5 h-3.5" />
              Material Themes
            </span>
            {isMaterialSkin && !isWoodenNature && (
              <button
                type="button"
                onClick={() => setVisualSkin('original')}
                className="text-[11px] font-semibold text-[var(--zapp-accent)] hover:underline"
              >
                Use Original
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {extraMaterials.map((mat) => {
              const selected = visualSkin === mat.id;
              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => setVisualSkin(selected ? 'original' : mat.id)}
                  className="px-2.5 py-2 border text-left flex items-center justify-between gap-2 transition-all hover:opacity-95"
                  style={{
                    borderRadius: mat.preview.radiusButton,
                    background: mat.preview.barBg,
                    borderColor: selected ? mat.preview.highlightColor : mat.preview.barBorder,
                    color: mat.preview.barText,
                    boxShadow: selected ? `0 0 0 2px ${mat.preview.highlightColor}` : undefined,
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-4 h-4 shrink-0 border"
                      style={{
                        background: mat.preview.ctaBg,
                        borderColor: mat.preview.ctaBorder,
                        borderRadius: mat.preview.radiusButton,
                      }}
                    />
                    <span className="text-[11px] font-bold truncate">
                      {mat.name.replace(' Material', '')}
                    </span>
                  </span>
                  {selected && (
                    <Check
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: mat.preview.highlightColor }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {modes.map((m) => {
            const Icon = m.icon;
            const active = !isAnyMaterial && appearanceMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setThemeMode(m.id)}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  active
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)] text-[var(--zapp-button-text)]'
                    : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-[var(--zapp-text)] hover:bg-[var(--zapp-card-hover)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {SIMPLE_THEMES.map((theme) => {
            const p = isDark ? theme.dark : theme.light;
            const isSelected = !isAnyMaterial && activeTheme.id === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => applySimpleTheme(theme.id, appearanceMode)}
                className="p-3 rounded-xl border text-left transition-colors bg-[var(--zapp-card)] hover:bg-[var(--zapp-card-hover)] flex items-center justify-between gap-2"
                style={{
                  borderColor: isSelected ? p.primary : 'var(--zapp-border)',
                  boxShadow: isSelected ? `0 0 0 1px ${p.primary}` : undefined,
                }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-5 h-5 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: theme.swatch }}
                  />
                  <span className="text-xs font-semibold text-[var(--zapp-text)] truncate">
                    {theme.name}
                  </span>
                </span>
                {isSelected && (
                  <Check className="w-4 h-4 shrink-0" style={{ color: p.primary }} />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </SheetModalFrame>
  );
};
