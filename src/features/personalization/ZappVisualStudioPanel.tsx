import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Eye,
  Feather,
  Film,
  Gamepad2,
  Gauge,
  Home,
  Image as ImageIcon,
  Layers,
  MessageCircle,
  Mic,
  Palette,
  PhoneCall,
  Power,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import { VisualStudioBackdrop } from '../../components/VisualStudioBackdrop';
import {
  deleteVisualMediaBlob,
  MAX_VISUAL_IMAGE_BYTES,
  MAX_VISUAL_VIDEO_BYTES,
  saveVisualMediaBlob,
} from '../../services/visualMediaStorage';
import { compressBackgroundImage } from '../../theme/backgroundPresets';
import { SOFT_COLOR_PALETTES, SOFT_DESIGN_STYLES } from '../../theme/softDesignPresets';
import {
  SoftAnimationLevel,
  SoftButtonShape,
  SoftIconStyle,
} from '../../theme/softDesignTypes';
import { useZappTheme } from '../../theme/ThemeProvider';
import {
  buildVisualStudioCssVars,
  createConfigForVisualStyle,
  getVisualStyleMeta,
  GLASS_DESIGN_STYLES,
  resolveVisualStudioColors,
  VISUAL_BACKGROUND_EFFECTS,
} from '../../theme/visualStudioPresets';
import {
  SavedVisualCombination,
  VisualAnimationSpeed,
  VisualBackgroundConfig,
  VisualStudioCategory,
  VisualStudioConfig,
  VisualStudioStyleId,
} from '../../theme/visualStudioTypes';

type PreviewScreen = 'chat' | 'call' | 'games';

const BUTTON_SHAPE_OPTIONS: { id: SoftButtonShape; label: string; desc: string }[] = [
  { id: 'pill', label: 'Pill', desc: 'Full rounded' },
  { id: 'cushion', label: 'Cushion', desc: 'Puffy corners' },
  { id: 'squircle', label: 'Squircle', desc: 'Sculpted smooth' },
  { id: 'classic', label: 'Classic', desc: 'Balanced crisp' },
];

const ICON_STYLE_OPTIONS: { id: SoftIconStyle; label: string; desc: string }[] = [
  { id: 'plush-badge', label: 'Plush Glow', desc: 'Soft halo tint' },
  { id: 'soft-filled', label: 'Soft Filled', desc: 'Warm drop lift' },
  { id: 'embossed', label: 'Embossed 3D', desc: 'Raised relief' },
  { id: 'minimal', label: 'Clean Minimal', desc: 'Flat crisp color' },
];

const ANIMATION_SPEED_OPTIONS: { id: VisualAnimationSpeed; label: string; desc: string }[] = [
  { id: 'off', label: 'Off', desc: 'Static & battery saver' },
  { id: 'slow', label: 'Slow', desc: 'Calm ambient drift' },
  { id: 'normal', label: 'Normal', desc: 'Balanced smooth motion' },
  { id: 'lively', label: 'Lively', desc: 'Expressive & responsive' },
];

const BUTTON_ANIM_OPTIONS: { id: SoftAnimationLevel; label: string }[] = [
  { id: 'off', label: 'Static' },
  { id: 'gentle', label: 'Gentle Lift' },
  { id: 'bouncy', label: 'Bouncy Cushion' },
  { id: 'playful', label: 'Squishy Jelly' },
];

function configsDiffer(a: VisualStudioConfig, b: VisualStudioConfig): boolean {
  return (
    a.category !== b.category ||
    a.styleId !== b.styleId ||
    a.buttonShape !== b.buttonShape ||
    a.buttonSoftness !== b.buttonSoftness ||
    a.cornerRadius !== b.cornerRadius ||
    a.depth3d !== b.depth3d ||
    a.textureIntensity !== b.textureIntensity ||
    a.glassTransparency !== b.glassTransparency ||
    a.glassBlur !== b.glassBlur ||
    a.animationLevel !== b.animationLevel ||
    a.animationSpeed !== b.animationSpeed ||
    a.iconStyle !== b.iconStyle ||
    a.useGradient !== b.useGradient ||
    a.paletteId !== b.paletteId ||
    a.primaryColor !== b.primaryColor ||
    a.secondaryColor !== b.secondaryColor ||
    a.surfaceTint !== b.surfaceTint ||
    a.useCustomColors !== b.useCustomColors ||
    a.lowPerformanceMode !== b.lowPerformanceMode ||
    a.background.source !== b.background.source ||
    a.background.effectId !== b.background.effectId ||
    a.background.imageDataUrl !== b.background.imageDataUrl ||
    a.background.mediaId !== b.background.mediaId ||
    a.background.brightness !== b.background.brightness ||
    a.background.blur !== b.background.blur
  );
}

export const ZappVisualStudioPanel: React.FC = () => {
  const {
    isDark,
    palette,
    visualStudio,
    applyVisualStudio,
    setVisualStudioEnabled,
    saveVisualCombination,
    deleteVisualCombination,
    restoreOriginalDesign,
  } = useZappTheme();

  const [draft, setDraft] = useState<VisualStudioConfig>(() => ({
    ...visualStudio,
    background: { ...visualStudio.background },
  }));
  const [browseCategory, setBrowseCategory] = useState<VisualStudioCategory>(visualStudio.category);
  const [previewScreen, setPreviewScreen] = useState<PreviewScreen>('chat');
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [comboName, setComboName] = useState('');
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const previewVideoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      enabled: visualStudio.enabled,
      savedCombinations: visualStudio.savedCombinations,
    }));
  }, [visualStudio.enabled, visualStudio.savedCombinations]);

  useEffect(() => {
    return () => {
      if (previewVideoUrlRef.current) {
        URL.revokeObjectURL(previewVideoUrlRef.current);
      }
    };
  }, []);

  const activeDraftMeta = useMemo(() => getVisualStyleMeta(draft.styleId), [draft.styleId]);
  const activeAppliedMeta = useMemo(
    () => getVisualStyleMeta(visualStudio.styleId),
    [visualStudio.styleId],
  );

  const previewVars = useMemo(
    () => buildVisualStudioCssVars(draft, isDark),
    [draft, isDark],
  );

  const previewColors = useMemo(
    () => resolveVisualStudioColors(draft, isDark),
    [draft, isDark],
  );

  const hasPendingChanges = useMemo(
    () => !visualStudio.enabled || configsDiffer(draft, visualStudio),
    [draft, visualStudio],
  );

  const patchDraft = (patch: Partial<VisualStudioConfig>) => {
    setStatusNotice('');
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const patchBackground = (patch: Partial<VisualBackgroundConfig>) => {
    setStatusNotice('');
    setMediaError('');
    setDraft((prev) => ({
      ...prev,
      background: {
        ...prev.background,
        ...patch,
      },
    }));
  };

  const handleSelectStyle = (styleId: VisualStudioStyleId) => {
    setStatusNotice('');
    setCompareOriginal(false);
    setDraft((prev) => createConfigForVisualStyle(styleId, {
      enabled: prev.enabled,
      lowPerformanceMode: prev.lowPerformanceMode,
      animationSpeed: prev.animationSpeed,
      background: prev.background,
      savedCombinations: prev.savedCombinations,
    }));
  };

  const handleSwitchCategory = (cat: VisualStudioCategory) => {
    setBrowseCategory(cat);
    // Keep preview responsive: if switching to a category different from current draft,
    // preview its flagship style right away while preserving custom backgrounds
    if (draft.category !== cat) {
      handleSelectStyle(cat === 'glass' ? 'liquid-glass' : 'plush');
    }
  };

  const handleApplyTheme = () => {
    applyVisualStudio({ ...draft, enabled: true });
    setCompareOriginal(false);
    setStatusNotice(`${activeDraftMeta.name} applied across Zapp.`);
  };

  const handleToggleEnabled = () => {
    if (visualStudio.enabled) {
      setVisualStudioEnabled(false);
      setStatusNotice('Zapp Visual Studio disabled. Original Zapp design is active.');
    } else {
      applyVisualStudio({ ...draft, enabled: true });
      setStatusNotice(`${activeDraftMeta.name} activated.`);
    }
  };

  const handleRestoreOriginal = () => {
    restoreOriginalDesign();
    setCompareOriginal(false);
    setStatusNotice('Original Zapp design restored.');
  };

  const handleResetStyleDefaults = () => {
    setDraft((prev) =>
      createConfigForVisualStyle(prev.styleId, {
        enabled: prev.enabled,
        lowPerformanceMode: prev.lowPerformanceMode,
        savedCombinations: prev.savedCombinations,
      }),
    );
    setStatusNotice(`Reset controls to ${activeDraftMeta.name} defaults.`);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError('');

    if (!file.type.startsWith('image/')) {
      setMediaError('Please choose an image file from your gallery.');
      return;
    }
    if (file.size > MAX_VISUAL_IMAGE_BYTES) {
      setMediaError('Image is larger than 12 MB. Please pick a smaller photo.');
      return;
    }

    try {
      const compressed = await compressBackgroundImage(file);
      patchBackground({
        source: 'image',
        imageDataUrl: compressed,
        mediaId: null,
        mediaLabel: file.name,
      });
      setStatusNotice(`Loaded "${file.name}" into Live Preview.`);
    } catch {
      setMediaError('Could not process that image. Please try another file.');
    }
  };

  const handleUploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError('');

    if (!file.type.startsWith('video/')) {
      setMediaError('Please select a valid video file (MP4 or WebM).');
      return;
    }
    if (file.size > MAX_VISUAL_VIDEO_BYTES) {
      setMediaError('Video must be under 28 MB to keep mobile performance smooth.');
      return;
    }

    const mediaId = `vs-video-${Date.now()}`;
    const saved = await saveVisualMediaBlob(mediaId, file);
    if (!saved) {
      setMediaError('Browser storage could not save this video locally.');
      return;
    }

    if (previewVideoUrlRef.current) {
      URL.revokeObjectURL(previewVideoUrlRef.current);
    }
    const objUrl = URL.createObjectURL(file);
    previewVideoUrlRef.current = objUrl;
    setPreviewVideoUrl(objUrl);

    patchBackground({
      source: 'video',
      imageDataUrl: null,
      mediaId,
      mediaLabel: file.name,
    });
    setStatusNotice(`Loaded video "${file.name}" into Live Preview.`);
  };

  const handleSaveCombination = () => {
    const created = saveVisualCombination(comboName, draft);
    setComboName('');
    setStatusNotice(`Saved "${created.name}" to your combinations.`);
  };

  const handleLoadCombination = (combo: SavedVisualCombination) => {
    setBrowseCategory(combo.category);
    setCompareOriginal(false);
    setDraft((prev) => ({
      ...prev,
      category: combo.category,
      styleId: combo.styleId,
      glassTransparency: combo.glassTransparency,
      glassBlur: combo.glassBlur,
      background: { ...combo.background },
      paletteId: combo.paletteId,
      primaryColor: combo.primaryColor,
      secondaryColor: combo.secondaryColor,
      useCustomColors: combo.useCustomColors,
    }));
    setStatusNotice(`Loaded "${combo.name}" into Live Preview. Click Apply Theme to activate.`);
  };

  const handleDeleteCombination = async (combo: SavedVisualCombination) => {
    if (combo.background.mediaId && combo.background.mediaId !== draft.background.mediaId) {
      await deleteVisualMediaBlob(combo.background.mediaId);
    }
    deleteVisualCombination(combo.id);
    setStatusNotice(`Removed "${combo.name}".`);
  };

  const previewForceDarkText = !compareOriginal && draft.styleId === 'dark-glass';
  const previewTextColor = compareOriginal
    ? palette.text
    : previewForceDarkText || isDark
      ? '#FFFFFF'
      : '#161224';

  const previewCanvasStyle: React.CSSProperties = compareOriginal
    ? {
        backgroundColor: palette.background,
        color: palette.text,
        borderColor: palette.border,
      }
    : ({
        ...previewVars,
        backgroundColor: previewColors.canvas,
        color: previewTextColor,
        borderColor: previewColors.border,
      } as React.CSSProperties);

  const showPreviewBackdrop = !compareOriginal && draft.background.source !== 'none';

  return (
    <div className="space-y-5 zapp-enter">
      {/* HERO CONTROL BAR */}
      <div className="zapp-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-lg"
              style={{
                background:
                  'linear-gradient(135deg, #F472B6 0%, #8B5CF6 48%, #38BDF8 100%)',
                boxShadow:
                  'inset 0 2px 6px rgba(255,255,255,0.45), 0 8px 22px -6px rgba(139,92,246,0.55)',
              }}
            >
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight">Zapp Visual Studio</h2>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${
                    visualStudio.enabled
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-[var(--zapp-muted)]'
                  }`}
                >
                  {visualStudio.enabled
                    ? `Active · ${activeAppliedMeta.name}`
                    : 'Off · Original Zapp Design'}
                </span>
              </div>
              <p className="text-xs text-[var(--zapp-muted)] mt-1 max-w-2xl">
                Independent optional theme studio with <strong>Soft &amp; Plush Designs</strong>,{' '}
                <strong>Glass &amp; Transparent Designs</strong>, and live animated/gallery
                backgrounds. Original Zapp stays unchanged until you manually apply.
              </p>
            </div>
          </div>

          {/* Independent Master Enable/Disable Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={visualStudio.enabled}
            onClick={handleToggleEnabled}
            className={`min-h-[44px] px-4 rounded-2xl text-xs font-bold inline-flex items-center gap-2.5 border transition-all shrink-0 ${
              visualStudio.enabled ? 'zapp-btn-primary border-transparent' : 'zapp-btn-secondary'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>{visualStudio.enabled ? 'Visual Studio On' : 'Enable Studio'}</span>
          </button>
        </div>

        {/* Action Row: Apply Theme + Restore Original Design + Low-Performance Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--zapp-border)]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleApplyTheme}
              className="zapp-btn-primary min-h-[44px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>{hasPendingChanges ? 'Apply Theme' : 'Theme Applied'}</span>
            </button>

            <button
              type="button"
              onClick={handleRestoreOriginal}
              disabled={!visualStudio.enabled}
              className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Original Design</span>
            </button>

            <button
              type="button"
              onClick={() => patchDraft({ lowPerformanceMode: !draft.lowPerformanceMode })}
              aria-pressed={draft.lowPerformanceMode}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap border ${
                draft.lowPerformanceMode
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                  : 'zapp-btn-secondary'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>{draft.lowPerformanceMode ? 'Low-Perf Mode: On' : 'Low-Perf Mode'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetStyleDefaults}
              className="zapp-btn-secondary min-h-[44px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Style Defaults</span>
            </button>
          </div>

          {statusNotice && (
            <p className="text-xs font-medium text-[var(--zapp-accent)]" role="status">
              {statusNotice}
            </p>
          )}
        </div>
      </div>

      {/* TWO DESIGN CATEGORY TABS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleSwitchCategory('soft')}
          className={`p-4 rounded-3xl border text-left transition-all flex items-center gap-3.5 min-h-[74px] ${
            browseCategory === 'soft'
              ? 'zapp-card border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/40'
              : 'zapp-surface border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/50'
          }`}
        >
          <span
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
            style={{ background: 'linear-gradient(135deg, #E879A9 0%, #A78BFA 100%)' }}
          >
            <Feather className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-sm font-extrabold truncate">Soft &amp; Plush Designs</p>
              <span className="text-[10px] font-bold text-[var(--zapp-muted)]">8 styles</span>
            </div>
            <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
              Plush, Cotton, Velvet, Wool, Sponge, Clay, Jelly &amp; Feather
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchCategory('glass')}
          className={`p-4 rounded-3xl border text-left transition-all flex items-center gap-3.5 min-h-[74px] ${
            browseCategory === 'glass'
              ? 'zapp-card border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/40'
              : 'zapp-surface border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/50'
          }`}
        >
          <span
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
            style={{ background: 'linear-gradient(135deg, #38BDF8 0%, #818CF8 55%, #2DD4BF 100%)' }}
          >
            <Layers className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-sm font-extrabold truncate">Glass &amp; Transparent Designs</p>
              <span className="text-[10px] font-bold text-[var(--zapp-muted)]">8 styles</span>
            </div>
            <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
              Liquid, Frosted, Crystal, Aurora, Rainbow, Dark, Ice &amp; Soft Glass
            </p>
          </div>
        </button>
      </div>

      {/* MAIN STUDIO WORKSPACE: STICKY LIVE PREVIEW + CUSTOMIZATION */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.15fr)] items-start">
        {/* LEFT COLUMN: INTERACTIVE SCOPED LIVE PREVIEW */}
        <div className="xl:sticky xl:top-20 space-y-3">
          <div className="zapp-card rounded-3xl p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 zapp-icon-accent" />
                <div>
                  <h3 className="text-sm font-bold leading-tight">Live Preview</h3>
                  <p className="text-[11px] text-[var(--zapp-muted)]">
                    {compareOriginal
                      ? 'Showing Original Zapp Design'
                      : `${activeDraftMeta.name} · Previewing live before applying`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCompareOriginal((v) => !v)}
                className="zapp-btn-secondary min-h-[36px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap"
              >
                {compareOriginal ? 'Show Studio Preview' : 'Compare Original'}
              </button>
            </div>

            {/* Preview Screen Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
              {(
                [
                  { id: 'chat', label: 'Chat & Nav', icon: MessageCircle },
                  { id: 'call', label: 'Call & Rooms', icon: Video },
                  { id: 'games', label: 'Friends & Games', icon: Gamepad2 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = previewScreen === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewScreen(tab.id)}
                    className={`min-h-[36px] px-2 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'zapp-btn-primary'
                        : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scoped WYSIWYG Preview Stage (shows transparent glass over live animated/image/video backdrop!) */}
            <div
              data-soft-design={compareOriginal ? 'off' : 'on'}
              data-visual-category={draft.category}
              data-soft-style={draft.styleId}
              data-soft-shape={draft.buttonShape}
              data-soft-icons={draft.iconStyle}
              data-soft-anim={draft.lowPerformanceMode ? 'off' : draft.animationLevel}
              data-low-perf={draft.lowPerformanceMode ? 'on' : 'off'}
              style={previewCanvasStyle}
              className="relative overflow-hidden rounded-3xl border p-3.5 space-y-3 transition-all"
            >
              {showPreviewBackdrop && (
                <VisualStudioBackdrop
                  config={draft.background}
                  isDark={isDark || draft.styleId === 'dark-glass'}
                  animationSpeed={draft.animationSpeed}
                  lowPerformanceMode={draft.lowPerformanceMode}
                  scope="absolute"
                  previewVideoUrl={previewVideoUrl}
                />
              )}

              <div className="relative z-10 space-y-3">
                {/* Mini Navigation Bar */}
                <div className="zapp-nav rounded-2xl border px-3 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-7 h-7 flex items-center justify-center text-white font-bold text-xs shrink-0"
                      style={{
                        borderRadius: compareOriginal ? '10px' : previewVars['--soft-btn-radius'],
                        background: compareOriginal
                          ? `linear-gradient(135deg, ${palette.primary}, ${palette.secondary})`
                          : previewVars['--soft-btn-bg'],
                      }}
                    >
                      Z
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">Zapp</p>
                      <p className="text-[10px] opacity-75 truncate">
                        {compareOriginal ? 'Original Look' : activeDraftMeta.name}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="zapp-btn-secondary w-8 h-8 flex items-center justify-center">
                      <PhoneCall className="w-3.5 h-3.5 zapp-icon-accent" />
                    </span>
                    <span className="zapp-btn-primary w-8 h-8 flex items-center justify-center text-white">
                      <Video className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                {/* Screen 1: Chat & Controls */}
                {previewScreen === 'chat' && (
                  <div className="zapp-card border p-3 space-y-2.5">
                    <div className="flex justify-start">
                      <div
                        className="zapp-bubble-in border px-3 py-2 text-xs max-w-[84%]"
                        style={{
                          backgroundColor: compareOriginal
                            ? palette.receivedBubble
                            : previewColors.surface,
                          color: previewTextColor,
                        }}
                      >
                        {draft.category === 'glass'
                          ? 'You can see the live background glowing right through the glass!'
                          : `This ${activeDraftMeta.shortLabel.toLowerCase()} texture feels super soft!`}
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <div
                        className="zapp-bubble-out px-3 py-2 text-xs font-medium text-white max-w-[84%]"
                        style={{
                          background: compareOriginal
                            ? `linear-gradient(135deg, ${palette.chatBubble}, ${palette.secondary})`
                            : previewVars['--soft-btn-bg'],
                        }}
                      >
                        Chats stay crisp and readable everywhere.
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <div className="zapp-input flex-1 h-10 px-3 border flex items-center text-xs opacity-80">
                        Write a message...
                      </div>
                      <button
                        type="button"
                        className="zapp-btn-primary h-10 px-3.5 text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Screen 2: Call & Rooms */}
                {previewScreen === 'call' && (
                  <div className="zapp-card border p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold">Reality Video Call</p>
                        <p className="text-[11px] opacity-75">Shared Virtual World · 2 in call</p>
                      </div>
                      <button
                        type="button"
                        className="zapp-btn-primary h-8 px-3 text-[11px] font-bold text-white inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Reality</span>
                      </button>
                    </div>

                    <div className="zapp-surface border p-2.5 flex items-center justify-around gap-2">
                      <button
                        type="button"
                        className="zapp-btn-secondary h-10 px-3 text-[11px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <Mic className="w-3.5 h-3.5 zapp-icon-accent" />
                        <span>Mic</span>
                      </button>
                      <button
                        type="button"
                        className="zapp-btn-secondary h-10 px-3 text-[11px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <Video className="w-3.5 h-3.5 zapp-icon-accent" />
                        <span>Cam</span>
                      </button>
                      <button
                        type="button"
                        className="zapp-btn-primary h-10 px-3.5 text-[11px] font-bold text-white inline-flex items-center gap-1.5"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Join</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Screen 3: Friends & Games */}
                {previewScreen === 'games' && (
                  <div className="space-y-2.5">
                    <div className="zapp-card border p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-9 h-9 flex items-center justify-center text-white shrink-0"
                          style={{
                            borderRadius: compareOriginal
                              ? '12px'
                              : previewVars['--soft-btn-radius'],
                            background: compareOriginal
                              ? palette.primary
                              : previewVars['--soft-btn-bg'],
                          }}
                        >
                          <Users className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">Hangout Room &amp; Friends</p>
                          <p className="text-[10px] opacity-75 truncate">
                            4 online · Voice &amp; Video ready
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="zapp-btn-primary h-9 px-3 text-[11px] font-bold text-white shrink-0"
                      >
                        Open
                      </button>
                    </div>

                    <div className="zapp-card border p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="zapp-surface border w-9 h-9 flex items-center justify-center shrink-0">
                          <Gamepad2 className="w-4 h-4 zapp-icon-accent" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">Multiplayer Games</p>
                          <p className="text-[10px] opacity-75 truncate">
                            Tic-Tac-Toe, Chess &amp; more
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="zapp-btn-secondary h-9 px-3 text-[11px] font-semibold shrink-0"
                      >
                        Play
                      </button>
                    </div>
                  </div>
                )}

                {/* Mini Bottom Navigation */}
                <div className="zapp-nav rounded-2xl border px-2 py-1.5 grid grid-cols-4 gap-1 text-[10px] font-semibold">
                  <span className="zapp-btn-primary h-8 flex items-center justify-center gap-1 text-white">
                    <Home className="w-3.5 h-3.5" />
                    <span>Chats</span>
                  </span>
                  <span className="h-8 flex items-center justify-center gap-1 opacity-80">
                    <Users className="w-3.5 h-3.5 zapp-icon-accent" />
                    <span>Friends</span>
                  </span>
                  <span className="h-8 flex items-center justify-center gap-1 opacity-80">
                    <Video className="w-3.5 h-3.5 zapp-icon-accent" />
                    <span>Rooms</span>
                  </span>
                  <span className="h-8 flex items-center justify-center gap-1 opacity-80">
                    <Palette className="w-3.5 h-3.5 zapp-icon-accent" />
                    <span>Studio</span>
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[var(--zapp-muted)] leading-relaxed">
              <span className="font-semibold text-[var(--zapp-text)]">
                {activeDraftMeta.name}:
              </span>{' '}
              {activeDraftMeta.materialNote}.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: STYLE PICKER + BACKGROUND STUDIO + COMPLETE CUSTOMIZATION */}
        <div className="space-y-4">
          {/* 1. STYLE COLLECTION GRID (SOFT & PLUSH OR GLASS & TRANSPARENT) */}
          <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">
                  {browseCategory === 'soft'
                    ? 'Soft & Plush Design Collection'
                    : 'Glass & Transparent Design Collection'}
                </h3>
                <p className="text-[11px] text-[var(--zapp-muted)]">
                  {browseCategory === 'soft'
                    ? 'Fluffy, padded, knitted, foam, clay, jelly & feather tactile materials'
                    : 'Transparent liquid, frosted, crystal, aurora, rainbow, dark, ice & soft glass'}
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[var(--zapp-muted)]">8 styles</span>
            </div>

            {browseCategory === 'soft' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SOFT_DESIGN_STYLES.map((style) => {
                  const selected = draft.styleId === style.id;
                  const swatchStyle: React.CSSProperties = {
                    backgroundColor: style.defaultPrimary,
                    backgroundImage: `${style.textureDataUri}, linear-gradient(135deg, ${style.defaultPrimary}, ${style.defaultSecondary})`,
                    backgroundSize: `${style.textureSize}, 100% 100%`,
                    boxShadow:
                      style.id === 'clay'
                        ? `4px 6px 14px -4px ${style.defaultPrimary}88, inset 3px 3px 6px rgba(255,255,255,0.5), inset -3px -4px 7px rgba(0,0,0,0.28)`
                        : style.id === 'jelly'
                          ? `0 6px 14px -4px ${style.defaultPrimary}99, inset 0 2px 1px rgba(255,255,255,0.7), inset 0 -5px 8px rgba(0,0,0,0.2)`
                          : `0 6px 14px -5px ${style.defaultPrimary}77, inset 0 3px 6px rgba(255,255,255,0.4), inset 0 -4px 7px rgba(0,0,0,0.24)`,
                  };

                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => handleSelectStyle(style.id)}
                      aria-pressed={selected}
                      className={`text-left p-3 rounded-2xl border transition-all flex items-start gap-3 min-h-[68px] ${
                        selected
                          ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-2 ring-[var(--zapp-primary)]/40'
                          : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70 hover:border-[var(--zapp-primary)]/50'
                      }`}
                    >
                      <span
                        className="w-10 h-10 rounded-xl shrink-0 border border-white/25 flex items-center justify-center text-white"
                        style={swatchStyle}
                      >
                        {selected && <Check className="w-4 h-4 drop-shadow" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold leading-snug truncate">{style.name}</p>
                        <p className="text-[11px] text-[var(--zapp-muted)] leading-snug line-clamp-2 mt-0.5">
                          {style.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GLASS_DESIGN_STYLES.map((style) => {
                  const selected = draft.styleId === style.id;
                  const swatchStyle: React.CSSProperties = {
                    backgroundImage: `${style.textureDataUri}, ${style.accentGradient}`,
                    backgroundSize: `${style.textureSize}, 100% 100%`,
                    boxShadow: `0 8px 18px -6px ${style.defaultPrimary}80, inset 0 1.5px 1px rgba(255,255,255,0.68)`,
                  };

                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => handleSelectStyle(style.id)}
                      aria-pressed={selected}
                      className={`text-left p-3 rounded-2xl border transition-all flex items-start gap-3 min-h-[68px] ${
                        selected
                          ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-2 ring-[var(--zapp-primary)]/40'
                          : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70 hover:border-[var(--zapp-primary)]/50'
                      }`}
                    >
                      <span
                        className="w-10 h-10 rounded-xl shrink-0 border border-white/40 flex items-center justify-center text-white"
                        style={swatchStyle}
                      >
                        {selected && <Check className="w-4 h-4 drop-shadow" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold leading-snug truncate">{style.name}</p>
                        <p className="text-[11px] text-[var(--zapp-muted)] leading-snug line-clamp-2 mt-0.5">
                          {style.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. BACKGROUND CUSTOMIZATION (BUILT-IN ANIMATED + GALLERY IMAGE + VIDEO + SAVED COMBOS) */}
          <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">Background &amp; Environmental Effects</h3>
                <p className="text-[11px] text-[var(--zapp-muted)]">
                  Visible behind transparent glass panels and app screens
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="zapp-btn-secondary min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Upload Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadImage}
                    className="sr-only"
                  />
                </label>

                <label className="zapp-btn-secondary min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Film className="w-3.5 h-3.5" />
                  <span>Upload Video</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/*"
                    onChange={handleUploadVideo}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {mediaError && (
              <p className="text-xs font-medium text-rose-400" role="alert">
                {mediaError}
              </p>
            )}

            {(draft.background.source === 'image' || draft.background.source === 'video') && (
              <div className="p-3 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Upload className="w-4 h-4 zapp-icon-accent shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">
                      {draft.background.source === 'video' ? 'Video Background' : 'Gallery Image'}:{' '}
                      {draft.background.mediaLabel || 'Custom Media'}
                    </p>
                    <p className="text-[11px] text-[var(--zapp-muted)]">
                      {draft.background.source === 'video'
                        ? 'Auto-pauses in Low-Performance Mode & hidden tabs'
                        : 'Compressed for crisp fast rendering'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    patchBackground({
                      source: 'none',
                      effectId: 'none',
                      imageDataUrl: null,
                      mediaId: null,
                      mediaLabel: null,
                    })
                  }
                  className="zapp-btn-secondary min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold shrink-0"
                >
                  Clear
                </button>
              </div>
            )}

            {/* Built-in Animated Environmental Scenes */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {VISUAL_BACKGROUND_EFFECTS.map((eff) => {
                const active =
                  (eff.id === 'none' && draft.background.source === 'none') ||
                  (draft.background.source === 'animated' && draft.background.effectId === eff.id);

                return (
                  <button
                    key={eff.id}
                    type="button"
                    onClick={() =>
                      patchBackground({
                        source: eff.id === 'none' ? 'none' : 'animated',
                        effectId: eff.id,
                      })
                    }
                    className={`p-2.5 rounded-2xl border text-left transition-all flex items-center gap-2.5 min-h-[52px] ${
                      active
                        ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-1 ring-[var(--zapp-primary)]'
                        : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70 hover:border-[var(--zapp-primary)]/50'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-xl shrink-0 border border-white/20 flex items-center justify-center text-white"
                      style={{
                        background: isDark ? eff.gradientDark : eff.gradientLight,
                      }}
                    >
                      {active && <Check className="w-3.5 h-3.5 drop-shadow" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-tight truncate">{eff.name}</p>
                      <p className="text-[10px] text-[var(--zapp-muted)] truncate mt-0.5">
                        {eff.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Background Brightness & Blur */}
            <div className="grid gap-3.5 sm:grid-cols-2 pt-1">
              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Background Brightness</span>
                  <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                    {draft.background.brightness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={140}
                  value={draft.background.brightness}
                  onChange={(e) => patchBackground({ brightness: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                />
              </label>

              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Background Blur</span>
                  <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                    {draft.background.blur}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={draft.background.blur}
                  onChange={(e) => patchBackground({ blur: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                />
              </label>
            </div>

            {/* Save Custom Background Combinations */}
            <div className="pt-3 border-t border-[var(--zapp-border)] space-y-2.5">
              <div className="flex items-center gap-2">
                <Bookmark className="w-3.5 h-3.5 zapp-icon-accent" />
                <span className="text-xs font-bold">Saved Style &amp; Background Combinations</span>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="text"
                  value={comboName}
                  onChange={(e) => setComboName(e.target.value)}
                  placeholder={`Name this combo (e.g. ${activeDraftMeta.shortLabel} Ocean)`}
                  maxLength={48}
                  className="zapp-input flex-1 min-w-[160px] h-10 px-3.5 rounded-xl text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveCombination}
                  className="zapp-btn-secondary min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Save Combination</span>
                </button>
              </div>

              {visualStudio.savedCombinations.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {visualStudio.savedCombinations.map((combo) => (
                    <div
                      key={combo.id}
                      className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadCombination(combo)}
                        className="font-semibold hover:text-[var(--zapp-primary)] transition-colors flex items-center gap-1.5"
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${combo.primaryColor}, ${combo.secondaryColor})`,
                          }}
                        />
                        <span>{combo.name}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${combo.name}`}
                        onClick={() => handleDeleteCombination(combo)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--zapp-muted)] hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. GLASS TRANSPARENCY, BLUR, SHAPE, TEXTURE & 3D DEPTH */}
          <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-bold">Glass, Shape, Texture &amp; Depth</h3>

            {/* Button Shape */}
            <div className="space-y-2">
              <span className="text-xs font-semibold">Button Shape</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {BUTTON_SHAPE_OPTIONS.map((opt) => {
                  const active = draft.buttonShape === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchDraft({ buttonShape: opt.id })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl text-left border transition-colors ${
                        active ? 'zapp-btn-primary border-transparent' : 'zapp-btn-secondary'
                      }`}
                    >
                      <p className="text-xs font-bold leading-tight">{opt.label}</p>
                      <p
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'opacity-90' : 'text-[var(--zapp-muted)]'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sliders */}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {draft.category === 'glass' && (
                <>
                  <label className="space-y-1.5 block">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Glass Transparency</span>
                      <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                        {draft.glassTransparency}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={90}
                      value={draft.glassTransparency}
                      onChange={(e) => patchDraft({ glassTransparency: Number(e.target.value) })}
                      className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Glass Blur Strength</span>
                      <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                        {draft.glassBlur}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={draft.glassBlur}
                      onChange={(e) => patchDraft({ glassBlur: Number(e.target.value) })}
                      className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                    />
                  </label>
                </>
              )}

              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Texture Intensity</span>
                  <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                    {draft.textureIntensity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.textureIntensity}
                  onChange={(e) => patchDraft({ textureIntensity: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                />
              </label>

              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Shadows &amp; 3D Depth</span>
                  <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                    {draft.depth3d}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.depth3d}
                  onChange={(e) => patchDraft({ depth3d: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                />
              </label>

              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Rounded Corners</span>
                  <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                    {draft.cornerRadius}px
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={32}
                  value={draft.cornerRadius}
                  onChange={(e) => patchDraft({ cornerRadius: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                />
              </label>

              <label className="space-y-1.5 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Button Softness</span>
                  <span className="font-mono text-[11px] text-[var(--zapp-muted)]">
                    {draft.buttonSoftness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.buttonSoftness}
                  onChange={(e) => patchDraft({ buttonSoftness: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)] cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* 4. COLORS & GRADIENTS */}
          <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Colors &amp; Gradients</h3>
              <button
                type="button"
                onClick={() => patchDraft({ useGradient: !draft.useGradient })}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${
                  draft.useGradient ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                }`}
              >
                {draft.useGradient ? 'Gradients: On' : 'Gradients: Off'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  patchDraft({
                    paletteId: 'style',
                    useCustomColors: false,
                    primaryColor: activeDraftMeta.defaultPrimary,
                    secondaryColor: activeDraftMeta.defaultSecondary,
                  })
                }
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border ${
                  !draft.useCustomColors && draft.paletteId === 'style'
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-1 ring-[var(--zapp-primary)]'
                    : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full"
                  style={{
                    background: `linear-gradient(135deg, ${activeDraftMeta.defaultPrimary}, ${activeDraftMeta.defaultSecondary})`,
                  }}
                />
                <span>Style Signature</span>
              </button>

              {SOFT_COLOR_PALETTES.map((pal) => {
                const active = !draft.useCustomColors && draft.paletteId === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() =>
                      patchDraft({
                        paletteId: pal.id,
                        useCustomColors: false,
                        primaryColor: pal.primary,
                        secondaryColor: pal.secondary,
                        surfaceTint: isDark ? pal.darkSurfaceTint : pal.lightSurfaceTint,
                      })
                    }
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border ${
                      active
                        ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-1 ring-[var(--zapp-primary)]'
                        : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${pal.primary}, ${pal.secondary})`,
                      }}
                    />
                    <span>{pal.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="p-2.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between gap-2">
                <span className="text-xs font-medium">Primary</span>
                <input
                  type="color"
                  value={draft.primaryColor}
                  onChange={(e) =>
                    patchDraft({
                      useCustomColors: true,
                      paletteId: 'custom',
                      primaryColor: e.target.value,
                    })
                  }
                  className="w-8 h-8 rounded cursor-pointer bg-transparent"
                />
              </label>

              <label className="p-2.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between gap-2">
                <span className="text-xs font-medium">Secondary</span>
                <input
                  type="color"
                  value={draft.secondaryColor}
                  onChange={(e) =>
                    patchDraft({
                      useCustomColors: true,
                      paletteId: 'custom',
                      secondaryColor: e.target.value,
                    })
                  }
                  className="w-8 h-8 rounded cursor-pointer bg-transparent"
                />
              </label>

              <label className="p-2.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between gap-2">
                <span className="text-xs font-medium">Panel Tint</span>
                <input
                  type="color"
                  value={draft.surfaceTint}
                  onChange={(e) =>
                    patchDraft({
                      useCustomColors: true,
                      paletteId: 'custom',
                      surfaceTint: e.target.value,
                    })
                  }
                  className="w-8 h-8 rounded cursor-pointer bg-transparent"
                />
              </label>
            </div>
          </div>

          {/* 5. ICON STYLES & ANIMATION SPEED */}
          <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Icon Styles</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ICON_STYLE_OPTIONS.map((opt) => {
                  const active = draft.iconStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchDraft({ iconStyle: opt.id })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl text-left border transition-colors ${
                        active ? 'zapp-btn-primary border-transparent' : 'zapp-btn-secondary'
                      }`}
                    >
                      <p className="text-xs font-bold leading-tight">{opt.label}</p>
                      <p
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'opacity-90' : 'text-[var(--zapp-muted)]'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--zapp-border)]">
              <h3 className="text-sm font-bold">Animation Speed</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ANIMATION_SPEED_OPTIONS.map((opt) => {
                  const active = draft.animationSpeed === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchDraft({ animationSpeed: opt.id })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl text-left border transition-colors ${
                        active ? 'zapp-btn-primary border-transparent' : 'zapp-btn-secondary'
                      }`}
                    >
                      <p className="text-xs font-bold leading-tight">{opt.label}</p>
                      <p
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'opacity-90' : 'text-[var(--zapp-muted)]'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2">
                <span className="text-[11px] font-semibold text-[var(--zapp-muted)] mr-1">
                  Button Feel:
                </span>
                {BUTTON_ANIM_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patchDraft({ animationLevel: opt.id })}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold ${
                      draft.animationLevel === opt.id ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
