import React, { useMemo, useState } from 'react';
import { Globe, Lock, Users, X } from 'lucide-react';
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
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-gaming-room-title"
    >
      <div className="zapp-card w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden zapp-enter">
        <div className="px-6 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div>
            <h2 id="create-gaming-room-title" className="text-base font-bold">
              Create Multiplayer Room
            </h2>
            <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
              Set up a room to invite Zapp friends and test live voice chat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Room Access Mode */}
          <div>
            <label className="block text-xs font-semibold text-[var(--zapp-muted)] mb-2">
              Room Access
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('private')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  mode === 'private'
                    ? 'zapp-btn-primary border-transparent'
                    : 'zapp-btn-secondary'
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
                className={`p-3 rounded-xl border text-left transition-all ${
                  mode === 'quick_match'
                    ? 'zapp-btn-primary border-transparent'
                    : 'zapp-btn-secondary'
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
              className="zapp-input w-full h-11 px-4 rounded-xl text-sm"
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
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryChange(cat.id)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all text-left truncate ${
                      selected
                        ? 'zapp-btn-primary border-transparent'
                        : 'zapp-btn-secondary'
                    }`}
                  >
                    {cat.shortTitle}
                  </button>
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
                className="zapp-input w-full h-11 px-3 rounded-xl text-sm"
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
                <Users className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3 pointer-events-none" />
                <select
                  id="gaming-max-players"
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="zapp-input w-full h-11 pl-9 pr-3 rounded-xl text-sm"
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
            <button
              type="button"
              onClick={onClose}
              className="zapp-btn-secondary h-11 px-4 rounded-xl text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="zapp-btn-primary h-11 px-5 rounded-xl text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
