import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Gamepad2,
  MessageSquare,
  PhoneCall,
  PhoneMissed,
  Sparkles,
  Trash2,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { formatRelativeTime } from '../core/utils';
import { AppUser, UserNotification, UserNotificationKind } from '../models/types';
import { AvatarHalo, GlassSurface, NeonPillButton } from './ui';

function getKindVisual(kind: UserNotificationKind | string) {
  switch (kind) {
    case 'call':
    case 'group_call':
      return { icon: PhoneCall, tint: 'from-emerald-500 to-teal-600' };
    case 'missed_call':
      return { icon: PhoneMissed, tint: 'from-rose-500 to-red-600' };
    case 'room_message':
      return { icon: UsersRound, tint: 'from-cyan-500 to-sky-600' };
    case 'friend_request':
    case 'friend_accepted':
      return { icon: UserPlus, tint: 'from-sky-400 to-cyan-600' };
    case 'game_invite':
      return { icon: Gamepad2, tint: 'from-amber-400 to-orange-500' };
    case 'shared_world':
      return { icon: Sparkles, tint: 'from-teal-400 to-cyan-600' };
    case 'message':
    default:
      return { icon: MessageSquare, tint: 'from-cyan-400 to-teal-600' };
  }
}

export const NotificationBanner: React.FC<{
  notification: UserNotification | null;
  sender?: AppUser;
  onOpen: (item: UserNotification) => void;
  onDismiss: () => void;
}> = ({ notification, sender, onOpen, onDismiss }) => {
  if (!notification) return null;
  const { icon: Icon, tint } = getKindVisual(notification.kind);

  return (
    <div className="fixed top-[4.5rem] left-1/2 -translate-x-1/2 z-[98] w-[calc(100%-1.5rem)] max-w-md zapp-enter">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(notification)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(notification);
          }
        }}
        className="zapp-glass-elevated rounded-2xl p-3 shadow-2xl border border-[var(--zapp-primary)]/40 flex items-center gap-3 cursor-pointer hover:border-[var(--zapp-primary)] transition-colors"
      >
        <div className="relative shrink-0">
          {sender ? (
            <AvatarHalo photoUrl={sender.photoUrl} name={sender.displayName} size="sm" ring="cyan" />
          ) : (
            <div
              className={`w-10 h-10 rounded-full bg-gradient-to-br ${tint} text-white flex items-center justify-center shadow-sm`}
            >
              <Icon className="w-4 h-4" />
            </div>
          )}
          <span
            className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-gradient-to-br ${tint} text-white flex items-center justify-center ring-2 ring-[var(--zapp-card)]`}
          >
            <Icon className="w-2.5 h-2.5" />
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold truncate">{notification.title}</p>
          <p className="text-xs text-[var(--zapp-muted)] line-clamp-2 leading-snug">
            {notification.body}
          </p>
        </div>

        <NeonPillButton
          variant="icon"
          size="sm"
          aria-label="Dismiss notification"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
        >
          <X className="w-4 h-4" />
        </NeonPillButton>
      </div>
    </div>
  );
};

export const NotificationBellButton: React.FC<{
  notifications: UserNotification[];
  usersMap: Record<string, AppUser>;
  onSelectNotification: (item: UserNotification) => void;
  onMarkAllRead: () => void;
  onDeleteNotification: (id: string) => void;
  onOpenSettings: () => void;
}> = ({
  notifications,
  usersMap,
  onSelectNotification,
  onMarkAllRead,
  onDeleteNotification,
  onOpenSettings,
}) => {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div className="relative" ref={panelRef}>
      <NeonPillButton
        variant="icon"
        size="md"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="relative"
      >
        {unreadCount > 0 ? (
          <BellRing className="w-4 h-4 zapp-icon-accent" />
        ) : (
          <Bell className="w-4 h-4 zapp-icon-accent" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </NeonPillButton>

      {open && (
        <GlassSurface
          variant="elevated"
          radius="3xl"
          padding="none"
          className="absolute right-0 mt-2 w-[min(92vw,360px)] shadow-2xl overflow-hidden z-50 zapp-enter"
        >
          <div className="px-4 py-3 border-b border-[var(--zapp-border)] flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold">Notifications</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                {unreadCount > 0 ? `${unreadCount} unread alerts` : 'All caught up'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <NeonPillButton
                  size="sm"
                  variant="secondary"
                  leadingIcon={<CheckCheck className="w-3.5 h-3.5" />}
                  onClick={onMarkAllRead}
                >
                  Read all
                </NeonPillButton>
              )}
              <NeonPillButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
              >
                Settings
              </NeonPillButton>
            </div>
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--zapp-border)]">
            {notifications.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <Bell className="w-6 h-6 mx-auto text-[var(--zapp-muted)] opacity-60" />
                <p className="text-xs font-semibold">No notifications yet</p>
                <p className="text-[11px] text-[var(--zapp-muted)]">
                  Messages, calls, friend requests & game invites will appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const sender = usersMap[item.senderUid];
                const { icon: Icon, tint } = getKindVisual(item.kind);
                return (
                  <div
                    key={item.id}
                    className={`px-3.5 py-3 flex items-start gap-3 transition-colors ${
                      item.read ? 'opacity-80' : 'bg-[var(--zapp-primary)]/5'
                    } hover:bg-[var(--zapp-surface)]`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onSelectNotification(item);
                      }}
                      className="flex-1 min-w-0 flex items-start gap-2.5 text-left"
                    >
                      <div className="relative shrink-0 mt-0.5">
                        {sender ? (
                          <AvatarHalo photoUrl={sender.photoUrl} name={sender.displayName} size="xs" ring="none" />
                        ) : (
                          <span
                            className={`w-8 h-8 rounded-full bg-gradient-to-br ${tint} text-white flex items-center justify-center`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                        )}
                        {!item.read && (
                          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--zapp-primary)] ring-2 ring-[var(--zapp-card)]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold truncate">{item.title}</p>
                          {item.createdAt && (
                            <span className="text-[10px] text-[var(--zapp-muted)] shrink-0">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--zapp-muted)] line-clamp-2 mt-0.5">
                          {item.body}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Remove notification"
                      onClick={() => onDeleteNotification(item.id)}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--zapp-muted)] hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </GlassSurface>
      )}
    </div>
  );
};

export const NotificationPermissionPrompt: React.FC<{
  onEnable: () => void;
  onDismiss: () => void;
}> = ({ onEnable, onDismiss }) => {
  return (
    <div className="px-4 sm:px-6 pt-3">
      <GlassSurface
        variant="elevated"
        featured
        radius="2xl"
        padding="sm"
        className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-400 to-teal-500 text-[#031521] flex items-center justify-center shrink-0 shadow-sm">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold">Turn on mobile notifications with sound</p>
            <p className="text-[11px] text-[var(--zapp-muted)]">
              Get calls, messages, friend requests &amp; game invites even outside Zapp.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <NeonPillButton size="sm" variant="primary" onClick={onEnable}>
            Enable Alerts
          </NeonPillButton>
          <NeonPillButton
            size="sm"
            variant="icon"
            aria-label="Later"
            onClick={onDismiss}
          >
            <X className="w-4 h-4" />
          </NeonPillButton>
        </div>
      </GlassSurface>
    </div>
  );
};
