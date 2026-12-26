import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  HardDrive,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  MessageSquare,
  Music,
  Palette,
  PhoneCall,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
} from 'lucide-react';
import {
  AvatarHalo,
  CircularIconRow,
  GlassSurface,
  NeonPillButton,
  SearchPillInput,
  SegmentedPillTabs,
} from '../../components/ui';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import {
  AbuseReport,
  AppUser,
  BlockedUserLink,
  CallPrivacySettings,
} from '../../models/types';
import { useZappTheme } from '../../theme/ThemeProvider';
import { BackupStorageContext, BackupStoragePanel } from './BackupStoragePanel';
import { CallSettingsPanel } from './CallSettingsPanel';
import { MessageSettingsPanel } from './MessageSettingsPanel';
import { NotificationsSettingsPanel } from './NotificationsSettingsPanel';
import { RingtoneStudioPanel } from './RingtoneStudioPanel';
import { SimpleThemesScreen } from './SimpleThemesScreen';
import {
  CommSettings,
  getMessageToneDisplayName,
  getRingtoneDisplayName,
  loadCommSettings,
  subscribeCommSettings,
} from '../../services/commSettingsService';

export type StudioSection =
  | 'overview'
  | 'profile'
  | 'call-settings'
  | 'message-settings'
  | 'ringtones'
  | 'privacy'
  | 'storage'
  | 'themes'
  | 'display'
  | 'help'
  | 'about'
  // Legacy deep-link IDs mapped directly to the simplified Themes screen
  | 'chat'
  | 'appearance'
  | 'world-themes'
  | 'custom-themes';

interface SettingsMenuItem {
  id: Exclude<StudioSection, 'overview'>;
  label: string;
  subtitle: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
}

interface SettingsGroup {
  title: string;
  items: SettingsMenuItem[];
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
  initialSectionKey?: number;
  hideProfileSummaryCard?: boolean;
}> = ({
  profileCard,
  renderProfileEditor,
  onSignOut,
  notifPermission,
  onRequestNotifications,
  callSecurity,
  backupContext,
  initialSection,
  initialSectionKey,
  hideProfileSummaryCard = false,
}) => {
  const { activeThemeLabel, resetAllPersonalization } = useZappTheme();

  const [section, setSection] = useState<StudioSection>(initialSection || 'overview');
  const [settingsQuery, setSettingsQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [commSettings, setCommSettings] = useState<CommSettings>(() => loadCommSettings());

  useEffect(() => {
    setSection(initialSection || 'overview');
  }, [initialSection, initialSectionKey]);

  useEffect(() => subscribeCommSettings(setCommSettings), []);

  const notifLabel =
    notifPermission === 'granted'
      ? 'Enabled'
      : notifPermission === 'denied'
        ? 'Blocked'
        : notifPermission === 'unsupported'
          ? 'Unsupported'
          : 'Off';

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
        title: 'Settings',
        items: [
          {
            id: 'profile',
            label: 'Account',
            subtitle: 'Profile photo, name, @username & bio',
            keywords: 'account profile avatar photo name username bio sign out',
            icon: UserIcon,
            iconBg: 'bg-sky-600 text-white',
          },
          {
            id: 'privacy',
            label: 'Privacy & Security',
            subtitle: `${privacyModeLabel} calls · Blocked users & safety`,
            keywords: 'privacy security friends only block report safety calls',
            icon: Lock,
            iconBg: 'bg-teal-600 text-white',
          },
          {
            id: 'display',
            label: 'Notifications',
            subtitle: `Alerts: ${notifLabel} · Sounds & reset`,
            keywords: 'notifications alerts push sound vibration pwa install reset',
            icon: Bell,
            iconBg: 'bg-blue-600 text-white',
          },
          {
            id: 'themes',
            label: 'Themes',
            subtitle: activeThemeLabel,
            keywords: 'themes colors light dark system appearance blue green teal purple pink mint',
            icon: Palette,
            iconBg: 'bg-[var(--zapp-primary)] text-[var(--zapp-button-text)]',
          },
          {
            id: 'message-settings',
            label: 'Chats',
            subtitle: `${activeDirectToneLabel} · Receipts ${commSettings.readReceiptsEnabled ? 'On' : 'Off'}`,
            keywords: 'chats message settings read receipts typing indicator enter send text size tone',
            icon: MessageSquare,
            iconBg: 'bg-emerald-600 text-white',
          },
          {
            id: 'call-settings',
            label: 'Calls',
            subtitle: `${activeRingtoneLabel} · ${commSettings.ringTimeoutSec}s ring · HD Voice`,
            keywords: 'calls call settings audio video camera muted hd voice ringtone sound',
            icon: PhoneCall,
            iconBg: 'bg-indigo-600 text-white',
          },
          {
            id: 'storage',
            label: 'Data & Storage',
            subtitle: `${backupContext ? `${backupContext.chats.length} chats · ${backupContext.rooms.length} rooms` : 'Backup, restore & free space'}`,
            keywords: 'data storage backup restore export import json cache cleanup',
            icon: HardDrive,
            iconBg: 'bg-slate-600 text-white',
          },
          {
            id: 'help',
            label: 'Help & Support',
            subtitle: 'Guides for Stories, Groups, Calls & Stickers',
            keywords: 'help support guide faq stories groups calls emojis stickers safety',
            icon: HelpCircle,
            iconBg: 'bg-cyan-700 text-white',
          },
          {
            id: 'about',
            label: 'About Zapp',
            subtitle: 'App info, install & privacy notice',
            keywords: 'about zapp version logo install pwa privacy terms',
            icon: Info,
            iconBg: 'bg-violet-600 text-white',
          },
        ],
      },
    ],
    [
      activeDirectToneLabel,
      activeRingtoneLabel,
      activeThemeLabel,
      backupContext,
      commSettings.readReceiptsEnabled,
      commSettings.ringTimeoutSec,
      notifLabel,
      privacyModeLabel,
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
      ? 'profile'
      : section === 'appearance' ||
          section === 'world-themes' ||
          section === 'custom-themes' ||
          section === 'chat'
        ? 'themes'
        : section;

  const isCallsSubPanel = activePanel === 'call-settings' || activePanel === 'ringtones';

  const activeSidebarId: Exclude<StudioSection, 'overview'> = isCallsSubPanel
    ? 'call-settings'
    : activePanel;

  const activeMeta = useMemo(
    () =>
      settingsGroups.flatMap((g) => g.items).find((i) => i.id === activeSidebarId) ?? null,
    [settingsGroups, activeSidebarId],
  );

  return (
    <div className="lg:grid lg:grid-cols-[310px_1fr] lg:items-start lg:gap-6">
      {/* LEFT SIDEBAR */}
      <aside
        className={`${
          section === 'overview' ? 'block' : 'hidden lg:block'
        } lg:sticky lg:top-20 space-y-4`}
      >
        <div className="flex items-center justify-between px-1">
          <div>
            <h1 className="text-2xl font-bold tracking-tight font-display text-[var(--zapp-text)]">
              Settings
            </h1>
            <p className="text-xs text-[var(--zapp-muted)]">
              Account, themes &amp; app preferences
            </p>
          </div>
        </div>

        {/* Profile Summary Card */}
        {!hideProfileSummaryCard && (
          <button
            type="button"
            onClick={() => setSection('profile')}
            className={`w-full text-left bg-[var(--zapp-card)] rounded-2xl p-4 flex items-center gap-3.5 transition-colors border ${
              activePanel === 'profile' && section !== 'overview'
                ? 'border-[var(--zapp-primary)]'
                : 'border-[var(--zapp-border)] hover:bg-[var(--zapp-card-hover)]'
            }`}
          >
            <AvatarHalo
              photoUrl={profileCard.photoUrl}
              name={profileCard.displayName}
              size="lg"
              ring="muted"
            />
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold truncate">{profileCard.displayName}</p>
              <p className="text-xs text-[var(--zapp-muted)] truncate">
                @{profileCard.username}
                {profileCard.email ? ` · ${profileCard.email}` : ''}
              </p>
              {profileCard.bio ? (
                <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                  {profileCard.bio}
                </p>
              ) : (
                <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--zapp-accent)' }}>
                  Tap to edit profile &amp; photo
                </p>
              )}
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--zapp-muted)] shrink-0" />
          </button>
        )}

        {/* Search Settings */}
        <SearchPillInput
          value={settingsQuery}
          onChange={(e) => setSettingsQuery(e.target.value)}
          onClear={() => setSettingsQuery('')}
          aria-label="Search settings"
          placeholder="Search settings..."
        />

        {/* Categorized Settings Groups */}
        {filteredGroups.length === 0 ? (
          <GlassSurface variant="base" radius="2xl" padding="lg" className="text-center space-y-1">
            <p className="text-sm font-semibold">No matching settings</p>
            <p className="text-xs text-[var(--zapp-muted)]">
              Try searching for themes, privacy, chats, calls, or notifications.
            </p>
          </GlassSurface>
        ) : (
          filteredGroups.map((group) => (
            <GlassSurface
              key={group.title}
              variant="base"
              radius="2xl"
              padding="none"
              className="divide-y divide-[var(--zapp-border)] overflow-hidden"
            >
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSidebarId === item.id;
                return (
                  <CircularIconRow
                    key={item.id}
                    icon={<Icon className="w-4 h-4" />}
                    iconBg={item.iconBg}
                    label={item.label}
                    subtitle={item.subtitle}
                    active={isActive}
                    onClick={() => setSection(item.id)}
                  />
                );
              })}
            </GlassSurface>
          ))
        )}

        {/* Sign Out Card */}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full bg-[var(--zapp-card)] border border-[var(--zapp-border)] rounded-2xl px-4 py-3 flex items-center justify-between text-rose-600 dark:text-rose-400 hover:bg-[var(--zapp-card-hover)] transition-colors"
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
          <GlassSurface
            variant="base"
            radius="2xl"
            padding="sm"
            className="lg:hidden flex items-center justify-between gap-3 sticky top-[68px] z-20"
          >
            <NeonPillButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSection('overview')}
              leadingIcon={<ChevronLeft className="w-4 h-4" />}
              className="shrink-0"
            >
              Settings
            </NeonPillButton>
            <div className="text-right min-w-0">
              <p className="text-sm font-semibold truncate">
                {activeMeta?.label ?? 'Settings'}
              </p>
              <p className="text-xs text-[var(--zapp-muted)] truncate">
                {activeMeta?.subtitle}
              </p>
            </div>
          </GlassSurface>
        )}

        {/* Unified Calls Sub-Tabs */}
        {isCallsSubPanel && (
          <SegmentedPillTabs
            ariaLabel="Calls sections"
            value={activePanel}
            onChange={setSection}
            size="sm"
            items={[
              { id: 'call-settings', label: 'Call Settings', icon: <PhoneCall className="w-3.5 h-3.5" /> },
              { id: 'ringtones', label: 'Ringtones & Sounds', icon: <Music className="w-3.5 h-3.5" /> },
            ]}
          />
        )}

        {/* 1. ACCOUNT EDITOR */}
        {activePanel === 'profile' && <div className="zapp-enter">{renderProfileEditor()}</div>}

        {/* 2. PRIVACY & SECURITY */}
        {activePanel === 'privacy' && (
          <div className="space-y-4 zapp-enter">
            <GlassSurface variant="base" radius="2xl" padding="md" className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h2 className="text-base font-bold tracking-tight">Privacy &amp; Security</h2>
                <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                  Manage who can call you, review blocked users and safety reports, and control relay privacy. Status &amp; Stories audience privacy can also be adjusted inside the Stories strip in Chats and Friends.
                </p>
              </div>
            </GlassSurface>
            <CallSettingsPanel
              callSecurity={callSecurity}
              onOpenRingtones={() => setSection('ringtones')}
            />
          </div>
        )}

        {/* 3. RINGTONES & SOUNDS */}
        {activePanel === 'ringtones' && <RingtoneStudioPanel />}

        {/* 4. CALL SETTINGS */}
        {activePanel === 'call-settings' && (
          <CallSettingsPanel
            callSecurity={callSecurity}
            onOpenRingtones={() => setSection('ringtones')}
          />
        )}

        {/* 5. MESSAGE SETTINGS */}
        {activePanel === 'message-settings' && (
          <MessageSettingsPanel
            onOpenRingtones={() => setSection('ringtones')}
            onOpenChatAppearance={() => setSection('themes')}
          />
        )}

        {/* 6. BACKUP & STORAGE */}
        {activePanel === 'storage' && backupContext && (
          <BackupStoragePanel context={backupContext} />
        )}

        {/* 7. SIMPLE THEMES SCREEN */}
        {activePanel === 'themes' && <SimpleThemesScreen />}

        {/* 8. NOTIFICATIONS, APP & RESET */}
        {activePanel === 'display' && (
          <div className="space-y-4 zapp-enter">
            <NotificationsSettingsPanel
              notifPermission={notifPermission}
              onRequestNotifications={onRequestNotifications}
              onOpenRingtones={() => setSection('ringtones')}
            />

            <GlassSurface variant="base" radius="2xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
              <div className="p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-full bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" style={{ color: 'var(--zapp-accent)' }} />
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
                  <div className="w-10 h-10 rounded-full bg-rose-500/12 border border-rose-500/25 flex items-center justify-center shrink-0">
                    <RotateCcw className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Reset Theme to Default</p>
                    <p className="text-xs text-[var(--zapp-muted)]">
                      Restore Classic Blue with System Theme
                    </p>
                  </div>
                </div>
                {confirmReset ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <NeonPillButton
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        resetAllPersonalization();
                        setConfirmReset(false);
                      }}
                    >
                      Confirm Reset
                    </NeonPillButton>
                    <NeonPillButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </NeonPillButton>
                  </div>
                ) : (
                  <NeonPillButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmReset(true)}
                    className="text-rose-600 dark:text-rose-400 shrink-0"
                  >
                    Reset
                  </NeonPillButton>
                )}
              </div>
            </GlassSurface>
          </div>
        )}

        {/* 9. HELP & SUPPORT */}
        {activePanel === 'help' && (
          <div className="space-y-4 zapp-enter">
            <div
              className="rounded-2xl p-6 text-white space-y-1.5"
              style={{ backgroundColor: 'var(--zapp-banner)' }}
            >
              <h2 className="text-xl font-bold tracking-tight font-display">
                Help &amp; Support
              </h2>
              <p className="text-xs text-white/85">
                Quick guide to getting the most out of Zapp
              </p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {[
                {
                  title: 'Chats & Media',
                  body: 'Start private conversations or groups from Chats. Tap the emoji button beside the message input to browse Zapp 3D Emojis, Stickers, and Sticker Packs.',
                },
                {
                  title: 'Status & Stories',
                  body: 'Share photo, video, text, gradient, emoji, or sticker updates from the Stories strip at the top of Chats or Friends. Choose who can see each story anytime.',
                },
                {
                  title: 'Voice & Video Calls',
                  body: 'Launch HD voice or video calls from any direct chat or hangout room. Adjust microphone, speaker, and call privacy inside Calls or Privacy & Security.',
                },
                {
                  title: 'Rooms & Gaming World',
                  body: 'Join live Rooms for hangouts and brain games, or open More to explore Gaming World, leaderboards, and Store & Rewards.',
                },
              ].map((tip) => (
                <GlassSurface
                  key={tip.title}
                  variant="base"
                  radius="2xl"
                  padding="md"
                  className="space-y-1.5"
                >
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--zapp-accent)' }}>
                    {tip.title}
                  </h3>
                  <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">{tip.body}</p>
                </GlassSurface>
              ))}
            </div>
          </div>
        )}

        {/* 10. ABOUT ZAPP */}
        {activePanel === 'about' && (
          <div className="space-y-4 zapp-enter">
            <div
              className="rounded-2xl p-6 sm:p-8 text-center space-y-4 text-white"
              style={{ backgroundColor: 'var(--zapp-banner)' }}
            >
              <img
                src="./icons/zapp-logo.png"
                alt="Zapp"
                className="w-20 h-20 rounded-2xl mx-auto object-cover border border-white/25"
              />
              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight font-display">Zapp</h2>
                <p className="text-sm text-white/85">Chat · Share · Connect</p>
              </div>
              <p className="text-xs text-white/80 max-w-md mx-auto leading-relaxed">
                A fast, private communication platform combining direct chats, groups, stories, HD voice and video calls, hangout rooms, and multiplayer games in one cohesive experience.
              </p>
              <div className="pt-1 flex justify-center">
                <PWAInstallButton variant="full" />
              </div>
            </div>

            <GlassSurface variant="base" radius="2xl" padding="md" className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">Theme &amp; Data</p>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Your chats, friends, groups, and settings stay securely synced to your account.
                </p>
              </div>
              <NeonPillButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSection('storage')}
                className="shrink-0"
              >
                Data &amp; Storage
              </NeonPillButton>
            </GlassSurface>
          </div>
        )}
      </div>
    </div>
  );
};
