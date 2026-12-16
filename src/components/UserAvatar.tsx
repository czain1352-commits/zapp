import React from 'react';
import { Coffee, Flame, Gamepad2, Music, Sparkles, Trophy, Zap } from 'lucide-react';
import { getInitials } from '../core/utils';

const PRESET_STYLES: Record<string, { bg: string; accent: string }> = {
  'avatar:violet-bolt': { bg: 'bg-violet-600', accent: 'text-violet-100' },
  'avatar:indigo-wave': { bg: 'bg-indigo-600', accent: 'text-indigo-100' },
  'avatar:plum-star': { bg: 'bg-purple-700', accent: 'text-purple-100' },
  'avatar:orchid-moon': { bg: 'bg-fuchsia-700', accent: 'text-fuchsia-100' },
  'avatar:iris-orbit': { bg: 'bg-violet-800', accent: 'text-violet-100' },
  'avatar:amethyst-leaf': { bg: 'bg-purple-600', accent: 'text-purple-100' },
};

export const UserAvatar: React.FC<{
  photoUrl?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ photoUrl = '', name = 'Zapp', size = 'md', className = '' }) => {
  const sizeClass = {
    xs: 'w-7 h-7 text-[11px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-20 h-20 text-xl',
  }[size];

  if (photoUrl && (photoUrl.startsWith('data:image/') || photoUrl.startsWith('http'))) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700 ${className}`}
      />
    );
  }

  const preset = PRESET_STYLES[photoUrl] || PRESET_STYLES['avatar:violet-bolt'];
  return (
    <div
      aria-label={name}
      className={`${sizeClass} ${preset.bg} ${preset.accent} rounded-full flex items-center justify-center font-semibold shrink-0 select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
};

export const RoomIconBadge: React.FC<{
  icon?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ icon = 'sparkles', size = 'md' }) => {
  const box = {
    sm: 'w-9 h-9 rounded-xl',
    md: 'w-11 h-11 rounded-2xl',
    lg: 'w-14 h-14 rounded-2xl',
  }[size];

  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  const map: Record<string, { bg: string; el: React.ReactNode }> = {
    sparkles: { bg: 'bg-violet-600', el: <Sparkles className={iconSize} /> },
    gamepad: { bg: 'bg-purple-600', el: <Gamepad2 className={iconSize} /> },
    music: { bg: 'bg-fuchsia-600', el: <Music className={iconSize} /> },
    coffee: { bg: 'bg-indigo-600', el: <Coffee className={iconSize} /> },
    flame: { bg: 'bg-violet-700', el: <Flame className={iconSize} /> },
    trophy: { bg: 'bg-purple-700', el: <Trophy className={iconSize} /> },
  };

  const entry = map[icon] || { bg: 'bg-violet-600', el: <Zap className={iconSize} /> };
  return (
    <div className={`${box} ${entry.bg} text-white flex items-center justify-center shrink-0`}>
      {entry.el}
    </div>
  );
};
