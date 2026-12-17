import React, { useMemo, useRef, useState } from 'react';
import { Check, Play, RotateCw, Swords, Upload, Users, X } from 'lucide-react';
import { JigsawDifficultyId, JigsawMultiplayerMode } from '../../../models/types';
import { jigsawAudio } from './jigsawAudio';
import { JIGSAW_DIFFICULTIES } from './jigsawEngine';
import {
  getBuiltinThumbnailUrl,
  JIGSAW_NATURE_STUDIO_PHOTOS,
  validateAndProcessUploadedImage,
} from './jigsawImages';

export interface JigsawSetupSelection {
  mode: JigsawMultiplayerMode;
  difficulty: JigsawDifficultyId;
  imageId: string;
  imageTitle: string;
  customImageDataUrl: string;
  rotationEnabled: boolean;
}

export const JigsawLobbySetup: React.FC<{
  showModePicker?: boolean;
  defaultMode?: JigsawMultiplayerMode;
  forMultiplayer?: boolean;
  busy?: boolean;
  startLabel?: string;
  onSelectPreviewUrl?: (url: string) => void;
  onStart: (selection: JigsawSetupSelection) => void;
}> = ({
  showModePicker = false,
  defaultMode = 'battle',
  forMultiplayer = false,
  busy = false,
  startLabel = 'Play',
  onSelectPreviewUrl,
  onStart,
}) => {
  const [mode, setMode] = useState<JigsawMultiplayerMode>(defaultMode);
  const [difficulty, setDifficulty] = useState<JigsawDifficultyId>('normal');
  const [selectedImageId, setSelectedImageId] = useState<string>(
    JIGSAW_NATURE_STUDIO_PHOTOS[0].id,
  );
  const [customUpload, setCustomUpload] = useState<{ dataUrl: string; title: string } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [rotationEnabled, setRotationEnabled] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const thumbnails = useMemo(() => {
    const map: Record<string, string> = {};
    for (const img of JIGSAW_NATURE_STUDIO_PHOTOS) {
      map[img.id] = getBuiltinThumbnailUrl(img.id);
    }
    return map;
  }, []);

  const selectedPhoto = useMemo(
    () =>
      JIGSAW_NATURE_STUDIO_PHOTOS.find((img) => img.id === selectedImageId) ||
      JIGSAW_NATURE_STUDIO_PHOTOS[0],
    [selectedImageId],
  );

  const handleSelectPhoto = (id: string) => {
    jigsawAudio.play('ui_click');
    setSelectedImageId(id);
    const url = thumbnails[id];
    if (url) onSelectPreviewUrl?.(url);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const processed = await validateAndProcessUploadedImage(file, forMultiplayer);
      setCustomUpload(processed);
      setSelectedImageId('custom_upload');
      onSelectPreviewUrl?.(processed.dataUrl);
      jigsawAudio.play('ui_click');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = () => {
    jigsawAudio.play('ui_click');
    const isCustom = selectedImageId === 'custom_upload' && customUpload;
    onStart({
      mode,
      difficulty,
      imageId: isCustom ? 'custom_upload' : selectedPhoto.id,
      imageTitle: isCustom ? customUpload.title : selectedPhoto.title,
      customImageDataUrl: isCustom ? customUpload.dataUrl : '',
      rotationEnabled,
    });
  };

  return (
    <div className="space-y-6">
      {/* Battle / Co-op Switch (Multiplayer Host only) */}
      {showModePicker && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              jigsawAudio.play('ui_click');
              setMode('battle');
            }}
            className={`h-12 px-4 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
              mode === 'battle'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-white/8 text-white border-white/15 hover:bg-white/12'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>Battle</span>
          </button>

          <button
            type="button"
            onClick={() => {
              jigsawAudio.play('ui_click');
              setMode('coop');
            }}
            className={`h-12 px-4 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
              mode === 'coop'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-white/8 text-white border-white/15 hover:bg-white/12'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Co-op</span>
          </button>
        </div>
      )}

      {/* 1. Select Picture */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-white tracking-tight">Select Picture</h2>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              <span>{uploading ? 'Loading...' : 'My Photo'}</span>
            </button>
          </div>
        </div>

        {uploadError && <p className="text-xs text-rose-400 font-medium">{uploadError}</p>}

        {customUpload && (
          <div
            className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 ${
              selectedImageId === 'custom_upload'
                ? 'border-emerald-400 bg-emerald-500/15'
                : 'border-white/15 bg-white/5'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setSelectedImageId('custom_upload');
                onSelectPreviewUrl?.(customUpload.dataUrl);
              }}
              className="flex items-center gap-3 min-w-0 flex-1 text-left"
            >
              <img
                src={customUpload.dataUrl}
                alt={customUpload.title}
                referrerPolicy="no-referrer"
                className="w-16 h-12 rounded-lg object-cover shrink-0"
              />
              <span className="text-sm font-bold text-white truncate">{customUpload.title}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomUpload(null);
                handleSelectPhoto(JIGSAW_NATURE_STUDIO_PHOTOS[0].id);
              }}
              aria-label="Remove custom photo"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Photorealistic Nature Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {JIGSAW_NATURE_STUDIO_PHOTOS.map((img) => {
            const active = selectedImageId === img.id;
            const thumb = thumbnails[img.id];
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => handleSelectPhoto(img.id)}
                className={`group relative aspect-[4/3] rounded-xl overflow-hidden border text-left transition-all duration-200 ${
                  active
                    ? 'border-emerald-400 ring-2 ring-emerald-400/60 shadow-xl'
                    : 'border-white/15 hover:border-white/40'
                }`}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={img.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div
                    className="w-full h-full"
                    style={{
                      background: `linear-gradient(135deg, ${img.palette[0]}, ${img.palette[1]})`,
                    }}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                {active && (
                  <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow-md">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 p-2.5">
                  <p className="text-xs font-bold text-white truncate">{img.title}</p>
                  {img.natureTag && (
                    <p className="text-[11px] text-white/75 truncate">{img.natureTag}</p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Difficulty */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-white tracking-tight">Difficulty</h2>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
          {JIGSAW_DIFFICULTIES.map((tier) => {
            const active = tier.id === difficulty;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  jigsawAudio.play('ui_click');
                  setDifficulty(tier.id);
                }}
                className={`h-16 px-3 rounded-xl border text-left flex flex-col justify-center transition-colors ${
                  active
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg'
                    : 'bg-white/8 text-white border-white/15 hover:bg-white/12'
                }`}
              >
                <span className="text-xs font-bold">{tier.label}</span>
                <span className="text-sm font-black tabular-nums mt-0.5">
                  {tier.totalPieces} pcs
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Play CTA + Optional Rotation Toggle */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            jigsawAudio.play('ui_click');
            setRotationEnabled((v) => !v);
          }}
          className={`h-11 px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            rotationEnabled
              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
              : 'border-white/15 bg-white/8 text-slate-200 hover:bg-white/12'
          }`}
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Rotate Pieces: {rotationEnabled ? 'On' : 'Off'}</span>
        </button>

        <button
          type="button"
          disabled={busy || uploading}
          onClick={handleSubmit}
          className="h-14 px-10 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-base font-extrabold inline-flex items-center justify-center gap-2.5 shadow-xl transition-colors disabled:opacity-50"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>{busy ? 'Starting...' : startLabel}</span>
        </button>
      </div>
    </div>
  );
};
