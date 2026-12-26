import React from 'react';
import { Coffee, Flame, Gamepad2, Music, Sparkles, Trophy, Zap } from 'lucide-react';
import { getInitials } from '../core/utils';

const PRESET_STYLES: Record<string, { gradient: string; accent: string }> = {
  'avatar:violet-bolt': {
    gradient: 'bg-gradient-to-br from-[#0E7490] to-[#22D3EE]',
    accent: 'text-white',
  },
  'avatar:indigo-wave': {
    gradient: 'bg-gradient-to-br from-[#0369A1] to-[#14B8A6]',
    accent: 'text-white',
  },
  'avatar:plum-star': {
    gradient: 'bg-gradient-to-br from-[#0F766E] to-[#38BDF8]',
    accent: 'text-white',
  },
  'avatar:orchid-moon': {
    gradient: 'bg-gradient-to-br from-[#164E63] to-[#2DD4BF]',
    accent: 'text-white',
  },
  'avatar:iris-orbit': {
    gradient: 'bg-gradient-to-br from-[#0C4A6E] to-[#0891B2]',
    accent: 'text-[#CFFAFE]',
  },
  'avatar:amethyst-leaf': {
    gradient: 'bg-gradient-to-br from-[#115E59] to-[#06B6D4]',
    accent: 'text-white',
  },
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
        className={`${sizeClass} rounded-full object-cover shrink-0 ring-1 ring-[var(--zapp-border)] ${className}`}
      />
    );
  }

  const preset = PRESET_STYLES[photoUrl];
  if (preset) {
    return (
      <div
        aria-label={name}
        className={`${sizeClass} ${preset.gradient} ${preset.accent} rounded-full flex items-center justify-center font-display font-bold shrink-0 select-none shadow-sm ${className}`}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <div
      aria-label={name}
      style={{
        background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
        color: 'var(--zapp-button-text)',
      }}
      className={`${sizeClass} rounded-full flex items-center justify-center font-display font-bold shrink-0 select-none shadow-sm ${className}`}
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

  const iconMap: Record<string, React.ReactNode> = {
    sparkles: <Sparkles className={iconSize} />,
    gamepad: <Gamepad2 className={iconSize} />,
    music: <Music className={iconSize} />,
    coffee: <Coffee className={iconSize} />,
    flame: <Flame className={iconSize} />,
    trophy: <Trophy className={iconSize} />,
  };

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
        color: 'var(--zapp-button-text)',
        boxShadow: '0 6px 16px -4px rgba(var(--zapp-glow-rgb), 0.45)',
      }}
      className={`${box} flex items-center justify-center shrink-0`}
    >
      {iconMap[icon] || <Zap className={iconSize} />}
    </div>
  );
};
