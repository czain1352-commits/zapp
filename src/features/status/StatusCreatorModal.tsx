import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Loader2,
  Palette,
  Send,
  Shield,
  Smile,
  Sparkles,
  Type,
  Upload,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AppUser,
  StatusCropConfig,
  StatusItem,
  StatusPrivacySettings,
  StatusTextStyle,
  StatusType,
} from '../../models/types';
import {
  getStatusGradient,
  getStatusTextStyleClass,
  sanitizeCropConfig,
  STATUS_GRADIENTS,
  STATUS_TEXT_STYLES,
  validateStatusMediaFile,
} from '../../services/statusPolicy';
import { publishStatus } from '../../services/statusService';
import { STUDIO_EMOJIS } from '../chat/catalog/emojiCatalog';
import { STUDIO_STICKERS } from '../chat/catalog/stickerCatalog';
import { ZappEmojiIcon } from '../chat/ZappEmojiRenderer';
import { ZappStickerArt } from '../chat/zappStickers';
import { StatusPrivacyModal } from './StatusPrivacyModal';
import { NeonPillButton } from '../../components/ui';

interface StatusCreatorModalProps {
  currentUser: AppUser;
  friends: AppUser[];
  blockedUids: Set<string>;
  defaultPrivacy: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>;
  onSaveDefaultPrivacy: (
    next: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>,
  ) => Promise<void>;
  onCreated: (item: StatusItem) => void;
  onClose: () => void;
}

const MODE_TABS: Array<{
  id: StatusType;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'photo', label: 'Photo', Icon: ImageIcon },
  { id: 'video', label: 'Video', Icon: Video },
  { id: 'text', label: 'Text', Icon: Type },
  { id: 'gradient', label: 'Gradient', Icon: Palette },
  { id: 'emoji', label: 'Emoji', Icon: Smile },
  { id: 'sticker', label: 'Sticker', Icon: Sparkles },
];

export const StatusCreatorModal: React.FC<StatusCreatorModalProps> = ({
  currentUser,
  friends,
  blockedUids,
  defaultPrivacy,
  onSaveDefaultPrivacy,
  onCreated,
  onClose,
}) => {
  const [statusType, setStatusType] = useState<StatusType>('text');
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [textStyle, setTextStyle] = useState<StatusTextStyle>('bold');
  const [gradientId, setGradientId] = useState(STATUS_GRADIENTS[1].id);
  const [emojiId, setEmojiId] = useState<string>('');
  const [stickerId, setStickerId] = useState<string>('');
  const [overlayEmojiIds, setOverlayEmojiIds] = useState<string[]>([]);
  const [overlayStickerIds, setOverlayStickerIds] = useState<string[]>([]);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState('');
  const [crop, setCrop] = useState<StatusCropConfig>({ x: 50, y: 50, scale: 1 });
  const [privacy, setPrivacy] = useState(defaultPrivacy);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showDefaultPrivacyModal, setShowDefaultPrivacyModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 50,
    origY: 50,
  });

  // Prefer verified 3D WebP studio assets first, falling back to full catalog
  const emojiChoices = useMemo(() => {
    const generated = STUDIO_EMOJIS.filter((e) => e.status === 'generated');
    const pool = generated.length > 0 ? [...generated, ...STUDIO_EMOJIS.filter((e) => e.status !== 'generated')] : STUDIO_EMOJIS;
    return pool.slice(0, 60);
  }, []);

  const stickerChoices = useMemo(() => {
    const generated = STUDIO_STICKERS.filter((s) => s.status === 'generated');
    const pool = generated.length > 0 ? [...generated, ...STUDIO_STICKERS.filter((s) => s.status !== 'generated')] : STUDIO_STICKERS;
    return pool.slice(0, 48);
  }, []);

  useEffect(() => {
    if (!emojiId && emojiChoices[0]) setEmojiId(emojiChoices[0].id);
  }, [emojiId, emojiChoices]);

  useEffect(() => {
    if (!stickerId && stickerChoices[0]) setStickerId(stickerChoices[0].id);
  }, [stickerId, stickerChoices]);

  useEffect(() => {
    return () => {
      if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl);
    };
  }, [mediaPreviewUrl]);

  const activeGradient = getStatusGradient(gradientId);
  const activeSticker = stickerChoices.find((s) => s.id === stickerId);

  const handleSelectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validation = validateStatusMediaFile(file);
    if (!validation.valid || !validation.kind) {
      setError(validation.error || 'Unsupported media file.');
      return;
    }
    setError('');
    if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl);
    setMediaFile(file);
    setMediaPreviewUrl(URL.createObjectURL(file));
    setStatusType(validation.kind);
    setCrop({ x: 50, y: 50, scale: 1 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (statusType !== 'photo' || !mediaPreviewUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: crop.x,
      origY: crop.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = (e.clientX - dragRef.current.startX) * -0.25;
    const dy = (e.clientY - dragRef.current.startY) * -0.25;
    setCrop((prev) =>
      sanitizeCropConfig({
        ...prev,
        x: dragRef.current.origX + dx,
        y: dragRef.current.origY + dy,
      }),
    );
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const toggleOverlayEmoji = (id: string) => {
    setOverlayEmojiIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 6),
    );
  };

  const toggleOverlaySticker = (id: string) => {
    setOverlayStickerIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 2),
    );
  };

  const handlePublish = async () => {
    setError('');
    if ((statusType === 'photo' || statusType === 'video') && !mediaFile) {
      setError(`Choose a ${statusType} first.`);
      return;
    }
    if ((statusType === 'text' || statusType === 'gradient') && !text.trim()) {
      setError('Write something for your status.');
      return;
    }
    setUploading(true);
    setProgress(5);
    try {
      const created = await publishStatus({
        currentUser,
        acceptedFriends: friends,
        blockedUids,
        type: statusType,
        caption,
        text,
        textStyle,
        background: activeGradient.css,
        emojiId: statusType === 'emoji' ? emojiId : '',
        stickerId: statusType === 'sticker' ? stickerId : '',
        stickerLabel: statusType === 'sticker' ? activeSticker?.label || 'Zapp Sticker' : '',
        overlayEmojiIds,
        overlayStickerIds,
        mediaFile,
        crop,
        privacy,
        onProgress: setProgress,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share status.');
    } finally {
      setUploading(false);
    }
  };

  const privacyLabel =
    privacy.mode === 'contacts'
      ? 'My Contacts'
      : privacy.mode === 'except'
        ? `Except ${privacy.excludedUids.length}`
        : `Only ${privacy.allowedUids.length}`;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-md p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="zapp-glass-elevated w-full max-w-4xl max-h-[94vh] rounded-3xl flex flex-col overflow-hidden border border-[var(--zapp-border)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--zapp-border)] flex items-center justify-between gap-2 bg-[var(--zapp-surface)]/40">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold tracking-tight truncate text-[var(--zapp-text)]">Create Status</h2>
            <p className="text-[11px] text-[var(--zapp-text-muted)] truncate">
              Visible for 24 hours · End-to-end friend &amp; block privacy
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPrivacyModal(true)}
              className="zapp-pill-secondary px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Shield className="w-3.5 h-3.5 zapp-icon-accent" />
              <span>{privacyLabel}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close status creator"
              className="w-8 h-8 rounded-full zapp-icon-circle flex items-center justify-center text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Strip */}
        <div className="px-4 py-2.5 border-b border-[var(--zapp-border)] flex items-center gap-1.5 overflow-x-auto zapp-no-scrollbar">
          {MODE_TABS.map(({ id, label, Icon }) => {
            const active = statusType === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setStatusType(id);
                  setError('');
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'zapp-pill-primary'
                    : 'zapp-pill-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Body: Live Preview + Controls */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 p-4 sm:p-5">
          {/* Live 9:16 Preview */}
          <div className="flex flex-col items-center justify-center">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative w-full max-w-[270px] aspect-[9/16] rounded-3xl overflow-hidden border border-cyan-400/30 shadow-[0_0_28px_rgba(34,211,238,0.16)] select-none flex flex-col items-center justify-center ${
                statusType === 'photo' && mediaPreviewUrl ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
              style={{
                background:
                  (statusType === 'photo' || statusType === 'video') && mediaPreviewUrl
                    ? '#020617'
                    : activeGradient.css,
              }}
            >
              {statusType === 'photo' && mediaPreviewUrl && (
                <img
                  src={mediaPreviewUrl}
                  alt="Status preview"
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{
                    objectPosition: `${crop.x}% ${crop.y}%`,
                    transform: `scale(${crop.scale})`,
                  }}
                />
              )}

              {statusType === 'video' && mediaPreviewUrl && (
                <video
                  src={mediaPreviewUrl}
                  className="absolute inset-0 w-full h-full object-cover"
                  autoPlay
                  muted
                  loop
                  playsInline
                />
              )}

              {(statusType === 'photo' || statusType === 'video') && !mediaPreviewUrl && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-2 text-white/90 px-4 py-6 rounded-2xl border border-dashed border-white/35 bg-white/10 hover:bg-white/15 transition-colors"
                >
                  <Upload className="w-6 h-6" />
                  <span className="text-xs font-semibold">
                    Tap to choose {statusType}
                  </span>
                </button>
              )}

              {(statusType === 'text' || statusType === 'gradient') && (
                <p
                  className={`px-6 text-center text-xl leading-snug break-words max-h-[65%] overflow-hidden ${getStatusTextStyleClass(
                    textStyle,
                  )}`}
                  style={{ color: activeGradient.textColor }}
                >
                  {text.trim() || 'Share your moment...'}
                </p>
              )}

              {statusType === 'emoji' && emojiId && (
                <div className="flex flex-col items-center gap-3 px-4">
                  <ZappEmojiIcon emojiId={emojiId} size={136} preferFullRes />
                  {text.trim() && (
                    <p
                      className={`text-center text-base leading-snug ${getStatusTextStyleClass(textStyle)}`}
                      style={{ color: activeGradient.textColor }}
                    >
                      {text.trim()}
                    </p>
                  )}
                </div>
              )}

              {statusType === 'sticker' && stickerId && (
                <div className="flex flex-col items-center gap-3 px-4">
                  <ZappStickerArt
                    stickerId={stickerId}
                    label={activeSticker?.label || 'Zapp Sticker'}
                    size={168}
                    preferFullRes
                  />
                  {text.trim() && (
                    <p
                      className={`text-center text-sm leading-snug ${getStatusTextStyleClass(textStyle)}`}
                      style={{ color: activeGradient.textColor }}
                    >
                      {text.trim()}
                    </p>
                  )}
                </div>
              )}

              {/* Overlay Zapp Emojis & Stickers */}
              {(overlayEmojiIds.length > 0 || overlayStickerIds.length > 0) && (
                <div className="pointer-events-none absolute top-4 left-3 right-3 flex flex-wrap items-center justify-center gap-1.5">
                  {overlayEmojiIds.map((id) => (
                    <ZappEmojiIcon key={id} emojiId={id} size={34} />
                  ))}
                  {overlayStickerIds.map((id) => (
                    <ZappStickerArt key={id} stickerId={id} size={50} />
                  ))}
                </div>
              )}

              {/* Caption preview */}
              {caption.trim() && (
                <div className="absolute bottom-3 left-3 right-3 rounded-2xl bg-black/55 backdrop-blur-md px-3 py-2 text-center">
                  <p className="text-[11px] font-medium text-white leading-snug break-words">
                    {caption.trim()}
                  </p>
                </div>
              )}
            </div>

            {statusType === 'photo' && mediaPreviewUrl && (
              <p className="text-[11px] text-[var(--zapp-muted)] mt-2">
                Drag preview to reposition · use slider to zoom
              </p>
            )}
          </div>

          {/* Right Controls */}
          <div className="space-y-4 min-w-0">
            <input
              ref={fileInputRef}
              type="file"
              accept={statusType === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic'}
              onChange={handleSelectFile}
              className="hidden"
            />

            {(statusType === 'photo' || statusType === 'video') && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="zapp-pill-secondary w-full px-4 py-2.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
                >
                  <Upload className="w-4 h-4 zapp-icon-accent" />
                  {mediaFile ? `Replace ${statusType} (${mediaFile.name})` : `Upload ${statusType}`}
                </button>

                {statusType === 'photo' && mediaPreviewUrl && (
                  <div className="zapp-glass p-3.5 rounded-2xl border border-[var(--zapp-border)] space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <ZoomIn className="w-3.5 h-3.5 zapp-icon-accent" /> Zoom &amp; Crop
                      </span>
                      <span className="tabular-nums text-[var(--zapp-text-muted)]">
                        {crop.scale.toFixed(2)}×
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ZoomOut className="w-3.5 h-3.5 text-[var(--zapp-muted)]" />
                      <input
                        type="range"
                        min={1}
                        max={2.6}
                        step={0.05}
                        value={crop.scale}
                        onChange={(e) =>
                          setCrop((prev) =>
                            sanitizeCropConfig({ ...prev, scale: Number(e.target.value) }),
                          )
                        }
                        className="flex-1 accent-[var(--zapp-accent)]"
                      />
                      <ZoomIn className="w-3.5 h-3.5 text-[var(--zapp-muted)]" />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Text & Style for non-media types */}
            {statusType !== 'photo' && statusType !== 'video' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold">
                  {statusType === 'text' || statusType === 'gradient'
                    ? 'Status text'
                    : 'Headline text (optional)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write something expressive..."
                  className="zapp-input w-full px-3.5 py-2.5 rounded-2xl text-xs resize-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_TEXT_STYLES.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => setTextStyle(style.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition ${
                        textStyle === style.id
                          ? 'zapp-pill-primary'
                          : 'zapp-pill-secondary'
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Gradient / Background Picker */}
            {statusType !== 'photo' && statusType !== 'video' && (
              <div className="space-y-2">
                <span className="text-xs font-semibold">Background</span>
                <div className="grid grid-cols-4 gap-2">
                  {STATUS_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGradientId(g.id)}
                      className={`h-9 rounded-xl border-2 transition-transform active:scale-95 ${
                        gradientId === g.id ? 'border-white scale-[1.03]' : 'border-transparent'
                      }`}
                      style={{ background: g.css }}
                      title={g.label}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Main Zapp Emoji Selector */}
            {statusType === 'emoji' && (
              <div className="space-y-2">
                <span className="text-xs font-semibold">Choose Zapp Emoji</span>
                <div className="grid grid-cols-6 gap-1.5 max-h-40 overflow-y-auto p-1 zapp-surface rounded-2xl border">
                  {emojiChoices.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setEmojiId(e.id)}
                      className={`p-1.5 rounded-xl flex items-center justify-center transition-all ${
                        emojiId === e.id
                          ? 'bg-[var(--zapp-accent-soft)] ring-2 ring-[var(--zapp-accent)]'
                          : 'hover:bg-[var(--zapp-card-hover)]'
                      }`}
                      title={e.label}
                    >
                      <ZappEmojiIcon emojiId={e.id} size={32} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Main Zapp Sticker Selector */}
            {statusType === 'sticker' && (
              <div className="space-y-2">
                <span className="text-xs font-semibold">Choose Zapp Sticker</span>
                <div className="grid grid-cols-4 gap-2 max-h-44 overflow-y-auto p-1.5 zapp-surface rounded-2xl border">
                  {stickerChoices.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStickerId(s.id)}
                      className={`p-1.5 rounded-xl flex items-center justify-center transition-all ${
                        stickerId === s.id
                          ? 'bg-[var(--zapp-accent-soft)] ring-2 ring-[var(--zapp-accent)]'
                          : 'hover:bg-[var(--zapp-card-hover)]'
                      }`}
                      title={s.label}
                    >
                      <ZappStickerArt stickerId={s.id} label={s.label} size={48} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Optional Caption */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">Caption (optional)</label>
              <input
                type="text"
                maxLength={240}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a short caption..."
                className="zapp-input w-full px-4 py-2.5 rounded-full text-xs"
              />
            </div>

            {/* Overlay Emojis & Stickers */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Add Zapp Emojis / Stickers</span>
                {(overlayEmojiIds.length > 0 || overlayStickerIds.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOverlayEmojiIds([]);
                      setOverlayStickerIds([]);
                    }}
                    className="text-[11px] font-semibold zapp-icon-accent hover:underline"
                  >
                    Clear overlays
                  </button>
                )}
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {emojiChoices.slice(0, 18).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => toggleOverlayEmoji(e.id)}
                    className={`p-1 rounded-lg shrink-0 border transition-colors ${
                      overlayEmojiIds.includes(e.id)
                        ? 'border-[var(--zapp-accent)] bg-[var(--zapp-accent-soft)]'
                        : 'border-transparent hover:bg-[var(--zapp-card-hover)]'
                    }`}
                  >
                    <ZappEmojiIcon emojiId={e.id} size={26} />
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {stickerChoices.slice(0, 12).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleOverlaySticker(s.id)}
                    className={`p-1 rounded-lg shrink-0 border transition-colors ${
                      overlayStickerIds.includes(s.id)
                        ? 'border-[var(--zapp-accent)] bg-[var(--zapp-accent-soft)]'
                        : 'border-transparent hover:bg-[var(--zapp-card-hover)]'
                    }`}
                  >
                    <ZappStickerArt stickerId={s.id} label={s.label} size={34} />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowDefaultPrivacyModal(true)}
              className="w-full zapp-glass px-3.5 py-2.5 rounded-2xl border border-[var(--zapp-border)] flex items-center justify-between text-[11px] hover:border-[var(--zapp-accent)]/40 transition"
            >
              <span className="inline-flex items-center gap-2 text-[var(--zapp-text-muted)]">
                <Shield className="w-3.5 h-3.5 zapp-icon-accent" />
                <span>
                  This status: <strong className="text-[var(--zapp-text)]">{privacyLabel}</strong>
                </span>
              </span>
              <span className="font-semibold zapp-icon-accent">Default privacy</span>
            </button>

            {error && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--zapp-border)] bg-[var(--zapp-surface)]/45 flex items-center justify-between gap-3">
          <div className="text-[11px] text-[var(--zapp-text-muted)] truncate">
            {uploading ? `Publishing status... ${progress}%` : 'Expires automatically after 24 hours'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <NeonPillButton
              variant="secondary"
              size="sm"
              disabled={uploading}
              onClick={onClose}
            >
              Cancel
            </NeonPillButton>
            <NeonPillButton
              variant="primary"
              size="sm"
              loading={uploading}
              leadingIcon={<Send className="w-3.5 h-3.5" />}
              onClick={handlePublish}
            >
              Share Status
            </NeonPillButton>
          </div>
        </div>
      </div>

      {showPrivacyModal && (
        <StatusPrivacyModal
          title="Audience for This Status"
          subtitle="Applies only to the status you are creating right now."
          friends={friends}
          blockedUids={blockedUids}
          initial={privacy}
          onSave={(next) => {
            setPrivacy(next);
          }}
          onClose={() => setShowPrivacyModal(false)}
        />
      )}

      {showDefaultPrivacyModal && (
        <StatusPrivacyModal
          title="Default Status Privacy"
          subtitle="Used automatically for future statuses you publish."
          friends={friends}
          blockedUids={blockedUids}
          initial={defaultPrivacy}
          onSave={async (next) => {
            await onSaveDefaultPrivacy(next);
            setPrivacy(next);
          }}
          onClose={() => setShowDefaultPrivacyModal(false)}
        />
      )}
    </div>
  );
};
