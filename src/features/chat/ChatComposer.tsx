import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Smile,
  X,
} from 'lucide-react';
import {
  ChatAttachment,
  CustomSticker,
  StickerMessageMeta,
  VoiceMessageMeta,
} from '../../models/types';
import {
  compressImageSmart,
  extractVideoMetadata,
  inferAttachmentKind,
  MediaScopeType,
  uploadPrivateMedia,
  validateChatUploadFile,
} from '../../services/chatMediaService';
import { subscribeCustomStickers } from '../../services/stickerService';
import { loadCommSettings } from '../../services/commSettingsService';
import { ringtoneService } from '../../services/ringtoneService';
import { ComposerMediaMode, MediaComposerModal } from './MediaComposerModal';
import { RecordedVoicePayload, VoiceRecorderControl } from './VoiceRecorderBar';
import type { PickerTab } from './EmojiStickerPicker';
import { useZappTheme } from '../../theme/ThemeProvider';

const loadEmojiStickerPicker = () =>
  import('./EmojiStickerPicker').then((m) => ({ default: m.EmojiStickerPicker }));

const EmojiStickerPicker = React.lazy(loadEmojiStickerPicker);

interface ChatComposerProps {
  currentUid: string;
  scopeType: MediaScopeType;
  scopeId: string;
  placeholder: string;
  disabled?: boolean;
  onTypingChange?: (isTyping: boolean) => void;
  onSendText: (text: string) => Promise<void>;
  onSendVoice: (voiceMeta: VoiceMessageMeta) => Promise<void>;
  onSendSticker: (stickerMeta: StickerMessageMeta) => Promise<void>;
  onSendMedia: (params: {
    messageType: 'media' | 'file';
    attachments: ChatAttachment[];
    caption: string;
  }) => Promise<void>;
  onNotice?: (message: string) => void;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  currentUid,
  scopeType,
  scopeId,
  placeholder,
  disabled,
  onTypingChange,
  onSendText,
  onSendVoice,
  onSendSticker,
  onSendMedia,
  onNotice,
}) => {
  const { isMaterialSkin, activeMaterial } = useZappTheme();
  const [text, setText] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [pickerTab, setPickerTab] = useState<PickerTab | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);

  // Media preview modal state
  const [pendingMode, setPendingMode] = useState<ComposerMediaMode | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const [voiceUploadProgress, setVoiceUploadProgress] = useState(0);
  const [voiceUploadError, setVoiceUploadError] = useState('');
  const [voiceUploadSuccess, setVoiceUploadSuccess] = useState(false);
  const closeModalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceSuccessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const warm = () => {
      void loadEmojiStickerPicker();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let timer: number | undefined;
    let idleId: number | undefined;
    if (typeof w.requestIdleCallback === 'function') {
      idleId = w.requestIdleCallback(warm, { timeout: 400 });
    } else {
      timer = window.setTimeout(warm, 300);
    }
    return () => {
      if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
      if (closeModalTimerRef.current) clearTimeout(closeModalTimerRef.current);
      if (voiceSuccessTimerRef.current) clearTimeout(voiceSuccessTimerRef.current);
    };
  }, []);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!currentUid) return;
    return subscribeCustomStickers(currentUid, setCustomStickers);
  }, [currentUid]);

  // Close attachment menu when clicking outside
  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [attachMenuOpen]);

  const handleTextChange = (value: string) => {
    setText(value);
    onTypingChange?.(value.trim().length > 0);
  };

  const handleInsertEmoji = (token: string) => {
    const next = text.length > 0 && !text.endsWith(' ') ? `${text} ${token} ` : `${text}${token} `;
    handleTextChange(next.slice(0, 1980));
    inputRef.current?.focus();
  };

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sendingText || disabled) return;
    setSendingText(true);
    setText('');
    onTypingChange?.(false);
    setPickerTab(null);
    try {
      await onSendText(trimmed);
      ringtoneService.playChatSendPop();
    } catch (err) {
      setText(trimmed);
      onNotice?.((err as Error)?.message || 'Could not send message.');
    } finally {
      setSendingText(false);
    }
  };

  const handleSendVoice = async (payload: RecordedVoicePayload) => {
    setVoiceUploading(true);
    setVoiceUploadProgress(10);
    setVoiceUploadError('');
    setVoiceUploadSuccess(false);
    try {
      const ext = payload.mimeType.includes('mp4')
        ? '.m4a'
        : payload.mimeType.includes('ogg')
          ? '.ogg'
          : '.webm';
      const uploaded = await uploadPrivateMedia({
        blob: payload.blob,
        fileName: `zapp-voice-${Date.now()}${ext}`,
        mimeType: payload.mimeType,
        scopeType,
        scopeId,
        ownerUid: currentUid,
        onProgress: setVoiceUploadProgress,
      });
      await onSendVoice({
        mediaId: uploaded.mediaId,
        mimeType: uploaded.mimeType,
        size: uploaded.size,
        durationSec: Math.max(1, Math.min(3600, Math.round(payload.durationSec))),
        waveform: payload.waveform,
      });
      ringtoneService.playChatSendPop();
      setVoiceUploadSuccess(true);
      if (voiceSuccessTimerRef.current) clearTimeout(voiceSuccessTimerRef.current);
      voiceSuccessTimerRef.current = setTimeout(() => setVoiceUploadSuccess(false), 1800);
    } catch (err) {
      const msg = (err as Error)?.message || 'Could not send voice message.';
      setVoiceUploadError(msg);
      onNotice?.(msg);
    } finally {
      setVoiceUploading(false);
      setVoiceUploadProgress(0);
    }
  };

  const handleFilesSelected = (mode: ComposerMediaMode, fileList: FileList | null) => {
    setAttachMenuOpen(false);
    if (!fileList || fileList.length === 0) return;
    const rawFiles = Array.from(fileList);
    const valid: File[] = [];
    for (const f of rawFiles) {
      const check = validateChatUploadFile(f);
      if (!check.valid) {
        onNotice?.(check.error || 'Unsupported file selected.');
        continue;
      }
      valid.push(f);
    }
    if (valid.length === 0) return;
    const limit = mode === 'video' ? 1 : mode === 'photos' ? 6 : 4;
    setUploadError('');
    setUploadSuccess(false);
    setPendingMode(mode);
    setPendingFiles(valid.slice(0, limit));
  };

  const handleSendPendingMedia = async (caption: string) => {
    if (!pendingMode || pendingFiles.length === 0 || uploading) return;
    setUploading(true);
    setUploadProgress(2);
    setUploadError('');
    setUploadSuccess(false);

    try {
      const uploadedAttachments: ChatAttachment[] = [];
      const total = pendingFiles.length;

      for (let i = 0; i < total; i += 1) {
        const file = pendingFiles[i];
        const kind = inferAttachmentKind(file.type, file.name);
        const basePct = Math.round((i / total) * 100);
        const slicePct = Math.round(100 / total);

        let uploadBlob: Blob = file;
        let uploadName = file.name;
        let uploadMime = file.type || 'application/octet-stream';
        let width: number | undefined;
        let height: number | undefined;
        let durationSec: number | undefined;
        let thumbnailDataUrl: string | undefined;

        if (kind === 'image') {
          const comm = loadCommSettings();
          setUploadStatusText(total > 1 ? `Preparing photo ${i + 1} of ${total}...` : 'Preparing photo...');
          try {
            const compressed = await compressImageSmart(file);
            if (comm.autoCompressPhotos) {
              uploadBlob = compressed.blob;
              uploadName = compressed.fileName;
              uploadMime = compressed.mimeType;
            }
            width = compressed.width;
            height = compressed.height;
            thumbnailDataUrl = compressed.thumbnailDataUrl;
          } catch {
            // Fall back to uploading the original file unchanged if browser cannot decode to canvas
          }
        } else if (kind === 'video') {
          setUploadStatusText('Preparing video preview...');
          const meta = await extractVideoMetadata(file);
          width = meta.width;
          height = meta.height;
          durationSec = meta.durationSec;
          thumbnailDataUrl = meta.thumbnailDataUrl || undefined;
        }

        setUploadStatusText(
          total > 1 ? `Uploading ${i + 1} of ${total}...` : `Uploading ${uploadName}...`,
        );

        const uploaded = await uploadPrivateMedia({
          blob: uploadBlob,
          fileName: uploadName,
          mimeType: uploadMime,
          scopeType,
          scopeId,
          ownerUid: currentUid,
          onProgress: (pct) => {
            setUploadProgress(Math.min(99, basePct + Math.round((pct / 100) * slicePct)));
          },
        });

        const att: ChatAttachment = {
          mediaId: uploaded.mediaId,
          kind,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          size: uploaded.size,
          ...(width ? { width } : {}),
          ...(height ? { height } : {}),
          ...(durationSec !== undefined && durationSec > 0 ? { durationSec } : {}),
          ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
        };
        uploadedAttachments.push(att);
      }

      setUploadProgress(100);
      const isMedia = uploadedAttachments.every((a) => a.kind === 'image' || a.kind === 'video');
      await onSendMedia({
        messageType: isMedia ? 'media' : 'file',
        attachments: uploadedAttachments,
        caption,
      });
      ringtoneService.playChatSendPop();

      setUploadSuccess(true);
      if (closeModalTimerRef.current) clearTimeout(closeModalTimerRef.current);
      closeModalTimerRef.current = setTimeout(() => {
        setPendingFiles([]);
        setPendingMode(null);
        setUploadSuccess(false);
        setUploadError('');
      }, 650);
    } catch (err) {
      const msg = (err as Error)?.message || 'Failed to upload media.';
      setUploadError(msg);
      onNotice?.(msg);
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadStatusText('');
    }
  };

  const hasText = text.trim().length > 0;

  return (
    <div
      className={`px-3 sm:px-4 py-2.5 border-t ${isMaterialSkin ? 'wn-composer-shell' : ''}`}
      style={
        isMaterialSkin
          ? undefined
          : {
              backgroundColor: 'var(--zapp-chat-header)',
              borderColor: 'var(--zapp-chat-border)',
            }
      }
    >
      {/* Hidden native file inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        multiple
        onChange={(e) => {
          handleFilesSelected('photos', e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/ogg"
        onChange={(e) => {
          handleFilesSelected('video', e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,.rtf,.json,.zip,.rar,.7z,.mp3,.wav,.m4a,.ogg,.aac,.flac,application/pdf,application/json,audio/*"
        onChange={(e) => {
          handleFilesSelected('file', e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Compact voice upload progress / success / error status */}
      {voiceUploading && (
        <div className="mb-2 px-3 py-1.5 rounded-xl bg-[var(--zapp-surface-2)] border border-[var(--zapp-border)] flex items-center gap-2 text-xs">
          <Loader2 className="w-3.5 h-3.5 animate-spin zapp-accent-text shrink-0" />
          <span className="font-medium">Sending voice message...</span>
          <div className="flex-1 h-1.5 rounded-full bg-[var(--zapp-border)] overflow-hidden">
            <div
              className="h-full zapp-accent-bg transition-all duration-150"
              style={{ width: `${Math.max(10, voiceUploadProgress)}%` }}
            />
          </div>
          <span className="tabular-nums font-semibold zapp-accent-text">{voiceUploadProgress}%</span>
        </div>
      )}

      {!voiceUploading && voiceUploadSuccess && (
        <div className="mb-2 px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Voice message sent!</span>
        </div>
      )}

      {!voiceUploading && voiceUploadError && (
        <div className="mb-2 px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="flex-1 min-w-0">{voiceUploadError}</span>
          <button
            type="button"
            onClick={() => setVoiceUploadError('')}
            aria-label="Dismiss voice upload error"
            className="p-0.5 rounded hover:bg-rose-500/20"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Zapp Emoji & Sticker Picker Panel (lazy-loaded on demand from chat emoji icon) */}
      {pickerTab && (
        <React.Suspense
          fallback={
            <div className="mb-2 h-24 rounded-2xl zapp-card-surface border border-[var(--zapp-border)] flex items-center justify-center text-xs text-[var(--zapp-text-muted)]">
              Loading Zapp Studio...
            </div>
          }
        >
          <EmojiStickerPicker
            currentUid={currentUid}
            initialTab={pickerTab}
            customStickers={customStickers}
            onSelectEmoji={handleInsertEmoji}
            onSelectSticker={(meta) => {
              void onSendSticker(meta)
                .then(() => {
                  ringtoneService.playChatSendPop();
                })
                .catch((err) => {
                  onNotice?.((err as Error)?.message || 'Could not send sticker.');
                });
            }}
            onClose={() => setPickerTab(null)}
          />
        </React.Suspense>
      )}

      {/* Main Composer Row */}
      <form onSubmit={handleSubmitText} className="flex items-center gap-2 relative">
        {!isRecording && (
          <>
            {/* Compact Circular Attachment Menu Trigger */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                disabled={disabled || voiceUploading}
                onClick={() => {
                  setAttachMenuOpen((v) => !v);
                  setPickerTab(null);
                }}
                aria-label="Attach photos, video, or files"
                className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors shrink-0 ${
                  attachMenuOpen
                    ? 'zapp-pill-primary border-transparent rotate-45'
                    : 'zapp-icon-circle text-[var(--zapp-muted)] hover:text-[var(--zapp-accent)]'
                }`}
              >
                <Plus className="w-5 h-5 transition-transform" />
              </button>

              {attachMenuOpen && (
                <div className="bg-[var(--zapp-card)] border border-[var(--zapp-border)] shadow-lg absolute bottom-14 left-0 z-30 w-52 rounded-2xl p-1.5 space-y-0.5 zapp-enter">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold hover:bg-[var(--zapp-card-hover)] transition text-left"
                  >
                    <span className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <ImageIcon className="w-4 h-4" />
                    </span>
                    Photos (Multi)
                  </button>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold hover:bg-[var(--zapp-card-hover)] transition text-left"
                  >
                    <span className="w-8 h-8 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                      <Film className="w-4 h-4" />
                    </span>
                    Video
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold hover:bg-[var(--zapp-card-hover)] transition text-left"
                  >
                    <span className="w-8 h-8 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                      <Paperclip className="w-4 h-4" />
                    </span>
                    Document / Audio
                  </button>
                </div>
              )}
            </div>

            {/* Clean Pill Text Input + Inline Emoji Toggle */}
            <div
              className={`flex-1 flex items-center border rounded-full px-1.5 focus-within:border-[var(--zapp-primary)] focus-within:ring-2 focus-within:ring-[rgba(var(--zapp-primary-rgb),0.18)] transition-colors ${
                isMaterialSkin ? 'wn-composer-pill' : ''
              }`}
              style={
                isMaterialSkin
                  ? undefined
                  : {
                      backgroundColor: 'var(--zapp-chat-input)',
                      borderColor: 'var(--zapp-chat-input-border)',
                      color: 'var(--zapp-chat-input-text)',
                    }
              }
            >
              <button
                type="button"
                disabled={disabled || voiceUploading}
                onClick={() => {
                  setAttachMenuOpen(false);
                  setPickerTab((prev) => (prev ? null : 'emoji'));
                }}
                aria-label="Open Zapp Emojis and Stickers"
                className={`w-9 h-9 rounded-full flex items-center justify-center transition shrink-0 ${
                  pickerTab
                    ? 'bg-[var(--zapp-accent-soft)]'
                    : isMaterialSkin
                      ? 'hover:bg-white/10'
                      : 'opacity-80 hover:opacity-100 hover:bg-[var(--zapp-card-hover)]'
                }`}
                style={
                  isMaterialSkin && activeMaterial
                    ? { color: activeMaterial.preview.highlightColor }
                    : {
                        color: pickerTab ? 'var(--zapp-chat-accent)' : 'var(--zapp-chat-input-text)',
                      }
                }
              >
                <Smile className="w-5 h-5" />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={text}
                disabled={disabled || voiceUploading}
                onChange={(e) => handleTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loadCommSettings().enterToSend) {
                    e.preventDefault();
                  }
                }}
                placeholder={placeholder}
                maxLength={2000}
                className="flex-1 bg-transparent px-2 py-2.5 text-sm outline-none min-w-0 placeholder:opacity-55"
                style={isMaterialSkin ? undefined : { color: 'var(--zapp-chat-input-text)' }}
              />
            </div>
          </>
        )}

        {/* Right Action: Circular Glowing Send when typing, Hold-to-Record Mic when empty */}
        {hasText && !isRecording ? (
          <button
            type="submit"
            disabled={sendingText || disabled}
            aria-label="Send message"
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 hover:brightness-95 active:scale-95 disabled:opacity-40 transition ${
              isMaterialSkin ? 'wn-gold-btn' : ''
            }`}
            style={
              isMaterialSkin
                ? undefined
                : {
                    backgroundColor: 'var(--zapp-chat-out-start)',
                    color: 'var(--zapp-chat-out-text)',
                  }
            }
          >
            <Send className="w-4 h-4" />
          </button>
        ) : (
          <VoiceRecorderControl
            disabled={disabled || voiceUploading}
            onRecordingStateChange={(rec) => {
              setIsRecording(rec);
              if (rec) {
                setPickerTab(null);
                setAttachMenuOpen(false);
              }
            }}
            onSendVoice={handleSendVoice}
            onError={onNotice}
          />
        )}
      </form>

      {/* Media Preview Modal */}
      {pendingMode && pendingFiles.length > 0 && (
        <MediaComposerModal
          mode={pendingMode}
          files={pendingFiles}
          uploading={uploading}
          uploadProgress={uploadProgress}
          uploadStatusText={uploadStatusText}
          uploadError={uploadError}
          uploadSuccess={uploadSuccess}
          onAddMorePhotos={
            pendingMode === 'photos'
              ? (more) => {
                  setUploadError('');
                  setPendingFiles((prev) => [...prev, ...more].slice(0, 6));
                }
              : undefined
          }
          onRemoveFile={(idx) => {
            setUploadError('');
            setPendingFiles((prev) => {
              const next = prev.filter((_, i) => i !== idx);
              if (next.length === 0) setPendingMode(null);
              return next;
            });
          }}
          onSend={(caption) => void handleSendPendingMedia(caption)}
          onCancel={() => {
            if (!uploading) {
              if (closeModalTimerRef.current) clearTimeout(closeModalTimerRef.current);
              setPendingFiles([]);
              setPendingMode(null);
              setUploadError('');
              setUploadSuccess(false);
            }
          }}
        />
      )}
    </div>
  );
};
