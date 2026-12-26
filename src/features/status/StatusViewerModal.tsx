import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Loader2,
  Pause,
  Send,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AppUser,
  StatusAuthorGroup,
  StatusInteraction,
  StatusItem,
  StatusPrivacySettings,
  StatusViewRecord,
} from '../../models/types';
import {
  formatStatusAge,
  getStatusGradient,
  getStatusTextStyleClass,
} from '../../services/statusPolicy';
import {
  deleteStatusItem,
  fetchStatusInteractions,
  fetchStatusViews,
  recordStatusView,
  resolveStatusMediaUrl,
  sendStatusReaction,
  sendStatusReply,
  updateStatusItemPrivacy,
} from '../../services/statusService';
import { STUDIO_EMOJIS } from '../chat/catalog/emojiCatalog';
import { ZappEmojiIcon } from '../chat/ZappEmojiRenderer';
import { ZappStickerArt } from '../chat/zappStickers';
import { StatusPrivacyModal } from './StatusPrivacyModal';

interface StatusViewerModalProps {
  groups: StatusAuthorGroup[];
  initialGroupIndex: number;
  currentUser: AppUser;
  friends: AppUser[];
  blockedUids: Set<string>;
  defaultPrivacy: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>;
  onStatusSeen: (statusId: string) => void;
  onStatusDeleted: (statusId: string) => void;
  onStatusUpdated: (updated: StatusItem) => void;
  onOpenReplyChat?: (chatId: string, ownerUid: string) => void;
  onNotify?: (message: string) => void;
  onClose: () => void;
}

const DEFAULT_DURATION_MS = 5500;

export const StatusViewerModal: React.FC<StatusViewerModalProps> = ({
  groups,
  initialGroupIndex,
  currentUser,
  friends,
  blockedUids,
  defaultPrivacy,
  onStatusSeen,
  onStatusDeleted,
  onStatusUpdated,
  onOpenReplyChat,
  onNotify,
  onClose,
}) => {
  const [groupIdx, setGroupIdx] = useState(Math.max(0, Math.min(groups.length - 1, initialGroupIndex)));
  const [itemIdx, setItemIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [showOwnerSheet, setShowOwnerSheet] = useState(false);
  const [views, setViews] = useState<StatusViewRecord[]>([]);
  const [interactions, setInteractions] = useState<StatusInteraction[]>([]);
  const [ownerLoading, setOwnerLoading] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [videoDurationMs, setVideoDurationMs] = useState(12000);

  const touchStartRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const isHoldingRef = useRef(false);

  const activeGroup = groups[groupIdx];
  const activeItem = activeGroup?.items[itemIdx];
  const isOwner = Boolean(activeItem && activeItem.ownerUid === currentUser.uid);

  const quickReactions = useMemo(() => {
    const generated = STUDIO_EMOJIS.filter((e) => e.status === 'generated');
    const pool = generated.length >= 6 ? generated : STUDIO_EMOJIS;
    return pool.slice(0, 6);
  }, []);

  const goNext = useCallback(() => {
    if (!activeGroup) {
      onClose();
      return;
    }
    if (itemIdx < activeGroup.items.length - 1) {
      setItemIdx((i) => i + 1);
      setProgress(0);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setItemIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [activeGroup, itemIdx, groupIdx, groups.length, onClose]);

  const goPrev = useCallback(() => {
    if (itemIdx > 0) {
      setItemIdx((i) => i - 1);
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setItemIdx(Math.max(0, prevGroup.items.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [itemIdx, groupIdx, groups]);

  // Reset item state when active status changes + record view
  useEffect(() => {
    if (!activeItem) return;
    setProgress(0);
    setConfirmDelete(false);
    setMediaError('');
    setMediaUrl('');

    if (!isOwner) {
      onStatusSeen(activeItem.id);
      void recordStatusView(activeItem, currentUser);
    } else if (showOwnerSheet) {
      setOwnerLoading(true);
      void Promise.all([
        fetchStatusViews(activeItem.id).catch(() => []),
        fetchStatusInteractions(activeItem.id, currentUser.uid, true).catch(() => []),
      ]).then(([v, inter]) => {
        setViews(v);
        setInteractions(inter);
        setOwnerLoading(false);
      });
    }

    if (activeItem.type === 'photo' || activeItem.type === 'video') {
      setMediaLoading(true);
      let cancelled = false;
      resolveStatusMediaUrl(activeItem)
        .then((url) => {
          if (!cancelled) setMediaUrl(url);
        })
        .catch(() => {
          if (!cancelled) setMediaError('Media could not be loaded.');
        })
        .finally(() => {
          if (!cancelled) setMediaLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
    return undefined;
  }, [activeItem?.id, isOwner, showOwnerSheet, currentUser, onStatusSeen]);

  // Auto-progression timer
  const durationMs = activeItem?.type === 'video' ? videoDurationMs : DEFAULT_DURATION_MS;
  useEffect(() => {
    if (!activeItem || paused || showOwnerSheet || showPrivacyModal) return;
    const tickMs = 60;
    const step = (tickMs / Math.max(1500, durationMs)) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          window.clearInterval(timer);
          goNext();
          return 100;
        }
        return prev + step;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [activeItem?.id, paused, showOwnerSheet, showPrivacyModal, durationMs, goNext]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, onClose]);

  const openOwnerInsights = () => {
    if (!activeItem || !isOwner) return;
    setShowOwnerSheet(true);
    setOwnerLoading(true);
    void Promise.all([
      fetchStatusViews(activeItem.id).catch(() => []),
      fetchStatusInteractions(activeItem.id, currentUser.uid, true).catch(() => []),
    ]).then(([v, inter]) => {
      setViews(v);
      setInteractions(inter);
      setOwnerLoading(false);
    });
  };

  const handleReact = async (emojiId: string, label: string) => {
    if (!activeItem || isOwner) return;
    try {
      await sendStatusReaction({
        status: activeItem,
        actor: currentUser,
        emojiToken: `:z_${emojiId}:`,
        emojiLabel: label,
      });
      onNotify?.(`Reacted ${label} to status`);
    } catch {
      onNotify?.('Could not send reaction.');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || isOwner || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const chatId = await sendStatusReply({
        status: activeItem,
        actor: currentUser,
        replyText,
      });
      setReplyText('');
      onNotify?.('Reply sent in private chat.');
      onOpenReplyChat?.(chatId, activeItem.ownerUid);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDelete = async () => {
    if (!activeItem || !isOwner) return;
    setDeleting(true);
    try {
      await deleteStatusItem(activeItem);
      onStatusDeleted(activeItem.id);
      onNotify?.('Status deleted.');
      onClose();
    } catch {
      onNotify?.('Could not delete status.');
    } finally {
      setDeleting(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, ts: Date.now() };
    isHoldingRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      isHoldingRef.current = true;
      setPaused(true);
    }, 180);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (isHoldingRef.current) {
      setPaused(false);
      isHoldingRef.current = false;
      touchStartRef.current = null;
      return;
    }
    const start = touchStartRef.current;
    const t = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !t) return;

    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (dy > 90 && Math.abs(dx) < 80) {
      onClose();
      return;
    }
    if (Math.abs(dx) > 65 && Math.abs(dy) < 80) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  if (!activeGroup || !activeItem) return null;

  const gradient = getStatusGradient(activeItem.background);

  return (
    <div
      className="fixed inset-0 z-[125] bg-black flex items-center justify-center select-none"
      onClick={onClose}
    >
      {/* Desktop Prev/Next arrows */}
      {groupIdx > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          aria-label="Previous story"
          className="hidden sm:flex absolute left-4 lg:left-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center backdrop-blur-md transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}
      {groupIdx < groups.length - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          aria-label="Next story"
          className="hidden sm:flex absolute right-4 lg:right-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center backdrop-blur-md transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}

      {/* Story Card */}
      <div
        className="relative w-full h-full sm:w-[410px] sm:h-[90vh] sm:max-h-[820px] sm:rounded-3xl overflow-hidden flex flex-col shadow-[0_0_40px_rgba(34,211,238,0.18)] sm:border sm:border-cyan-400/25"
        style={{
          background:
            activeItem.type === 'photo' || activeItem.type === 'video' ? '#020617' : gradient.css,
        }}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onPointerDown={() => {
          holdTimerRef.current = window.setTimeout(() => {
            isHoldingRef.current = true;
            setPaused(true);
          }, 220);
        }}
        onPointerUp={() => {
          if (holdTimerRef.current) {
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          if (isHoldingRef.current) {
            setPaused(false);
            isHoldingRef.current = false;
          }
        }}
      >
        {/* Top Segmented Progress Bars + Header */}
        <div className="relative z-20 px-3 pt-3 pb-2.5 bg-gradient-to-b from-black/70 via-black/35 to-transparent space-y-2.5">
          <div className="flex items-center gap-1.5">
            {activeGroup.items.map((item, idx) => {
              const fill = idx < itemIdx ? 100 : idx === itemIdx ? progress : 0;
              return (
                <div key={item.id} className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-300 to-teal-300 shadow-[0_0_8px_rgba(34,211,238,0.75)] transition-[width] duration-75 ease-linear"
                    style={{ width: `${fill}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-full bg-black/35 backdrop-blur-md border border-white/15">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserAvatar photoUrl={activeGroup.author.photoUrl} name={activeGroup.author.displayName} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {isOwner ? 'My Story' : activeGroup.author.displayName}
                </p>
                <p className="text-[10px] text-white/75 truncate">
                  {formatStatusAge(activeItem.createdAtMs)}
                  {isOwner ? ` · ${activeItem.privacyMode === 'contacts' ? 'My Contacts' : activeItem.privacyMode === 'except' ? 'Custom Except' : 'Only Selected'}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {paused && (
                <span className="p-1.5 rounded-full bg-cyan-400/20 text-cyan-200">
                  <Pause className="w-3 h-3" />
                </span>
              )}
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume story' : 'Pause story'}
                className="px-2.5 py-1 rounded-full bg-white/10 text-white/90 hover:bg-white/20 transition-colors text-[11px] font-semibold"
              >
                {paused ? 'Play' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Center Content + Tap zones */}
        <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
          {activeItem.type === 'photo' && (
            <>
              {mediaLoading && <Loader2 className="w-8 h-8 text-white animate-spin" />}
              {mediaError && <p className="text-xs text-white/80 px-6 text-center">{mediaError}</p>}
              {mediaUrl && (
                <img
                  src={mediaUrl}
                  alt={activeItem.caption || 'Status photo'}
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{
                    objectPosition: `${activeItem.cropX}% ${activeItem.cropY}%`,
                    transform: `scale(${activeItem.cropScale || 1})`,
                  }}
                />
              )}
            </>
          )}

          {activeItem.type === 'video' && (
            <>
              {mediaLoading && <Loader2 className="w-8 h-8 text-white animate-spin" />}
              {mediaError && <p className="text-xs text-white/80 px-6 text-center">{mediaError}</p>}
              {mediaUrl && (
                <video
                  src={mediaUrl}
                  autoPlay={!paused}
                  playsInline
                  controls={false}
                  className="absolute inset-0 w-full h-full object-cover"
                  onLoadedMetadata={(e) => {
                    const d = (e.currentTarget.duration || 10) * 1000;
                    setVideoDurationMs(Math.max(3000, Math.min(60000, d)));
                  }}
                  onEnded={goNext}
                />
              )}
            </>
          )}

          {(activeItem.type === 'text' || activeItem.type === 'gradient') && (
            <p
              className={`px-7 text-center text-2xl leading-snug break-words ${getStatusTextStyleClass(
                activeItem.textStyle,
              )}`}
              style={{ color: gradient.textColor }}
            >
              {activeItem.text}
            </p>
          )}

          {activeItem.type === 'emoji' && activeItem.emojiId && (
            <div className="flex flex-col items-center gap-4 px-6">
              <ZappEmojiIcon emojiId={activeItem.emojiId} size={172} preferFullRes />
              {activeItem.text && (
                <p
                  className={`text-center text-xl leading-snug ${getStatusTextStyleClass(
                    activeItem.textStyle,
                  )}`}
                  style={{ color: gradient.textColor }}
                >
                  {activeItem.text}
                </p>
              )}
            </div>
          )}

          {activeItem.type === 'sticker' && activeItem.stickerId && (
            <div className="flex flex-col items-center gap-4 px-6">
              <ZappStickerArt
                stickerId={activeItem.stickerId}
                label={activeItem.stickerLabel || 'Zapp Sticker'}
                size={210}
                preferFullRes
              />
              {activeItem.text && (
                <p
                  className={`text-center text-lg leading-snug ${getStatusTextStyleClass(
                    activeItem.textStyle,
                  )}`}
                  style={{ color: gradient.textColor }}
                >
                  {activeItem.text}
                </p>
              )}
            </div>
          )}

          {/* Overlay Emojis & Stickers */}
          {(activeItem.overlayEmojiIds.length > 0 || activeItem.overlayStickerIds.length > 0) && (
            <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-center justify-center gap-2 z-10">
              {activeItem.overlayEmojiIds.map((id) => (
                <ZappEmojiIcon key={id} emojiId={id} size={42} />
              ))}
              {activeItem.overlayStickerIds.map((id) => (
                <ZappStickerArt key={id} stickerId={id} size={62} />
              ))}
            </div>
          )}

          {/* Left/Right Tap Navigation */}
          <button
            type="button"
            aria-label="Previous"
            onClick={goPrev}
            className="absolute inset-y-0 left-0 w-[34%] z-10 cursor-pointer"
          />
          <button
            type="button"
            aria-label="Next"
            onClick={goNext}
            className="absolute inset-y-0 right-0 w-[66%] z-10 cursor-pointer"
          />

          {/* Caption Overlay */}
          {activeItem.caption && (
            <div className="absolute bottom-3 left-4 right-4 z-10 rounded-2xl bg-black/55 backdrop-blur-md px-4 py-2.5 text-center pointer-events-none">
              <p className="text-xs font-medium text-white leading-snug break-words">
                {activeItem.caption}
              </p>
            </div>
          )}
        </div>

        {/* Bottom Controls: Owner bar vs Viewer reaction/reply bar */}
        <div className="relative z-20 px-3 pt-2 pb-4 bg-gradient-to-t from-black/80 via-black/45 to-transparent space-y-2.5">
          {isOwner ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={openOwnerInsights}
                className="flex-1 py-2.5 px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 backdrop-blur-md transition-colors"
              >
                <Eye className="w-4 h-4 text-cyan-300" />
                Views &amp; Activity
              </button>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(true)}
                aria-label="Edit status privacy"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-colors"
              >
                <Shield className="w-4 h-4" />
              </button>
              {confirmDelete ? (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="px-3.5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  Confirm
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete status"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-rose-600/80 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/40 border border-white/15 backdrop-blur-md">
                  {quickReactions.map((emoji) => (
                    <button
                      key={emoji.id}
                      type="button"
                      onClick={() => handleReact(emoji.id, emoji.label)}
                      title={`React: ${emoji.label}`}
                      className="p-1 rounded-full hover:bg-white/20 transition-transform active:scale-125"
                    >
                      <ZappEmojiIcon emojiId={emoji.id} size={26} />
                    </button>
                  ))}
                </div>
              </div>
              <form onSubmit={handleSendReply} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={240}
                  value={replyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${activeGroup.author.displayName}...`}
                  className="flex-1 bg-black/40 border border-white/25 rounded-full px-4 py-2.5 text-xs text-white placeholder:text-white/65 focus:outline-none focus:border-cyan-300/70 backdrop-blur-md"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  aria-label="Send reply"
                  className="w-10 h-10 rounded-full zapp-pill-primary flex items-center justify-center shrink-0 disabled:opacity-45"
                >
                  {sendingReply ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </>
          )}
        </div>

        {/* Owner Insights Drawer (Strictly Private to Status Owner) */}
        {isOwner && showOwnerSheet && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[68%] zapp-glass-elevated rounded-t-3xl border-t border-[var(--zapp-border)] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[var(--zapp-border)] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--zapp-text)]">Status Activity (Private)</h3>
                <p className="text-[11px] text-[var(--zapp-text-muted)]">
                  {views.length} {views.length === 1 ? 'view' : 'views'} · {interactions.length}{' '}
                  {interactions.length === 1 ? 'interaction' : 'interactions'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOwnerSheet(false)}
                aria-label="Close activity sheet"
                className="p-2 rounded-xl text-[var(--zapp-muted)] hover:bg-[var(--zapp-card-hover)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {ownerLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin zapp-icon-accent" />
                </div>
              ) : (
                <>
                  {interactions.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--zapp-muted)] flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5" /> Reactions &amp; Replies
                      </p>
                      {interactions.map((inter) => {
                        const zMatch = inter.emoji.match(/^:z_([a-zA-Z0-9_]+):$/);
                        return (
                          <div
                            key={inter.id}
                            className="zapp-surface px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{inter.actorName}</p>
                              <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                                {inter.kind === 'reply' ? inter.text : 'Reacted to your status'}
                              </p>
                            </div>
                            {inter.kind === 'reaction' && (
                              zMatch ? (
                                <ZappEmojiIcon emojiId={zMatch[1]} size={26} />
                              ) : (
                                <span className="text-lg">{inter.emoji}</span>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--zapp-muted)] flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5" /> Viewed By
                    </p>
                    {views.length === 0 ? (
                      <p className="text-xs text-[var(--zapp-muted)] py-3 text-center">
                        No views yet. Only you can see this list.
                      </p>
                    ) : (
                      views.map((v) => (
                        <div
                          key={v.viewerUid}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-[var(--zapp-card-hover)]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              photoUrl={v.viewerPhotoUrl}
                              name={v.viewerName}
                              size="sm"
                            />
                            <span className="text-xs font-semibold truncate">{v.viewerName}</span>
                          </div>
                          <span className="text-[11px] text-[var(--zapp-muted)] shrink-0">
                            {formatStatusAge(v.viewedAtMs)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {showPrivacyModal && isOwner && (
        <StatusPrivacyModal
          title="Update Status Audience"
          subtitle="Immediately changes who can view this status."
          friends={friends}
          blockedUids={blockedUids}
          initial={{
            mode: activeItem.privacyMode,
            excludedUids: defaultPrivacy.excludedUids,
            allowedUids:
              activeItem.privacyMode === 'only' ? activeItem.audienceUids : defaultPrivacy.allowedUids,
          }}
          onSave={async (next) => {
            const updated = await updateStatusItemPrivacy({
              status: activeItem,
              ownerUid: currentUser.uid,
              acceptedFriends: friends,
              blockedUids,
              privacy: next,
            });
            onStatusUpdated(updated);
            onNotify?.('Status privacy updated.');
          }}
          onClose={() => setShowPrivacyModal(false)}
        />
      )}
    </div>
  );
};
