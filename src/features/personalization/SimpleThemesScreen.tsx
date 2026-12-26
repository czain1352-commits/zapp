import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Download,
  Eye,
  Maximize2,
  Monitor,
  Moon,
  Phone,
  RotateCcw,
  Sun,
  TreePine,
  Video,
  X,
} from 'lucide-react';
import materialUniverseSheet from '../../assets/images/zapp_material_universe_1798272420322.jpg';
import { MaterialThemePreviewCard } from '../../components/MaterialThemePreviewCard';
import { WoodenNaturePreviewCard } from '../../components/WoodenNaturePreviewCard';
import { useZappTheme } from '../../theme/ThemeProvider';
import {
  MATERIAL_CATEGORIES,
  MATERIAL_THEMES,
  MaterialThemeDefinition,
} from '../../theme/materialThemes';
import { SIMPLE_THEMES } from '../../theme/themePresets';
import {
  AppearanceMode,
  MaterialThemeCategory,
  SimpleThemeDefinition,
} from '../../theme/themeTypes';
import { WOODEN_NATURE_META } from '../../theme/woodenNatureTheme';

const MATERIAL_UNIVERSE_NAMES = [
  'Wooden Nature',
  'Ocean Material',
  'Cloud Material',
  'Fire Material',
  'Ice Material',
  'Crystal Material',
  'Galaxy Material',
  'Enchanted Forest',
  'Royal Gold',
  'Marble Palace',
] as const;

interface ModeOption {
  id: AppearanceMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    id: 'light',
    label: 'Light Mode',
    description: 'Bright and clean',
    icon: Sun,
  },
  {
    id: 'dark',
    label: 'Dark Mode',
    description: 'Easy on the eyes',
    icon: Moon,
  },
  {
    id: 'system',
    label: 'System Theme',
    description: 'Follow device setting',
    icon: Monitor,
  },
];

const ThemeMiniPreview: React.FC<{
  theme: SimpleThemeDefinition;
  isDark: boolean;
}> = ({ theme, isDark }) => {
  const p = isDark ? theme.dark : theme.light;
  return (
    <div
      className="rounded-xl border overflow-hidden select-none"
      style={{
        backgroundColor: p.background,
        borderColor: p.border,
      }}
    >
      {/* Mini Header */}
      <div
        className="px-3 py-2 flex items-center justify-between border-b"
        style={{
          backgroundColor: p.navigation,
          borderColor: p.border,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: p.primary }}
          />
          <span
            className="text-[11px] font-bold truncate"
            style={{ color: p.text }}
          >
            Zapp
          </span>
        </div>
        <span
          className="px-1.5 py-0.5 rounded-full text-[9px] font-bold tabular-nums leading-none"
          style={{
            backgroundColor: p.badgeColor,
            color: '#FFFFFF',
          }}
        >
          3
        </span>
      </div>

      {/* Mini Chat & Card Area */}
      <div
        className="p-2.5 space-y-2"
        style={{ backgroundColor: p.chatBackground }}
      >
        {/* Incoming Bubble */}
        <div className="flex justify-start">
          <div
            className="px-2.5 py-1 rounded-lg rounded-bl-sm border text-[10px] leading-snug max-w-[78%]"
            style={{
              backgroundColor: p.receivedBubble,
              borderColor: p.border,
              color: p.receivedText,
            }}
          >
            Hey! How are you?
          </div>
        </div>

        {/* Outgoing Bubble */}
        <div className="flex justify-end">
          <div
            className="px-2.5 py-1 rounded-lg rounded-br-sm text-[10px] font-medium leading-snug max-w-[78%]"
            style={{
              backgroundColor: p.chatBubble,
              color: p.buttonText,
            }}
          >
            Looks great!
          </div>
        </div>

        {/* Mini Card with Number & Primary Button */}
        <div
          className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2"
          style={{
            backgroundColor: p.card,
            borderColor: p.border,
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="text-[11px] font-bold tabular-nums"
              style={{ color: p.statsColor }}
            >
              1,250
            </span>
            <span
              className="text-[9px] truncate"
              style={{ color: p.mutedText }}
            >
              Points
            </span>
          </div>
          <span
            className="px-2 py-0.5 rounded-md text-[9px] font-semibold whitespace-nowrap"
            style={{
              backgroundColor: p.button,
              color: p.buttonText,
            }}
          >
            Open
          </span>
        </div>
      </div>

      {/* Mini Bottom Navigation */}
      <div
        className="px-3 py-1.5 flex items-center justify-around border-t text-[9px] font-semibold"
        style={{
          backgroundColor: p.navigation,
          borderColor: p.border,
        }}
      >
        <span style={{ color: isDark ? p.accent : p.primary }}>Chats</span>
        <span style={{ color: p.mutedText }}>Friends</span>
        <span style={{ color: p.mutedText }}>Rooms</span>
      </div>
    </div>
  );
};

export const SimpleThemesScreen: React.FC = () => {
  const {
    activeTheme,
    appearanceMode,
    isWoodenNature,
    isMaterialSkin,
    visualSkin,
    activeMaterial,
    systemPrefersDark,
    systemThemeSupported,
    setVisualSkin,
    applySimpleTheme,
    restoreDefaultTheme,
  } = useZappTheme();

  const isAnyMaterial = isWoodenNature || isMaterialSkin;
  const [selectedThemeId, setSelectedThemeId] = useState<string>(activeTheme.id);
  const [selectedMode, setSelectedMode] = useState<AppearanceMode>(appearanceMode);
  const [notice, setNotice] = useState<string>('');
  const [isConceptOpen, setIsConceptOpen] = useState<boolean>(false);
  const [materialCategory, setMaterialCategory] = useState<MaterialThemeCategory>('all');
  const [previewMaterial, setPreviewMaterial] = useState<MaterialThemeDefinition | null>(null);

  const filteredMaterials =
    materialCategory === 'all'
      ? MATERIAL_THEMES
      : MATERIAL_THEMES.filter((t) => t.category === materialCategory);

  // Keep local selection synced when active theme/mode changes externally (e.g. quick header toggle)
  useEffect(() => {
    setSelectedThemeId(activeTheme.id);
    setSelectedMode(appearanceMode);
  }, [activeTheme.id, appearanceMode]);

  useEffect(() => {
    if (!isConceptOpen && !previewMaterial) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsConceptOpen(false);
        setPreviewMaterial(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isConceptOpen, previewMaterial]);

  const previewIsDark =
    selectedMode === 'system' ? systemPrefersDark : selectedMode === 'dark';

  const hasChanges =
    isAnyMaterial ||
    selectedThemeId !== activeTheme.id ||
    selectedMode !== appearanceMode;

  const selectedTheme =
    SIMPLE_THEMES.find((t) => t.id === selectedThemeId) ?? SIMPLE_THEMES[0];

  const handleApply = () => {
    applySimpleTheme(selectedThemeId, selectedMode);
    const modeLabel =
      selectedMode === 'system'
        ? systemThemeSupported
          ? `System Theme (${systemPrefersDark ? 'Dark' : 'Light'})`
          : 'System Theme (Light fallback)'
        : selectedMode === 'dark'
          ? 'Dark Mode'
          : 'Light Mode';
    setNotice(`Applied ${selectedTheme.name} in ${modeLabel}.`);
  };

  const handleReset = () => {
    restoreDefaultTheme();
    setSelectedThemeId('classic-blue');
    setSelectedMode('system');
    setNotice('Reset to Classic Blue with System Theme.');
  };

  return (
    <div className="space-y-6 zapp-enter">
      {/* Page Title */}
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight font-display text-[var(--zapp-text)]">
          Themes
        </h2>
        <p className="text-sm text-[var(--zapp-muted)]">
          Transform the entire Zapp interface with 11 sculpted material themes, or keep the clean Original Zapp look.
        </p>
      </div>

      {/* Featured Wooden Nature Theme Card */}
      <div
        className={`rounded-2xl border-2 p-4 sm:p-5 space-y-4 transition-colors ${
          isWoodenNature
            ? 'border-[#8a4a16] bg-[#fff7e6] shadow-[0_6px_18px_rgba(56,32,19,0.2)]'
            : 'border-[var(--zapp-border)] bg-[var(--zapp-card)]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-11 h-11 rounded-xl wn-wood-plank border border-[#382013] flex items-center justify-center shrink-0">
              <TreePine className="w-5 h-5 text-[#ffca45]" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold font-display text-[var(--zapp-text)]">
                  {WOODEN_NATURE_META.name}
                </h3>
                {isWoodenNature && (
                  <span className="wn-unread-badge inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold">
                    <Check className="w-3 h-3" />
                    Active
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                {WOODEN_NATURE_META.tagline}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isWoodenNature) {
                setVisualSkin('original');
                setNotice(`Switched back to Original Zapp (${selectedTheme.name}).`);
              } else {
                setVisualSkin('wooden-nature');
                setNotice('Wooden Nature theme applied across Zapp.');
              }
            }}
            className={`min-h-[44px] px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap ${
              isWoodenNature ? 'zapp-btn-secondary' : 'wn-gold-btn'
            }`}
          >
            {isWoodenNature ? (
              <>Switch to Original Zapp</>
            ) : (
              <>
                <Check className="w-4 h-4" />
                Use Wooden Nature
              </>
            )}
          </button>
        </div>

        <WoodenNaturePreviewCard />

        {/* Exact Signature Palette */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {WOODEN_NATURE_META.swatches.map((swatch) => (
            <div
              key={swatch.hex}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70"
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: swatch.hex }}
              />
              <span className="text-[11px] font-semibold text-[var(--zapp-text)] whitespace-nowrap">
                {swatch.label}
              </span>
              <span className="text-[10px] font-mono text-[var(--zapp-muted)]">
                {swatch.hex}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Material Theme Universe Interactive Gallery */}
      <div className="pt-3 border-t border-[var(--zapp-border)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold font-display text-[var(--zapp-text)]">
                Material Theme Universe
              </h3>
              {isAnyMaterial && activeMaterial && (
                <span className="wn-unread-badge inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold">
                  <Check className="w-3 h-3" />
                  {activeMaterial.name}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--zapp-muted)]">
              Every material physically reshapes bars, buttons, chat bubbles, voice players, calls, rooms, and ornaments.
            </p>
          </div>
          {isAnyMaterial && (
            <button
              type="button"
              onClick={() => {
                setVisualSkin('original');
                setNotice(`Switched back to Original Zapp (${selectedTheme.name}).`);
              }}
              className="zapp-btn-secondary min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              Switch to Original Zapp
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter material themes"
          className="flex items-center gap-2 overflow-x-auto zapp-no-scrollbar pb-1"
        >
          {MATERIAL_CATEGORIES.map((cat) => {
            const active = materialCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMaterialCategory(cat.id)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'zapp-btn-primary border-transparent'
                    : 'bg-[var(--zapp-card)] border-[var(--zapp-border)] text-[var(--zapp-text)] hover:bg-[var(--zapp-card-hover)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* 11 Material Preview Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredMaterials.map((mat) => {
            const isActive = visualSkin === mat.id;
            return (
              <div
                key={mat.id}
                className={`rounded-2xl border-2 p-3 flex flex-col gap-3 transition-all ${
                  isActive
                    ? 'bg-[var(--zapp-card)] shadow-[0_8px_22px_rgba(0,0,0,0.18)]'
                    : 'border-[var(--zapp-border)] bg-[var(--zapp-card)] hover:bg-[var(--zapp-card-hover)]'
                }`}
                style={
                  isActive
                    ? {
                        borderColor: mat.accentColor,
                        boxShadow: `0 0 0 1px ${mat.accentColor}, 0 8px 22px rgba(0,0,0,0.16)`,
                      }
                    : undefined
                }
              >
                <button
                  type="button"
                  onClick={() => setPreviewMaterial(mat)}
                  aria-label={`Preview ${mat.name}`}
                  className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)] rounded-xl"
                >
                  <MaterialThemePreviewCard theme={mat} compact />
                </button>

                <div className="space-y-1.5 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[var(--zapp-text)] truncate">
                        {mat.name}
                      </h4>
                      <p className="text-[11px] text-[var(--zapp-muted)] line-clamp-2 leading-snug">
                        {mat.tagline}
                      </p>
                    </div>
                    {isActive && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap"
                        style={{
                          background: mat.preview.ctaBg,
                          color: mat.preview.ctaText,
                          border: `1px solid ${mat.preview.ctaBorder}`,
                        }}
                      >
                        <Check className="w-3 h-3" />
                        Active
                      </span>
                    )}
                  </div>

                  {/* Color Swatch Dots */}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    {mat.swatches.slice(0, 6).map((sw) => (
                      <span
                        key={sw.hex + sw.label}
                        title={`${sw.label} (${sw.hex})`}
                        className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                    <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-[var(--zapp-muted)]">
                      {mat.isDark ? 'Dark' : 'Light'}
                    </span>
                  </div>
                </div>

                {/* Preview & Apply Actions */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMaterial(mat)}
                    className="zapp-btn-secondary min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVisualSkin(mat.id);
                      setNotice(`${mat.name} applied across Zapp.`);
                    }}
                    className="min-h-[38px] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-transform active:scale-[0.98]"
                    style={{
                      background: isActive ? mat.preview.barBg : mat.preview.ctaBg,
                      color: isActive ? mat.preview.barText : mat.preview.ctaText,
                      borderColor: isActive ? mat.preview.barBorder : mat.preview.ctaBorder,
                      borderRadius: mat.preview.radiusButton,
                    }}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isActive ? 'Applied' : 'Apply'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Original Zapp Theme Section Heading */}
      <div className="pt-2 border-t border-[var(--zapp-border)] space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold font-display text-[var(--zapp-text)]">
            Original Zapp Theme
          </h3>
          {!isAnyMaterial && (
            <span className="text-xs font-semibold text-[var(--zapp-muted)]">
              Active
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--zapp-muted)]">
          Choose a clean color theme and appearance mode for the standard Zapp look.
        </p>
      </div>

      {/* Three Appearance Mode Buttons */}
      <div
        role="group"
        aria-label="Appearance mode"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isSelected = selectedMode === opt.id;
          const subtitle =
            opt.id === 'system'
              ? systemThemeSupported
                ? `Using ${systemPrefersDark ? 'Dark' : 'Light'} now`
                : 'Unavailable · Light fallback'
              : opt.description;

          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedMode(opt.id);
                setNotice('');
              }}
              className={`min-h-[60px] px-4 py-3 rounded-xl border text-left flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)] ${
                isSelected
                  ? 'border-[var(--zapp-primary)] bg-[var(--zapp-card)]'
                  : 'border-[var(--zapp-border)] bg-[var(--zapp-card)] hover:bg-[var(--zapp-card-hover)]'
              }`}
              style={
                isSelected
                  ? {
                      boxShadow: '0 0 0 1px var(--zapp-primary)',
                    }
                  : undefined
              }
            >
              <span
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--zapp-primary)'
                    : 'var(--zapp-surface)',
                  color: isSelected
                    ? 'var(--zapp-button-text)'
                    : 'var(--zapp-text)',
                }}
              >
                <Icon className="w-5 h-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[var(--zapp-text)]">
                  {opt.label}
                </span>
                <span className="block text-xs text-[var(--zapp-muted)] truncate">
                  {subtitle}
                </span>
              </span>
              {isSelected && (
                <Check
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--zapp-accent)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Six Simple Colorful Theme Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {SIMPLE_THEMES.map((theme) => {
          const isSelected = selectedThemeId === theme.id;
          const isActiveNow = activeTheme.id === theme.id;
          const themePalette = previewIsDark ? theme.dark : theme.light;

          return (
            <button
              key={theme.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedThemeId(theme.id);
                setNotice('');
              }}
              className="text-left rounded-2xl border p-3.5 space-y-3 bg-[var(--zapp-card)] hover:bg-[var(--zapp-card-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)]"
              style={{
                borderColor: isSelected ? themePalette.primary : 'var(--zapp-border)',
                boxShadow: isSelected
                  ? `0 0 0 1px ${themePalette.primary}`
                  : undefined,
              }}
            >
              <ThemeMiniPreview theme={theme} isDark={previewIsDark} />

              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: theme.swatch }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--zapp-text)] truncate">
                      {theme.name}
                    </p>
                    <p className="text-xs text-[var(--zapp-muted)] truncate">
                      {theme.description}
                    </p>
                  </div>
                </div>

                {isSelected ? (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: themePalette.button,
                      color: themePalette.buttonText,
                    }}
                  >
                    <Check className="w-3 h-3" />
                    Selected
                  </span>
                ) : isActiveNow ? (
                  <span className="text-[11px] font-medium text-[var(--zapp-muted)] shrink-0 whitespace-nowrap">
                    Current
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Actions: Apply Theme & Reset to Default */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--zapp-border)]">
        <button
          type="button"
          onClick={handleReset}
          className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          Reset to Default
        </button>

        <div className="flex flex-wrap items-center gap-3">
          {notice && (
            <p className="text-xs font-medium text-[var(--zapp-muted)]" role="status">
              {notice}
            </p>
          )}
          <button
            type="button"
            onClick={handleApply}
            disabled={!hasChanges && Boolean(notice)}
            className="zapp-btn-primary min-h-[44px] px-6 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            Apply Theme
          </button>
        </div>
      </div>

      {/* ZAPP – Material Theme Universe Concept Sheet */}
      <div className="pt-4 border-t border-[var(--zapp-border)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-base font-bold font-display text-[var(--zapp-text)]">
              ZAPP – Material Theme Universe (Concept Preview)
            </h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Visual concept sheet showcasing all 10 sculpted material UI designs. Tap the image to view full screen.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsConceptOpen(true)}
              className="zapp-btn-secondary min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Full Screen
            </button>
            <a
              href={materialUniverseSheet}
              download="ZAPP-Material-Theme-Universe.jpg"
              className="zapp-btn-secondary min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Save
            </a>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsConceptOpen(true)}
          aria-label="Open ZAPP Material Theme Universe concept sheet in full screen"
          className="group relative block w-full overflow-hidden rounded-2xl border border-[var(--zapp-border)] bg-[#0f1115] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)]"
        >
          <img
            src={materialUniverseSheet}
            alt="ZAPP Material Theme Universe showing 10 sculpted smartphone UI themes: Wooden Nature, Ocean, Cloud, Fire, Ice, Crystal, Galaxy, Enchanted Forest, Royal Gold, and Marble Palace"
            className="w-full h-auto object-contain transition-transform duration-300 group-hover:scale-[1.01]"
          />
        </button>

        <div className="flex flex-wrap gap-1.5">
          {MATERIAL_UNIVERSE_NAMES.map((name, idx) => (
            <span
              key={name}
              className="px-2.5 py-1 rounded-lg border border-[var(--zapp-border)] bg-[var(--zapp-card)] text-[11px] font-medium text-[var(--zapp-text)] whitespace-nowrap"
            >
              {idx + 1}. {name}
            </span>
          ))}
        </div>
      </div>

      {/* Full-Size Material Theme Preview Modal */}
      {previewMaterial && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewMaterial.name} preview`}
          onClick={() => setPreviewMaterial(null)}
          className="fixed inset-0 z-[125] bg-black/75 p-3 sm:p-6 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border-2 p-4 sm:p-5 space-y-4 shadow-2xl"
            style={{
              backgroundColor: previewMaterial.palette.background,
              borderColor: previewMaterial.preview.barBorder,
              color: previewMaterial.palette.text,
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h3 className="text-lg font-extrabold font-display truncate">
                  {previewMaterial.name}
                </h3>
                <p className="text-xs opacity-80">{previewMaterial.tagline}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMaterial(null)}
                aria-label="Close material preview"
                className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-opacity hover:opacity-80"
                style={{
                  background: previewMaterial.preview.barBg,
                  color: previewMaterial.preview.barText,
                  borderColor: previewMaterial.preview.barBorder,
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <MaterialThemePreviewCard theme={previewMaterial} />

            {/* Live Call & Notification Strip */}
            <div
              className="p-3 border flex flex-wrap items-center justify-between gap-3"
              style={{
                background: previewMaterial.preview.barBg,
                borderColor: previewMaterial.preview.barBorder,
                color: previewMaterial.preview.barText,
                borderRadius: previewMaterial.preview.radiusCard,
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-8 h-8 flex items-center justify-center shrink-0 border"
                  style={{
                    background: previewMaterial.preview.ctaBg,
                    color: previewMaterial.preview.ctaText,
                    borderColor: previewMaterial.preview.ctaBorder,
                    borderRadius: previewMaterial.preview.radiusButton,
                  }}
                >
                  <Bell className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Incoming Call &amp; Alerts</p>
                  <p className="text-[11px] opacity-85 truncate">
                    Ali Khan is calling on Zapp...
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className="w-8 h-8 flex items-center justify-center border"
                  style={{
                    background: previewMaterial.preview.badgeBg,
                    color: previewMaterial.preview.badgeText,
                    borderColor: previewMaterial.preview.barBorder,
                    borderRadius: previewMaterial.preview.radiusButton,
                  }}
                >
                  <Phone className="w-3.5 h-3.5" />
                </span>
                <span
                  className="w-8 h-8 flex items-center justify-center border"
                  style={{
                    background: previewMaterial.preview.ctaBg,
                    color: previewMaterial.preview.ctaText,
                    borderColor: previewMaterial.preview.ctaBorder,
                    borderRadius: previewMaterial.preview.radiusButton,
                  }}
                >
                  <Video className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>

            {/* Material Details */}
            <div className="flex flex-wrap gap-1.5">
              {previewMaterial.materialNotes.map((note) => (
                <span
                  key={note}
                  className="px-2.5 py-1 text-[11px] font-semibold border"
                  style={{
                    background: previewMaterial.preview.bubbleInBg,
                    color: previewMaterial.preview.bubbleInText,
                    borderColor: previewMaterial.preview.bubbleInBorder,
                    borderRadius: previewMaterial.preview.radiusButton,
                  }}
                >
                  {note}
                </span>
              ))}
            </div>

            {/* Exact Palette Swatches */}
            <div className="flex flex-wrap gap-2">
              {previewMaterial.swatches.map((sw) => (
                <div
                  key={sw.hex + sw.label}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border"
                  style={{
                    backgroundColor: previewMaterial.palette.card,
                    borderColor: previewMaterial.palette.border,
                    color: previewMaterial.palette.text,
                  }}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span className="text-[11px] font-semibold whitespace-nowrap">{sw.label}</span>
                  <span className="text-[10px] font-mono opacity-75">{sw.hex}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: previewMaterial.palette.border }}>
              <button
                type="button"
                onClick={() => setPreviewMaterial(null)}
                className="min-h-[42px] px-4 rounded-xl text-xs font-semibold border"
                style={{
                  backgroundColor: previewMaterial.palette.surface,
                  borderColor: previewMaterial.palette.border,
                  color: previewMaterial.palette.text,
                }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setVisualSkin(previewMaterial.id);
                  setNotice(`${previewMaterial.name} applied across Zapp.`);
                  setPreviewMaterial(null);
                }}
                className="min-h-[42px] px-5 text-sm font-bold inline-flex items-center gap-2 border"
                style={{
                  background: previewMaterial.preview.ctaBg,
                  color: previewMaterial.preview.ctaText,
                  borderColor: previewMaterial.preview.ctaBorder,
                  borderRadius: previewMaterial.preview.radiusButton,
                }}
              >
                <Check className="w-4 h-4" />
                {visualSkin === previewMaterial.id ? 'Active Theme' : `Apply ${previewMaterial.name}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Concept Sheet Lightbox */}
      {isConceptOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ZAPP Material Theme Universe Concept Sheet"
          onClick={() => setIsConceptOpen(false)}
          className="fixed inset-0 z-[120] bg-black/90 p-3 sm:p-6 flex flex-col items-center justify-center gap-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl flex items-center justify-between gap-3 text-white"
          >
            <p className="text-sm font-semibold truncate">
              ZAPP – Material Theme Universe (10 Theme Concept Sheet)
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={materialUniverseSheet}
                download="ZAPP-Material-Theme-Universe.jpg"
                className="min-h-[36px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Save
              </a>
              <button
                type="button"
                onClick={() => setIsConceptOpen(false)}
                aria-label="Close full screen preview"
                className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl max-h-[82vh] overflow-auto rounded-2xl border border-white/15 bg-[#0f1115]"
          >
            <img
              src={materialUniverseSheet}
              alt="ZAPP Material Theme Universe concept sheet"
              className="w-full h-auto block"
            />
          </div>
        </div>
      )}
    </div>
  );
};
