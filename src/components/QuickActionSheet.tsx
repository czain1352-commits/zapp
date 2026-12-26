import React from 'react';
import { MessageSquarePlus, Sparkles, UsersRound } from 'lucide-react';
import { CircularIconRow, GlassSurface, SheetModalFrame } from './ui';

export interface QuickActionSheetProps {
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onCreateRoom: () => void;
  onPostStatus: () => void;
}

/**
 * Compact quick-action sheet opened by the center glowing cyan + FAB.
 * Dispatches directly to existing working flows without duplicating logic.
 */
export const QuickActionSheet: React.FC<QuickActionSheetProps> = ({
  open,
  onClose,
  onNewChat,
  onCreateRoom,
  onPostStatus,
}) => {
  return (
    <SheetModalFrame
      open={open}
      onClose={onClose}
      title="Quick Actions"
      subtitle="Start a conversation, room, or story"
      ariaLabel="Quick actions"
      maxWidthClass="sm:max-w-sm"
      bodyClassName="p-4 space-y-2"
    >
      <GlassSurface variant="subtle" radius="2xl" className="divide-y divide-[var(--zapp-border)]/70 overflow-hidden">
        <CircularIconRow
          icon={<MessageSquarePlus className="w-5 h-5" />}
          iconBg="bg-gradient-to-br from-cyan-400 to-sky-500 text-[#031521]"
          label="New Chat"
          subtitle="Search friends or start a direct message"
          onClick={() => {
            onClose();
            onNewChat();
          }}
        />
        <CircularIconRow
          icon={<UsersRound className="w-5 h-5" />}
          iconBg="bg-gradient-to-br from-teal-400 to-emerald-500 text-[#031521]"
          label="Create Room"
          subtitle="Launch a group hangout with chat & calls"
          onClick={() => {
            onClose();
            onCreateRoom();
          }}
        />
        <CircularIconRow
          icon={<Sparkles className="w-5 h-5" />}
          iconBg="bg-gradient-to-br from-sky-400 to-indigo-500 text-white"
          label="Post Status"
          subtitle="Share a photo, video, text, or sticker story"
          onClick={() => {
            onClose();
            onPostStatus();
          }}
        />
      </GlassSurface>
    </SheetModalFrame>
  );
};
