import React, { useMemo, useState } from 'react';
import { Gamepad2, Globe, Lock, Users } from 'lucide-react';
import { NeonPillButton, SheetModalFrame } from '../../components/ui';
import { GamingCategoryId, GamingRoomMode } from '../../models/types';
import { GAMING_CATEGORIES, getGamesByCategory } from './gameRegistry';

export const GamingCreateRoomModal: React.FC<{
  defaultCategoryId?: GamingCategoryId;
  defaultMode?: GamingRoomMode;
  busy?: boolean;
  onClose: () => void;
  onCreate: (params: {
    name: string;
    categoryId: GamingCategoryId;
    gameId: string;
    mode: GamingRoomMode;
    maxPlayers: number;
  }) => void;
}> = ({
  defaultCategoryId = 'puzzle',
  defaultMode = 'private',
  busy = false,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<GamingCategoryId>(defaultCategoryId);
  const [mode, setMode] = useState<GamingRoomMode>(defaultMode);
  const [maxPlayers, setMaxPlayers] = useState<number>(4);

  const categoryGames = useMemo(() => getGamesByCategory(categoryId), [categoryId]);
  const [gameId, setGameId] = useState<string>('lobby');

  const handleCategoryChange = (nextCat: GamingCategoryId) => {
    setCategoryId(nextCat);
    setGameId('lobby');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cat = GAMING_CATEGORIES.find((c) => c.id === categoryId);
    const resolvedName = name.trim() || `${cat?.shortTitle || 'Gaming'} Squad Room`;
    onCreate({
      name: resolvedName.slice(0, 60),
      categoryId,
      gameId,
      mode,
      maxPlayers,
    });
  };

  return (
    <SheetModalFrame
      open
      onClose={onClose}
      maxWidthClass="sm:max-w-lg"
      ariaLabel="Create Multiplayer Room"
      title="Create Multiplayer Room"
      subtitle="Set up a room to invite Zapp friends and test live voice chat."
      leading={
        <div className="w-9 h-9 rounded-full bg-cyan-400/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
          <Gamepad2 className="w-4 h-4 text-cyan-300" />
        </div>
      }
      bodyClassName="p-5 sm:p-6"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Room Access Mode */}
        <div>
          <label className="block text-xs font-semibold text-[var(--zapp-muted)] mb-2">
            Room Access
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('private')}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                mode === 'private'
                  ? 'zapp-pill-primary border-transparent'
                  : 'zapp-pill-secondary'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Private Room</span>
              </div>
              <p className="text-[11px] opacity-80 mt-1">
                Invite-only for your Zapp friends
              </p>
            </button>
            <button
              type="button"
              onClick={() => setMode('quick_match')}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                mode === 'quick_match'
                  ? 'zapp-pill-primary border-transparent'
                  : 'zapp-pill-secondary'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Globe className="w-4 h-4 shrink-0" />
                <span>Quick Match</span>
              </div>
              <p className="text-[11px] opacity-80 mt-1">
                Open lobby for matched players
              </p>
            </button>
          </div>
        </div>

        {/* Room Name */}
        <div>
          <label htmlFor="gaming-room-name" className="block text-xs font-semibold text-[var(--zapp-muted)] mb-1.5">
            Room Name
          </label>
          <input
            id="gaming-room-name"
            type="text"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Friday Night Arena"
            className="zapp-input w-full h-11 px-4 rounded-full text-sm"
          />
        </div>

        {/* Category Selector */}
        <div>
          <label className="block text-xs font-semibold text-[var(--zapp-muted)] mb-2">
            Game Category
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {GAMING_CATEGORIES.map((cat) => {
              const selected = cat.id === categoryId;
              return (
                <NeonPillButton
                  key={cat.id}
                  variant={selected ? 'primary' : 'secondary'}
                  size="sm"
                  fullWidth
                  onClick={() => handleCategoryChange(cat.id)}
                >
                  <span className="truncate">{cat.shortTitle}</span>
                </NeonPillButton>
              );
            })}
          </div>
        </div>

        {/* Target Game Slot & Player Limit */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="gaming-room-slot" className="block text-xs font-semibold text-[var(--zapp-muted)] mb-1.5">
              Game Slot
            </label>
            <select
              id="gaming-room-slot"
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
              className="zapp-input w-full h-11 px-4 rounded-full text-sm"
            >
              <option value="lobby">General Multiplayer Lobby</option>
              {categoryGames.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.implemented && g.status === 'playable' ? 'Playable' : 'Coming Soon'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="gaming-max-players" className="block text-xs font-semibold text-[var(--zapp-muted)] mb-1.5">
              Max Players
            </label>
            <div className="relative flex items-center">
              <Users className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3.5 pointer-events-none" />
              <select
                id="gaming-max-players"
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="zapp-input w-full h-11 pl-10 pr-4 rounded-full text-sm"
              >
                {[2, 3, 4, 6, 8].map((count) => (
                  <option key={count} value={count}>
                    Up to {count} players
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <NeonPillButton variant="secondary" size="md" onClick={onClose}>
            Cancel
          </NeonPillButton>
          <NeonPillButton type="submit" variant="primary" size="md" disabled={busy} loading={busy}>
            {busy ? 'Creating...' : 'Create Room'}
          </NeonPillButton>
        </div>
      </form>
    </SheetModalFrame>
  );
};
