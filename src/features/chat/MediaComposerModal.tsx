import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { NeonPillButton, SheetModalFrame } from '../../components/ui';
import {
  formatFileSize,
  inferAttachmentKind,
  validateChatUploadFile,
} from '../../services/chatMediaService';

export type ComposerMediaMode = 'photos' | 'video' | 'file';

interface MediaComposerModalProps {
  mode: ComposerMediaMode;
  files: File[];
  uploading: boolean;
  uploadProgress: number;
  uploadStatusText: string;
  uploadError?: string;
  uploadSuccess?: boolean;
  onAddMorePhotos?: (newFiles: File[]) => void;
  onRemoveFile: (index: number) => void;
  onSend: (caption: string) => void;
  onCancel: () => void;
}

export const MediaComposerModal: React.FC<MediaComposerModalProps> = ({
  mode,
  files,
  uploading,
  uploadProgress,
  uploadStatusText,
  uploadError = '',
  uploadSuccess = false,
  onAddMorePhotos,
  onRemoveFile,
  onSend,
  onCancel,
}) => {
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');

  const previewUrls = useMemo(() => {
    return files.map((file) => {
      const kind = inferAttachmentKind(file.type, file.name);
      if (kind === 'image' || kind === 'video' || kind === 'audio') {
        return URL.createObjectURL(file);
      }
      return '';
    });
  }, [files]);

  useEffect(() => {
    return () => {
      previewUrls.forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [previewUrls]);

  if (files.length === 0) return null;

  const handleAddInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0 || !onAddMorePhotos) return;
    const valid: File[] = [];
    for (const f of selected) {
      const check = validateChatUploadFile(f);
      if (!check.valid) {
        setError(check.error || 'Unsupported file.');
        continue;
      }
      valid.push(f);
    }
    if (valid.length > 0) {
      setError('');
      onAddMorePhotos(valid.slice(0, Math.max(0, 6 - files.length)));
    }
  };

  const title =
    mode === 'photos'
      ? files.length > 1
        ? `Send ${files.length} Photos`
        : 'Send Photo'
      : mode === 'video'
        ? 'Preview Video'
        : files.length > 1
          ? `Send ${files.length} Files`
          : 'Send File';

  const getFileIcon = (file: File) => {
    const kind = inferAttachmentKind(file.type, file.name);
    if (kind === 'audio') return <FileAudio className="w-6 h-6 text-teal-400" />;
    if (kind === 'video') return <Film className="w-6 h-6 text-sky-400" />;
    if (kind === 'image') return <ImageIcon className="w-6 h-6 text-emerald-400" />;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
      return <FileSpreadsheet className="w-6 h-6 text-emerald-400" />;
    }
    if (lower.endsWith('.pdf')) {
      return <FileText className="w-6 h-6 text-rose-400" />;
    }
    return <Paperclip className="w-6 h-6 zapp-icon-accent" />;
  };

  return (
    <SheetModalFrame
      open
      onClose={() => {
        if (!uploading) onCancel();
      }}
      title={title}
      subtitle={
        mode === 'photos'
          ? 'Smart compression keeps photos crisp and fast'
          : 'Shared privately with chat members only'
      }
      ariaLabel={title}
      maxWidthClass="max-w-lg"
      zIndexClass="z-[98]"
      footer={
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!uploading && !uploadSuccess) onSend(caption.trim());
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={caption}
            disabled={uploading || uploadSuccess}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={500}
            placeholder="Add a caption (optional)..."
            className="zapp-input flex-1 rounded-full px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-cyan-400/30"
          />
          <NeonPillButton
            type="submit"
            variant="primary"
            size="md"
            loading={uploading}
            disabled={uploading || uploadSuccess || files.length === 0}
            leadingIcon={
              uploadSuccess ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Send className="w-4 h-4" />
              )
            }
          >
            {uploadSuccess ? 'Sent' : uploadError ? 'Retry' : 'Send'}
          </NeonPillButton>
        </form>
      }
    >
      <div className="space-y-3">
        {error && (
          <div className="px-3.5 py-2 rounded-2xl bg-rose-500/12 border border-rose-400/30 text-rose-400 text-xs">
            {error}
          </div>
        )}

        {mode === 'photos' && (
          <div className={`grid gap-2.5 ${files.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'}`}>
            {files.map((file, idx) => (
              <div
                key={`${file.name}-${idx}`}
                className="relative group rounded-2xl overflow-hidden border border-[var(--zapp-glass-border)] bg-black/25"
              >
                <img
                  src={previewUrls[idx]}
                  alt={file.name}
                  className={`w-full object-cover ${files.length === 1 ? 'max-h-72 object-contain bg-black/40' : 'h-32'}`}
                />
                <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur text-white text-[10px] font-medium">
                  {formatFileSize(file.size)}
                </div>
                {!uploading && (
                  <button
                    type="button"
                    onClick={() => onRemoveFile(idx)}
                    aria-label={`Remove ${file.name}`}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/65 hover:bg-rose-600 text-white flex items-center justify-center transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}

            {files.length < 6 && onAddMorePhotos && !uploading && (
              <label className="h-32 rounded-2xl border-2 border-dashed border-[var(--zapp-glass-border)] hover:border-cyan-400/60 hover:bg-cyan-400/8 flex flex-col items-center justify-center gap-1 cursor-pointer text-[var(--zapp-muted)] hover:text-cyan-300 transition">
                <Plus className="w-6 h-6" />
                <span className="text-xs font-semibold">Add Photo</span>
                <span className="text-[10px]">{files.length}/6</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  multiple
                  onChange={handleAddInput}
                  className="hidden"
                />
              </label>
            )}
          </div>
        )}

        {mode === 'video' && files[0] && (
          <div className="space-y-2">
            <div className="rounded-2xl overflow-hidden bg-black border border-[var(--zapp-glass-border)]">
              <video
                src={previewUrls[0]}
                controls
                playsInline
                className="w-full max-h-72 mx-auto"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--zapp-muted)] px-1">
              <span className="truncate font-medium">{files[0].name}</span>
              <span className="shrink-0 ml-2 font-semibold">{formatFileSize(files[0].size)}</span>
            </div>
          </div>
        )}

        {mode === 'file' && (
          <div className="space-y-2">
            {files.map((file, idx) => {
              const kind = inferAttachmentKind(file.type, file.name);
              return (
                <div
                  key={`${file.name}-${idx}`}
                  className="p-3 rounded-2xl bg-[var(--zapp-surface)]/80 border border-[var(--zapp-glass-border)] space-y-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="zapp-icon-circle w-11 h-11 rounded-full flex items-center justify-center shrink-0">
                      {getFileIcon(file)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{file.name}</p>
                      <p className="text-xs text-[var(--zapp-muted)]">
                        {formatFileSize(file.size)} · {file.type || 'Document'}
                      </p>
                    </div>
                    {!uploading && (
                      <button
                        type="button"
                        onClick={() => onRemoveFile(idx)}
                        aria-label={`Remove ${file.name}`}
                        className="w-8 h-8 rounded-full hover:bg-rose-500/15 text-[var(--zapp-muted)] hover:text-rose-400 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {kind === 'audio' && previewUrls[idx] && (
                    <audio src={previewUrls[idx]} controls className="w-full h-9" />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Upload Progress */}
        {uploading && (
          <div className="rounded-2xl bg-[var(--zapp-surface)]/85 border border-cyan-400/25 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin zapp-icon-accent" />
                {uploadStatusText || 'Uploading securely...'}
              </span>
              <span className="tabular-nums zapp-icon-accent">{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--zapp-border)] overflow-hidden">
              <div
                className="h-full zapp-pill-primary transition-all duration-200"
                style={{ width: `${Math.max(4, uploadProgress)}%` }}
              />
            </div>
          </div>
        )}

        {/* Upload Success */}
        {!uploading && uploadSuccess && (
          <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/35 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Uploaded and sent securely!</span>
          </div>
        )}

        {/* Upload Failure with Retry */}
        {!uploading && uploadError && (
          <div className="rounded-2xl bg-rose-500/12 border border-rose-400/35 p-3 flex items-start gap-2.5 text-xs text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold">Upload failed</p>
              <p className="leading-snug">{uploadError}</p>
            </div>
            <NeonPillButton
              variant="danger"
              size="sm"
              leadingIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={() => onSend(caption.trim())}
            >
              Retry
            </NeonPillButton>
          </div>
        )}
      </div>
    </SheetModalFrame>
  );
};
