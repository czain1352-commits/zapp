import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Feather,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Layers,
  LogOut,
  MessageSquare,
  Music,
  Palette,
  PhoneCall,
  RotateCcw,
  Search,
  Sliders,
  Smartphone,
  Sparkles,
  Upload,
  User as UserIcon,
  Wand2,
  X,
} from 'lucide-react';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AbuseReport,
  AppUser,
  BlockedUserLink,
  CallPrivacySettings,
} from '../../models/types';
import {
  BACKGROUND_CATEGORIES,
  BACKGROUND_PRESETS,
  compressBackgroundImage,
} from '../../theme/backgroundPresets';
import {
  DEFAULT_BACKGROUND_CONFIG,
  useZappTheme,
} from '../../theme/ThemeProvider';
import {
  AnimationIntensity,
  BackgroundCategory,
  BackgroundConfig,
  GlowSpeed,
} from '../../theme/themeTypes';
import { BackupStorageContext, BackupStoragePanel } from './BackupStoragePanel';
import { CallSettingsPanel } from './CallSettingsPanel';
import { MessageSettingsPanel } from './MessageSettingsPanel';
import { NotificationsSettingsPanel } from './NotificationsSettingsPanel';
import { RingtoneStudioPanel } from './RingtoneStudioPanel';
import {
  AppInterfacePreview,
  AppThemeStudioPanel,
  ChatThemeStudioPanel,
} from './ThemeStudioPanels';
import { ZappVisualStudioPanel } from './ZappVisualStudioPanel';
import {
  CommSettings,
  getMessageToneDisplayName,
  getRingtoneDisplayName,
  loadCommSettings,
  subscribeCommSettings,
} from '../../services/commSettingsService';
import { getVisualStyleMeta } from '../../theme/visualStudioPresets';

export type StudioSection =
  | 'overview'
  | 'profile'
  | 'call-settings'
  | 'message-settings'
  | 'ringtones'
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

function isValidHex(val: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim());
}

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
  initialSection?: StudioSection;
}> = ({
  profileCard,
  renderProfileEditor,
  onSignOut,
  notifPermission,
  onRequestNotifications,
  callSecurity,
  backupContext,
  initialSection,
}) => {
  const {
    state,
    palette,
    chatTheme,
    activeThemeLabel,
    setAppBackground,
    toggleFavoriteBackground,
    resetAppBackground,
    updateGlow,
    setAnimationIntensity,
    updateChatAppearance,
    resetAllPersonalization,
    visualStudio,
  } = useZappTheme();

  const [section, setSection] = useState<StudioSection>(initialSection || 'overview');
  const [settingsQuery, setSettingsQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [commSettings, setCommSettings] = useState<CommSettings>(() => loadCommSettings());

  useEffect(() => subscribeCommSettings(setCommSettings), []);

  // Background Studio state
  const [bgTarget, setBgTarget] = useState<'app' | 'chat'>('app');
  const [bgCategory, setBgCategory] = useState<BackgroundCategory | 'All' | 'Favorites'>('All');
  const [bgDraft, setBgDraft] = useState<BackgroundConfig | null>(null);
  const [bgError, setBgError] = useState('');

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

  const activeRingtoneLabel = getRingtoneDisplayName(commSettings);
  const activeDirectToneLabel = getMessageToneDisplayName(commSettings.directMessageToneId);

  const settingsGroups: SettingsGroup[] = useMemo(
    () => [
      {
        title: 'Calls, Messages & Sounds',
        items: [
          {
            id: 'ringtones',
            label: 'System Ringtones & Sounds',
            subtitle: `${activeRingtoneLabel} · Vol ${commSettings.ringtoneVolume}%`,
            keywords:
              'ringtone sound music melody chime tone volume mixer quiet hours vibration custom audio',
            icon: Music,
            tint: 'from-indigo-500 via-violet-500 to-fuchsia-500',
          },
          {
            id: 'call-settings',
            label: 'Call Settings',
            subtitle: `${privacyModeLabel} · ${commSettings.ringTimeoutSec}s ring · HD Voice`,
            keywords:
              'call settings audio video camera muted hd voice low data privacy security friends only block report encryption turn ip unknown',
            icon: PhoneCall,
            tint: 'from-emerald-500 to-teal-600',
          },
          {
            id: 'message-settings',
            label: 'Message Settings',
            subtitle: `${activeDirectToneLabel} · Receipts ${commSettings.readReceiptsEnabled ? 'On' : 'Off'}`,
            keywords:
              'message settings chat read receipts typing indicator enter send preview photo compression font text size tone',
            icon: MessageSquare,
            tint: 'from-sky-500 to-blue-600',
          },
        ],
      },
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
            id: 'display',
            label: 'Notifications & App',
            subtitle: `Alerts: ${notifLabel} · Install & Reset`,
            keywords: 'notifications alerts push sound pwa install app reset restore',
            icon: Bell,
            tint: 'from-amber-500 to-orange-600',
          },
          {
            id: 'storage',
            label: 'Backup & Storage',
            subtitle: `${backupContext ? `${backupContext.chats.length} chats · ${backupContext.rooms.length} rooms` : 'Save, restore & free space'}`,
            keywords: 'backup restore export import json storage cache cleanup space snapshot',
            icon: HardDrive,
            tint: 'from-cyan-500 to-indigo-600',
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
        title: 'Theme Studios',
        items: [
          {
            id: 'themes',
            label: 'App Theme Studio',
            subtitle: `${activeThemeLabel} · 10 presets`,
            keywords: 'app theme studio dark light system mode presets colors palette gallery custom',
            icon: Palette,
            tint: 'from-blue-600 to-indigo-600',
          },
          {
            id: 'chat',
            label: 'Chat Theme Studio',
            subtitle: `${chatTheme.name} · 8 chat themes`,
            keywords: 'chat theme studio bubbles outgoing incoming pattern gradient messages',
            icon: Layers,
            tint: 'from-cyan-500 to-sky-600',
          },
          {
            id: 'backgrounds',
            label: 'Background Studio',
            subtitle: 'App & chat wallpapers',
            keywords: 'wallpaper background image upload blur brightness gradient',
            icon: ImageIcon,
            tint: 'from-emerald-500 to-teal-600',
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
      activeDirectToneLabel,
      activeRingtoneLabel,
      activeThemeLabel,
      animLabel,
      backupContext,
      chatTheme.name,
      commSettings.readReceiptsEnabled,
      commSettings.ringTimeoutSec,
      commSettings.ringtoneVolume,
      notifLabel,
      privacyModeLabel,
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
    section === 'overview'
      ? 'themes'
      : section === 'privacy'
        ? 'call-settings'
        : section === 'appearance' || section === 'colors'
          ? 'themes'
          : section;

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
          <div className="lg:hidden zapp-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 sticky top-[68px] z-20">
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

        {/* 0A. SYSTEM RINGTONES & SOUNDS STUDIO */}
        {activePanel === 'ringtones' && <RingtoneStudioPanel />}

        {/* 0B. CALL SETTINGS (Audio, Video, Ringtone & Privacy/Safety) */}
        {activePanel === 'call-settings' && (
          <CallSettingsPanel
            callSecurity={callSecurity}
            onOpenRingtones={() => setSection('ringtones')}
          />
        )}

        {/* 0C. MESSAGE SETTINGS */}
        {activePanel === 'message-settings' && (
          <MessageSettingsPanel
            onOpenRingtones={() => setSection('ringtones')}
            onOpenChatAppearance={() => setSection('chat')}
          />
        )}

        {/* 0C. BACKUP & STORAGE */}
        {activePanel === 'storage' && backupContext && (
          <BackupStoragePanel context={backupContext} />
        )}

        {/* 1. APP THEME STUDIO (Separated from Chat Theme Studio) */}
        {activePanel === 'themes' && (
          <AppThemeStudioPanel
            onOpenBackgrounds={() => {
              setBgTarget('app');
              setSection('backgrounds');
            }}
            onOpenChatStudio={() => setSection('chat')}
          />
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
                <AppInterfacePreview
                  palette={palette}
                  title={bgTarget === 'app' ? 'Main App Preview' : 'Chat Wallpaper Preview'}
                  subtitle={bgDraft ? 'Unsaved preview — click Apply' : 'Currently active'}
                  bgConfig={effectiveBgPreview}
                  compact
                />
                {bgDraft && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={commitBgDraft}
                      className="zapp-btn-primary flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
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
                    {active && (
                      <span className="text-[11px] font-semibold text-[var(--zapp-primary)]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--zapp-muted)]">{lvl.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 7. CHAT THEME STUDIO (Strictly Scoped to Chats) */}
      {activePanel === 'chat' && (
        <ChatThemeStudioPanel
          onOpenChatWallpapers={() => {
            setBgTarget('chat');
            setSection('backgrounds');
          }}
          onOpenAppStudio={() => setSection('themes')}
        />
      )}

      {/* 8. NOTIFICATIONS, APP & RESET */}
      {activePanel === 'display' && (
        <div className="space-y-4 zapp-enter">
          <NotificationsSettingsPanel
            notifPermission={notifPermission}
            onRequestNotifications={onRequestNotifications}
            onOpenRingtones={() => setSection('ringtones')}
          />

          <div className="zapp-card rounded-3xl divide-y divide-[var(--zapp-border)]">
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
                    Restore Midnight Sapphire theme, default glow, backgrounds & chat style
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
