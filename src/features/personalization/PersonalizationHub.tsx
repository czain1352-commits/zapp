import React, { useMemo, useState } from 'react';
import {
  Ban,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Feather,
  Flag,
  Globe,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Layers,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Paintbrush,
  Palette,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User as UserIcon,
  VideoOff,
  VolumeX,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AbuseReport,
  AppUser,
  BlockedUserLink,
  CallPrivacyMode,
  CallPrivacySettings,
} from '../../models/types';
import { hasTurnConfigured } from '../../services/rtcConfig';
import {
  BACKGROUND_CATEGORIES,
  BACKGROUND_PRESETS,
  CHAT_PATTERNS,
  compressBackgroundImage,
} from '../../theme/backgroundPresets';
import {
  DEFAULT_BACKGROUND_CONFIG,
  useZappTheme,
} from '../../theme/ThemeProvider';
import { getPresetById, THEME_PRESETS } from '../../theme/themePresets';
import {
  AnimationIntensity,
  BackgroundCategory,
  BackgroundConfig,
  GlowSpeed,
  ThemeMode,
  ZappThemePalette,
} from '../../theme/themeTypes';
import { BackupStorageContext, BackupStoragePanel } from './BackupStoragePanel';
import { ZappVisualStudioPanel } from './ZappVisualStudioPanel';
import { getVisualStyleMeta } from '../../theme/visualStudioPresets';

export type StudioSection =
  | 'overview'
  | 'profile'
  | 'privacy'
  | 'storage'
  | 'soft-studio'
  | 'appearance'
  | 'themes'
  | 'colors'
  | 'backgrounds'
  | 'glow'
  | 'animations'
  | 'chat'
  | 'display';

interface SettingsMenuItem {
  id: Exclude<StudioSection, 'overview'>;
  label: string;
  subtitle: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
}

interface SettingsGroup {
  title: string;
  items: SettingsMenuItem[];
}

const COLOR_TOKEN_FIELDS: { key: keyof ZappThemePalette; label: string }[] = [
  { key: 'primary', label: 'Primary Color' },
  { key: 'secondary', label: 'Secondary Color' },
  { key: 'accent', label: 'Accent Color' },
  { key: 'background', label: 'Background Color' },
  { key: 'surface', label: 'Surface Color' },
  { key: 'card', label: 'Card Color' },
  { key: 'button', label: 'Button Color' },
  { key: 'buttonText', label: 'Button Text Color' },
  { key: 'icon', label: 'Icon Color' },
  { key: 'navigation', label: 'Navigation Color' },
  { key: 'border', label: 'Border Color' },
  { key: 'chatBubble', label: 'Chat Bubble Color' },
  { key: 'input', label: 'Input Field Color' },
  { key: 'glow', label: 'Glow Color' },
];

function isValidHex(val: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim());
}

const MiniAppPreview: React.FC<{
  palette: ZappThemePalette;
  title: string;
  subtitle?: string;
  bgConfig?: BackgroundConfig;
}> = ({ palette, title, subtitle, bgConfig }) => {
  return (
    <div
      className="relative rounded-2xl overflow-hidden border p-3.5 transition-all"
      style={{
        backgroundColor: palette.background,
        borderColor: palette.border,
        color: palette.text,
      }}
    >
      {bgConfig && <WallpaperCanvas config={bgConfig} scope="absolute" />}
      <div className="relative z-10 space-y-2.5">
        <div
          className="flex items-center justify-between px-3 py-2 rounded-xl border"
          style={{ backgroundColor: palette.navigation, borderColor: palette.border }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: `linear-gradient(135deg, ${palette.primary}, ${palette.secondary})`,
                color: palette.buttonText,
              }}
            >
              <Zap className="w-3.5 h-3.5" />
            </span>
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
          </div>
          <span
            className="px-2.5 py-1 rounded-lg text-[10px] font-semibold shrink-0"
            style={{ backgroundColor: palette.button, color: palette.buttonText }}
          >
            Active
          </span>
        </div>

        <div
          className="rounded-xl p-2.5 border space-y-2"
          style={{ backgroundColor: palette.card, borderColor: palette.border }}
        >
          <div className="flex justify-start">
            <span
              className="px-2.5 py-1.5 rounded-xl rounded-bl-sm text-[11px]"
              style={{ backgroundColor: palette.receivedBubble, color: palette.receivedText }}
            >
              Hey! Loving this vibe ✨
            </span>
          </div>
          <div className="flex justify-end">
            <span
              className="px-2.5 py-1.5 rounded-xl rounded-br-sm text-[11px] font-medium"
              style={{
                background: `linear-gradient(135deg, ${palette.chatBubble}, ${palette.secondary})`,
                color: palette.buttonText,
              }}
            >
              Instant theme switch!
            </span>
          </div>
          <div
            className="h-7 rounded-lg px-2.5 flex items-center text-[10px] border"
            style={{
              backgroundColor: palette.input,
              borderColor: palette.border,
              color: palette.mutedText,
            }}
          >
            Message friends...
          </div>
        </div>
      </div>
    </div>
  );
};

export const PersonalizationHub: React.FC<{
  profileCard: {
    displayName: string;
    username: string;
    email: string;
    bio: string;
    photoUrl: string;
  };
  renderProfileEditor: () => React.ReactNode;
  onSignOut: () => void;
  notifPermission: string;
  onRequestNotifications: () => void;
  callSecurity?: {
    privacy: CallPrivacySettings;
    blockedUsers: BlockedUserLink[];
    myReports: AbuseReport[];
    usersMap: Record<string, AppUser>;
    onUpdatePrivacy: (
      patch: Partial<Pick<CallPrivacySettings, 'callPrivacy' | 'silenceUnknownCallers' | 'relayOnlyIce'>>,
    ) => void;
    onUnblockUser: (targetUid: string) => void;
  };
  backupContext?: BackupStorageContext;
}> = ({
  profileCard,
  renderProfileEditor,
  onSignOut,
  notifPermission,
  onRequestNotifications,
  callSecurity,
  backupContext,
}) => {
  const {
    state,
    palette,
    isDark,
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
    setAppBackground,
    toggleFavoriteBackground,
    resetAppBackground,
    updateGlow,
    setAnimationIntensity,
    updateChatAppearance,
    resetAllPersonalization,
    visualStudio,
  } = useZappTheme();

  const [section, setSection] = useState<StudioSection>('overview');
  const [settingsQuery, setSettingsQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Theme Gallery state
  const [themeQuery, setThemeQuery] = useState('');
  const [themeFilter, setThemeFilter] = useState<'all' | 'favorites' | 'dark' | 'light'>('all');
  const [previewPresetId, setPreviewPresetId] = useState<string | null>(null);

  // Color Studio state
  const [customThemeName, setCustomThemeName] = useState('');
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [renamingCustomId, setRenamingCustomId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [studioNotice, setStudioNotice] = useState('');

  // Background Studio state
  const [bgTarget, setBgTarget] = useState<'app' | 'chat'>('app');
  const [bgCategory, setBgCategory] = useState<BackgroundCategory | 'All' | 'Favorites'>('All');
  const [bgDraft, setBgDraft] = useState<BackgroundConfig | null>(null);
  const [bgError, setBgError] = useState('');

  const previewPreset = previewPresetId ? getPresetById(previewPresetId) : null;

  const filteredPresets = useMemo(() => {
    const q = themeQuery.trim().toLowerCase();
    return THEME_PRESETS.filter((preset) => {
      if (themeFilter === 'favorites' && !state.favoriteThemeIds.includes(preset.id)) return false;
      if (themeFilter === 'dark' && !preset.isDark) return false;
      if (themeFilter === 'light' && preset.isDark) return false;
      if (q && !preset.name.toLowerCase().includes(q) && !preset.tagline.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [themeQuery, themeFilter, state.favoriteThemeIds]);

  const currentSavedBg: BackgroundConfig =
    bgTarget === 'app' ? state.appBackground : state.chatAppearance.defaultWallpaper;
  const effectiveBgPreview: BackgroundConfig = bgDraft ?? currentSavedBg;

  const updateTargetBg = (patch: Partial<BackgroundConfig>, immediate = false) => {
    const next = { ...effectiveBgPreview, ...patch };
    if (immediate) {
      setBgDraft(null);
      if (bgTarget === 'app') {
        setAppBackground(next);
      } else {
        updateChatAppearance({ defaultWallpaper: next });
      }
    } else {
      setBgDraft(next);
    }
  };

  const commitBgDraft = () => {
    if (!bgDraft) return;
    if (bgTarget === 'app') {
      setAppBackground(bgDraft);
    } else {
      updateChatAppearance({ defaultWallpaper: bgDraft });
    }
    setBgDraft(null);
  };

  const handleUploadWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBgError('');
    try {
      const compressed = await compressBackgroundImage(file);
      updateTargetBg({
        customImageDataUrl: compressed,
        presetId: null,
        gradientEnabled: false,
      });
    } catch {
      setBgError('Could not process that image file.');
    }
  };

  const filteredBackgrounds = useMemo(() => {
    return BACKGROUND_PRESETS.filter((bg) => {
      if (bgCategory === 'All') return true;
      if (bgCategory === 'Favorites') return state.favoriteBackgroundIds.includes(bg.id);
      return bg.category === bgCategory;
    });
  }, [bgCategory, state.favoriteBackgroundIds]);

  const handleSaveCustom = () => {
    if (editingCustomId) {
      updateCustomTheme(
        editingCustomId,
        customThemeName || 'Custom Theme',
        state.draftCustomPalette,
      );
      setStudioNotice('Custom theme updated.');
      setEditingCustomId(null);
      setCustomThemeName('');
    } else {
      const created = saveCustomTheme(customThemeName);
      setStudioNotice(`Saved "${created.name}" to your custom themes.`);
      setCustomThemeName('');
    }
  };

  const modeLabel =
    state.themeMode === 'dark'
      ? 'Dark'
      : state.themeMode === 'light'
        ? 'Light'
        : state.themeMode === 'system'
          ? 'System'
          : 'Custom';

  const notifLabel =
    notifPermission === 'granted'
      ? 'Enabled'
      : notifPermission === 'denied'
        ? 'Blocked'
        : notifPermission === 'unsupported'
          ? 'Unsupported'
          : 'Off';

  const animLabel =
    state.animationIntensity.charAt(0).toUpperCase() + state.animationIntensity.slice(1);

  const privacyModeLabel =
    callSecurity?.privacy.callPrivacy === 'nobody'
      ? 'Nobody'
      : callSecurity?.privacy.callPrivacy === 'everyone'
        ? 'Everyone'
        : 'Friends Only';

  const settingsGroups: SettingsGroup[] = useMemo(
    () => [
      {
        title: 'Account & Alerts',
        items: [
          {
            id: 'profile',
            label: 'Edit Profile',
            subtitle: 'Name, @username, bio & photo',
            keywords: 'account profile avatar photo name username bio',
            icon: UserIcon,
            tint: 'from-violet-500 to-purple-600',
          },
          {
            id: 'privacy',
            label: 'Call Privacy & Security',
            subtitle: `${privacyModeLabel} · ${callSecurity?.blockedUsers.length || 0} blocked`,
            keywords: 'privacy security call friends only block report encryption turn ip unknown',
            icon: ShieldCheck,
            tint: 'from-emerald-500 to-teal-600',
          },
          {
            id: 'storage',
            label: 'Backup & Storage',
            subtitle: `${backupContext ? `${backupContext.chats.length} chats · ${backupContext.rooms.length} rooms` : 'Save, restore & free space'}`,
            keywords: 'backup restore export import json storage cache cleanup space snapshot',
            icon: HardDrive,
            tint: 'from-sky-500 to-indigo-600',
          },
          {
            id: 'display',
            label: 'Notifications & App',
            subtitle: `Alerts: ${notifLabel} · Install & Reset`,
            keywords: 'notifications alerts sound pwa install app reset restore',
            icon: Bell,
            tint: 'from-amber-500 to-orange-600',
          },
        ],
      },
      {
        title: 'Zapp Visual Studio',
        items: [
          {
            id: 'soft-studio',
            label: 'Zapp Visual Studio',
            subtitle: visualStudio.enabled
              ? `Active · ${getVisualStyleMeta(visualStudio.styleId).name}`
              : 'Off · Soft & Plush + Glass & Transparent',
            keywords:
              'zapp visual studio soft plush cotton velvet wool sponge clay jelly feather glass liquid frosted crystal aurora rainbow dark ice transparent video animated rain snow ocean clouds leaves low performance restore original',
            icon: Feather,
            tint: 'from-pink-400 via-violet-500 to-sky-400',
          },
        ],
      },
      {
        title: 'Appearance & Themes',
        items: [
          {
            id: 'appearance',
            label: 'Appearance Mode',
            subtitle: `${modeLabel} Mode · ${activeThemeLabel}`,
            keywords: 'dark light system mode appearance',
            icon: isDark ? Moon : Sun,
            tint: 'from-indigo-500 to-blue-600',
          },
          {
            id: 'themes',
            label: 'Theme Gallery',
            subtitle: `${activeThemeLabel} · 25 themes`,
            keywords: 'themes presets colors palette gallery favorites',
            icon: Palette,
            tint: 'from-fuchsia-500 to-pink-600',
          },
          {
            id: 'colors',
            label: 'Custom Color Studio',
            subtitle: `${state.customThemes.length} saved · 14 color tokens`,
            keywords: 'custom colors hex picker studio builder',
            icon: Paintbrush,
            tint: 'from-rose-500 to-red-600',
          },
        ],
      },
      {
        title: 'Wallpapers & Chat Style',
        items: [
          {
            id: 'backgrounds',
            label: 'Background Studio',
            subtitle: '12 categories · App & chat wallpapers',
            keywords: 'wallpaper background image upload blur brightness gradient',
            icon: ImageIcon,
            tint: 'from-emerald-500 to-teal-600',
          },
          {
            id: 'chat',
            label: 'Chat Appearance',
            subtitle: `${state.chatAppearance.pattern} pattern · ${state.chatAppearance.useCustomBubbleColors ? 'Custom' : 'Theme'} bubbles`,
            keywords: 'chat bubbles outgoing incoming pattern gradient',
            icon: Layers,
            tint: 'from-cyan-500 to-sky-600',
          },
        ],
      },
      {
        title: 'Effects & Motion',
        items: [
          {
            id: 'glow',
            label: 'Glow & Lighting',
            subtitle: state.glow.enabled ? `On · ${state.glow.intensity}% intensity` : 'Off',
            keywords: 'glow lighting neon borders ambient',
            icon: Sparkles,
            tint: 'from-purple-500 to-indigo-600',
          },
          {
            id: 'animations',
            label: 'Animation Studio',
            subtitle: `${animLabel} motion`,
            keywords: 'animation motion speed battery subtle ultra',
            icon: Wand2,
            tint: 'from-pink-500 to-violet-600',
          },
        ],
      },
    ],
    [
      activeThemeLabel,
      animLabel,
      backupContext,
      callSecurity?.blockedUsers.length,
      isDark,
      modeLabel,
      notifLabel,
      privacyModeLabel,
      state.chatAppearance.pattern,
      state.chatAppearance.useCustomBubbleColors,
      state.customThemes.length,
      state.glow.enabled,
      state.glow.intensity,
      visualStudio.enabled,
      visualStudio.styleId,
    ],
  );

  const filteredGroups = useMemo(() => {
    const q = settingsQuery.trim().toLowerCase();
    if (!q) return settingsGroups;
    return settingsGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q) ||
            item.keywords.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [settingsGroups, settingsQuery]);

  const activePanel: Exclude<StudioSection, 'overview'> =
    section === 'overview' ? 'appearance' : section;

  const activeMeta = useMemo(
    () =>
      settingsGroups.flatMap((g) => g.items).find((i) => i.id === activePanel) ?? null,
    [settingsGroups, activePanel],
  );

  return (
    <div className="lg:grid lg:grid-cols-[315px_1fr] lg:items-start lg:gap-6">
      {/* LEFT SIDEBAR (Desktop always visible; Mobile visible only in Overview) */}
      <aside
        className={`${
          section === 'overview' ? 'block' : 'hidden lg:block'
        } lg:sticky lg:top-20 space-y-4`}
      >
        <div className="flex items-center justify-between px-1">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight font-display">Settings</h1>
            <p className="text-xs text-[var(--zapp-muted)]">
              Account, themes, wallpapers & app preferences
            </p>
          </div>
          <span className="hidden sm:inline-flex lg:hidden items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
            <Sliders className="w-3 h-3 zapp-icon-accent" />
            {activeThemeLabel}
          </span>
        </div>

        {/* Profile Summary Card */}
        <button
          type="button"
          onClick={() => setSection('profile')}
          className={`w-full text-left zapp-card rounded-3xl p-4 flex items-center gap-3.5 transition-all active:scale-[0.99] ${
            activePanel === 'profile' && section !== 'overview'
              ? 'ring-2 ring-[var(--zapp-primary)] border-[var(--zapp-primary)]'
              : 'hover:border-[var(--zapp-primary)]/50'
          }`}
        >
          <UserAvatar
            photoUrl={profileCard.photoUrl}
            name={profileCard.displayName}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold truncate">{profileCard.displayName}</p>
            <p className="text-xs text-[var(--zapp-muted)] truncate">
              @{profileCard.username}
              {profileCard.email ? ` · ${profileCard.email}` : ''}
            </p>
            {profileCard.bio ? (
              <p className="text-[11px] text-[var(--zapp-muted)] truncate mt-0.5 opacity-85">
                {profileCard.bio}
              </p>
            ) : (
              <p className="text-[11px] text-[var(--zapp-accent)] font-medium mt-0.5">
                Tap to edit profile & photo
              </p>
            )}
          </div>
          <ChevronRight className="w-4 h-4 text-[var(--zapp-muted)] shrink-0" />
        </button>

        {/* Search Settings */}
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={settingsQuery}
            onChange={(e) => setSettingsQuery(e.target.value)}
            placeholder="Search settings (themes, glow, alerts...)"
            className="zapp-input w-full h-11 pl-10 pr-9 rounded-2xl text-sm"
          />
          {settingsQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSettingsQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Categorized Settings Groups */}
        {filteredGroups.length === 0 ? (
          <div className="zapp-card rounded-3xl p-6 text-center space-y-1">
            <p className="text-sm font-semibold">No matching settings</p>
            <p className="text-xs text-[var(--zapp-muted)]">
              Try searching for theme, wallpaper, glow, or notifications.
            </p>
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--zapp-muted)]">
                {group.title}
              </p>
              <div className="zapp-card rounded-3xl divide-y divide-[var(--zapp-border)] overflow-hidden">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePanel === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSection(item.id)}
                      className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors ${
                        isActive
                          ? 'lg:bg-[var(--zapp-surface)]'
                          : 'hover:bg-[var(--zapp-surface)]/70'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl bg-gradient-to-br ${item.tint} text-white flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold truncate ${
                            isActive ? 'lg:text-[var(--zapp-primary)]' : ''
                          }`}
                        >
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                          {item.subtitle}
                        </p>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-[var(--zapp-primary)]'
                            : 'text-[var(--zapp-muted)]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}

        {/* Sign Out Card */}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full zapp-card rounded-2xl px-4 py-3 flex items-center justify-between text-rose-400 hover:bg-rose-500/10 transition-colors"
        >
          <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
            <LogOut className="w-4 h-4" />
            Sign Out
          </span>
          <ChevronRight className="w-4 h-4 opacity-70" />
        </button>
      </aside>

      {/* RIGHT DETAIL WORKSPACE */}
      <div
        className={`${
          section === 'overview' ? 'hidden lg:block' : 'block'
        } min-w-0 space-y-4`}
      >
        {/* Mobile Sub-page Header */}
        {section !== 'overview' && (
          <div className="lg:hidden zapp-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 sticky top-[68px] z-20 backdrop-blur-xl">
            <button
              type="button"
              onClick={() => setSection('overview')}
              className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              Settings
            </button>
            <div className="text-right min-w-0">
              <p className="text-sm font-bold truncate">
                {activeMeta?.label ?? 'Settings'}
              </p>
              <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                {activeMeta?.subtitle}
              </p>
            </div>
          </div>
        )}

        {/* 0. PROFILE EDITOR */}
        {activePanel === 'profile' && <div className="zapp-enter">{renderProfileEditor()}</div>}

        {/* 0B. CALL PRIVACY & SECURITY */}
        {activePanel === 'privacy' && callSecurity && (
          <div className="space-y-4 zapp-enter">
            {/* Call Privacy Mode */}
            <div className="zapp-card rounded-3xl p-5 space-y-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Who Can Call Me</h2>
                <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                  Choose who can call you. Blocked people can never call.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    {
                      id: 'friends',
                      label: 'Friends Only',
                      desc: 'Only friends can call you',
                    },
                    {
                      id: 'everyone',
                      label: 'Everyone',
                      desc: 'Anyone except blocked people',
                    },
                    {
                      id: 'nobody',
                      label: 'Nobody',
                      desc: 'No one can call you',
                    },
                  ] as { id: CallPrivacyMode; label: string; desc: string }[]
                ).map((opt) => {
                  const active = callSecurity.privacy.callPrivacy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => callSecurity.onUpdatePrivacy({ callPrivacy: opt.id })}
                      className={`p-3.5 rounded-2xl border text-left transition-all ${
                        active
                          ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-2 ring-[var(--zapp-primary)]/25'
                          : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-sm font-bold">{opt.label}</span>
                        {active && <Check className="w-4 h-4 text-[var(--zapp-primary)]" />}
                      </div>
                      <p className="text-[11px] text-[var(--zapp-muted)] leading-snug">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Unknown Caller & IP Protection */}
            <div className="zapp-card rounded-3xl divide-y divide-[var(--zapp-border)]">
              <div className="p-5 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                    <VolumeX className="w-5 h-5 zapp-icon-accent" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Silence Unknown Callers</p>
                    <p className="text-xs text-[var(--zapp-muted)]">
                      Mute calls from people who are not your friends.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    callSecurity.onUpdatePrivacy({
                      silenceUnknownCallers: !callSecurity.privacy.silenceUnknownCallers,
                    })
                  }
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold shrink-0 ${
                    callSecurity.privacy.silenceUnknownCallers
                      ? 'zapp-btn-primary'
                      : 'zapp-btn-secondary'
                  }`}
                >
                  {callSecurity.privacy.silenceUnknownCallers ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                      <Globe className="w-5 h-5 zapp-icon-accent" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">Hide Network Address</p>
                      <p className="text-xs text-[var(--zapp-muted)]">
                        Route calls through a private server when available.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      callSecurity.onUpdatePrivacy({
                        relayOnlyIce: !callSecurity.privacy.relayOnlyIce,
                      })
                    }
                    className={`h-9 px-3.5 rounded-xl text-xs font-bold shrink-0 ${
                      callSecurity.privacy.relayOnlyIce ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    {callSecurity.privacy.relayOnlyIce ? 'ON' : 'OFF'}
                  </button>
                </div>

                {hasTurnConfigured() ? (
                  <p className="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 rounded-xl">
                    Private call server is active.
                  </p>
                ) : (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 px-3 py-2 rounded-xl">
                    Private call server is not set up yet, so calls connect directly.
                  </p>
                )}
              </div>
            </div>

            {/* Verified Safeguards */}
            <div className="zapp-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold">Call Safety</h3>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="p-3 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Private Calls</p>
                    <p className="text-[11px] text-[var(--zapp-muted)]">
                      Voice and video calls are always encrypted.
                    </p>
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-start gap-2.5">
                  <VideoOff className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Camera Starts Off</p>
                    <p className="text-[11px] text-[var(--zapp-muted)]">
                      Your camera stays off until you turn it on.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Blocked Users */}
            <div className="zapp-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Ban className="w-4 h-4 text-rose-400" />
                  <h3 className="text-sm font-bold">
                    Blocked Users ({callSecurity.blockedUsers.length})
                  </h3>
                </div>
              </div>
              {callSecurity.blockedUsers.length === 0 ? (
                <p className="text-xs text-[var(--zapp-muted)]">
                  No blocked people yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--zapp-border)]">
                  {callSecurity.blockedUsers.map((entry) => {
                    const u = callSecurity.usersMap[entry.blockedUid];
                    return (
                      <div
                        key={entry.blockedUid}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            photoUrl={u?.photoUrl}
                            name={u?.displayName || 'Blocked User'}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">
                              {u?.displayName || 'Zapp User'}
                            </p>
                            <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                              @{u?.username || entry.blockedUid.slice(0, 8)}
                              {entry.reason ? ` · ${entry.reason}` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => callSecurity.onUnblockUser(entry.blockedUid)}
                          className="zapp-btn-secondary h-8 px-3 rounded-xl text-[11px] font-semibold shrink-0"
                        >
                          Unblock
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* My Abuse Reports */}
            <div className="zapp-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 zapp-icon-accent" />
                <h3 className="text-sm font-bold">
                  Safety Reports ({callSecurity.myReports.length})
                </h3>
              </div>
              {callSecurity.myReports.length === 0 ? (
                <p className="text-xs text-[var(--zapp-muted)]">
                  No reports yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {callSecurity.myReports.map((rep) => {
                    const target = callSecurity.usersMap[rep.reportedUid];
                    return (
                      <div
                        key={rep.id}
                        className="p-3 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {target?.displayName || `@${rep.reportedUid.slice(0, 8)}`} ·{' '}
                            <span className="capitalize">{rep.reason.replace('_', ' ')}</span>
                          </p>
                          {rep.details && (
                            <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                              {rep.details}
                            </p>
                          )}
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 text-[10px] font-bold uppercase shrink-0">
                          {rep.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 0C. BACKUP & STORAGE */}
        {activePanel === 'storage' && backupContext && (
          <BackupStoragePanel context={backupContext} />
        )}

        {/* 1. APPEARANCE */}
        {activePanel === 'appearance' && (
          <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr] zapp-enter">
          <div className="zapp-card rounded-3xl p-5 space-y-5">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Appearance Mode</h2>
              <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                Active theme: <span className="font-semibold text-[var(--zapp-text)]">{activeThemeLabel}</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'dark', label: 'Dark Mode', desc: 'Deep OLED & midnight palettes', icon: Moon },
                  { id: 'light', label: 'Light Mode', desc: 'Crisp porcelain & daylight clarity', icon: Sun },
                  { id: 'system', label: 'System Default', desc: 'Matches your device appearance', icon: Monitor },
                  { id: 'custom', label: 'Custom Theme', desc: 'Use your Color Studio palette', icon: Paintbrush },
                ] as { id: ThemeMode; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((m) => {
                const Icon = m.icon;
                const active = state.themeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setThemeMode(m.id)}
                    className={`p-3.5 rounded-2xl border text-left transition-all active:scale-[0.98] ${
                      active
                        ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-2 ring-[var(--zapp-primary)]/25'
                        : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <Icon className="w-4 h-4 zapp-icon-accent" />
                      {active && <Check className="w-4 h-4 text-[var(--zapp-primary)]" />}
                    </div>
                    <p className="text-sm font-semibold">{m.label}</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] leading-snug mt-0.5">{m.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSection('themes')}
                className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Palette className="w-4 h-4" />
                Browse 25+ Themes
              </button>
              <button
                type="button"
                onClick={() => setSection('backgrounds')}
                className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ImageIcon className="w-4 h-4" />
                Background Studio
              </button>
              <button
                type="button"
                onClick={restoreDefaultTheme}
                className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore Default
              </button>
            </div>
          </div>

          <div className="zapp-card zapp-card-featured rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Live Interface Preview</h3>
              <span className="text-[11px] text-[var(--zapp-muted)]">
                {isDark ? 'Dark' : 'Light'} · Glow {state.glow.enabled ? `${state.glow.intensity}%` : 'Off'}
              </span>
            </div>
            <MiniAppPreview
              palette={palette}
              title={activeThemeLabel}
              subtitle={`Animation: ${state.animationIntensity}`}
              bgConfig={state.appBackground}
            />
          </div>
        </div>
      )}

      {/* 2. THEME GALLERY (25+ PRESETS) */}
      {activePanel === 'themes' && (
        <div className="space-y-4 zapp-enter">
          <div className="zapp-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Ultra Theme Gallery</h2>
                <p className="text-xs text-[var(--zapp-muted)]">
                  25 curated palettes · Tap a theme to live preview before applying
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  restoreDefaultTheme();
                  setPreviewPresetId(null);
                }}
                className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore Default Theme
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={themeQuery}
                  onChange={(e) => setThemeQuery(e.target.value)}
                  placeholder="Search Royal Purple, Aurora, Cyber Neon..."
                  className="zapp-input w-full h-10 pl-9 pr-3.5 rounded-xl text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(['all', 'favorites', 'dark', 'light'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setThemeFilter(f)}
                    className={`h-10 px-3.5 rounded-xl text-xs font-semibold capitalize whitespace-nowrap shrink-0 transition-all ${
                      themeFilter === f ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    {f === 'favorites' ? `Favorites (${state.favoriteThemeIds.length})` : f}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Theme Preview Panel */}
            {previewPreset && (
              <div className="p-4 rounded-2xl border border-[var(--zapp-primary)] bg-[var(--zapp-surface)] space-y-3 zapp-enter">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--zapp-accent)]">Live Theme Preview</p>
                    <h3 className="text-base font-bold">{previewPreset.name}</h3>
                    <p className="text-xs text-[var(--zapp-muted)]">{previewPreset.tagline}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewPresetId(null)}
                      className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold"
                    >
                      Close Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        loadPresetIntoCustomStudio(previewPreset.id);
                        setSection('colors');
                        setPreviewPresetId(null);
                      }}
                      className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold"
                    >
                      Customize
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        applyThemePreset(previewPreset.id);
                        setPreviewPresetId(null);
                      }}
                      className="zapp-btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      Apply Theme
                    </button>
                  </div>
                </div>
                <MiniAppPreview
                  palette={previewPreset.palette}
                  title={previewPreset.name}
                  subtitle={previewPreset.isDark ? 'Dark Theme' : 'Light Theme'}
                />
              </div>
            )}

            {/* 25 Preset Cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPresets.map((preset) => {
                const isSelected =
                  state.themeMode !== 'custom' && state.activePresetId === preset.id;
                const isPreviewing = previewPresetId === preset.id;
                const isFav = state.favoriteThemeIds.includes(preset.id);

                return (
                  <div
                    key={preset.id}
                    onClick={() => setPreviewPresetId(preset.id)}
                    className={`rounded-2xl border p-3.5 cursor-pointer transition-all hover:scale-[1.01] ${
                      isSelected
                        ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/30 bg-[var(--zapp-surface)]'
                        : isPreviewing
                          ? 'border-[var(--zapp-secondary)] bg-[var(--zapp-surface)]'
                          : 'border-[var(--zapp-border)] bg-[var(--zapp-card)]'
                    }`}
                  >
                    {/* Gradient swatch bar */}
                    <div
                      className="h-14 rounded-xl p-2.5 flex items-end justify-between mb-3 relative overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${preset.palette.background} 0%, ${preset.palette.primary} 55%, ${preset.palette.secondary} 100%)`,
                      }}
                    >
                      <div className="flex items-center gap-1">
                        {[
                          preset.palette.primary,
                          preset.palette.secondary,
                          preset.palette.accent,
                          preset.palette.card,
                        ].map((c, idx) => (
                          <span
                            key={idx}
                            className="w-3.5 h-3.5 rounded-full border border-white/40"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-label={isFav ? 'Remove favorite theme' : 'Favorite theme'}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteTheme(preset.id);
                        }}
                        className="w-7 h-7 rounded-lg bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/55"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-400 text-rose-400' : ''}`} />
                      </button>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{preset.name}</p>
                        <p className="text-[11px] text-[var(--zapp-muted)] line-clamp-1">
                          {preset.tagline}
                        </p>
                      </div>
                      {isSelected && (
                        <span className="shrink-0 w-6 h-6 rounded-full bg-[var(--zapp-primary)] text-[var(--zapp-button-text)] flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--zapp-muted)]">
                        {preset.isDark ? 'Dark' : 'Light'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewPresetId(preset.id);
                          }}
                          className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            applyThemePreset(preset.id);
                            setPreviewPresetId(null);
                          }}
                          className="zapp-btn-primary h-8 px-3 rounded-lg text-[11px] font-semibold"
                        >
                          {isSelected ? 'Applied' : 'Apply'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. CUSTOM COLOR STUDIO */}
      {activePanel === 'colors' && (
        <div className="space-y-5 zapp-enter">
          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="zapp-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold tracking-tight">Advanced Color Studio</h2>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Customize every color token live & save unlimited custom themes
                  </p>
                </div>
                <select
                  aria-label="Start from preset"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) loadPresetIntoCustomStudio(e.target.value);
                  }}
                  className="zapp-input h-9 px-3 rounded-xl text-xs"
                >
                  <option value="" disabled>
                    Load Preset Base...
                  </option>
                  {THEME_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {COLOR_TOKEN_FIELDS.map(({ key, label }) => {
                  const val = state.draftCustomPalette[key];
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="color"
                          aria-label={label}
                          value={isValidHex(val) ? val : '#7138E8'}
                          onChange={(e) => updateDraftPalette({ [key]: e.target.value.toUpperCase() })}
                          className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0 shrink-0"
                        />
                        <span className="text-xs font-medium truncate">{label}</span>
                      </div>
                      <input
                        type="text"
                        aria-label={`${label} HEX`}
                        value={val}
                        onChange={(e) => {
                          const next = e.target.value;
                          updateDraftPalette({ [key]: next });
                        }}
                        className="zapp-input w-24 h-8 px-2 rounded-lg text-[11px] font-mono uppercase"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Save / Update Custom Theme */}
              <div className="pt-2 border-t border-[var(--zapp-border)] flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={customThemeName}
                  onChange={(e) => setCustomThemeName(e.target.value)}
                  placeholder="Custom theme name (e.g. Neon Sapphire)..."
                  className="zapp-input flex-1 h-10 px-3.5 rounded-xl text-xs"
                />
                {editingCustomId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCustomId(null);
                      setCustomThemeName('');
                    }}
                    className="zapp-btn-secondary h-10 px-3.5 rounded-xl text-xs font-semibold"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  {editingCustomId ? 'Update Custom Theme' : 'Save Custom Theme'}
                </button>
              </div>
              {studioNotice && (
                <p className="text-xs text-emerald-400 font-medium">{studioNotice}</p>
              )}
            </div>

            <div className="space-y-4">
              <div className="zapp-card rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-bold">Live Custom Studio Preview</h3>
                <MiniAppPreview
                  palette={state.draftCustomPalette}
                  title={customThemeName || 'Custom Studio Theme'}
                  subtitle="Updates live as you edit colors"
                />
                <button
                  type="button"
                  onClick={() => setThemeMode('custom')}
                  className="zapp-btn-primary w-full h-10 rounded-xl text-xs font-semibold"
                >
                  Use Custom Theme Now
                </button>
              </div>

              {/* Saved Custom Themes */}
              <div className="zapp-card rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-bold">
                  Saved Custom Themes ({state.customThemes.length})
                </h3>
                {state.customThemes.length === 0 ? (
                  <p className="text-xs text-[var(--zapp-muted)]">
                    No saved custom themes yet. Pick your colors and hit Save Custom Theme.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {state.customThemes.map((ct) => {
                      const active =
                        state.themeMode === 'custom' && state.activeCustomThemeId === ct.id;
                      const isRenaming = renamingCustomId === ct.id;
                      return (
                        <div
                          key={ct.id}
                          className={`p-3 rounded-2xl border space-y-2 ${
                            active
                              ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                              : 'border-[var(--zapp-border)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-7 h-7 rounded-lg shrink-0 border border-white/20"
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
                                className="zapp-btn-primary h-7 px-2.5 rounded-lg text-[11px] font-semibold"
                              >
                                {active ? 'Active' : 'Apply'}
                              </button>
                              <button
                                type="button"
                                title="Edit theme"
                                onClick={() => {
                                  applyCustomTheme(ct.id);
                                  setEditingCustomId(ct.id);
                                  setCustomThemeName(ct.name);
                                }}
                                className="zapp-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Rename"
                                onClick={() => {
                                  setRenamingCustomId(isRenaming ? null : ct.id);
                                  setRenameDraft(ct.name);
                                }}
                                className="zapp-btn-secondary w-7 h-7 rounded-lg text-[10px] font-bold"
                              >
                                Aa
                              </button>
                              <button
                                type="button"
                                title="Delete"
                                onClick={() => deleteCustomTheme(ct.id)}
                                className="zapp-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isRenaming && (
                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                placeholder="New theme name..."
                                className="zapp-input flex-1 h-8 px-2.5 rounded-lg text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (renameDraft.trim()) {
                                    renameCustomTheme(ct.id, renameDraft.trim());
                                  }
                                  setRenamingCustomId(null);
                                }}
                                className="zapp-btn-primary h-8 px-2.5 rounded-lg text-[11px] font-semibold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingCustomId(null)}
                                className="zapp-btn-secondary h-8 px-2 rounded-lg text-[11px]"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. ULTRA BACKGROUND STUDIO */}
      {activePanel === 'backgrounds' && (
        <div className="space-y-5 zapp-enter">
          <div className="zapp-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Ultra Background Studio</h2>
                <p className="text-xs text-[var(--zapp-muted)]">
                  12 categories · Custom wallpapers, brightness, blur, opacity & live preview
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBgTarget('app');
                    setBgDraft(null);
                  }}
                  className={`h-9 px-3.5 rounded-xl text-xs font-semibold ${
                    bgTarget === 'app' ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  Main App
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBgTarget('chat');
                    setBgDraft(null);
                  }}
                  className={`h-9 px-3.5 rounded-xl text-xs font-semibold ${
                    bgTarget === 'chat' ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  Default Chat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBgDraft(null);
                    if (bgTarget === 'app') {
                      resetAppBackground();
                    } else {
                      updateChatAppearance({ defaultWallpaper: { ...DEFAULT_BACKGROUND_CONFIG } });
                    }
                  }}
                  className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>

            {/* Live Preview + Sliders */}
            <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
              <div className="space-y-3">
                <MiniAppPreview
                  palette={palette}
                  title={bgTarget === 'app' ? 'Main App Preview' : 'Chat Wallpaper Preview'}
                  subtitle={bgDraft ? 'Unsaved preview — click Apply' : 'Currently active'}
                  bgConfig={effectiveBgPreview}
                />
                {bgDraft && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={commitBgDraft}
                      className="zapp-btn-primary flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      Apply Background
                    </button>
                    <button
                      type="button"
                      onClick={() => setBgDraft(null)}
                      className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                {/* Device Upload & Gradient Builder */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    Upload Device Wallpaper
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadWallpaper(e)}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateTargetBg({
                        gradientEnabled: !effectiveBgPreview.gradientEnabled,
                        customImageDataUrl: null,
                      })
                    }
                    className={`h-10 px-4 rounded-xl text-xs font-semibold ${
                      effectiveBgPreview.gradientEnabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    Custom Gradient {effectiveBgPreview.gradientEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                {bgError && <p className="text-xs text-rose-400">{bgError}</p>}

                {effectiveBgPreview.gradientEnabled && (
                  <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]">
                    <label className="flex items-center gap-2 text-xs">
                      <span>Color A</span>
                      <input
                        type="color"
                        value={effectiveBgPreview.gradientColorA}
                        onChange={(e) => updateTargetBg({ gradientColorA: e.target.value })}
                        className="w-8 h-8 rounded cursor-pointer bg-transparent"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <span>Color B</span>
                      <input
                        type="color"
                        value={effectiveBgPreview.gradientColorB}
                        onChange={(e) => updateTargetBg({ gradientColorB: e.target.value })}
                        className="w-8 h-8 rounded cursor-pointer bg-transparent"
                      />
                    </label>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span>Brightness</span>
                      <span className="font-mono">{effectiveBgPreview.brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={150}
                      value={effectiveBgPreview.brightness}
                      onChange={(e) => updateTargetBg({ brightness: Number(e.target.value) })}
                      className="w-full accent-[var(--zapp-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span>Blur</span>
                      <span className="font-mono">{effectiveBgPreview.blur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={effectiveBgPreview.blur}
                      onChange={(e) => updateTargetBg({ blur: Number(e.target.value) })}
                      className="w-full accent-[var(--zapp-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span>Opacity</span>
                      <span className="font-mono">{effectiveBgPreview.opacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={effectiveBgPreview.opacity}
                      onChange={(e) => updateTargetBg({ opacity: Number(e.target.value) })}
                      className="w-full accent-[var(--zapp-primary)]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 12 Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(['All', 'Favorites', ...BACKGROUND_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBgCategory(cat)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    bgCategory === cat ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Wallpaper Grid */}
            {bgCategory === 'Custom Wallpapers' ? (
              <div className="p-6 rounded-2xl border border-dashed border-[var(--zapp-border)] text-center space-y-2">
                <p className="text-sm font-semibold">Custom Device Wallpapers</p>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Upload any photo or artwork from your device using the Upload Device Wallpaper button above.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {filteredBackgrounds.map((bg) => {
                  const isActive =
                    !effectiveBgPreview.customImageDataUrl &&
                    !effectiveBgPreview.gradientEnabled &&
                    effectiveBgPreview.presetId === bg.id;
                  const isFav = state.favoriteBackgroundIds.includes(bg.id);
                  return (
                    <div
                      key={bg.id}
                      onClick={() =>
                        updateTargetBg({
                          presetId: bg.id,
                          customImageDataUrl: null,
                          gradientEnabled: false,
                        })
                      }
                      className={`rounded-2xl border p-2 cursor-pointer transition-all ${
                        isActive
                          ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/30 bg-[var(--zapp-surface)]'
                          : 'border-[var(--zapp-border)] bg-[var(--zapp-card)]'
                      }`}
                    >
                      <div
                        className={`h-20 rounded-xl relative overflow-hidden mb-2 border border-white/10 ${
                          bg.isAnimated ? 'zapp-bg-animated' : ''
                        }`}
                        style={{
                          background:
                            bg.cssBackground === 'transparent' ? palette.background : bg.cssBackground,
                        }}
                      >
                        <button
                          type="button"
                          aria-label="Favorite wallpaper"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteBackground(bg.id);
                          }}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/40 flex items-center justify-center text-white"
                        >
                          <Heart className={`w-3 h-3 ${isFav ? 'fill-rose-400 text-rose-400' : ''}`} />
                        </button>
                        {bg.isAnimated && (
                          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/50 text-[9px] text-white font-semibold">
                            Live
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold truncate px-1">{bg.name}</p>
                      <p className="text-[10px] text-[var(--zapp-muted)] truncate px-1">{bg.category}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. ULTRA GLOW & LIGHTING SYSTEM */}
      {activePanel === 'glow' && (
        <div className="zapp-card rounded-3xl p-5 space-y-5 zapp-enter">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Ultra Glow & Lighting Studio</h2>
              <p className="text-xs text-[var(--zapp-muted)]">
                Controlled outer lighting, neon buttons, illuminated navigation & card borders
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateGlow({ enabled: !state.glow.enabled })}
              className={`h-10 px-4 rounded-xl text-xs font-semibold ${
                state.glow.enabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
              }`}
            >
              Lighting {state.glow.enabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]">
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    aria-label="Glow Color"
                    value={isValidHex(state.glow.color) ? state.glow.color : '#A855F7'}
                    onChange={(e) => updateGlow({ color: e.target.value.toUpperCase() })}
                    className="w-9 h-9 rounded-lg cursor-pointer bg-transparent"
                  />
                  <span className="text-xs font-semibold">Glow Color</span>
                </div>
                <input
                  type="text"
                  value={state.glow.color}
                  onChange={(e) => updateGlow({ color: e.target.value })}
                  className="zapp-input w-28 h-9 px-2.5 rounded-lg text-xs font-mono uppercase"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>Glow Intensity</span>
                  <span className="font-mono">{state.glow.intensity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={state.glow.intensity}
                  onChange={(e) => updateGlow({ intensity: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>Glow Spread Size</span>
                  <span className="font-mono">{state.glow.size}px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={36}
                  value={state.glow.size}
                  onChange={(e) => updateGlow({ size: Number(e.target.value) })}
                  className="w-full accent-[var(--zapp-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold">Glow Animation Speed</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['slow', 'normal', 'fast'] as GlowSpeed[]).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => updateGlow({ speed: spd })}
                      className={`h-9 rounded-xl text-xs font-semibold capitalize ${
                        state.glow.speed === spd ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                      }`}
                    >
                      {spd}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  { key: 'neonButtons', label: 'Neon Glowing Buttons' },
                  { key: 'gradientButtons', label: 'Animated Gradient Buttons' },
                  { key: 'glowingBorders', label: 'Glowing Card Borders' },
                  { key: 'animatedOutlines', label: 'Animated Gradient Outlines' },
                  { key: 'ambientLighting', label: 'Ambient Background Lighting' },
                  { key: 'iconLighting', label: 'Colorful Icon Lighting' },
                  { key: 'illuminatedNav', label: 'Illuminated Navigation Bar' },
                ] as { key: keyof typeof state.glow; label: string }[]
              ).map((item) => {
                const enabled = Boolean(state.glow[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => updateGlow({ [item.key]: !enabled })}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-left"
                  >
                    <span className="text-xs font-semibold">{item.label}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                        enabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 6. ULTRA ANIMATION STUDIO */}
      {activePanel === 'animations' && (
        <div className="zapp-card rounded-3xl p-5 space-y-5 zapp-enter">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Ultra Animation Studio</h2>
            <p className="text-xs text-[var(--zapp-muted)]">
              Tune motion richness and battery smoothness for your device
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {(
              [
                { id: 'off', label: 'Off', desc: 'Zero motion · maximum battery saving' },
                { id: 'subtle', label: 'Subtle', desc: 'Gentle fades and minimal particle drift' },
                { id: 'normal', label: 'Normal', desc: 'Smooth transitions and floating glow' },
                { id: 'ultra', label: 'Ultra', desc: 'Rich spring cards & expressive motion' },
              ] as { id: AnimationIntensity; label: string; desc: string }[]
            ).map((lvl) => {
              const active = state.animationIntensity === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setAnimationIntensity(lvl.id)}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    active
                      ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-2 ring-[var(--zapp-primary)]/30'
                      : 'border-[var(--zapp-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-bold">{lvl.label}</span>
                    {active && <Check className="w-4 h-4 text-[var(--zapp-primary)]" />}
                  </div>
                  <p className="text-[11px] text-[var(--zapp-muted)]">{lvl.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 7. CHAT APPEARANCE */}
      {activePanel === 'chat' && (
        <div className="zapp-card rounded-3xl p-5 space-y-5 zapp-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Chat Appearance</h2>
              <p className="text-xs text-[var(--zapp-muted)]">
                Customize message bubbles, gradients, and background patterns across chats
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBgTarget('chat');
                setSection('backgrounds');
              }}
              className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Set Default Chat Wallpaper
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <button
                type="button"
                onClick={() =>
                  updateChatAppearance({
                    useCustomBubbleColors: !state.chatAppearance.useCustomBubbleColors,
                  })
                }
                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]"
              >
                <span className="text-xs font-semibold">Custom Bubble Colors</span>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                    state.chatAppearance.useCustomBubbleColors
                      ? 'zapp-btn-primary'
                      : 'zapp-btn-secondary'
                  }`}
                >
                  {state.chatAppearance.useCustomBubbleColors ? 'Custom' : 'Use Theme'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-3">
                <label className="p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between">
                  <span className="text-xs font-medium">Outgoing Start</span>
                  <input
                    type="color"
                    value={state.chatAppearance.outgoingColor}
                    onChange={(e) =>
                      updateChatAppearance({
                        useCustomBubbleColors: true,
                        outgoingColor: e.target.value,
                      })
                    }
                    className="w-8 h-8 rounded cursor-pointer bg-transparent"
                  />
                </label>

                <label className="p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between">
                  <span className="text-xs font-medium">Outgoing End</span>
                  <input
                    type="color"
                    value={state.chatAppearance.outgoingGradientEnd}
                    onChange={(e) =>
                      updateChatAppearance({
                        useCustomBubbleColors: true,
                        outgoingGradientEnd: e.target.value,
                      })
                    }
                    className="w-8 h-8 rounded cursor-pointer bg-transparent"
                  />
                </label>

                <label className="p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between">
                  <span className="text-xs font-medium">Incoming Bubble</span>
                  <input
                    type="color"
                    value={state.chatAppearance.incomingColor}
                    onChange={(e) =>
                      updateChatAppearance({
                        useCustomBubbleColors: true,
                        incomingColor: e.target.value,
                      })
                    }
                    className="w-8 h-8 rounded cursor-pointer bg-transparent"
                  />
                </label>

                <label className="p-3 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between">
                  <span className="text-xs font-medium">Incoming Text</span>
                  <input
                    type="color"
                    value={state.chatAppearance.incomingTextColor}
                    onChange={(e) =>
                      updateChatAppearance({
                        useCustomBubbleColors: true,
                        incomingTextColor: e.target.value,
                      })
                    }
                    className="w-8 h-8 rounded cursor-pointer bg-transparent"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateChatAppearance({
                    useBubbleGradient: !state.chatAppearance.useBubbleGradient,
                  })
                }
                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]"
              >
                <span className="text-xs font-semibold">Gradient Outgoing Bubbles</span>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                    state.chatAppearance.useBubbleGradient
                      ? 'zapp-btn-primary'
                      : 'zapp-btn-secondary'
                  }`}
                >
                  {state.chatAppearance.useBubbleGradient ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="space-y-2">
                <span className="text-xs font-semibold">Chat Background Pattern</span>
                <div className="grid grid-cols-3 gap-2">
                  {CHAT_PATTERNS.map((pat) => (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => updateChatAppearance({ pattern: pat.id })}
                      className={`h-9 rounded-xl text-xs font-semibold ${
                        state.chatAppearance.pattern === pat.id
                          ? 'zapp-btn-primary'
                          : 'zapp-btn-secondary'
                      }`}
                    >
                      {pat.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Chat Preview */}
            <div
              className="relative rounded-2xl border border-[var(--zapp-border)] p-4 overflow-hidden flex flex-col justify-between min-h-[260px]"
              style={{ backgroundColor: palette.background }}
            >
              <WallpaperCanvas
                config={state.chatAppearance.defaultWallpaper}
                pattern={state.chatAppearance.pattern}
                scope="absolute"
              />
              <div className="relative z-10 space-y-2.5">
                <div className="flex justify-start">
                  <div
                    className="px-3.5 py-2 rounded-2xl rounded-bl-sm text-xs shadow-sm max-w-[75%]"
                    style={{
                      backgroundColor: state.chatAppearance.useCustomBubbleColors
                        ? state.chatAppearance.incomingColor
                        : palette.receivedBubble,
                      color: state.chatAppearance.useCustomBubbleColors
                        ? state.chatAppearance.incomingTextColor
                        : palette.receivedText,
                    }}
                  >
                    You can set a custom wallpaper for every single chat too!
                  </div>
                </div>
                <div className="flex justify-end">
                  <div
                    className="px-3.5 py-2 rounded-2xl rounded-br-sm text-xs font-medium shadow-sm max-w-[75%]"
                    style={{
                      background: state.chatAppearance.useBubbleGradient
                        ? `linear-gradient(135deg, ${
                            state.chatAppearance.useCustomBubbleColors
                              ? state.chatAppearance.outgoingColor
                              : palette.chatBubble
                          }, ${
                            state.chatAppearance.useCustomBubbleColors
                              ? state.chatAppearance.outgoingGradientEnd
                              : palette.secondary
                          })`
                        : state.chatAppearance.useCustomBubbleColors
                          ? state.chatAppearance.outgoingColor
                          : palette.chatBubble,
                      color: palette.buttonText,
                    }}
                  >
                    Looks super clean and fast!
                  </div>
                </div>
              </div>
              <div
                className="relative z-10 mt-4 h-10 px-3.5 rounded-xl border flex items-center text-xs"
                style={{
                  backgroundColor: palette.input,
                  borderColor: palette.border,
                  color: palette.mutedText,
                }}
              >
                Type a message...
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. NOTIFICATIONS, APP & RESET */}
      {activePanel === 'display' && (
        <div className="space-y-4 zapp-enter">
          <div className="zapp-card rounded-3xl divide-y divide-[var(--zapp-border)]">
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5 zapp-icon-accent" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Call & Message Notifications</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Incoming voice/video call alerts, messages & friend requests
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={notifPermission === 'granted' || notifPermission === 'unsupported'}
                onClick={onRequestNotifications}
                className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold disabled:opacity-60 shrink-0"
              >
                {notifPermission === 'granted'
                  ? 'Enabled'
                  : notifPermission === 'denied'
                    ? 'Blocked in Browser'
                    : notifPermission === 'unsupported'
                      ? 'Not Supported'
                      : 'Enable Alerts'}
              </button>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 zapp-icon-accent" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Install Zapp App</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Add Zapp to your phone or desktop home screen
                  </p>
                </div>
              </div>
              <PWAInstallButton variant="full" />
            </div>

            <div className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                  <RotateCcw className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Reset All Personalization</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Restore Royal Purple theme, default glow, backgrounds & chat bubbles
                  </p>
                </div>
              </div>
              {confirmReset ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      resetAllPersonalization();
                      setConfirmReset(false);
                    }}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold bg-rose-500 text-white hover:bg-rose-600 transition-colors"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold text-rose-400 shrink-0"
                >
                  Reset All
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {activePanel === 'soft-studio' && <ZappVisualStudioPanel />}
      </div>
    </div>
  );
};
