import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db } from '../core/firebase';
import { CustomSticker } from '../models/types';

const MAX_STICKER_DATA_URL_LEN = 140_000;
const ALLOWED_STICKER_MIMES = new Set(['image/png', 'image/webp', 'image/jpeg', 'image/jpg', 'image/gif']);
const ALLOWED_STICKER_EXTS = new Set(['.png', '.webp', '.jpg', '.jpeg', '.gif']);

export function subscribeCustomStickers(
  uid: string,
  onData: (stickers: CustomSticker[]) => void,
): () => void {
  const q = query(
    collection(db, COLLECTIONS.USERS, uid, COLLECTIONS.STICKERS),
    orderBy('createdAt', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CustomSticker, 'id'>),
        })),
      );
    },
    () => onData([]),
  );
}

/**
 * Resizes and compresses a user-selected image into a crisp 256x256 sticker
 * preserving transparency when supported.
 */
export async function compressStickerImage(file: File): Promise<string> {
  const mime = (file.type || '').toLowerCase().trim();
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  const allowedByMime = mime ? ALLOWED_STICKER_MIMES.has(mime) : ALLOWED_STICKER_EXTS.has(ext);
  if (!allowedByMime) {
    throw new Error('Please choose a PNG, WebP, JPG, or GIF image for your sticker.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode sticker image.'));
      el.src = bitmapUrl;
    });

    const maxDim = 256;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not prepare sticker canvas.');
    }
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Prefer WebP (supports transparency + superior compression), fallback to PNG / JPEG
    const qualities = [0.88, 0.76, 0.62, 0.48];
    for (const q of qualities) {
      const webp = canvas.toDataURL('image/webp', q);
      if (webp.startsWith('data:image/webp;base64,') && webp.length <= MAX_STICKER_DATA_URL_LEN) {
        return webp;
      }
    }

    const png = canvas.toDataURL('image/png');
    if (png.length <= MAX_STICKER_DATA_URL_LEN) {
      return png;
    }

    for (const q of [0.82, 0.65, 0.5]) {
      const jpeg = canvas.toDataURL('image/jpeg', q);
      if (jpeg.length <= MAX_STICKER_DATA_URL_LEN) {
        return jpeg;
      }
    }

    throw new Error('Sticker image is too detailed. Try a simpler or smaller image.');
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadCustomSticker(
  uid: string,
  file: File,
  rawLabel?: string,
): Promise<CustomSticker> {
  const imageDataUrl = await compressStickerImage(file);
  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
  const label = (rawLabel || baseName || 'My Sticker').trim().slice(0, 40) || 'My Sticker';
  const stickerId = `stk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const ref = doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.STICKERS, stickerId);
  await setDoc(ref, {
    ownerUid: uid,
    label,
    imageDataUrl,
    createdAt: serverTimestamp(),
  });

  return {
    id: stickerId,
    ownerUid: uid,
    label,
    imageDataUrl,
  };
}

export async function deleteCustomSticker(uid: string, stickerId: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.STICKERS, stickerId));
}
