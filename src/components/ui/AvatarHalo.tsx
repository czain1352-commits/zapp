import React from 'react';
import { UserAvatar } from '../UserAvatar';

export interface AvatarHaloProps {
  photoUrl?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: 'cyan' | 'muted' | 'none';
  glow?: boolean;
  online?: boolean;
  badge?: React.ReactNode;
  className?: string;
}

/**
 * Wraps UserAvatar with a clean theme-colored ring (no neon glow).
 */
export const AvatarHalo: React.FC<AvatarHaloProps> = ({
  photoUrl,
  name,
  size = 'md',
  ring = 'cyan',
  glow: _glow = false,
  online = false,
  badge,
  className = '',
}) => {
  const ringClass =
    ring === 'cyan'
      ? 'ring-2 ring-[var(--zapp-primary)]'
      : ring === 'muted'
        ? 'ring-1 ring-[var(--zapp-border)]'
        : '';

  return (
    <span className={`relative inline-flex shrink-0 ${className}`.trim()}>
      <span className={`rounded-full p-[1px] inline-flex ${ringClass}`}>
        <UserAvatar photoUrl={photoUrl || undefined} name={name} size={size} />
      </span>
      {online && !badge && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-[var(--zapp-bg)]"
        />
      )}
      {badge && <span className="absolute -bottom-0.5 -right-0.5">{badge}</span>}
    </span>
  );
};
