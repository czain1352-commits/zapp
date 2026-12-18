import React, { useMemo, useRef, useState } from 'react';
import { Clock, Plus, Smile, Sparkles, Star, Trash2, Upload, X } from 'lucide-react';
import { CustomSticker, StickerMessageMeta } from '../../models/types';
import { deleteCustomSticker, uploadCustomSticker } from '../../services/stickerService';
import { ZappEmojiIcon } from './ZappEmojiRenderer';
import {
  loadFavoriteZappEmojis,
  loadRecentZappEmojis,
  recordRecentZappEmoji,
  toggleFavoriteZappEmoji,
  ZAPP_EMOJI_BY_ID,
  ZAPP_EMOJI_CATEGORIES,
  ZAPP_EMOJIS,
  ZappEmojiCategoryId,
} from './zappEmojis';
import {
  loadFavoriteStickerIds,
  loadRecentStickerIds,
  recordRecentStickerId,
  toggleFavoriteStickerId,
  ZAPP_BUILTIN_STICKERS,
  ZAPP_STICKER_BY_ID,
  ZAPP_STICKER_PACKS,
  ZappStickerArt,
  ZappStickerPackId,
} from './zappStickers';

export type PickerTab = 'emoji' | 'sticker';

interface EmojiStickerPickerProps {
  currentUid: string;
  initialTab?: PickerTab;
  customStickers: CustomSticker[];
  onSelectEmoji: (token: string) => void;
  onSelectSticker: (sticker: StickerMessageMeta) => void;
  onClose: () => void;
}

export const EmojiStickerPicker: React.FC<EmojiStickerPickerProps> = ({
  currentUid,
  initialTab = 'emoji',
  customStickers,
  onSelectEmoji,
  onSelectSticker,
  onClose,
}) => {
  const [tab, setTab] = useState<PickerTab>(initialTab);
  const [emojiCategory, setEmojiCategory] = useState<'recent' | 'favorites' | ZappEmojiCategoryId>(
    'moods',
  );
  const [stickerPack, setStickerPack] = useState<'favorites' | 'recent' | ZappStickerPackId | 'custom'>(
    'zappy',
  );
  const [editFavMode, setEditFavMode] = useState(false);
  const [recentEmojiIds, setRecentEmojiIds] = useState<string[]>(() => loadRecentZappEmojis());
  const [favEmojiIds, setFavEmojiIds] = useState<string[]>(() => loadFavoriteZappEmojis());
  const [favStickerIds, setFavStickerIds] = useState<string[]>(() => loadFavoriteStickerIds());
  const [recentStickerIds, setRecentStickerIds] = useState<string[]>(() => loadRecentStickerIds());
  const [uploadingSticker, setUploadingSticker] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleEmojis = useMemo(() => {
    if (emojiCategory === 'recent') {
      return recentEmojiIds.map((id) => ZAPP_EMOJI_BY_ID[id]).filter(Boolean);
    }
    if (emojiCategory === 'favorites') {
      return favEmojiIds.map((id) => ZAPP_EMOJI_BY_ID[id]).filter(Boolean);
    }
    return ZAPP_EMOJIS.filter((e) => e.category === emojiCategory);
  }, [emojiCategory, recentEmojiIds, favEmojiIds]);

  const customStickerMap = useMemo(
    () => Object.fromEntries(customStickers.map((s) => [s.id, s])),
    [customStickers],
  );

  const visibleStickers = useMemo(() => {
    if (stickerPack === 'custom') {
      return customStickers.map((s) => ({
        stickerId: s.id,
        packId: 'custom',
        label: s.label,
        isCustom: true,
        imageDataUrl: s.imageDataUrl,
      }));
    }
    if (stickerPack === 'favorites') {
      const list: StickerMessageMeta[] = [];
      for (const id of favStickerIds) {
        const builtIn = ZAPP_STICKER_BY_ID[id];
        if (builtIn) {
          list.push({ stickerId: builtIn.id, packId: builtIn.packId, label: builtIn.label });
        } else if (customStickerMap[id]) {
          const c = customStickerMap[id];
          list.push({
            stickerId: c.id,
            packId: 'custom',
            label: c.label,
            isCustom: true,
            imageDataUrl: c.imageDataUrl,
          });
        }
      }
      return list;
    }
    if (stickerPack === 'recent') {
      const list: StickerMessageMeta[] = [];
      for (const id of recentStickerIds) {
        const builtIn = ZAPP_STICKER_BY_ID[id];
        if (builtIn) {
          list.push({ stickerId: builtIn.id, packId: builtIn.packId, label: builtIn.label });
        } else if (customStickerMap[id]) {
          const c = customStickerMap[id];
          list.push({
            stickerId: c.id,
            packId: 'custom',
            label: c.label,
            isCustom: true,
            imageDataUrl: c.imageDataUrl,
          });
        }
      }
      return list;
    }
    return ZAPP_BUILTIN_STICKERS.filter((s) => s.packId === stickerPack).map(
      (s): StickerMessageMeta => ({
        stickerId: s.id,
        packId: s.packId,
        label: s.label,
        isCustom: false,
      }),
    );
  }, [stickerPack, customStickers, favStickerIds, recentStickerIds, customStickerMap]);

  const handleEmojiClick = (emojiId: string, token: string) => {
    if (editFavMode) {
      setFavEmojiIds(toggleFavoriteZappEmoji(emojiId));
      return;
    }
    setRecentEmojiIds(recordRecentZappEmoji(emojiId));
    onSelectEmoji(token);
  };

  const handleStickerClick = (meta: StickerMessageMeta) => {
    if (editFavMode) {
      setFavStickerIds(toggleFavoriteStickerId(meta.stickerId));
      return;
    }
    setRecentStickerIds(recordRecentStickerId(meta.stickerId));
    onSelectSticker(meta);
    onClose();
  };

  const handleUploadCustomSticker = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingSticker(true);
    setUploadError('');
    try {
      await uploadCustomSticker(currentUid, file);
      setStickerPack('custom');
    } catch (err) {
      setUploadError((err as Error)?.message || 'Could not upload sticker.');
    } finally {
      setUploadingSticker(false);
    }
  };

  const handleDeleteCustomSticker = async (
    e: React.MouseEvent,
    stickerId: string,
  ) => {
    e.stopPropagation();
    await deleteCustomSticker(currentUid, stickerId).catch(() => {});
  };

  return (
    <div className="mb-2 rounded-2xl zapp-card-surface border border-[var(--zapp-border)] shadow-xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--zapp-border)] bg-[var(--zapp-surface-2)]/70">
        <div className="flex items-center gap-1 rounded-xl bg-[var(--zapp-surface)] p-0.5 border border-[var(--zapp-border)]">
          <button
            type="button"
            onClick={() => {
              setTab('emoji');
              setEditFavMode(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'emoji'
                ? 'zapp-accent-bg text-white shadow-sm'
                : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            Zapp Emojis
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('sticker');
              setEditFavMode(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'sticker'
                ? 'zapp-accent-bg text-white shadow-sm'
                : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Stickers
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditFavMode((v) => !v)}
            title={editFavMode ? 'Done pinning favorites' : 'Pin or unpin favorites'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
              editFavMode
                ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-surface)]'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${editFavMode ? 'fill-amber-400' : ''}`} />
            <span className="hidden sm:inline">{editFavMode ? 'Done' : 'Pin'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close picker"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-surface)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {tab === 'emoji' ? (
        <>
          {/* Emoji Categories */}
          <div className="flex items-center gap-1 px-2.5 py-1.5 overflow-x-auto border-b border-[var(--zapp-border)]/70">
            <button
              type="button"
              onClick={() => setEmojiCategory('recent')}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                emojiCategory === 'recent'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text font-semibold'
                  : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Recent
            </button>
            <button
              type="button"
              onClick={() => setEmojiCategory('favorites')}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                emojiCategory === 'favorites'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text font-semibold'
                  : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              Favs
            </button>
            {ZAPP_EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setEmojiCategory(cat.id)}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  emojiCategory === cat.id
                    ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text font-semibold'
                    : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {editFavMode && (
            <div className="px-3 py-1 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[11px] font-medium">
              Tap any emoji to pin or unpin it from your Favorites.
            </div>
          )}

          {/* Emoji Grid */}
          <div className="h-52 overflow-y-auto p-2.5">
            {visibleEmojis.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-[var(--zapp-text-muted)]">
                No emojis here yet. Tap Pin to star your favorites!
              </div>
            ) : (
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                {visibleEmojis.map((emoji) => {
                  const isFav = favEmojiIds.includes(emoji.id);
                  return (
                    <button
                      key={emoji.id}
                      type="button"
                      onClick={() => handleEmojiClick(emoji.id, emoji.token)}
                      title={emoji.label}
                      className="relative h-11 rounded-xl flex items-center justify-center hover:bg-[var(--zapp-surface-2)] active:scale-95 transition"
                    >
                      <ZappEmojiIcon emojiId={emoji.id} size={30} />
                      {(editFavMode || isFav) && emojiCategory !== 'favorites' && (
                        <Star
                          className={`w-3 h-3 absolute top-1 right-1 ${
                            isFav
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-[var(--zapp-text-muted)]/40'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Sticker Pack Tabs */}
          <div className="flex items-center gap-1 px-2.5 py-1.5 overflow-x-auto border-b border-[var(--zapp-border)]/70">
            <button
              type="button"
              onClick={() => setStickerPack('favorites')}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                stickerPack === 'favorites'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text font-semibold'
                  : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              Favs
            </button>
            <button
              type="button"
              onClick={() => setStickerPack('recent')}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                stickerPack === 'recent'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text font-semibold'
                  : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Recent
            </button>
            {ZAPP_STICKER_PACKS.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onClick={() => setStickerPack(pack.id)}
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  stickerPack === pack.id
                    ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text font-semibold'
                    : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                <span>{pack.badge}</span>
                {pack.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setStickerPack('custom')}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                stickerPack === 'custom'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text font-semibold'
                  : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Mine ({customStickers.length})
            </button>
          </div>

          {editFavMode && (
            <div className="px-3 py-1 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[11px] font-medium">
              Tap any sticker to pin or unpin it from Favorites.
            </div>
          )}

          {uploadError && (
            <div className="px-3 py-1.5 bg-rose-500/10 text-rose-500 text-xs">{uploadError}</div>
          )}

          {/* Sticker Grid */}
          <div className="h-56 overflow-y-auto p-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg,image/gif"
              onChange={handleUploadCustomSticker}
              className="hidden"
            />
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {stickerPack === 'custom' && (
                <button
                  type="button"
                  disabled={uploadingSticker}
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-square rounded-2xl border-2 border-dashed border-[var(--zapp-border)] hover:border-[var(--zapp-accent)] hover:bg-[var(--zapp-accent-soft)]/50 flex flex-col items-center justify-center gap-1 text-[var(--zapp-text-muted)] hover:zapp-accent-text transition p-2"
                >
                  <Upload className={`w-5 h-5 ${uploadingSticker ? 'animate-bounce' : ''}`} />
                  <span className="text-[11px] font-semibold text-center leading-tight">
                    {uploadingSticker ? 'Saving...' : 'Upload'}
                  </span>
                </button>
              )}

              {visibleStickers.map((stk) => {
                const isFav = favStickerIds.includes(stk.stickerId);
                return (
                  <div
                    key={stk.stickerId}
                    onClick={() => handleStickerClick(stk)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleStickerClick(stk);
                      }
                    }}
                    title={stk.label}
                    className="group relative aspect-square rounded-2xl p-1.5 flex items-center justify-center hover:bg-[var(--zapp-surface-2)] active:scale-95 transition cursor-pointer"
                  >
                    <ZappStickerArt
                      stickerId={stk.stickerId}
                      customImageUrl={stk.imageDataUrl}
                      label={stk.label}
                      size={74}
                      className="w-full h-full"
                    />
                    {(editFavMode || isFav) && stickerPack !== 'favorites' && (
                      <Star
                        className={`w-3.5 h-3.5 absolute top-1 right-1 ${
                          isFav
                            ? 'text-amber-400 fill-amber-400 drop-shadow'
                            : 'text-[var(--zapp-text-muted)]/50'
                        }`}
                      />
                    )}
                    {stk.isCustom && stickerPack === 'custom' && !editFavMode && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteCustomSticker(e, stk.stickerId)}
                        title="Delete custom sticker"
                        className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition shadow"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {visibleStickers.length === 0 && stickerPack !== 'custom' && (
              <div className="h-44 flex items-center justify-center text-xs text-[var(--zapp-text-muted)]">
                No stickers here yet. Try pinning favorites or uploading your own!
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
