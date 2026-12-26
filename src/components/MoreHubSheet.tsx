import React from 'react';
import {
  ChevronRight,
  Gamepad2,
  Moon,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { AppUser } from '../models/types';
import { PWAInstallButton } from './PWAInstallButton';
import {
  AuroraHeroBanner,
  AvatarHalo,
  CircularIconRow,
  GlassSurface,
  NeonPillButton,
  SheetModalFrame,
} from './ui';

export interface MoreHubSheetProps {
  open: boolean;
  onClose: () => void;
  currentUser: AppUser;
  isDark: boolean;
  isAdmin: boolean;
  activeNav: string;
  gamingInviteCount: number;
  onNavigate: (target: 'gaming' | 'store' | 'admin' | 'profile', section?: 'profile') => void;
  onPrefetch?: (target: 'gaming' | 'store' | 'admin' | 'profile') => void;
  onToggleTheme: () => void;
}

/**
 * Redesigned translucent neon-glass More Hub sheet.
 * Preserves all existing destinations, theme toggle, PWA install, and admin-only visibility.
 */
export const MoreHubSheet: React.FC<MoreHubSheetProps> = ({
  open,
  onClose,
  currentUser,
  isDark,
  isAdmin,
  activeNav,
  gamingInviteCount,
  onNavigate,
  onPrefetch,
  onToggleTheme,
}) => {
  const destinations: Array<{
    id: 'gaming' | 'store' | 'admin' | 'profile';
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    iconBg: string;
    badge?: number;
  }> = [
    {
      id: 'gaming',
      label: 'Gaming World',
      subtitle: 'Multiplayer rooms, leaderboards & brain games',
      icon: <Gamepad2 className="w-5 h-5" />,
      iconBg: 'bg-[var(--zapp-primary)] text-[var(--zapp-button-text)]',
      badge: gamingInviteCount,
    },
    {
      id: 'store',
      label: 'Store & Rewards',
      subtitle: 'Wallet, points, perks & collections',
      icon: <ShoppingBag className="w-5 h-5" />,
      iconBg: 'bg-teal-600 text-white',
    },
    ...(isAdmin
      ? [
          {
            id: 'admin' as const,
            label: 'Admin Studio',
            subtitle: 'Platform controls & moderation tools',
            icon: <ShieldCheck className="w-5 h-5" />,
            iconBg: 'bg-emerald-600 text-white',
          },
        ]
      : []),
    {
      id: 'profile',
      label: 'Settings',
      subtitle: 'Account, privacy, themes, chats & calls',
      icon: <Settings className="w-5 h-5" />,
      iconBg: 'bg-slate-600 text-white',
    },
  ];

  return (
    <SheetModalFrame
      open={open}
      onClose={onClose}
      ariaLabel="More destinations"
      title="More"
      subtitle="Explore Zapp features & preferences"
      leading={
        <img
          src="./icons/zapp-logo.png"
          alt="Zapp"
          className="w-8 h-8 rounded-xl object-cover shrink-0 border border-[var(--zapp-border)]"
        />
      }
      maxWidthClass="sm:max-w-md"
      bodyClassName="p-4 space-y-3.5"
    >
      {/* Account Summary Card */}
      <button
        type="button"
        onClick={() => {
          onNavigate('profile', 'profile');
          onClose();
        }}
        className="w-full text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)] rounded-2xl"
      >
        <AuroraHeroBanner radius="2xl" padding="sm">
          <div className="flex items-center gap-3.5">
            <AvatarHalo
              photoUrl={currentUser.photoUrl}
              name={currentUser.displayName}
              size="md"
              ring="muted"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white truncate font-display">
                {currentUser.displayName}
              </p>
              <p className="text-xs text-white/80 truncate">
                @{currentUser.username} · View profile
              </p>
            </div>
            <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <ChevronRight className="w-4 h-4 text-white" />
            </span>
          </div>
        </AuroraHeroBanner>
      </button>

      {/* Destinations List */}
      <GlassSurface
        variant="subtle"
        radius="2xl"
        className="divide-y divide-[var(--zapp-border)]/70 overflow-hidden"
      >
        {destinations.map((item) => (
          <div
            key={item.id}
            onPointerEnter={() => onPrefetch?.(item.id)}
            onTouchStart={() => onPrefetch?.(item.id)}
            onFocus={() => onPrefetch?.(item.id)}
          >
            <CircularIconRow
              icon={item.icon}
              iconBg={item.iconBg}
              label={item.label}
              subtitle={item.subtitle}
              badgeCount={item.badge}
              active={activeNav === item.id}
              onClick={() => {
                onNavigate(item.id);
                onClose();
              }}
            />
          </div>
        ))}
      </GlassSurface>

      {/* Quick Utility Controls */}
      <div className="grid grid-cols-2 gap-2.5 pt-0.5">
        <NeonPillButton
          variant="secondary"
          size="md"
          fullWidth
          leadingIcon={
            isDark ? (
              <Sun className="w-4 h-4" style={{ color: 'var(--zapp-accent)' }} />
            ) : (
              <Moon className="w-4 h-4" style={{ color: 'var(--zapp-accent)' }} />
            )
          }
          onClick={onToggleTheme}
        >
          {isDark ? 'Light Theme' : 'Dark Theme'}
        </NeonPillButton>
        <div className="flex items-center justify-stretch [&>*]:w-full [&>button]:min-h-[44px] [&>button]:rounded-full [&>button]:justify-center">
          <PWAInstallButton variant="full" />
        </div>
      </div>
    </SheetModalFrame>
  );
};
