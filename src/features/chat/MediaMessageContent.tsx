import React, { useEffect, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileAudio,
  FileSpreadsheet,
  FileText,
  Loader2,
  Paperclip,
  Play,
  X,
} from 'lucide-react';
import { ChatAttachment } from '../../models/types';
import {
  fetchPrivateMediaObjectUrl,
  formatFileSize,
  formatMediaDuration,
  getCachedMediaUrl,
  MediaScopeType,
} from '../../services/chatMediaService';

interface MediaMessageContentProps {
  attachments: ChatAttachment[];
  scopeType: MediaScopeType;
  scopeId: string;
  isMine: boolean;
}

function getExtensionBadge(fileName: string, mimeType: string): { label: string; color: string } {
  const ext = fileName.includes('.') ? fileName.slice(fileName.lastIndexOf('.') + 1).toUpperCase() : '';
  if (ext === 'PDF' || mimeType === 'application/pdf') return { label: 'PDF', color: 'bg-rose-500/15 text-rose-500' };
  if (['DOC', 'DOCX', 'RTF', 'TXT', 'MD'].includes(ext)) return { label: ext || 'DOC', color: 'bg-sky-500/15 text-sky-500' };
  if (['XLS', 'XLSX', 'CSV'].includes(ext)) return { label: ext, color: 'bg-emerald-500/15 text-emerald-500' };
  if (['PPT', 'PPTX'].includes(ext)) return { label: ext, color: 'bg-amber-500/15 text-amber-500' };
  if (['MP3', 'WAV', 'M4A', 'OGG', 'AAC', 'FLAC'].includes(ext) || mimeType.startsWith('audio/')) {
    return { label: ext || 'AUDIO', color: 'bg-teal-500/15 text-teal-400' };
  }
  if (['ZIP', 'RAR', '7Z', 'TAR', 'GZ'].includes(ext)) return { label: ext, color: 'bg-cyan-500/15 text-cyan-400' };
  return { label: ext.slice(0, 5) || 'FILE', color: 'bg-slate-500/15 text-slate-400' };
}

function triggerBlobDownload(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'zapp-file';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

const PhotoTile: React.FC<{
  att: ChatAttachment;
  scopeType: MediaScopeType;
  scopeId: string;
  single: boolean;
  onOpenLightbox: (url: string) => void;
}> = ({ att, scopeType, scopeId, single, onOpenLightbox }) => {
  const [srcUrl, setSrcUrl] = useState<string | null>(() => getCachedMediaUrl(att.mediaId));
  const [loading, setLoading] = useState(!srcUrl);
  const [failed, setFailed] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const cached = getCachedMediaUrl(att.mediaId);
    setSrcUrl(cached);
    setFailed(false);
    setErrorText('');
    if (cached) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchPrivateMediaObjectUrl({
      mediaId: att.mediaId,
      scopeType,
      scopeId,
      mimeType: att.mimeType,
    })
      .then(({ url }) => {
        if (active) {
          setSrcUrl(url);
          setFailed(false);
          setErrorText('');
        }
      })
      .catch((err) => {
        if (active) {
          setFailed(true);
          setErrorText((err as Error)?.message || 'Photo unavailable');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [att.mediaId, att.mimeType, scopeType, scopeId, retryCount]);

  const displaySrc = srcUrl || att.thumbnailDataUrl || '';

  return (
    <button
      type="button"
      onClick={() => {
        if (failed && !srcUrl) {
          setRetryCount((n) => n + 1);
          return;
        }
        if (displaySrc) onOpenLightbox(displaySrc);
      }}
      className={`wn-media-frame relative block overflow-hidden rounded-xl bg-black/20 border border-white/10 group text-left ${
        single ? 'w-full max-w-[280px]' : 'w-full aspect-square'
      }`}
    >
      {displaySrc ? (
        <img
          src={displaySrc}
          alt={att.fileName}
          loading="lazy"
          className={`w-full object-cover transition group-hover:scale-[1.02] ${
            single ? 'max-h-72 object-contain bg-black/30' : 'h-full'
          } ${!srcUrl && att.thumbnailDataUrl ? 'blur-[2px] opacity-90' : ''}`}
        />
      ) : (
        <div className="w-full h-36 px-2 flex flex-col items-center justify-center gap-1 text-center text-xs text-white/80">
          <span>{failed ? errorText || 'Photo unavailable' : 'Loading...'}</span>
          {failed && <span className="text-[10px] underline font-semibold">Tap to retry</span>}
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/25">
          <Loader2 className="w-5 h-5 text-white animate-spin" />
        </div>
      )}

      {failed && displaySrc && !loading && (
        <div className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/70 text-rose-200 text-[10px] font-semibold">
          Retry
        </div>
      )}
    </button>
  );
};

const VideoPlayerCard: React.FC<{
  att: ChatAttachment;
  scopeType: MediaScopeType;
  scopeId: string;
}> = ({ att, scopeType, scopeId }) => {
  const [videoUrl, setVideoUrl] = useState<string | null>(() => getCachedMediaUrl(att.mediaId));
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    setVideoUrl(getCachedMediaUrl(att.mediaId));
    setShouldAutoPlay(false);
    setError('');
  }, [att.mediaId]);

  const handleLoadAndPlay = async () => {
    if (videoUrl || loading) return;
    setLoading(true);
    setProgress(5);
    setError('');
    try {
      const { url } = await fetchPrivateMediaObjectUrl({
        mediaId: att.mediaId,
        scopeType,
        scopeId,
        mimeType: att.mimeType,
        onProgress: setProgress,
      });
      setShouldAutoPlay(true);
      setVideoUrl(url);
    } catch (err) {
      setError((err as Error)?.message || 'Video unavailable');
    } finally {
      setLoading(false);
    }
  };

  if (videoUrl) {
    return (
      <div className="wn-media-frame w-full max-w-[290px] rounded-xl overflow-hidden bg-black border border-white/15">
        <video
          src={videoUrl}
          controls
          playsInline
          autoPlay={shouldAutoPlay}
          poster={att.thumbnailDataUrl || undefined}
          className="w-full max-h-64"
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[290px]">
      <button
        type="button"
        onClick={() => void handleLoadAndPlay()}
        className="wn-media-frame relative w-full h-44 rounded-xl overflow-hidden bg-slate-900 border border-white/15 flex items-center justify-center group"
      >
        {att.thumbnailDataUrl && (
          <img
            src={att.thumbnailDataUrl}
            alt={att.fileName}
            className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition"
          />
        )}
        <div className="relative z-10 w-13 h-13 rounded-full bg-black/65 text-white flex items-center justify-center shadow-lg border border-white/25 group-hover:scale-105 transition">
          {loading ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <Play className="w-6 h-6 fill-current ml-0.5" />
          )}
        </div>
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] text-white font-medium">
          <span className="px-2 py-0.5 rounded-md bg-black/65">
            {att.durationSec ? formatMediaDuration(att.durationSec) : 'Video'}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-black/65">
            {loading ? `${progress}%` : formatFileSize(att.size)}
          </span>
        </div>
      </button>
      {error && <p className="mt-1 text-[11px] text-rose-400">{error}</p>}
    </div>
  );
};

const FileAttachmentCard: React.FC<{
  att: ChatAttachment;
  scopeType: MediaScopeType;
  scopeId: string;
  isMine: boolean;
}> = ({ att, scopeType, scopeId, isMine }) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(() =>
    att.kind === 'audio' ? getCachedMediaUrl(att.mediaId) : null,
  );
  const [error, setError] = useState('');

  const badge = getExtensionBadge(att.fileName, att.mimeType);

  const loadBlobUrl = async (): Promise<string | null> => {
    setDownloading(true);
    setProgress(8);
    setError('');
    try {
      const { url } = await fetchPrivateMediaObjectUrl({
        mediaId: att.mediaId,
        scopeType,
        scopeId,
        mimeType: att.mimeType,
        onProgress: setProgress,
      });
      if (att.kind === 'audio') setAudioUrl(url);
      return url;
    } catch (err) {
      setError((err as Error)?.message || 'Download failed.');
      return null;
    } finally {
      setDownloading(false);
    }
  };

  const handleDownload = async () => {
    const url = await loadBlobUrl();
    if (url) triggerBlobDownload(url, att.fileName);
  };

  const handleOpen = async () => {
    const url = await loadBlobUrl();
    if (!url) return;
    if (att.kind === 'audio') return;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const renderIcon = () => {
    if (att.kind === 'audio') return <FileAudio className="w-5 h-5" />;
    if (badge.label === 'PDF') return <FileText className="w-5 h-5" />;
    if (['XLS', 'XLSX', 'CSV'].includes(badge.label)) return <FileSpreadsheet className="w-5 h-5" />;
    if (['ZIP', 'RAR', '7Z'].includes(badge.label)) return <Archive className="w-5 h-5" />;
    return <Paperclip className="w-5 h-5" />;
  };

  return (
    <div
      className={`w-[255px] sm:w-[285px] rounded-xl p-2.5 border space-y-2 ${
        isMine
          ? 'bg-white/12 border-white/20 text-white'
          : 'bg-[var(--zapp-surface-2)] border-[var(--zapp-border)] text-[var(--zapp-text)]'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isMine ? 'bg-white/20 text-white' : badge.color
          }`}
        >
          {renderIcon()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold truncate" title={att.fileName}>
            {att.fileName}
          </p>
          <p
            className={`text-[10px] font-medium ${
              isMine ? 'text-white/75' : 'text-[var(--zapp-text-muted)]'
            }`}
          >
            {badge.label} · {formatFileSize(att.size)}
          </p>
        </div>
      </div>

      {downloading && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-semibold">
            <span>Loading file...</span>
            <span className="tabular-nums">{progress}%</span>
          </div>
          <div className={`w-full h-1.5 rounded-full overflow-hidden ${isMine ? 'bg-white/20' : 'bg-[var(--zapp-border)]'}`}>
            <div
              className={`h-full transition-all duration-150 ${isMine ? 'bg-white' : 'zapp-accent-bg'}`}
              style={{ width: `${Math.max(8, progress)}%` }}
            />
          </div>
        </div>
      )}

      {att.kind === 'audio' && audioUrl && (
        <audio src={audioUrl} controls className="w-full h-8" />
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleOpen()}
          className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition ${
            isMine
              ? 'bg-white/15 hover:bg-white/25 text-white'
              : 'bg-[var(--zapp-surface)] hover:bg-[var(--zapp-border)] text-[var(--zapp-text)] border border-[var(--zapp-border)]'
          }`}
        >
          {downloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : att.kind === 'audio' ? (
            <Play className="w-3.5 h-3.5" />
          ) : (
            <ExternalLink className="w-3.5 h-3.5" />
          )}
          {att.kind === 'audio' ? 'Play' : 'Open'}
        </button>

        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownload()}
          className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition ${
            isMine
              ? 'bg-white text-slate-900 hover:bg-white/90'
              : 'zapp-accent-bg text-white hover:opacity-95'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          Download
        </button>
      </div>

      {error && (
        <p className={`text-[11px] ${isMine ? 'text-amber-200' : 'text-rose-500'}`}>{error}</p>
      )}
    </div>
  );
};

export const MediaMessageContent: React.FC<MediaMessageContentProps> = ({
  attachments,
  scopeType,
  scopeId,
  isMine,
}) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxUrls, setLightboxUrls] = useState<Record<number, string>>({});

  const imageAttachments = attachments.filter((a) => a.kind === 'image');
  const videoAttachments = attachments.filter((a) => a.kind === 'video');
  const fileAttachments = attachments.filter((a) => a.kind === 'file' || a.kind === 'audio');

  const openPhotoAt = (idx: number, url: string) => {
    setLightboxUrls((prev) => ({ ...prev, [idx]: url }));
    setLightboxIndex(idx);
  };

  const activeLightboxAtt =
    lightboxIndex !== null ? imageAttachments[lightboxIndex] || null : null;
  const activeLightboxUrl =
    lightboxIndex !== null
      ? lightboxUrls[lightboxIndex] ||
        (activeLightboxAtt ? getCachedMediaUrl(activeLightboxAtt.mediaId) : null) ||
        activeLightboxAtt?.thumbnailDataUrl ||
        ''
      : '';

  return (
    <div className="space-y-2">
      {/* Photo Grid */}
      {imageAttachments.length > 0 && (
        <div
          className={`grid gap-1.5 ${
            imageAttachments.length === 1
              ? 'grid-cols-1'
              : imageAttachments.length === 2
                ? 'grid-cols-2 w-[250px] sm:w-[280px]'
                : 'grid-cols-2 sm:grid-cols-3 w-[250px] sm:w-[290px]'
          }`}
        >
          {imageAttachments.map((att, idx) => (
            <PhotoTile
              key={att.mediaId}
              att={att}
              scopeType={scopeType}
              scopeId={scopeId}
              single={imageAttachments.length === 1}
              onOpenLightbox={(url) => openPhotoAt(idx, url)}
            />
          ))}
        </div>
      )}

      {/* Video Cards */}
      {videoAttachments.map((att) => (
        <VideoPlayerCard key={att.mediaId} att={att} scopeType={scopeType} scopeId={scopeId} />
      ))}

      {/* File & Audio Cards */}
      {fileAttachments.map((att) => (
        <FileAttachmentCard
          key={att.mediaId}
          att={att}
          scopeType={scopeType}
          scopeId={scopeId}
          isMine={isMine}
        />
      ))}

      {/* Fullscreen Photo Lightbox */}
      {lightboxIndex !== null && activeLightboxAtt && (
        <div
          className="fixed inset-0 z-[70] bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="absolute top-4 left-4 right-4 flex items-center justify-between text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{activeLightboxAtt.fileName}</p>
              <p className="text-xs text-white/65">
                {imageAttachments.length > 1
                  ? `${lightboxIndex + 1} / ${imageAttachments.length} · `
                  : ''}
                {formatFileSize(activeLightboxAtt.size)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeLightboxUrl && (
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(activeLightboxUrl, activeLightboxAtt.fileName)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Save
                </button>
              )}
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close viewer"
                className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="relative max-w-4xl max-h-[78vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeLightboxUrl}
              alt={activeLightboxAtt.fileName}
              className="max-w-full max-h-[78vh] object-contain rounded-2xl shadow-2xl"
            />
            {imageAttachments.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) =>
                      i === null ? 0 : (i - 1 + imageAttachments.length) % imageAttachments.length,
                    )
                  }
                  aria-label="Previous photo"
                  className="absolute left-2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) => (i === null ? 0 : (i + 1) % imageAttachments.length))
                  }
                  aria-label="Next photo"
                  className="absolute right-2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
