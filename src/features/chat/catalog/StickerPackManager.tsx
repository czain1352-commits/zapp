import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Clock,
  Download,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { StickerMessageMeta } from '../../../models/types';
import { ZappStickerArt } from '../zappStickers';
import { resolveZappAssetUrl } from './assetUrl';
import { CHARACTER_FAMILY_BY_ID } from './emojiCatalog';
import {
  removeSavedStickerPack,
  saveAndCacheStickerPack,
  toggleFavoritePackId,
} from './packManagerStore';
import {
  STICKER_PACK_MANIFESTS,
  STUDIO_STICKER_BY_ID,
} from './stickerCatalog';
import { StickerPackManifest } from './studioTypes';

interface StickerPackManagerProps {
  savedPackIds: string[];
  favPackIds: string[];
  onSavedPacksChange: (ids: string[]) => void;
  onFavPacksChange: (ids: string[]) => void;
  onOpenPackStickers: (packId: string) => void;
  onSelectSticker: (meta: StickerMessageMeta) => void;
}

export const StickerPackManager: React.FC<StickerPackManagerProps> = ({
  savedPackIds,
  favPackIds,
  onSavedPacksChange,
  onFavPacksChange,
  onOpenPackStickers,
  onSelectSticker,
}) => {
  const [filter, setFilter] = useState<'all' | 'saved' | 'favorites' | 'planned'>('all');
  const [inspectedPack, setInspectedPack] = useState<StickerPackManifest | null>(null);
  const [busyPackId, setBusyPackId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const visiblePacks = useMemo(() => {
    return STICKER_PACK_MANIFESTS.filter((p) => {
      if (filter === 'saved') return savedPackIds.includes(p.id);
      if (filter === 'favorites') return favPackIds.includes(p.id);
      if (filter === 'planned') return p.status === 'planned';
      return true;
    });
  }, [filter, savedPackIds, favPackIds]);

  const handleSavePack = async (pack: StickerPackManifest) => {
    if (pack.status !== 'generated' || busyPackId) return;
    setBusyPackId(pack.id);
    setStatusMsg('');
    try {
      const result = await saveAndCacheStickerPack(pack.id);
      onSavedPacksChange(result.savedIds);
      setStatusMsg(
        result.cachedAssets > 0
          ? `Saved "${pack.name}" (${result.cachedAssets} assets cached for fast reuse).`
          : `Saved "${pack.name}" to your library.`,
      );
    } finally {
      setBusyPackId(null);
    }
  };

  const handleRemovePack = async (pack: StickerPackManifest) => {
    if (busyPackId) return;
    setBusyPackId(pack.id);
    setStatusMsg('');
    try {
      const next = await removeSavedStickerPack(pack.id);
      onSavedPacksChange(next);
      setStatusMsg(`Removed "${pack.name}" from saved packs.`);
    } finally {
      setBusyPackId(null);
    }
  };

  const handleToggleFav = (packId: string) => {
    onFavPacksChange(toggleFavoritePackId(packId));
  };

  if (inspectedPack) {
    const isSaved = savedPackIds.includes(inspectedPack.id);
    const isFav = favPackIds.includes(inspectedPack.id);
    const family = CHARACTER_FAMILY_BY_ID[inspectedPack.family];
    const items = inspectedPack.stickerIds
      .map((id) => STUDIO_STICKER_BY_ID[id])
      .filter(Boolean);

    return (
      <div className="h-64 overflow-y-auto p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setInspectedPack(null);
              setStatusMsg('');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Packs
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleFav(inspectedPack.id)}
              className={`h-7 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition ${
                isFav
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                  : 'border-[var(--zapp-border)] text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              <Star className={`w-3 h-3 ${isFav ? 'fill-amber-400' : ''}`} />
              {isFav ? 'Favorited' : 'Favorite'}
            </button>
            {inspectedPack.status === 'generated' && (
              isSaved ? (
                <button
                  type="button"
                  disabled={busyPackId === inspectedPack.id}
                  onClick={() => void handleRemovePack(inspectedPack)}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 transition disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyPackId === inspectedPack.id}
                  onClick={() => void handleSavePack(inspectedPack)}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 zapp-accent-bg text-white hover:opacity-95 transition disabled:opacity-50"
                >
                  <Download className="w-3 h-3" />
                  {busyPackId === inspectedPack.id ? 'Saving...' : 'Save'}
                </button>
              )
            )}
          </div>
        </div>

        <div
          className="rounded-xl p-3 flex items-center gap-3 border border-[var(--zapp-border)]"
          style={{
            background: `linear-gradient(135deg, ${inspectedPack.accentFrom}24, ${inspectedPack.accentTo}18)`,
          }}
        >
          <div
            className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0 overflow-hidden border border-white/15"
            style={{
              background: `linear-gradient(135deg, ${inspectedPack.accentFrom}, ${inspectedPack.accentTo})`,
            }}
          >
            {inspectedPack.coverThumbPath ? (
              <img
                src={resolveZappAssetUrl(inspectedPack.coverThumbPath)}
                alt={inspectedPack.name}
                className="w-12 h-12 object-contain drop-shadow"
              />
            ) : (
              <span className="text-lg font-black text-white">{inspectedPack.badge}</span>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-sm font-bold truncate">{inspectedPack.name}</p>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-[var(--zapp-text-muted)]">
                {inspectedPack.status === 'generated'
                  ? `${items.length} ready${inspectedPack.plannedCount > items.length ? ` / ${inspectedPack.plannedCount} planned` : ''}`
                  : `Planned · 0 / ${inspectedPack.plannedCount}`}
              </span>
            </div>
            <p className="text-[11px] text-[var(--zapp-text-muted)] leading-snug">
              {inspectedPack.shortDesc}
            </p>
            <p className="text-[10px] text-[var(--zapp-text-muted)]">
              Family: {family?.label || inspectedPack.family} · v{inspectedPack.version}
            </p>
          </div>
        </div>

        {statusMsg && (
          <p className="text-[11px] text-emerald-500 font-medium flex items-center gap-1">
            <Check className="w-3.5 h-3.5 shrink-0" />
            {statusMsg}
          </p>
        )}

        {inspectedPack.status === 'planned' ? (
          <div className="rounded-xl border border-dashed border-[var(--zapp-border)] p-5 text-center space-y-1.5">
            <Clock className="w-5 h-5 mx-auto text-[var(--zapp-text-muted)]" />
            <p className="text-xs font-semibold">Queued for Upcoming Factory Batch</p>
            <p className="text-[11px] text-[var(--zapp-text-muted)]">
              {inspectedPack.plannedCount} unique sculpted assets are planned for this pack. No placeholder duplicates are shown.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold text-[var(--zapp-text-muted)]">
                Pack preview ({items.length} available)
              </p>
              <button
                type="button"
                onClick={() => onOpenPackStickers(inspectedPack.id)}
                className="text-[11px] font-semibold zapp-accent-text hover:underline"
              >
                Open in grid
              </button>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {items.map((stk) => (
                <button
                  key={stk.id}
                  type="button"
                  onClick={() =>
                    onSelectSticker({
                      stickerId: stk.id,
                      packId: stk.packId,
                      label: stk.label,
                      isCustom: false,
                    })
                  }
                  title={stk.label}
                  className="aspect-square rounded-xl p-1.5 flex items-center justify-center bg-[var(--zapp-surface)] hover:bg-[var(--zapp-surface-2)] border border-[var(--zapp-border)]/60 active:scale-95 transition"
                >
                  <ZappStickerArt
                    stickerId={stk.id}
                    label={stk.label}
                    size={62}
                    className="w-full h-full"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-64 overflow-y-auto p-2.5 space-y-2.5">
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {(
          [
            { id: 'all', label: `All (${STICKER_PACK_MANIFESTS.length})` },
            { id: 'saved', label: `Saved (${savedPackIds.length})` },
            { id: 'favorites', label: `Favs (${favPackIds.length})` },
            {
              id: 'planned',
              label: `Planned (${STICKER_PACK_MANIFESTS.filter((p) => p.status === 'planned').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
              filter === tab.id
                ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text'
                : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <p className="text-[11px] text-emerald-500 font-medium px-1">{statusMsg}</p>
      )}

      {visiblePacks.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--zapp-text-muted)]">
          No packs in this view yet.
        </div>
      ) : (
        <div className="space-y-2">
          {visiblePacks.map((pack) => {
            const isSaved = savedPackIds.includes(pack.id);
            const isFav = favPackIds.includes(pack.id);
            const isPlanned = pack.status === 'planned';
            return (
              <div
                key={pack.id}
                className="flex items-center gap-2.5 p-2 rounded-xl border border-[var(--zapp-border)]/80 bg-[var(--zapp-surface)]/80 hover:bg-[var(--zapp-surface-2)]/70 transition"
              >
                <button
                  type="button"
                  onClick={() => setInspectedPack(pack)}
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${pack.accentFrom}, ${pack.accentTo})`,
                  }}
                  aria-label={`Open ${pack.name} pack`}
                >
                  {pack.coverThumbPath ? (
                    <img
                      src={resolveZappAssetUrl(pack.coverThumbPath)}
                      alt={pack.name}
                      loading="lazy"
                      className="w-10 h-10 object-contain"
                    />
                  ) : (
                    <span className="text-sm font-black text-white">{pack.badge}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setInspectedPack(pack)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold truncate">{pack.name}</span>
                    {pack.isExclusive && (
                      <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] text-[var(--zapp-text-muted)] truncate">
                    {isPlanned
                      ? `Planned · 0 / ${pack.plannedCount} assets`
                      : `${pack.stickerIds.length} ready${pack.plannedCount > pack.stickerIds.length ? ` · ${pack.plannedCount} target` : ''}`}
                  </p>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleFav(pack.id)}
                    aria-label={isFav ? `Unfavorite ${pack.name}` : `Favorite ${pack.name}`}
                    className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--zapp-surface)] transition"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isFav ? 'text-amber-400 fill-amber-400' : 'text-[var(--zapp-text-muted)]'
                      }`}
                    />
                  </button>

                  {isPlanned ? (
                    <span className="px-2 py-1 rounded-lg text-[10px] font-semibold border border-dashed border-[var(--zapp-border)] text-[var(--zapp-text-muted)]">
                      Soon
                    </span>
                  ) : isSaved ? (
                    <button
                      type="button"
                      disabled={busyPackId === pack.id}
                      onClick={() => void handleRemovePack(pack)}
                      title="Remove saved pack"
                      className="h-7 px-2 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 border border-[var(--zapp-border)] text-[var(--zapp-text-muted)] hover:text-rose-500 hover:border-rose-500/40 transition"
                    >
                      <BookmarkCheck className="w-3 h-3" />
                      Saved
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyPackId === pack.id}
                      onClick={() => void handleSavePack(pack)}
                      title="Save & cache pack"
                      className="h-7 px-2 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 zapp-accent-bg text-white hover:opacity-95 transition"
                    >
                      <BookmarkPlus className="w-3 h-3" />
                      Save
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
