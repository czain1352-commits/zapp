export interface AndroidPermissionsBridge {
  getPermissionState?: (kind: 'camera' | 'microphone') => string;
  openAppSettings?: () => boolean;
}

export type MediaErrorKind = 'camera' | 'microphone' | 'both';

export type MediaErrorCode =
  | 'insecure_origin'
  | 'unsupported'
  | 'permission_denied'
  | 'permanently_denied'
  | 'busy'
  | 'not_found'
  | 'overconstrained'
  | 'unknown';

export interface ClassifiedMediaError {
  code: MediaErrorCode;
  kind: MediaErrorKind;
  message: string;
  isPermissionDenied: boolean;
  isPermanentlyDenied: boolean;
  isBusy: boolean;
  isNotFound: boolean;
  isOverconstrained: boolean;
  isInsecure: boolean;
  canOpenAppSettings: boolean;
}

function getAndroidBridge(): AndroidPermissionsBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { ZappAndroidPermissions?: AndroidPermissionsBridge };
  return win.ZappAndroidPermissions || null;
}

export function isAndroidApkWebView(): boolean {
  if (typeof window === 'undefined') return false;
  if (getAndroidBridge()) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return /Android/i.test(ua) && /;\s*wv\)|\bVersion\/\d/i.test(ua);
}

export function getAndroidNativePermissionState(
  kind: 'camera' | 'microphone',
): 'granted' | 'denied' | 'permanently_denied' | 'prompt' | 'unknown' {
  const bridge = getAndroidBridge();
  if (!bridge || typeof bridge.getPermissionState !== 'function') {
    return 'unknown';
  }
  try {
    const val = bridge.getPermissionState(kind);
    if (
      val === 'granted' ||
      val === 'denied' ||
      val === 'permanently_denied' ||
      val === 'prompt'
    ) {
      return val;
    }
  } catch {
    // Ignore bridge read failures
  }
  return 'unknown';
}

export function canOpenAndroidAppSettings(): boolean {
  const bridge = getAndroidBridge();
  return Boolean(bridge && typeof bridge.openAppSettings === 'function');
}

export function openAndroidAppSettings(): boolean {
  const bridge = getAndroidBridge();
  if (!bridge || typeof bridge.openAppSettings !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.openAppSettings());
  } catch {
    return false;
  }
}

export function checkMediaCaptureSupport(): { ok: true } | { ok: false; code: 'insecure_origin' | 'unsupported'; message: string } {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return {
      ok: false,
      code: 'insecure_origin',
      message: 'Camera and microphone require a secure HTTPS connection.',
    };
  }
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      code: 'unsupported',
      message: isAndroidApkWebView()
        ? 'Camera and microphone are unavailable in this Android WebView. Update Android System WebView or open Zapp in Chrome.'
        : 'Camera and microphone are not supported in this browser.',
    };
  }
  return { ok: true };
}

export function classifyMediaError(
  err: unknown,
  kind: MediaErrorKind,
  opts?: { isAndroidApp?: boolean; nativeState?: 'granted' | 'denied' | 'permanently_denied' | 'prompt' | 'unknown' },
): ClassifiedMediaError {
  const rawName = (err as { name?: string } | null)?.name || '';
  const rawMessage = (err as { message?: string } | null)?.message || '';
  const name = String(rawName);
  const msg = String(rawMessage);
  const isAndroidApp = opts?.isAndroidApp ?? isAndroidApkWebView();
  const canOpenAppSettings = Boolean(getAndroidBridge()?.openAppSettings);
  const nativeState = (() => {
    if (opts?.nativeState) return opts.nativeState;
    if (kind === 'camera') return getAndroidNativePermissionState('camera');
    if (kind === 'microphone') return getAndroidNativePermissionState('microphone');
    const micState = getAndroidNativePermissionState('microphone');
    const camState = getAndroidNativePermissionState('camera');
    if (micState === 'permanently_denied' || camState === 'permanently_denied') {
      return 'permanently_denied';
    }
    if (micState === 'denied' || camState === 'denied') {
      return 'denied';
    }
    return 'unknown';
  })();

  const label =
    kind === 'camera' ? 'Camera' : kind === 'microphone' ? 'Microphone' : 'Camera and microphone';

  if (
    (typeof window !== 'undefined' && window.isSecureContext === false) ||
    /secure context|only secure origins/i.test(msg)
  ) {
    return {
      code: 'insecure_origin',
      kind,
      message: `${label} require a secure HTTPS connection.`,
      isPermissionDenied: false,
      isPermanentlyDenied: false,
      isBusy: false,
      isNotFound: false,
      isOverconstrained: false,
      isInsecure: true,
      canOpenAppSettings: false,
    };
  }

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    const isPermDenied = nativeState === 'permanently_denied';
    const message = isPermDenied
      ? `${label} permission is permanently denied. Open Android Settings → Apps → Zapp → Permissions to enable it.`
      : isAndroidApp
        ? `${label} permission denied. Allow ${label.toLowerCase()} access in Zapp app permissions (Settings → Apps → Zapp → Permissions).`
        : `${label} permission denied. Allow ${label.toLowerCase()} access in your browser site settings and try again.`;
    return {
      code: isPermDenied ? 'permanently_denied' : 'permission_denied',
      kind,
      message,
      isPermissionDenied: true,
      isPermanentlyDenied: isPermDenied,
      isBusy: false,
      isNotFound: false,
      isOverconstrained: false,
      isInsecure: false,
      canOpenAppSettings: isAndroidApp && canOpenAppSettings,
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      code: 'busy',
      kind,
      message: `${label} is already in use by another app or could not start. Close other camera/call apps and retry.`,
      isPermissionDenied: false,
      isPermanentlyDenied: false,
      isBusy: true,
      isNotFound: false,
      isOverconstrained: false,
      isInsecure: false,
      canOpenAppSettings: false,
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'not_found',
      kind,
      message:
        kind === 'camera'
          ? 'No usable camera was found on this device.'
          : kind === 'microphone'
            ? 'No usable microphone was found on this device.'
            : 'No usable camera or microphone was found on this device.',
      isPermissionDenied: false,
      isPermanentlyDenied: false,
      isBusy: false,
      isNotFound: true,
      isOverconstrained: false,
      isInsecure: false,
      canOpenAppSettings: false,
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'overconstrained',
      kind,
      message: `${label} settings are not supported on this device.`,
      isPermissionDenied: false,
      isPermanentlyDenied: false,
      isBusy: false,
      isNotFound: false,
      isOverconstrained: true,
      isInsecure: false,
      canOpenAppSettings: false,
    };
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      code: 'unsupported',
      kind,
      message: `${label} access is not supported in this browser or WebView.`,
      isPermissionDenied: false,
      isPermanentlyDenied: false,
      isBusy: false,
      isNotFound: false,
      isOverconstrained: false,
      isInsecure: false,
      canOpenAppSettings: false,
    };
  }

  return {
    code: 'unknown',
    kind,
    message: isAndroidApp
      ? `Could not access ${label.toLowerCase()}. Check Zapp app permissions and make sure no other app is using it.`
      : `Could not access ${label.toLowerCase()}. Please check permissions and device availability.`,
    isPermissionDenied: false,
    isPermanentlyDenied: false,
    isBusy: false,
    isNotFound: false,
    isOverconstrained: false,
    isInsecure: false,
    canOpenAppSettings: isAndroidApp && canOpenAppSettings,
  };
}

export function buildVideoConstraintFallbacks(
  facingMode: 'user' | 'environment',
  options?: { lowData?: boolean; maxWidth?: number; maxHeight?: number; maxFps?: number },
): Array<MediaTrackConstraints | true> {
  const lowData = Boolean(options?.lowData);
  const idealW = lowData ? 640 : (options?.maxWidth ? Math.min(1280, options.maxWidth) : 1280);
  const idealH = lowData ? 360 : (options?.maxHeight ? Math.min(720, options.maxHeight) : 720);
  const idealFps = lowData ? 20 : (options?.maxFps ? Math.min(30, options.maxFps) : 24);

  return [
    {
      facingMode: { ideal: facingMode },
      width: { ideal: idealW },
      height: { ideal: idealH },
      frameRate: { ideal: idealFps },
    },
    {
      facingMode: { ideal: facingMode },
      width: { ideal: 640 },
      height: { ideal: 480 },
    },
    {
      facingMode: { ideal: facingMode },
    },
    true,
  ];
}

export async function acquireCameraStreamWithFallback(params: {
  facingMode: 'user' | 'environment';
  lowData?: boolean;
  maxWidth?: number;
  maxHeight?: number;
  maxFps?: number;
  skipGenericFallback?: boolean;
}): Promise<MediaStream> {
  const support = checkMediaCaptureSupport();
  if (!support.ok) {
    const err = new Error(support.message);
    err.name = support.code === 'insecure_origin' ? 'SecurityError' : 'NotSupportedError';
    throw err;
  }

  const candidates = buildVideoConstraintFallbacks(params.facingMode, params);
  const list = params.skipGenericFallback ? candidates.slice(0, -1) : candidates;
  let lastError: unknown = null;

  for (const videoConstraint of list) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: videoConstraint,
      });
      if (stream.getVideoTracks().length > 0) {
        return stream;
      }
      stream.getTracks().forEach((t) => t.stop());
    } catch (err) {
      lastError = err;
      const classified = classifyMediaError(err, 'camera');
      // Never spam multiple OS permission prompts or retry when insecure;
      // DO fall back to simpler constraints for Overconstrained/NotReadable/Abort errors on mobile hardware
      if (classified.isPermissionDenied || classified.isInsecure) {
        throw err;
      }
    }
  }

  throw lastError || new Error('No usable camera stream could be started.');
}

export async function acquireAudioStreamWithFallback(hdAudio = true): Promise<MediaStream> {
  const support = checkMediaCaptureSupport();
  if (!support.ok) {
    const err = new Error(support.message);
    err.name = support.code === 'insecure_origin' ? 'SecurityError' : 'NotSupportedError';
    throw err;
  }

  const ensureAudioTrack = (stream: MediaStream): MediaStream => {
    if (stream.getAudioTracks().length > 0) {
      return stream;
    }
    stream.getTracks().forEach((t) => t.stop());
    const err = new Error('No usable microphone was found on this device.');
    err.name = 'NotFoundError';
    throw err;
  };

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: hdAudio,
        noiseSuppression: hdAudio,
        autoGainControl: hdAudio,
      },
      video: false,
    });
    return ensureAudioTrack(stream);
  } catch (err) {
    const classified = classifyMediaError(err, 'microphone');
    if (classified.isPermissionDenied || classified.isInsecure || classified.isNotFound) {
      throw err;
    }
    // Retry with plain { audio: true } when advanced audio processing constraints aren't supported
    const fallback = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    return ensureAudioTrack(fallback);
  }
}

export async function acquireCallMedia(params: {
  wantVideo: boolean;
  facingMode: 'user' | 'environment';
  hdAudio: boolean;
  lowData?: boolean;
}): Promise<{
  stream: MediaStream | null;
  micGranted: boolean;
  camGranted: boolean;
  error: ClassifiedMediaError | null;
}> {
  const support = checkMediaCaptureSupport();
  if (!support.ok) {
    return {
      stream: null,
      micGranted: false,
      camGranted: false,
      error: classifyMediaError(
        Object.assign(new Error(support.message), {
          name: support.code === 'insecure_origin' ? 'SecurityError' : 'NotSupportedError',
        }),
        params.wantVideo ? 'both' : 'microphone',
      ),
    };
  }

  const audioConstraint: MediaTrackConstraints = {
    echoCancellation: params.hdAudio,
    noiseSuppression: params.hdAudio,
    autoGainControl: params.hdAudio,
  };

  if (!params.wantVideo) {
    try {
      const audioStream = await acquireAudioStreamWithFallback(params.hdAudio);
      return { stream: audioStream, micGranted: true, camGranted: false, error: null };
    } catch (err) {
      return {
        stream: null,
        micGranted: false,
        camGranted: false,
        error: classifyMediaError(err, 'microphone'),
      };
    }
  }

  // First try combined audio + ideal video constraints (single Android permission dialog!)
  const videoCandidates = buildVideoConstraintFallbacks(params.facingMode, {
    lowData: params.lowData,
  });

  try {
    const combined = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraint,
      video: videoCandidates[0],
    });
    let hasAudio = combined.getAudioTracks().length > 0;
    const hasVideo = combined.getVideoTracks().length > 0;
    let micError: ClassifiedMediaError | null = null;
    if (!hasAudio) {
      try {
        const audioStream = await acquireAudioStreamWithFallback(params.hdAudio);
        audioStream.getAudioTracks().forEach((t) => combined.addTrack(t));
        hasAudio = combined.getAudioTracks().length > 0;
      } catch (aErr) {
        micError = classifyMediaError(aErr, 'microphone');
      }
    }
    return {
      stream: combined,
      micGranted: hasAudio,
      camGranted: hasVideo,
      error: micError,
    };
  } catch (initialErr) {
    const initialClass = classifyMediaError(initialErr, 'both');

    // If Android or browser rejected constraints or hardware encoder choked on high-res+fps,
    // retry combined capture with relaxed constraints before splitting audio/video
    if (initialClass.isOverconstrained || initialClass.isBusy) {
      for (const fallbackVideo of videoCandidates.slice(1)) {
        try {
          const retryCombined = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraint,
            video: fallbackVideo,
          });
          return {
            stream: retryCombined,
            micGranted: retryCombined.getAudioTracks().length > 0,
            camGranted: retryCombined.getVideoTracks().length > 0,
            error: null,
          };
        } catch (retryErr) {
          const rc = classifyMediaError(retryErr, 'both');
          if (rc.isPermissionDenied || rc.isInsecure) {
            break;
          }
        }
      }
    }

    // Separate acquisition fallback: lets mic work even if camera was denied/busy/missing,
    // and lets us report the exact camera error accurately instead of a vague message.
    let audioStream: MediaStream | null = null;
    let micError: ClassifiedMediaError | null = null;
    try {
      audioStream = await acquireAudioStreamWithFallback(params.hdAudio);
    } catch (aErr) {
      micError = classifyMediaError(aErr, 'microphone');
    }

    if (audioStream) {
      // If camera is NOT explicitly denied on native Android, try relaxed camera alone
      // (fixes cases where combined audio+video fails even though camera is allowed)
      const camState = getAndroidNativePermissionState('camera');
      const skipCamRetry = camState === 'denied' || camState === 'permanently_denied';
      if (!skipCamRetry && (!initialClass.isPermissionDenied || camState === 'granted')) {
        try {
          const camStream = await acquireCameraStreamWithFallback({
            facingMode: params.facingMode,
            lowData: params.lowData,
          });
          const merged = new MediaStream([
            ...audioStream.getAudioTracks(),
            ...camStream.getVideoTracks(),
          ]);
          return { stream: merged, micGranted: true, camGranted: true, error: null };
        } catch (camErr) {
          return {
            stream: audioStream,
            micGranted: true,
            camGranted: false,
            error: classifyMediaError(camErr, 'camera'),
          };
        }
      }

      return {
        stream: audioStream,
        micGranted: true,
        camGranted: false,
        error: classifyMediaError(initialErr, 'camera'),
      };
    }

    return {
      stream: null,
      micGranted: false,
      camGranted: false,
      error: micError || initialClass,
    };
  }
}

/**
 * Reliably binds a MediaStream to an HTMLVideoElement on Android WebView and desktop browsers,
 * preventing black frames by syncing muted/playsInline properties and replaying on metadata load.
 */
export function attachMediaStreamToVideo(
  el: HTMLVideoElement | null,
  stream: MediaStream | null | undefined,
  options?: { muted?: boolean },
): () => void {
  if (!el) return () => {};
  const wantMuted = options?.muted ?? true;
  el.muted = wantMuted;
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');

  const nextStream = stream || null;
  if (el.srcObject !== nextStream) {
    el.srcObject = nextStream;
  }

  const tryPlay = () => {
    if (!el.srcObject) return;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  };

  if (nextStream) {
    tryPlay();
    el.addEventListener('loadedmetadata', tryPlay);
    el.addEventListener('canplay', tryPlay);
    const tracks = nextStream.getVideoTracks();
    tracks.forEach((t) => t.addEventListener('unmute', tryPlay));
    return () => {
      el.removeEventListener('loadedmetadata', tryPlay);
      el.removeEventListener('canplay', tryPlay);
      tracks.forEach((t) => t.removeEventListener('unmute', tryPlay));
    };
  }
  return () => {};
}

/**
 * Reliably binds a remote MediaStream to an HTMLAudioElement on Android WebView and desktop browsers,
 * replaying on metadata/canplay/unmute and resuming once on the next user gesture if autoplay was blocked.
 */
export function attachMediaStreamToAudio(
  el: HTMLAudioElement | null,
  stream: MediaStream | null | undefined,
  options?: { volume?: number },
): () => void {
  if (!el) return () => {};
  el.autoplay = true;
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  if (typeof options?.volume === 'number') {
    el.volume = Math.max(0, Math.min(1, options.volume));
  }

  const nextStream = stream || null;
  if (el.srcObject !== nextStream) {
    el.srcObject = nextStream;
  }

  let detachGesture: (() => void) | null = null;
  const clearGesture = () => {
    if (detachGesture) {
      detachGesture();
      detachGesture = null;
    }
  };

  const tryPlay = () => {
    if (!el.srcObject) return;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.then(() => {
        clearGesture();
      }).catch(() => {
        if (!detachGesture && typeof window !== 'undefined') {
          const resume = () => {
            clearGesture();
            tryPlay();
          };
          window.addEventListener('pointerdown', resume, { once: true });
          window.addEventListener('click', resume, { once: true });
          detachGesture = () => {
            window.removeEventListener('pointerdown', resume);
            window.removeEventListener('click', resume);
          };
        }
      });
    }
  };

  if (nextStream) {
    tryPlay();
    el.addEventListener('loadedmetadata', tryPlay);
    el.addEventListener('canplay', tryPlay);
    const tracks = nextStream.getAudioTracks();
    tracks.forEach((t) => t.addEventListener('unmute', tryPlay));
    return () => {
      clearGesture();
      el.removeEventListener('loadedmetadata', tryPlay);
      el.removeEventListener('canplay', tryPlay);
      tracks.forEach((t) => t.removeEventListener('unmute', tryPlay));
    };
  }
  return () => {
    clearGesture();
  };
}
