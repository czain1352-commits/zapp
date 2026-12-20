import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  Eye,
  Flame,
  LayoutGrid,
  Package,
  Plus,
  Search,
  Send,
  Smile,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { CustomSticker, StickerMessageMeta } from '../../models/types';
import { deleteCustomSticker, uploadCustomSticker } from '../../services/stickerService';
import {
  EMOJI_STUDIO_CATEGORIES,
  getEmojiCatalogStats,
  queryStudioEmojis,
} from './catalog/emojiCatalog';
import {
  loadFavoritePackIds,
  loadSavedPackIds,
  loadStudioSendMode,
  saveStudioSendMode,
  StudioSendMode,
} from './catalog/packManagerStore';
import {
  getStickerCatalogStats,
  queryStudioStickers,
  STICKER_PACK_BY_ID,
  STICKER_STUDIO_CATEGORIES,
} from './catalog/stickerCatalog';
import { StickerPackManager } from './catalog/StickerPackManager';
import {
  EmojiCategoryId,
  StickerCategoryId,
  StudioCollectionId,
  StudioEmojiEntry,
} from './catalog/studioTypes';
import { ZappEmojiIcon } from './ZappEmojiRenderer';
import {
  loadFavoriteZappEmojis,
  loadRecentZappEmojis,
  recordRecentZappEmoji,
  toggleFavoriteZappEmoji,
} from './zappEmojis';
import {
  loadFavoriteStickerIds,
  loadRecentStickerIds,
  recordRecentStickerId,
  toggleFavoriteStickerId,
  ZappStickerArt,
} from './zappStickers';

export type PickerTab = 'emoji' | 'sticker';

type StudioPreviewItem =
  | {
      kind: 'emoji';
      entry: StudioEmojiEntry;
    }
  | {
      kind: 'sticker';
      meta: StickerMessageMeta;
      rendererLabel: string;
    };

const EMOJI_PAGE_SIZE = 24;
const STICKER_PAGE_SIZE = 20;

const COLLECTION_ITEMS: {
  id: StudioCollectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'recent', label: 'Recent', icon: Clock },
  { id: 'favorites', label: 'Favs', icon: Star },
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'new', label: 'New', icon: Zap },
  { id: 'exclusive', label: 'Exclusive', icon: Sparkles },
];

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
  const [collection, setCollection] = useState<StudioCollectionId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [emojiCategory, setEmojiCategory] = useState<'all' | EmojiCategoryId>('all');
  const [stickerCategory, setStickerCategory] = useState<'all' | StickerCategoryId>('all');
  const [stickerSubView, setStickerSubView] = useState<'grid' | 'packs' | 'custom'>('grid');
  const [activePackFilter, setActivePackFilter] = useState<string>('all');
  const [showAllCategories, setShowAllCategories] = useState(false);

  const [emojiPage, setEmojiPage] = useState(1);
  const [stickerPage, setStickerPage] = useState(1);

  const [editFavMode, setEditFavMode] = useState(false);
  const [sendMode, setSendMode] = useState<StudioSendMode>(() => loadStudioSendMode());
  const [previewItem, setPreviewItem] = useState<StudioPreviewItem | null>(null);

  const [recentEmojiIds, setRecentEmojiIds] = useState<string[]>(() => loadRecentZappEmojis());
  const [favEmojiIds, setFavEmojiIds] = useState<string[]>(() => loadFavoriteZappEmojis());
  const [favStickerIds, setFavStickerIds] = useState<string[]>(() => loadFavoriteStickerIds());
  const [recentStickerIds, setRecentStickerIds] = useState<string[]>(() => loadRecentStickerIds());
  const [savedPackIds, setSavedPackIds] = useState<string[]>(() => loadSavedPackIds());
  const [favPackIds, setFavPackIds] = useState<string[]>(() => loadFavoritePackIds());

  const [uploadingSticker, setUploadingSticker] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const emojiStats = useMemo(() => getEmojiCatalogStats(), []);
  const stickerStats = useMemo(() => getStickerCatalogStats(), []);

  const emojiResult = useMemo(
    () =>
      queryStudioEmojis({
        collection,
        category: emojiCategory,
        search: searchQuery,
        recentIds: recentEmojiIds,
        favoriteIds: favEmojiIds,
        page: emojiPage,
        pageSize: EMOJI_PAGE_SIZE,
      }),
    [collection, emojiCategory, searchQuery, recentEmojiIds, favEmojiIds, emojiPage],
  );

  const stickerResult = useMemo(
    () =>
      queryStudioStickers({
        collection,
        category: stickerCategory,
        packId: activePackFilter,
        search: searchQuery,
        recentIds: recentStickerIds,
        favoriteIds: favStickerIds,
        page: stickerPage,
        pageSize: STICKER_PAGE_SIZE,
      }),
    [
      collection,
      stickerCategory,
      activePackFilter,
      searchQuery,
      recentStickerIds,
      favStickerIds,
      stickerPage,
    ],
  );

  const filteredCustomStickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customStickers
      .filter((s) => (!q ? true : s.label.toLowerCase().includes(q)))
      .map(
        (s): StickerMessageMeta => ({
          stickerId: s.id,
          packId: 'custom',
          label: s.label,
          isCustom: true,
          imageDataUrl: s.imageDataUrl,
        }),
      );
  }, [customStickers, searchQuery]);

  const toggleSendMode = () => {
    const next: StudioSendMode = sendMode === 'preview' ? 'instant' : 'preview';
    setSendMode(saveStudioSendMode(next));
    if (next === 'instant') setPreviewItem(null);
  };

  const commitEmoji = (entry: StudioEmojiEntry) => {
    setRecentEmojiIds(recordRecentZappEmoji(entry.id));
    onSelectEmoji(entry.token);
  };

  const commitSticker = (meta: StickerMessageMeta) => {
    setRecentStickerIds(recordRecentStickerId(meta.stickerId));
    onSelectSticker(meta);
    onClose();
  };

  const handleEmojiTap = (entry: StudioEmojiEntry) => {
    if (editFavMode) {
      setFavEmojiIds(toggleFavoriteZappEmoji(entry.id));
      return;
    }
    if (sendMode === 'instant') {
      commitEmoji(entry);
      return;
    }
    setPreviewItem({ kind: 'emoji', entry });
  };

  const handleStickerTap = (meta: StickerMessageMeta, rendererLabel: string) => {
    if (editFavMode) {
      setFavStickerIds(toggleFavoriteStickerId(meta.stickerId));
      return;
    }
    if (sendMode === 'instant') {
      commitSticker(meta);
      return;
    }
    setPreviewItem({ kind: 'sticker', meta, rendererLabel });
  };

  const handleSwitchTab = (next: PickerTab) => {
    setTab(next);
    setEditFavMode(false);
    setShowAllCategories(false);
    setPreviewItem(null);
    setEmojiPage(1);
    setStickerPage(1);
  };

  const handleUploadCustomSticker = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingSticker(true);
    setUploadError('');
    try {
      await uploadCustomSticker(currentUid, file);
      setStickerSubView('custom');
    } catch (err) {
      setUploadError((err as Error)?.message || 'Could not upload sticker.');
    } finally {
      setUploadingSticker(false);
    }
  };

  const handleDeleteCustomSticker = async (e: React.MouseEvent, stickerId: string) => {
    e.stopPropagation();
    await deleteCustomSticker(currentUid, stickerId).catch(() => {});
  };

  const resetFilters = () => {
    setSearchQuery('');
    setCollection('all');
    setEmojiCategory('all');
    setStickerCategory('all');
    setActivePackFilter('all');
    setEmojiPage(1);
    setStickerPage(1);
  };

  const activePack = activePackFilter !== 'all' ? STICKER_PACK_BY_ID[activePackFilter] : null;
  const activeStats = tab === 'emoji' ? emojiStats : stickerStats;

  return (
    <div className="mb-2 rounded-2xl zapp-card-surface border border-[var(--zapp-border)] shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
      {/* Header: Main Tabs + Controls */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-2 border-b border-[var(--zapp-border)] bg-[var(--zapp-surface-2)]/75">
        <div className="flex items-center gap-1 rounded-xl bg-[var(--zapp-surface)] p-0.5 border border-[var(--zapp-border)]">
          <button
            type="button"
            onClick={() => handleSwitchTab('emoji')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'emoji'
                ? 'zapp-accent-bg text-white shadow-sm'
                : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            Emojis
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('sticker')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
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
            onClick={toggleSendMode}
            title={
              sendMode === 'preview'
                ? 'Preview before sending is ON. Tap for instant 1-tap send.'
                : 'Instant 1-tap send is ON. Tap to preview before sending.'
            }
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
              sendMode === 'preview'
                ? 'border-[var(--zapp-accent)]/40 bg-[var(--zapp-accent-soft)] zapp-accent-text'
                : 'border-[var(--zapp-border)] text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            {sendMode === 'preview' ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Preview</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">1-Tap</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setEditFavMode((v) => !v);
              setPreviewItem(null);
            }}
            title={editFavMode ? 'Done pinning favorites' : 'Pin or unpin favorites'}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition ${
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
            aria-label="Close Zapp Studio picker"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-surface)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search + Sticker Sub-Views */}
      <div className="px-2.5 py-2 border-b border-[var(--zapp-border)]/70 flex items-center gap-2">
        <div className="flex-1 flex items-center gap-1.5 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] px-2.5 h-8 focus-within:border-[var(--zapp-accent)] transition">
          <Search className="w-3.5 h-3.5 text-[var(--zapp-text-muted)] shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setEmojiPage(1);
              setStickerPage(1);
            }}
            placeholder={
              tab === 'emoji'
                ? 'Search emojis, moods, mascots...'
                : 'Search stickers, packs, tags...'
            }
            aria-label={tab === 'emoji' ? 'Search Zapp emojis' : 'Search Zapp stickers'}
            className="w-full bg-transparent text-xs outline-none text-[var(--zapp-text)] placeholder:text-[var(--zapp-text-muted)]/70"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {tab === 'sticker' && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setStickerSubView('grid')}
              className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                stickerSubView === 'grid'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text'
                  : 'text-[var(--zapp-text-muted)] hover:bg-[var(--zapp-surface)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setStickerSubView('packs');
                setPreviewItem(null);
              }}
              title="Sticker Pack Manager"
              className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                stickerSubView === 'packs'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text'
                  : 'text-[var(--zapp-text-muted)] hover:bg-[var(--zapp-surface)]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Packs</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStickerSubView('custom');
                setPreviewItem(null);
              }}
              title="My Custom Stickers"
              className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                stickerSubView === 'custom'
                  ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text'
                  : 'text-[var(--zapp-text-muted)] hover:bg-[var(--zapp-surface)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mine ({customStickers.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* Collections Row (shown when browsing emoji or sticker grids) */}
      {(tab === 'emoji' || stickerSubView === 'grid') && (
        <div className="flex items-center gap-1 px-2.5 py-1.5 overflow-x-auto border-b border-[var(--zapp-border)]/60">
          {COLLECTION_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = collection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCollection(item.id);
                  setEmojiPage(1);
                  setStickerPage(1);
                }}
                className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[var(--zapp-accent-soft)] zapp-accent-text'
                    : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-surface)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Category Strip + Expand Toggle */}
      {(tab === 'emoji' || stickerSubView === 'grid') && (
        <div className="border-b border-[var(--zapp-border)]/60">
          <div className="flex items-center gap-1 px-2.5 py-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setShowAllCategories((v) => !v)}
              title="Browse all categories"
              className="shrink-0 inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wide border border-[var(--zapp-border)] text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] transition"
            >
              {tab === 'emoji'
                ? `${EMOJI_STUDIO_CATEGORIES.length}`
                : `${STICKER_STUDIO_CATEGORIES.length}`}
              <ChevronDown
                className={`w-3 h-3 transition-transform ${showAllCategories ? 'rotate-180' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                if (tab === 'emoji') {
                  setEmojiCategory('all');
                  setEmojiPage(1);
                } else {
                  setStickerCategory('all');
                  setActivePackFilter('all');
                  setStickerPage(1);
                }
              }}
              className={`shrink-0 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                (tab === 'emoji' ? emojiCategory === 'all' : stickerCategory === 'all' && activePackFilter === 'all')
                  ? 'bg-[var(--zapp-surface-2)] text-[var(--zapp-text)] font-semibold border border-[var(--zapp-border)]'
                  : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              All
            </button>

            {tab === 'emoji'
              ? EMOJI_STUDIO_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setEmojiCategory(cat.id);
                      setEmojiPage(1);
                    }}
                    className={`shrink-0 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                      emojiCategory === cat.id
                        ? 'bg-[var(--zapp-surface-2)] text-[var(--zapp-text)] font-semibold border border-[var(--zapp-border)]'
                        : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))
              : STICKER_STUDIO_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setStickerCategory(cat.id);
                      setActivePackFilter('all');
                      setStickerPage(1);
                    }}
                    className={`shrink-0 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                      stickerCategory === cat.id
                        ? 'bg-[var(--zapp-surface-2)] text-[var(--zapp-text)] font-semibold border border-[var(--zapp-border)]'
                        : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
          </div>

          {showAllCategories && (
            <div className="px-2.5 pb-2 max-h-28 overflow-y-auto flex flex-wrap gap-1">
              {(tab === 'emoji' ? EMOJI_STUDIO_CATEGORIES : STICKER_STUDIO_CATEGORIES).map(
                (cat) => {
                  const selected =
                    tab === 'emoji' ? emojiCategory === cat.id : stickerCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        if (tab === 'emoji') {
                          setEmojiCategory(cat.id as EmojiCategoryId);
                          setEmojiPage(1);
                        } else {
                          setStickerCategory(cat.id as StickerCategoryId);
                          setActivePackFilter('all');
                          setStickerPage(1);
                        }
                        setShowAllCategories(false);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition ${
                        selected
                          ? 'border-[var(--zapp-accent)] bg-[var(--zapp-accent-soft)] zapp-accent-text'
                          : 'border-[var(--zapp-border)] text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                },
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Pack Filter Banner */}
      {tab === 'sticker' && stickerSubView === 'grid' && activePack && (
        <div className="px-3 py-1.5 bg-[var(--zapp-accent-soft)]/50 flex items-center justify-between text-[11px]">
          <span className="font-semibold zapp-accent-text">Pack: {activePack.name}</span>
          <button
            type="button"
            onClick={() => setActivePackFilter('all')}
            className="text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] font-medium"
          >
            Clear
          </button>
        </div>
      )}

      {editFavMode && (
        <div className="px-3 py-1 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[11px] font-medium">
          Tap any {tab === 'emoji' ? 'emoji' : 'sticker'} to pin or unpin it from your Favorites.
        </div>
      )}

      {uploadError && (
        <div className="px-3 py-1.5 bg-rose-500/10 text-rose-500 text-xs">{uploadError}</div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/gif"
        onChange={handleUploadCustomSticker}
        className="hidden"
      />

      {/* Body */}
      {tab === 'emoji' ? (
        <div className="h-56 overflow-y-auto p-2.5 space-y-2.5">
          {emojiResult.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-4">
              <p className="text-xs font-medium text-[var(--zapp-text-muted)]">
                {emojiCategory !== 'all' && !searchQuery
                  ? 'No verified emojis in this filter yet — queued for upcoming factory batches.'
                  : 'No matching emojis found.'}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="text-[11px] font-semibold zapp-accent-text hover:underline"
              >
                Show available emojis
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                {emojiResult.items.map((emoji) => {
                  const isFav = favEmojiIds.includes(emoji.id);
                  const isSelected =
                    previewItem?.kind === 'emoji' && previewItem.entry.id === emoji.id;
                  return (
                    <button
                      key={emoji.id}
                      type="button"
                      onClick={() => handleEmojiTap(emoji)}
                      title={emoji.label}
                      className={`relative h-11 rounded-xl flex items-center justify-center transition active:scale-95 ${
                        isSelected
                          ? 'bg-[var(--zapp-accent-soft)] ring-1 ring-[var(--zapp-accent)]'
                          : 'hover:bg-[var(--zapp-surface-2)]'
                      }`}
                    >
                      <ZappEmojiIcon
                        emojiId={emoji.id}
                        size={emoji.renderer === 'webp_3d' ? 34 : 30}
                      />
                      {emoji.renderer === 'webp_3d' && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0.5 left-1 text-[8px] font-black text-cyan-400 drop-shadow"
                        >
                          3D
                        </span>
                      )}
                      {(editFavMode || isFav) && collection !== 'favorites' && (
                        <Star
                          className={`w-2.5 h-2.5 absolute top-1 right-1 ${
                            isFav
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-[var(--zapp-text-muted)]/35'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {emojiResult.hasMore && (
                <button
                  type="button"
                  onClick={() => setEmojiPage((p) => p + 1)}
                  className="w-full py-1.5 rounded-xl border border-[var(--zapp-border)] text-xs font-semibold text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-surface-2)] transition"
                >
                  Load more ({emojiResult.total - emojiResult.items.length} left)
                </button>
              )}
            </>
          )}
        </div>
      ) : stickerSubView === 'packs' ? (
        <StickerPackManager
          savedPackIds={savedPackIds}
          favPackIds={favPackIds}
          onSavedPacksChange={setSavedPackIds}
          onFavPacksChange={setFavPackIds}
          onOpenPackStickers={(packId) => {
            setActivePackFilter(packId);
            setStickerCategory('all');
            setCollection('all');
            setStickerPage(1);
            setStickerSubView('grid');
          }}
          onSelectSticker={(meta) =>
            handleStickerTap(
              meta,
              meta.packId === 'zapp_3d_founders' ? '3D WebP' : 'Classic SVG',
            )
          }
        />
      ) : stickerSubView === 'custom' ? (
        <div className="h-64 overflow-y-auto p-2.5">
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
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

            {filteredCustomStickers.map((stk) => {
              const isFav = favStickerIds.includes(stk.stickerId);
              return (
                <div
                  key={stk.stickerId}
                  onClick={() => handleStickerTap(stk, 'Custom Sticker')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleStickerTap(stk, 'Custom Sticker');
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
                  {(editFavMode || isFav) && (
                    <Star
                      className={`w-3.5 h-3.5 absolute top-1 right-1 ${
                        isFav
                          ? 'text-amber-400 fill-amber-400 drop-shadow'
                          : 'text-[var(--zapp-text-muted)]/50'
                      }`}
                    />
                  )}
                  {!editFavMode && (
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
          {filteredCustomStickers.length === 0 && (
            <p className="mt-4 text-center text-xs text-[var(--zapp-text-muted)]">
              Upload PNG, WebP, JPG, or GIF images to build your personal sticker drawer.
            </p>
          )}
        </div>
      ) : (
        <div className="h-56 overflow-y-auto p-2.5 space-y-2.5">
          {stickerResult.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-4">
              <p className="text-xs font-medium text-[var(--zapp-text-muted)]">
                {stickerCategory !== 'all' && !searchQuery
                  ? 'No verified stickers in this filter yet — queued for upcoming factory batches.'
                  : 'No matching stickers found.'}
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[11px] font-semibold zapp-accent-text hover:underline"
                >
                  Show available
                </button>
                <button
                  type="button"
                  onClick={() => setStickerSubView('packs')}
                  className="text-[11px] font-semibold text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]"
                >
                  Open Packs
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {stickerResult.items.map((stk) => {
                  const meta: StickerMessageMeta = {
                    stickerId: stk.id,
                    packId: stk.packId,
                    label: stk.label,
                    isCustom: false,
                  };
                  const isFav = favStickerIds.includes(stk.id);
                  const isSelected =
                    previewItem?.kind === 'sticker' && previewItem.meta.stickerId === stk.id;
                  return (
                    <button
                      key={stk.id}
                      type="button"
                      onClick={() =>
                        handleStickerTap(
                          meta,
                          stk.renderer === 'webp_3d' ? '3D WebP' : 'Classic SVG',
                        )
                      }
                      title={stk.label}
                      className={`group relative aspect-square rounded-2xl p-1.5 flex items-center justify-center active:scale-95 transition ${
                        isSelected
                          ? 'bg-[var(--zapp-accent-soft)] ring-1 ring-[var(--zapp-accent)]'
                          : 'hover:bg-[var(--zapp-surface-2)]'
                      }`}
                    >
                      <ZappStickerArt
                        stickerId={stk.id}
                        label={stk.label}
                        size={74}
                        className="w-full h-full"
                      />
                      {stk.renderer === 'webp_3d' && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-1 left-1 px-1 rounded bg-slate-950/75 text-[8px] font-black text-cyan-300"
                        >
                          3D
                        </span>
                      )}
                      {(editFavMode || isFav) && collection !== 'favorites' && (
                        <Star
                          className={`w-3.5 h-3.5 absolute top-1 right-1 ${
                            isFav
                              ? 'text-amber-400 fill-amber-400 drop-shadow'
                              : 'text-[var(--zapp-text-muted)]/45'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {stickerResult.hasMore && (
                <button
                  type="button"
                  onClick={() => setStickerPage((p) => p + 1)}
                  className="w-full py-1.5 rounded-xl border border-[var(--zapp-border)] text-xs font-semibold text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-surface-2)] transition"
                >
                  Load more ({stickerResult.total - stickerResult.items.length} left)
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Preview-Before-Send Bar */}
      {previewItem && (
        <div className="px-3 py-2 border-t border-[var(--zapp-border)] bg-[var(--zapp-surface-2)]/90 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
            {previewItem.kind === 'emoji' ? (
              <ZappEmojiIcon
                emojiId={previewItem.entry.id}
                size={40}
                preferFullRes
              />
            ) : (
              <ZappStickerArt
                stickerId={previewItem.meta.stickerId}
                customImageUrl={previewItem.meta.imageDataUrl}
                label={previewItem.meta.label}
                size={44}
                preferFullRes
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">
              {previewItem.kind === 'emoji' ? previewItem.entry.label : previewItem.meta.label}
            </p>
            <p className="text-[10px] text-[var(--zapp-text-muted)] truncate">
              {previewItem.kind === 'emoji'
                ? `${previewItem.entry.renderer === 'webp_3d' ? '3D WebP' : 'Classic SVG'} · ${previewItem.entry.token}`
                : `${previewItem.rendererLabel} · Pack: ${previewItem.meta.packId}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (previewItem.kind === 'emoji') {
                  setFavEmojiIds(toggleFavoriteZappEmoji(previewItem.entry.id));
                } else {
                  setFavStickerIds(toggleFavoriteStickerId(previewItem.meta.stickerId));
                }
              }}
              aria-label="Toggle favorite"
              className="w-8 h-8 rounded-lg border border-[var(--zapp-border)] flex items-center justify-center hover:bg-[var(--zapp-surface)]"
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  (previewItem.kind === 'emoji'
                    ? favEmojiIds.includes(previewItem.entry.id)
                    : favStickerIds.includes(previewItem.meta.stickerId))
                    ? 'text-amber-400 fill-amber-400'
                    : 'text-[var(--zapp-text-muted)]'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => {
                if (previewItem.kind === 'emoji') {
                  commitEmoji(previewItem.entry);
                  setPreviewItem(null);
                } else {
                  commitSticker(previewItem.meta);
                }
              }}
              className="h-8 px-3 rounded-lg zapp-accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 active:scale-95 transition"
            >
              <Send className="w-3 h-3" />
              {previewItem.kind === 'emoji' ? 'Insert' : 'Send'}
            </button>
          </div>
        </div>
      )}

      {/* Honest Catalog Readiness Footer */}
      <div className="px-3 py-1.5 border-t border-[var(--zapp-border)]/60 bg-[var(--zapp-surface)]/80 flex items-center justify-between gap-2 text-[10px] text-[var(--zapp-text-muted)]">
        <span className="truncate">
          {activeStats.totalAvailableCount} ready ({activeStats.generatedRasterCount} 3D WebP ·{' '}
          {activeStats.legacySvgCount} Classic)
        </span>
        <span className="shrink-0 tabular-nums">
          {activeStats.remainingPlannedCount.toLocaleString()} planned
        </span>
      </div>
    </div>
  );
};
