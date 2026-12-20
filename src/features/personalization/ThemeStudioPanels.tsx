import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Edit3,
  Heart,
  Home,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Monitor,
  Moon,
  Paintbrush,
  Palette,
  Phone,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import { CHAT_PATTERNS } from '../../theme/backgroundPresets';
import { CHAT_THEME_PRESETS, getChatThemePresetById } from '../../theme/chatThemePresets';
import {
  auditAppPalette,
  auditChatTheme,
  isValidHexColor,
  pickReadableForeground,
} from '../../theme/contrastUtils';
import { getPresetById, THEME_PRESETS } from '../../theme/themePresets';
import { useZappTheme } from '../../theme/ThemeProvider';
import {
  BackgroundConfig,
  ChatThemePreset,
  ThemeMode,
  ZappThemePalette,
} from '../../theme/themeTypes';

const APP_COLOR_FIELDS: { key: keyof ZappThemePalette; label: string; group: 'Surfaces' | 'Actions & Text' }[] = [
  { key: 'background', label: 'App Background', group: 'Surfaces' },
  { key: 'navigation', label: 'Sidebar & Nav', group: 'Surfaces' },
  { key: 'card', label: 'Cards & Panels', group: 'Surfaces' },
  { key: 'surface', label: 'Elevated Surface', group: 'Surfaces' },
  { key: 'input', label: 'Input Field', group: 'Surfaces' },
  { key: 'border', label: 'Borders & Dividers', group: 'Surfaces' },
  { key: 'primary', label: 'Primary Accent', group: 'Actions & Text' },
  { key: 'secondary', label: 'Secondary Accent', group: 'Actions & Text' },
  { key: 'button', label: 'Button Fill', group: 'Actions & Text' },
  { key: 'buttonText', label: 'Button Text', group: 'Actions & Text' },
  { key: 'text', label: 'Main Text', group: 'Actions & Text' },
  { key: 'mutedText', label: 'Muted Text', group: 'Actions & Text' },
  { key: 'icon', label: 'Icons', group: 'Actions & Text' },
  { key: 'accent', label: 'Highlight Accent', group: 'Actions & Text' },
];

const CHAT_COLOR_FIELDS: { key: 'chatBackgroundColor' | 'headerBg' | 'headerText' | 'outgoingColor' | 'outgoingGradientEnd' | 'outgoingTextColor' | 'incomingColor' | 'incomingTextColor' | 'inputBg' | 'inputText' | 'timestampColor' | 'accentColor'; label: string }[] = [
  { key: 'chatBackgroundColor', label: 'Chat Background' },
  { key: 'headerBg', label: 'Chat Header' },
  { key: 'headerText', label: 'Header Text' },
  { key: 'outgoingColor', label: 'Sent Bubble Start' },
  { key: 'outgoingGradientEnd', label: 'Sent Bubble End' },
  { key: 'outgoingTextColor', label: 'Sent Message Text' },
  { key: 'incomingColor', label: 'Received Bubble' },
  { key: 'incomingTextColor', label: 'Received Text' },
  { key: 'inputBg', label: 'Input Background' },
  { key: 'inputText', label: 'Input Text' },
  { key: 'timestampColor', label: 'Timestamps' },
  { key: 'accentColor', label: 'Chat Accent' },
];

export const AppInterfacePreview: React.FC<{
  palette: ZappThemePalette;
  title: string;
  subtitle?: string;
  bgConfig?: BackgroundConfig;
  compact?: boolean;
}> = ({ palette, title, subtitle, bgConfig, compact = false }) => {
  const safeText = pickReadableForeground(palette.card, palette.text);
  const safeMuted = pickReadableForeground(palette.card, palette.mutedText);
  const safeBtnText = pickReadableForeground(palette.button, palette.buttonText);

  return (
    <div
      className="relative rounded-2xl overflow-hidden border transition-colors"
      style={{
        backgroundColor: palette.background,
        borderColor: palette.border,
        color: palette.text,
      }}
    >
      {bgConfig && <WallpaperCanvas config={bgConfig} scope="absolute" />}
      <div className={`relative z-10 flex ${compact ? 'min-h-[152px]' : 'min-h-[214px]'}`}>
        {/* Miniature Sidebar Navigation */}
        <div
          className="w-12 sm:w-28 shrink-0 border-r p-2 sm:p-2.5 flex flex-col justify-between"
          style={{
            backgroundColor: palette.navigation,
            borderColor: palette.border,
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 px-1 py-1">
              <span
                className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${palette.primary}, ${palette.secondary})`,
                  color: safeBtnText,
                }}
              >
                <Zap className="w-3.5 h-3.5" />
              </span>
              <span className="hidden sm:inline text-xs font-bold truncate" style={{ color: palette.text }}>
                Zapp
              </span>
            </div>

            {[
              { label: 'Home', icon: Home, active: true },
              { label: 'Chats', icon: MessageSquare, active: false },
              { label: 'Rooms', icon: Users, active: false },
            ].map((nav) => {
              const Icon = nav.icon;
              return (
                <div
                  key={nav.label}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-medium"
                  style={
                    nav.active
                      ? { backgroundColor: palette.surface, color: palette.text }
                      : { color: palette.mutedText }
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: nav.active ? palette.icon : palette.mutedText }} />
                  <span className="hidden sm:inline truncate">{nav.label}</span>
                </div>
              );
            })}
          </div>
          <div className="hidden sm:block text-[10px] px-2 truncate" style={{ color: palette.mutedText }}>
            Navigation
          </div>
        </div>

        {/* Miniature Home Canvas */}
        <div className="flex-1 min-w-0 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold truncate" style={{ color: palette.text }}>
                {title}
              </p>
              {subtitle && (
                <p className="text-[10px] truncate" style={{ color: palette.mutedText }}>
                  {subtitle}
                </p>
              )}
            </div>
            <span
              className="px-2.5 py-1 rounded-lg text-[10px] font-semibold shrink-0 whitespace-nowrap"
              style={{ backgroundColor: palette.button, color: safeBtnText }}
            >
              Primary
            </span>
          </div>

          <div
            className="rounded-xl p-3 border space-y-2"
            style={{ backgroundColor: palette.card, borderColor: palette.border }}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: palette.surface, color: palette.icon }}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold truncate" style={{ color: safeText }}>
                  Workspace Card
                </p>
                <p className="text-[10px] truncate" style={{ color: safeMuted }}>
                  Clear body & secondary text contrast
                </p>
              </div>
            </div>
            {!compact && (
              <div className="flex items-center gap-2 pt-0.5">
                <span
                  className="px-2.5 py-1 rounded-lg text-[10px] font-semibold"
                  style={{ backgroundColor: palette.button, color: safeBtnText }}
                >
                  Open
                </span>
                <span
                  className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    color: safeText,
                  }}
                >
                  Secondary
                </span>
              </div>
            )}
          </div>

          {!compact && (
            <div
              className="h-7 rounded-lg px-2.5 flex items-center text-[10px] border"
              style={{
                backgroundColor: palette.input,
                borderColor: palette.border,
                color: palette.mutedText,
              }}
            >
              Search friends, rooms & settings...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ChatInterfacePreview: React.FC<{
  theme: Pick<
    ChatThemePreset,
    | 'background'
    | 'headerBg'
    | 'headerText'
    | 'headerMuted'
    | 'inputBg'
    | 'inputText'
    | 'inputBorder'
    | 'outgoingStart'
    | 'outgoingEnd'
    | 'outgoingText'
    | 'incomingBubble'
    | 'incomingText'
    | 'timestampColor'
    | 'accent'
    | 'border'
    | 'pattern'
  >;
  useGradient: boolean;
  wallpaper?: BackgroundConfig;
  title?: string;
  compact?: boolean;
}> = ({ theme, useGradient, wallpaper, title = 'Alex Morgan', compact = false }) => {
  const safeOutText = pickReadableForeground(theme.outgoingStart, theme.outgoingText);
  const safeInText = pickReadableForeground(theme.incomingBubble, theme.incomingText);
  const safeHeaderText = pickReadableForeground(theme.headerBg, theme.headerText);
  const safeHeaderMuted = pickReadableForeground(theme.headerBg, theme.headerMuted);
  const safeInputText = pickReadableForeground(theme.inputBg, theme.inputText);
  const safeTimestamp = pickReadableForeground(theme.background, theme.timestampColor);

  const sentBg = useGradient
    ? `linear-gradient(135deg, ${theme.outgoingStart}, ${theme.outgoingEnd})`
    : theme.outgoingStart;

  return (
    <div
      className="relative rounded-2xl overflow-hidden border transition-colors"
      style={{ backgroundColor: theme.background, borderColor: theme.border }}
    >
      {/* Chat Header */}
      <div
        className="relative z-10 px-3 py-2 border-b flex items-center justify-between gap-2"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
            style={{ backgroundColor: theme.outgoingStart, color: safeOutText }}
          >
            AM
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold truncate leading-tight" style={{ color: safeHeaderText }}>
              {title}
            </p>
            <p className="text-[10px] truncate leading-tight" style={{ color: safeHeaderMuted }}>
              Online · Scoped chat theme
            </p>
          </div>
        </div>
        <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accent }} />
      </div>

      {/* Message Canvas */}
      <div className={`relative ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'}`}>
        {wallpaper ? (
          <WallpaperCanvas config={wallpaper} pattern={theme.pattern} scope="absolute" />
        ) : (
          <WallpaperCanvas
            config={{
              presetId: 'bg-none',
              customImageDataUrl: null,
              brightness: 100,
              blur: 0,
              opacity: 100,
              gradientEnabled: false,
              gradientColorA: theme.outgoingStart,
              gradientColorB: theme.outgoingEnd,
            }}
            pattern={theme.pattern}
            scope="absolute"
          />
        )}

        <div className="relative z-10 space-y-1">
          <div className="flex justify-start">
            <div
              className="px-3 py-1.5 rounded-2xl rounded-bl-sm text-[11px] max-w-[82%] shadow-sm"
              style={{ backgroundColor: theme.incomingBubble, color: safeInText }}
            >
              Hey! Your chat theme stays separate from the main app.
            </div>
          </div>
          <p className="text-[9px] px-1" style={{ color: safeTimestamp }}>
            9:41 AM
          </p>
        </div>

        <div className="relative z-10 space-y-1">
          <div className="flex justify-end">
            <div
              className="px-3 py-1.5 rounded-2xl rounded-br-sm text-[11px] font-medium max-w-[82%] shadow-sm"
              style={{ background: sentBg, color: safeOutText }}
            >
              Love how crisp and readable the messages look!
            </div>
          </div>
          <p
            className="text-[9px] px-1 flex items-center justify-end gap-1"
            style={{ color: safeTimestamp }}
          >
            9:42 AM
            <CheckCheck className="w-3 h-3" style={{ color: theme.accent }} />
          </p>
        </div>

        {/* Input Bar */}
        <div
          className="relative z-10 mt-1 h-8 px-2.5 rounded-xl border flex items-center justify-between gap-2"
          style={{
            backgroundColor: theme.inputBg,
            borderColor: theme.inputBorder,
            color: safeInputText,
          }}
        >
          <span className="text-[10px] opacity-75 truncate">Write a message...</span>
          <span
            className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
            style={{ backgroundColor: theme.outgoingStart, color: safeOutText }}
          >
            <Send className="w-2.5 h-2.5" />
          </span>
        </div>
      </div>
    </div>
  );
};

const ContrastStatusBar: React.FC<{
  level: 'AAA' | 'AA' | 'Large' | 'Low';
  minRatio: number;
  warnings: { label: string; ratio: number }[];
  onAutoFix?: () => void;
}> = ({ level, minRatio, warnings, onAutoFix }) => {
  const isPassing = warnings.length === 0;
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 text-xs space-y-1.5 ${
        isPassing
          ? 'border-emerald-500/30 bg-emerald-500/10'
          : 'border-amber-500/40 bg-amber-500/10'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          {isPassing ? (
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span>
            Readability: {level} · Min contrast {minRatio}:1
          </span>
        </div>
        {!isPassing && onAutoFix && (
          <button
            type="button"
            onClick={onAutoFix}
            className="zapp-btn-secondary h-7 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0"
          >
            Auto-fix text contrast
          </button>
        )}
      </div>
      {!isPassing && (
        <p className="text-[11px] text-[var(--zapp-muted)] leading-snug">
          Low contrast detected on: {warnings.map((w) => `${w.label} (${w.ratio}:1)`).join(' · ')}. Target WCAG AA is 4.5:1.
        </p>
      )}
    </div>
  );
};

export const AppThemeStudioPanel: React.FC<{
  onOpenBackgrounds?: () => void;
  onOpenChatStudio?: () => void;
}> = ({ onOpenBackgrounds, onOpenChatStudio }) => {
  const {
    state,
    palette,
    activeThemeLabel,
    setThemeMode,
    applyThemePreset,
    toggleFavoriteTheme,
    restoreDefaultTheme,
    updateDraftPalette,
    loadPresetIntoCustomStudio,
    saveCustomTheme,
    applyCustomTheme,
    updateCustomTheme,
    renameCustomTheme,
    deleteCustomTheme,
  } = useZappTheme();

  const [filter, setFilter] = useState<'all' | 'dark' | 'light' | 'favorites'>('all');
  const [previewPresetId, setPreviewPresetId] = useState<string | null>(null);
  const [showCustomEditor, setShowCustomEditor] = useState(state.themeMode === 'custom');
  const [customName, setCustomName] = useState('');
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [notice, setNotice] = useState('');

  const filteredPresets = useMemo(() => {
    return THEME_PRESETS.filter((preset) => {
      if (filter === 'favorites' && !state.favoriteThemeIds.includes(preset.id)) return false;
      if (filter === 'dark' && !preset.isDark) return false;
      if (filter === 'light' && preset.isDark) return false;
      return true;
    });
  }, [filter, state.favoriteThemeIds]);

  const previewPreset = previewPresetId ? getPresetById(previewPresetId) : null;
  const activePreviewPalette = showCustomEditor
    ? state.draftCustomPalette
    : previewPreset
      ? previewPreset.palette
      : palette;
  const previewTitle = showCustomEditor
    ? customName.trim() || 'Custom App Theme'
    : previewPreset
      ? previewPreset.name
      : activeThemeLabel;
  const previewSubtitle = showCustomEditor
    ? 'Live custom draft · Previewing before saving'
    : previewPreset
      ? `${previewPreset.isDark ? 'Dark' : 'Light'} preset · Preview mode`
      : `Active app theme · ${state.themeMode === 'system' ? 'System' : state.themeMode === 'custom' ? 'Custom' : palette === getPresetById(state.activePresetId).palette ? 'Preset' : 'Adapted'}`;

  const contrastAudit = useMemo(() => auditAppPalette(activePreviewPalette), [activePreviewPalette]);

  const handleAutoFixAppContrast = () => {
    const p = state.draftCustomPalette;
    updateDraftPalette({
      text: pickReadableForeground(p.card, p.text),
      mutedText: pickReadableForeground(p.card, p.mutedText),
      buttonText: pickReadableForeground(p.button, p.buttonText),
    });
    setNotice('Adjusted text colors for crisp WCAG AA readability.');
  };

  const handleSaveCustom = () => {
    if (editingCustomId) {
      updateCustomTheme(editingCustomId, customName || 'Custom Theme', state.draftCustomPalette);
      setNotice('Custom app theme updated.');
      setEditingCustomId(null);
      setCustomName('');
    } else {
      const created = saveCustomTheme(customName);
      setNotice(`Saved "${created.name}" and applied to the app.`);
      setCustomName('');
    }
  };

  return (
    <div className="space-y-4 zapp-enter">
      {/* Studio Header & Scope Notice */}
      <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <Palette className="w-5 h-5 zapp-icon-accent shrink-0" />
              App Theme Studio
            </h2>
            <p className="text-xs text-[var(--zapp-muted)] max-w-2xl leading-relaxed">
              Affects the entire Zapp interface: home screen, sidebar, navigation, cards, buttons, text, and icons. Your chat theme can be customized separately without changing the app.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenChatStudio && (
              <button
                type="button"
                onClick={onOpenChatStudio}
                className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 zapp-icon-accent" />
                Chat Theme Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                restoreDefaultTheme();
                setPreviewPresetId(null);
                setShowCustomEditor(false);
                setNotice('Restored Midnight Sapphire.');
              }}
              className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Default
            </button>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'system', label: 'System', icon: Monitor },
              { id: 'custom', label: 'Custom', icon: Paintbrush },
            ] as { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((mode) => {
            const Icon = mode.icon;
            const active = state.themeMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setThemeMode(mode.id);
                  if (mode.id === 'custom') setShowCustomEditor(true);
                }}
                className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] text-[var(--zapp-text)]'
                    : 'border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {mode.label}
                {active && <Check className="w-3.5 h-3.5 text-[var(--zapp-primary)] shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Live App Preview */}
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--zapp-text)]">
              {previewPreset
                ? `Previewing: ${previewPreset.name}`
                : showCustomEditor
                  ? 'Live Custom App Preview'
                  : `Active App Theme: ${activeThemeLabel}`}
            </p>
            <div className="flex items-center gap-2">
              {previewPreset && !showCustomEditor && (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewPresetId(null)}
                    className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap"
                  >
                    Close Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      loadPresetIntoCustomStudio(previewPreset.id);
                      setShowCustomEditor(true);
                      setPreviewPresetId(null);
                    }}
                    className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap"
                  >
                    Customize
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      applyThemePreset(previewPreset.id);
                      setPreviewPresetId(null);
                      setNotice(`Applied ${previewPreset.name} to the entire app.`);
                    }}
                    className="zapp-btn-primary h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Apply Theme
                  </button>
                </>
              )}
              {onOpenBackgrounds && !previewPreset && (
                <button
                  type="button"
                  onClick={onOpenBackgrounds}
                  className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Wallpapers
                </button>
              )}
            </div>
          </div>

          <AppInterfacePreview
            palette={activePreviewPalette}
            title={previewTitle}
            subtitle={previewSubtitle}
            bgConfig={showCustomEditor || previewPreset ? undefined : state.appBackground}
          />

          <ContrastStatusBar
            level={contrastAudit.overallLevel}
            minRatio={contrastAudit.minRatio}
            warnings={contrastAudit.warnings}
            onAutoFix={showCustomEditor ? handleAutoFixAppContrast : undefined}
          />
        </div>
      </div>

      {/* Curated 10 App Presets */}
      <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">Curated App Themes ({THEME_PRESETS.length})</h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Select Preview to inspect before switching, or Apply to activate immediately
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['all', 'dark', 'light', 'favorites'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`h-9 px-3 rounded-xl text-xs font-semibold capitalize whitespace-nowrap shrink-0 transition-colors ${
                  filter === tab ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                }`}
              >
                {tab === 'favorites' ? `Saved (${state.favoriteThemeIds.length})` : tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredPresets.map((preset) => {
            const isActive =
              state.themeMode !== 'custom' && getPresetById(state.activePresetId).id === preset.id;
            const isPreviewing = !showCustomEditor && previewPresetId === preset.id;
            const isFav = state.favoriteThemeIds.includes(preset.id);

            return (
              <div
                key={preset.id}
                className={`rounded-2xl border p-3 transition-colors space-y-2.5 ${
                  isActive
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                    : isPreviewing
                      ? 'border-[var(--zapp-accent)] bg-[var(--zapp-surface)]'
                      : 'border-[var(--zapp-border)] bg-[var(--zapp-card)]'
                }`}
              >
                {/* Swatch Strip */}
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomEditor(false);
                    setPreviewPresetId(preset.id);
                  }}
                  className="w-full h-16 rounded-xl p-2.5 flex items-end justify-between relative overflow-hidden border border-black/15 text-left"
                  style={{
                    background: `linear-gradient(135deg, ${preset.palette.background} 0%, ${preset.palette.card} 52%, ${preset.palette.primary} 100%)`,
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    {[preset.palette.background, preset.palette.card, preset.palette.primary, preset.palette.accent].map(
                      (c, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: c }}
                        />
                      ),
                    )}
                  </div>
                  <span
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md"
                    style={{
                      backgroundColor: preset.palette.card,
                      color: preset.palette.text,
                    }}
                  >
                    {preset.isDark ? 'Dark' : 'Light'}
                  </span>
                </button>

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{preset.name}</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] line-clamp-1">
                      {preset.tagline}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={isFav ? `Remove ${preset.name} from favorites` : `Save ${preset.name} to favorites`}
                    onClick={() => toggleFavoriteTheme(preset.id)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--zapp-muted)] hover:text-rose-400 hover:bg-[var(--zapp-surface)] shrink-0"
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-400 text-rose-400' : ''}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-[var(--zapp-muted)] whitespace-nowrap">
                    {isActive ? 'Active' : isPreviewing ? 'Previewing' : 'WCAG AA'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCustomEditor(false);
                        setPreviewPresetId(preset.id);
                      }}
                      className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      disabled={isActive}
                      onClick={() => {
                        applyThemePreset(preset.id);
                        setShowCustomEditor(false);
                        setPreviewPresetId(null);
                        setNotice(`Applied ${preset.name} to the entire app.`);
                      }}
                      className={`h-8 px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1 ${
                        isActive
                          ? 'border border-[var(--zapp-primary)] text-[var(--zapp-primary)] bg-[var(--zapp-surface)] cursor-default'
                          : 'zapp-btn-primary'
                      }`}
                    >
                      {isActive && <Check className="w-3 h-3" />}
                      {isActive ? 'Active' : 'Apply'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom App Colors & Saved Custom Themes */}
      <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Sliders className="w-4 h-4 zapp-icon-accent" />
              Custom App Colors
            </h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Fine-tune individual app colors with automatic readability checks
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCustomEditor((v) => !v)}
            className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap"
          >
            {showCustomEditor ? 'Hide Editor' : 'Customize Colors'}
          </button>
        </div>

        {notice && <p className="text-xs text-emerald-400 font-medium">{notice}</p>}

        {showCustomEditor && (
          <div className="space-y-4 pt-2 border-t border-[var(--zapp-border)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Load preset into custom editor"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    loadPresetIntoCustomStudio(e.target.value);
                    setNotice('Loaded preset colors into editor.');
                  }
                }}
                className="zapp-input h-9 px-3 rounded-xl text-xs"
              >
                <option value="" disabled>
                  Start from preset...
                </option>
                {THEME_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAutoFixAppContrast}
                className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap"
              >
                Auto-fix Contrast
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {APP_COLOR_FIELDS.map(({ key, label }) => {
                const value = state.draftCustomPalette[key];
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]"
                  >
                    <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                      <input
                        type="color"
                        aria-label={label}
                        value={isValidHexColor(value) ? value : '#2563EB'}
                        onChange={(e) => updateDraftPalette({ [key]: e.target.value.toUpperCase() })}
                        className="w-7 h-7 rounded-md cursor-pointer bg-transparent border-0 p-0 shrink-0"
                      />
                      <span className="text-xs font-medium truncate">{label}</span>
                    </label>
                    <input
                      type="text"
                      aria-label={`${label} hex`}
                      value={value}
                      onChange={(e) => updateDraftPalette({ [key]: e.target.value })}
                      className="zapp-input w-20 h-8 px-2 rounded-lg text-[11px] font-mono uppercase shrink-0"
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Name your custom app theme..."
                className="zapp-input flex-1 h-10 px-3.5 rounded-xl text-xs"
              />
              {editingCustomId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustomId(null);
                    setCustomName('');
                  }}
                  className="zapp-btn-secondary h-10 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveCustom}
                className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                {editingCustomId ? 'Update Theme' : 'Save & Apply'}
              </button>
            </div>
          </div>
        )}

        {state.customThemes.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[var(--zapp-border)]">
            <p className="text-xs font-semibold">Saved Custom App Themes ({state.customThemes.length})</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {state.customThemes.map((ct) => {
                const active = state.themeMode === 'custom' && state.activeCustomThemeId === ct.id;
                const isRenaming = renamingId === ct.id;
                return (
                  <div
                    key={ct.id}
                    className={`p-3 rounded-xl border space-y-2 ${
                      active
                        ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                        : 'border-[var(--zapp-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 rounded-md shrink-0 border border-white/20"
                          style={{
                            background: `linear-gradient(135deg, ${ct.palette.primary}, ${ct.palette.secondary})`,
                          }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{ct.name}</p>
                          <p className="text-[10px] text-[var(--zapp-muted)]">
                            {ct.isDark ? 'Dark' : 'Light'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => applyCustomTheme(ct.id)}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold ${
                            active
                              ? 'border border-[var(--zapp-primary)] text-[var(--zapp-primary)]'
                              : 'zapp-btn-primary'
                          }`}
                        >
                          {active ? 'Active' : 'Apply'}
                        </button>
                        <button
                          type="button"
                          aria-label="Edit custom theme"
                          onClick={() => {
                            applyCustomTheme(ct.id);
                            setShowCustomEditor(true);
                            setEditingCustomId(ct.id);
                            setCustomName(ct.name);
                          }}
                          className="zapp-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Rename custom theme"
                          onClick={() => {
                            setRenamingId(isRenaming ? null : ct.id);
                            setRenameDraft(ct.name);
                          }}
                          className="zapp-btn-secondary w-7 h-7 rounded-lg text-[10px] font-bold"
                        >
                          Aa
                        </button>
                        <button
                          type="button"
                          aria-label="Delete custom theme"
                          onClick={() => deleteCustomTheme(ct.id)}
                          className="zapp-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {isRenaming && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="zapp-input flex-1 h-8 px-2.5 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (renameDraft.trim()) renameCustomTheme(ct.id, renameDraft.trim());
                            setRenamingId(null);
                          }}
                          className="zapp-btn-primary h-8 px-2.5 rounded-lg text-[11px] font-semibold"
                        >
                          Save
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const ChatThemeStudioPanel: React.FC<{
  onOpenChatWallpapers?: () => void;
  onOpenAppStudio?: () => void;
}> = ({ onOpenChatWallpapers, onOpenAppStudio }) => {
  const {
    state,
    chatTheme,
    updateChatAppearance,
    applyChatThemePreset,
    resetChatThemeToApp,
  } = useZappTheme();

  const [previewChatId, setPreviewChatId] = useState<string | null>(null);
  const [showCustomColors, setShowCustomColors] = useState(state.chatAppearance.useCustomBubbleColors);
  const [notice, setNotice] = useState('');

  const previewPreset = previewChatId ? getChatThemePresetById(previewChatId) : undefined;
  const effectivePreview = useMemo(() => {
    if (previewPreset) {
      return {
        ...previewPreset,
        useGradient: state.chatAppearance.useBubbleGradient,
      };
    }
    return chatTheme;
  }, [previewPreset, chatTheme, state.chatAppearance.useBubbleGradient]);

  const chatAudit = useMemo(() => auditChatTheme(effectivePreview), [effectivePreview]);

  const getCustomFieldValue = (
    key: (typeof CHAT_COLOR_FIELDS)[number]['key'],
  ): string => {
    const ca = state.chatAppearance;
    switch (key) {
      case 'chatBackgroundColor':
        return ca.chatBackgroundColor || chatTheme.background;
      case 'headerBg':
        return ca.headerBg || chatTheme.headerBg;
      case 'headerText':
        return ca.headerText || chatTheme.headerText;
      case 'outgoingColor':
        return ca.outgoingColor || chatTheme.outgoingStart;
      case 'outgoingGradientEnd':
        return ca.outgoingGradientEnd || chatTheme.outgoingEnd;
      case 'outgoingTextColor':
        return ca.outgoingTextColor || chatTheme.outgoingText;
      case 'incomingColor':
        return ca.incomingColor || chatTheme.incomingBubble;
      case 'incomingTextColor':
        return ca.incomingTextColor || chatTheme.incomingText;
      case 'inputBg':
        return ca.inputBg || chatTheme.inputBg;
      case 'inputText':
        return ca.inputText || chatTheme.inputText;
      case 'timestampColor':
        return ca.timestampColor || chatTheme.timestampColor;
      case 'accentColor':
        return ca.accentColor || chatTheme.accent;
    }
  };

  const handleAutoFixChatContrast = () => {
    const ca = state.chatAppearance;
    const outBg = ca.outgoingColor || chatTheme.outgoingStart;
    const inBg = ca.incomingColor || chatTheme.incomingBubble;
    const hdrBg = ca.headerBg || chatTheme.headerBg;
    const inpBg = ca.inputBg || chatTheme.inputBg;
    const bg = ca.chatBackgroundColor || chatTheme.background;
    updateChatAppearance({
      useCustomBubbleColors: true,
      outgoingTextColor: pickReadableForeground(outBg, ca.outgoingTextColor || chatTheme.outgoingText),
      incomingTextColor: pickReadableForeground(inBg, ca.incomingTextColor || chatTheme.incomingText),
      headerText: pickReadableForeground(hdrBg, ca.headerText || chatTheme.headerText),
      inputText: pickReadableForeground(inpBg, ca.inputText || chatTheme.inputText),
      timestampColor: pickReadableForeground(bg, ca.timestampColor || chatTheme.timestampColor),
    });
    setNotice('Adjusted chat text colors for WCAG AA readability.');
  };

  return (
    <div className="space-y-4 zapp-enter">
      {/* Header & Isolation Guarantee */}
      <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <Layers className="w-5 h-5 zapp-icon-accent shrink-0" />
              Chat Theme Studio
            </h2>
            <p className="text-xs text-[var(--zapp-muted)] max-w-2xl leading-relaxed">
              Affects ONLY the chat interface: chat background, sent and received bubbles, message text, header, input bar, and timestamps. Your main Zapp app theme stays completely unchanged.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAppStudio && (
              <button
                type="button"
                onClick={onOpenAppStudio}
                className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Palette className="w-3.5 h-3.5 zapp-icon-accent" />
                App Theme Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                resetChatThemeToApp();
                setPreviewChatId(null);
                setShowCustomColors(false);
                setNotice('Chat now matches your active App Theme.');
              }}
              className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                chatTheme.isUsingAppTheme && !state.chatAppearance.useCustomBubbleColors
                  ? 'border border-[var(--zapp-primary)] text-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                  : 'zapp-btn-secondary'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Match App Theme
            </button>
          </div>
        </div>

        {/* Live Chat Preview */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold">
              {previewPreset
                ? `Previewing: ${previewPreset.name}`
                : `Active Chat Theme: ${chatTheme.name}`}
            </p>
            <div className="flex items-center gap-2">
              {previewPreset && (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewChatId(null)}
                    className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap"
                  >
                    Close Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      applyChatThemePreset(previewPreset.id);
                      setPreviewChatId(null);
                      setNotice(`Applied ${previewPreset.name} to chats only.`);
                    }}
                    className="zapp-btn-primary h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Apply Chat Theme
                  </button>
                </>
              )}
              {onOpenChatWallpapers && !previewPreset && (
                <button
                  type="button"
                  onClick={onOpenChatWallpapers}
                  className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Chat Wallpaper
                </button>
              )}
            </div>
          </div>

          <ChatInterfacePreview
            theme={effectivePreview}
            useGradient={state.chatAppearance.useBubbleGradient}
            wallpaper={previewPreset ? undefined : state.chatAppearance.defaultWallpaper}
            title={previewPreset ? previewPreset.name : 'Alex Morgan'}
          />

          <ContrastStatusBar
            level={chatAudit.overallLevel}
            minRatio={chatAudit.minRatio}
            warnings={chatAudit.warnings}
            onAutoFix={showCustomColors ? handleAutoFixChatContrast : undefined}
          />
        </div>
      </div>

      {/* 8 Curated Chat Themes */}
      <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold">Curated Chat Themes ({CHAT_THEME_PRESETS.length})</h3>
          <p className="text-xs text-[var(--zapp-muted)]">
            Preview and apply a dedicated look for conversations without affecting the rest of Zapp
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {CHAT_THEME_PRESETS.map((preset) => {
            const isActive =
              state.chatAppearance.activeChatThemeId === preset.id &&
              !state.chatAppearance.useCustomBubbleColors;
            const isPreviewing = previewChatId === preset.id;
            return (
              <div
                key={preset.id}
                className={`rounded-2xl border p-3 space-y-2.5 transition-colors ${
                  isActive
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                    : isPreviewing
                      ? 'border-[var(--zapp-accent)] bg-[var(--zapp-surface)]'
                      : 'border-[var(--zapp-border)] bg-[var(--zapp-card)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPreviewChatId(preset.id)}
                  className="w-full h-16 rounded-xl p-2 flex flex-col justify-between border border-black/15"
                  style={{ backgroundColor: preset.background }}
                >
                  <div className="flex justify-start">
                    <span
                      className="h-3.5 w-14 rounded-md"
                      style={{ backgroundColor: preset.incomingBubble }}
                    />
                  </div>
                  <div className="flex justify-end">
                    <span
                      className="h-3.5 w-16 rounded-md"
                      style={{
                        background: `linear-gradient(135deg, ${preset.outgoingStart}, ${preset.outgoingEnd})`,
                      }}
                    />
                  </div>
                </button>

                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{preset.name}</p>
                  <p className="text-[11px] text-[var(--zapp-muted)] line-clamp-1">
                    {preset.isDark ? 'Dark' : 'Light'} · {preset.pattern === 'none' ? 'Clean' : preset.pattern}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewChatId(preset.id)}
                    className="zapp-btn-secondary flex-1 h-8 px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    disabled={isActive}
                    onClick={() => {
                      applyChatThemePreset(preset.id);
                      setPreviewChatId(null);
                      setNotice(`Applied ${preset.name} to chats only.`);
                    }}
                    className={`flex-1 h-8 px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                      isActive
                        ? 'border border-[var(--zapp-primary)] text-[var(--zapp-primary)] bg-[var(--zapp-surface)] cursor-default'
                        : 'zapp-btn-primary'
                    }`}
                  >
                    {isActive && <Check className="w-3 h-3" />}
                    {isActive ? 'Active' : 'Apply'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bubbles, Pattern & Custom Chat Colors */}
      <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">Chat Colors & Patterns</h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Fine-tune message bubbles, header, input bar, and background pattern
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={state.chatAppearance.useBubbleGradient}
              onClick={() =>
                updateChatAppearance({ useBubbleGradient: !state.chatAppearance.useBubbleGradient })
              }
              className={`h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap ${
                state.chatAppearance.useBubbleGradient ? 'zapp-btn-primary' : 'zapp-btn-secondary'
              }`}
            >
              Bubble Gradient: {state.chatAppearance.useBubbleGradient ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setShowCustomColors((v) => !v)}
              className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap"
            >
              {showCustomColors ? 'Hide Colors' : 'Custom Colors'}
            </button>
          </div>
        </div>

        {notice && <p className="text-xs text-emerald-400 font-medium">{notice}</p>}

        {/* Pattern Picker */}
        <div className="space-y-2">
          <p className="text-xs font-semibold">Background Pattern</p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {CHAT_PATTERNS.map((pat) => {
              const active = state.chatAppearance.pattern === pat.id;
              return (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => updateChatAppearance({ pattern: pat.id })}
                  className={`h-9 rounded-xl text-xs font-semibold whitespace-nowrap ${
                    active ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  {pat.label}
                </button>
              );
            })}
          </div>
        </div>

        {showCustomColors && (
          <div className="space-y-3 pt-2 border-t border-[var(--zapp-border)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold">Custom Scoped Chat Palette</p>
              <button
                type="button"
                onClick={handleAutoFixChatContrast}
                className="zapp-btn-secondary h-8 px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap"
              >
                Auto-fix Contrast
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {CHAT_COLOR_FIELDS.map(({ key, label }) => {
                const value = getCustomFieldValue(key);
                return (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] cursor-pointer"
                  >
                    <span className="text-xs font-medium truncate">{label}</span>
                    <input
                      type="color"
                      aria-label={label}
                      value={isValidHexColor(value) ? value : '#2563EB'}
                      onChange={(e) =>
                        updateChatAppearance({
                          useCustomBubbleColors: true,
                          [key]: e.target.value.toUpperCase(),
                        })
                      }
                      className="w-7 h-7 rounded-md cursor-pointer bg-transparent border-0 p-0 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
