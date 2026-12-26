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
  updateDoc,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { resolveApiUrl } from '../core/apiOrigin';
import { COLLECTIONS } from '../core/constants';
import { app, auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  CallKind,
  NotificationPreferences,
  UserNotification,
  UserNotificationKind,
  UserNotificationTargetType,
} from '../models/types';
import { ringtoneService } from './ringtoneService';

export type CallNotificationAction = 'accept' | 'decline' | 'open';

export interface NotificationActionEvent {
  action: string;
  kind: UserNotificationKind | 'test';
  targetType: UserNotificationTargetType | 'settings';
  targetId: string;
  callId: string;
}

export interface ReceivedPushPayload {
  title: string;
  body: string;
  kind: UserNotificationKind | 'test';
  tag: string;
  targetType: UserNotificationTargetType | 'settings';
  targetId: string;
  callId: string;
  senderUid: string;
  senderName: string;
}

const PREFS_STORAGE_KEY = 'zapp_notification_prefs_v1';
const DEVICE_ID_STORAGE_KEY = 'zapp_push_device_id_v1';
const PREFS_EVENT = 'zapp-notification-prefs-changed';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  soundEnabled: true,
  vibrationEnabled: true,
  soundProfile: 'zapp_classic',
  messages: true,
  rooms: true,
  calls: true,
  friends: true,
  gaming: true,
};

// Track recently shown notification tags so Firestore + Web Push never duplicate alerts or sounds
const handledNotificationTags = new Map<string, number>();

export function rememberHandledNotificationTag(tag: string): void {
  if (!tag) return;
  const now = Date.now();
  handledNotificationTags.set(tag, now);
  if (handledNotificationTags.size > 120) {
    for (const [k, ts] of handledNotificationTags.entries()) {
      if (now - ts > 60_000) handledNotificationTags.delete(k);
    }
  }
}

export function wasNotificationTagHandled(tag: string): boolean {
  if (!tag) return false;
  const ts = handledNotificationTags.get(tag);
  if (!ts) return false;
  if (Date.now() - ts > 60_000) {
    handledNotificationTags.delete(tag);
    return false;
  }
  return true;
}

export function loadNotificationPrefs(): NotificationPreferences {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_NOTIFICATION_PREFS;
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...parsed,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(
  patch: Partial<NotificationPreferences>,
): NotificationPreferences {
  const next: NotificationPreferences = {
    ...loadNotificationPrefs(),
    ...patch,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: next }));
    }
  } catch {
    // Ignore restricted storage
  }
  return next;
}

export function subscribeNotificationPrefs(
  onChange: (prefs: NotificationPreferences) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange(loadNotificationPrefs());
  window.addEventListener(PREFS_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(PREFS_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function isCategoryEnabledForKind(
  prefs: NotificationPreferences,
  kind: UserNotificationKind | 'test',
): boolean {
  if (!prefs.enabled) return false;
  switch (kind) {
    case 'message':
    case 'status_reply':
    case 'status_reaction':
      return prefs.messages;
    case 'room_message':
      return prefs.rooms;
    case 'call':
    case 'missed_call':
    case 'group_call':
    case 'shared_world':
      return prefs.calls;
    case 'friend_request':
    case 'friend_accepted':
      return prefs.friends;
    case 'game_invite':
      return prefs.gaming;
    case 'test':
    default:
      return true;
  }
}

export function getOrCreatePushDeviceId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
        return existing;
      }
      const generated =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `dev_${crypto.randomUUID().replace(/-/g, '')}`
          : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
      return generated;
    }
  } catch {
    // Fallback
  }
  return `dev_${Date.now().toString(36)}`;
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function isIosNonStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isIos && !standalone;
}

export async function requestCallNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  ringtoneService.unlockAudio();
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration('./');
    if (existing?.active) {
      return existing;
    }
    if (existing) {
      return await navigator.serviceWorker.ready;
    }
    const registered = await navigator.serviceWorker.register('./sw-call-push.js', { scope: './' });
    if (registered.active) return registered;
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

async function getFirebaseAuthHeader(): Promise<Record<string, string> | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const idToken = await user.getIdToken();
    return {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    };
  } catch {
    return null;
  }
}

/**
 * Registers this mobile/desktop browser's Web Push subscription with the Zapp server
 * so notifications reach the device even when outside the app or screen locked.
 */
export async function registerWebPushSubscription(uid: string): Promise<{
  ok: boolean;
  registeredDevices: number;
  reason?: string;
}> {
  if (!uid || typeof window === 'undefined') {
    return { ok: false, registeredDevices: 0, reason: 'Not signed in.' };
  }
  if (!isWebPushSupported()) {
    return {
      ok: false,
      registeredDevices: 0,
      reason: isIosNonStandalone()
        ? 'Add Zapp to your iPhone Home Screen first to enable background push.'
        : 'Web Push is not supported in this browser.',
    };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, registeredDevices: 0, reason: 'Notification permission not granted.' };
  }

  try {
    const headers = await getFirebaseAuthHeader();
    if (!headers) {
      return { ok: false, registeredDevices: 0, reason: 'Auth session unavailable.' };
    }

    const vapidUrl = resolveApiUrl('/api/push/vapid-public-key');
    if (!vapidUrl) {
      return {
        ok: false,
        registeredDevices: 0,
        reason: 'Background push requires a configured HTTPS backend origin (VITE_API_BASE_URL).',
      };
    }

    const keyRes = await fetch(vapidUrl);
    if (!keyRes.ok) {
      return { ok: false, registeredDevices: 0, reason: 'Push server unreachable.' };
    }
    const keyData = (await keyRes.json()) as { publicKey?: string };
    const publicKey = (keyData.publicKey || '').trim();
    if (!publicKey) {
      return { ok: false, registeredDevices: 0, reason: 'Push key unavailable.' };
    }

    const reg = await getActiveServiceWorkerRegistration();
    if (!reg || !reg.pushManager) {
      return { ok: false, registeredDevices: 0, reason: 'Service Worker unavailable.' };
    }

    const expectedKeyBytes = urlBase64ToUint8Array(publicKey);
    let sub = await reg.pushManager.getSubscription();

    // If server VAPID key rotated, replace stale subscription transparently
    if (sub && sub.options?.applicationServerKey) {
      const currentKeyBytes = new Uint8Array(sub.options.applicationServerKey);
      if (!uint8ArraysEqual(currentKeyBytes, expectedKeyBytes)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKeyBytes,
      });
    }

    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return { ok: false, registeredDevices: 0, reason: 'Browser returned incomplete push subscription.' };
    }

    const subscribeUrl = resolveApiUrl('/api/push/subscribe');
    if (!subscribeUrl) {
      return {
        ok: false,
        registeredDevices: 0,
        reason: 'Background push requires a configured HTTPS backend origin (VITE_API_BASE_URL).',
      };
    }
    const deviceId = getOrCreatePushDeviceId();
    const res = await fetch(subscribeUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        deviceId,
        subscription: {
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
        },
      }),
    });

    if (!res.ok) {
      return { ok: false, registeredDevices: 0, reason: 'Could not register device with push server.' };
    }

    const result = (await res.json()) as { ok?: boolean; registeredDevices?: number };
    return {
      ok: Boolean(result.ok),
      registeredDevices: result.registeredDevices || 1,
    };
  } catch (err) {
    return {
      ok: false,
      registeredDevices: 0,
      reason: err instanceof Error ? err.message : 'Push registration failed.',
    };
  }
}

export async function unregisterWebPushSubscription(): Promise<void> {
  try {
    const headers = await getFirebaseAuthHeader();
    const deviceId = getOrCreatePushDeviceId();
    const unsubscribeUrl = resolveApiUrl('/api/push/unsubscribe');
    if (headers && unsubscribeUrl) {
      await fetch(unsubscribeUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ deviceId }),
      }).catch(() => {});
    }
  } catch {
    // Non-fatal
  }
}

export async function fetchWebPushStatus(): Promise<{
  registeredDevices: number;
  hasCurrentDevice: boolean;
  persistentVapid: boolean;
}> {
  try {
    const headers = await getFirebaseAuthHeader();
    if (!headers) {
      return { registeredDevices: 0, hasCurrentDevice: false, persistentVapid: false };
    }
    const deviceId = getOrCreatePushDeviceId();
    const statusUrl = resolveApiUrl(`/api/push/status?deviceId=${encodeURIComponent(deviceId)}`);
    if (!statusUrl) {
      return { registeredDevices: 0, hasCurrentDevice: false, persistentVapid: false };
    }
    const res = await fetch(statusUrl, {
      headers: { Authorization: headers.Authorization },
    });
    if (!res.ok) {
      return { registeredDevices: 0, hasCurrentDevice: false, persistentVapid: false };
    }
    return (await res.json()) as {
      registeredDevices: number;
      hasCurrentDevice: boolean;
      persistentVapid: boolean;
    };
  } catch {
    return { registeredDevices: 0, hasCurrentDevice: false, persistentVapid: false };
  }
}

/**
 * Registers both Standard Web Push (VAPID via server.ts) and optional FCM Web Push token.
 */
export async function syncFcmPushToken(uid: string): Promise<string | null> {
  // Always register standard cross-device Web Push subscription first
  void registerWebPushSubscription(uid);

  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim();
  if (!vapidKey || typeof window === 'undefined') return null;
  if (!('Notification' in window) || Notification.permission !== 'granted') return null;

  try {
    const supported = await isSupported();
    if (!supported) return null;
    const swReg = await getActiveServiceWorkerRegistration();
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      ...(swReg ? { serviceWorkerRegistration: swReg } : {}),
    });
    if (token) {
      await updateDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRIVATE, 'account'), {
        fcmToken: token.slice(0, 512),
        updatedAt: serverTimestamp(),
      });
      return token;
    }
  } catch {
    // Non-fatal if FCM VAPID not configured
  }
  return null;
}

/**
 * Dispatches a cross-device notification to one or more recipient UIDs:
 * 1) Writes to recipient's Firestore /users/{uid}/notifications inbox (instant live + sound)
 * 2) Sends a high-priority Web Push via /api/push/send (reaches mobile even outside the app)
 */
export async function dispatchCrossDeviceNotification(params: {
  recipientUids: string[];
  senderUid: string;
  senderName: string;
  kind: UserNotificationKind;
  title: string;
  body: string;
  targetType: UserNotificationTargetType;
  targetId?: string;
  tag?: string;
  callId?: string;
  callType?: CallKind;
  skipFirestoreInbox?: boolean;
}): Promise<void> {
  const recipients = Array.from(
    new Set(params.recipientUids.filter((u) => u && u !== params.senderUid)),
  ).slice(0, 50);
  if (recipients.length === 0) return;

  const cleanSenderName = (params.senderName || 'Zapp Friend').trim().slice(0, 60) || 'Zapp Friend';
  const cleanTitle = (params.title || cleanSenderName).trim().slice(0, 80) || 'Zapp';
  const cleanBody = (params.body || 'New activity on Zapp').trim().slice(0, 180) || 'New activity on Zapp';
  const cleanTargetId = (params.targetId || '').trim().slice(0, 128);
  const rawTag = (params.tag || `zapp-${params.kind}-${Date.now().toString(36)}`)
    .replace(/[^a-zA-Z0-9_:-]/g, '')
    .slice(0, 80);
  const cleanTag = rawTag || `zapp-${params.kind}-${Date.now()}`;

  const tasks: Promise<unknown>[] = [];

  // 1. Firestore notification inbox (instant delivery for open/background tabs + bell history)
  if (!params.skipFirestoreInbox) {
    const firestoreTask = (async () => {
      // Write individually so one blocked/missing recipient never blocks others
      await Promise.all(
        recipients.slice(0, 25).map(async (recipientUid) => {
          try {
            const notifRef = doc(collection(db, COLLECTIONS.USERS, recipientUid, COLLECTIONS.NOTIFICATIONS));
            await setDoc(notifRef, {
              senderUid: params.senderUid,
              senderName: cleanSenderName,
              kind: params.kind,
              title: cleanTitle,
              body: cleanBody,
              tag: cleanTag,
              targetType: params.targetType,
              targetId: cleanTargetId,
              read: false,
              createdAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal if recipient blocked sender or offline
          }
        }),
      );
    })();
    tasks.push(firestoreTask);
  }

  // 2. Server Web Push (wakes mobile phone with OS sound & vibration even when outside the app)
  const webPushTask = (async () => {
    try {
      const headers = await getFirebaseAuthHeader();
      const sendUrl = resolveApiUrl('/api/push/send');
      if (!headers || !sendUrl) return;
      await fetch(sendUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          recipientUids: recipients,
          kind: params.kind,
          title: cleanTitle,
          body: cleanBody,
          tag: cleanTag,
          targetType: params.targetType,
          targetId: cleanTargetId,
          callId: params.callId || '',
          callType: params.callType || 'voice',
          senderName: cleanSenderName,
        }),
      });
    } catch {
      // Non-fatal if push endpoint offline
    }
  })();
  tasks.push(webPushTask);

  await Promise.all(tasks);
}

export async function sendTestPushToSelf(): Promise<{
  ok: boolean;
  via: 'webpush' | 'local';
  message: string;
}> {
  const prefs = loadNotificationPrefs();
  if (prefs.soundEnabled) {
    ringtoneService.playNotificationSound('test', prefs.soundProfile, {
      vibrate: prefs.vibrationEnabled,
      bypassThrottle: true,
    });
  }

  const uid = auth.currentUser?.uid;
  if (
    uid &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    await registerWebPushSubscription(uid);
  }

  try {
    const headers = await getFirebaseAuthHeader();
    const testUrl = resolveApiUrl('/api/push/test');
    if (headers && testUrl) {
      const res = await fetch(testUrl, {
        method: 'POST',
        headers,
      });
      if (res.ok) {
        const data = (await res.json()) as { sent?: number };
        if ((data.sent || 0) > 0) {
          return {
            ok: true,
            via: 'webpush',
            message: 'Background push sent to this device with sound!',
          };
        }
      }
    }
  } catch {
    // Fall through to local service worker notification
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    await showSystemNotification({
      kind: 'test',
      title: 'Zapp · Test Alert',
      body: 'Sound and system notifications are working on this device!',
      tag: `zapp-test-${Date.now()}`,
      targetType: 'settings',
      targetId: '',
    });
    return {
      ok: true,
      via: 'local',
      message: 'Local notification triggered with sound.',
    };
  }

  return {
    ok: false,
    via: 'local',
    message: 'Enable browser notifications first to receive alerts outside the app.',
  };
}

/**
 * Subscribe to the current user's private cross-device notification inbox.
 */
export function subscribeUserNotifications(
  uid: string,
  onData: (items: UserNotification[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.USERS}/${uid}/${COLLECTIONS.NOTIFICATIONS}`;
  const q = query(
    collection(db, COLLECTIONS.USERS, uid, COLLECTIONS.NOTIFICATIONS),
    orderBy('createdAt', 'desc'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserNotification, 'id'>),
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.NOTIFICATIONS, notificationId), {
      read: true,
    });
  } catch {
    // Ignore if already read or deleted
  }
}

export async function markAllNotificationsRead(
  uid: string,
  items: UserNotification[],
): Promise<void> {
  const unread = items.filter((n) => !n.read).slice(0, 20);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of unread) {
      batch.update(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.NOTIFICATIONS, item.id), {
        read: true,
      });
    }
    await batch.commit();
  } catch {
    // Ignore partial failure
  }
}

export async function deleteUserNotification(uid: string, notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.NOTIFICATIONS, notificationId));
  } catch {
    // Ignore
  }
}

/**
 * Shows an OS-level notification (with sound & vibration) through the active Service Worker
 * or falls back to the Notification API when the app is minimized or in another tab.
 */
export async function showSystemNotification(params: {
  kind: UserNotificationKind | 'test';
  title: string;
  body: string;
  tag: string;
  targetType: UserNotificationTargetType | 'settings';
  targetId?: string;
  callId?: string;
  callType?: CallKind;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const prefs = loadNotificationPrefs();
  if (!isCategoryEnabledForKind(prefs, params.kind)) return;

  rememberHandledNotificationTag(params.tag);

  const vibrate = prefs.vibrationEnabled
    ? params.kind === 'call'
      ? [350, 150, 350, 150, 350]
      : params.kind === 'game_invite'
        ? [180, 70, 120, 70, 200]
        : [160, 80, 160]
    : undefined;

  const actions =
    params.kind === 'call'
      ? [
          { action: 'accept', title: 'Accept' },
          { action: 'decline', title: 'Decline' },
        ]
      : params.kind === 'game_invite'
        ? [{ action: 'open', title: 'Open Game' }]
        : params.kind === 'room_message' || params.kind === 'group_call'
          ? [{ action: 'open', title: 'Open Room' }]
          : params.kind === 'friend_request' || params.kind === 'friend_accepted'
            ? [{ action: 'open', title: 'View Friends' }]
            : [{ action: 'open', title: 'Open Zapp' }];

  let iconUrl = './pwa-192x192.png';
  try {
    iconUrl = new URL('pwa-192x192.png', window.location.href).href;
  } catch {
    // Keep relative fallback
  }

  const notifOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    actions?: { action: string; title: string }[];
  } = {
    body: params.body,
    icon: iconUrl,
    badge: iconUrl,
    tag: params.tag,
    renotify: true,
    silent: !prefs.soundEnabled,
    requireInteraction:
      params.kind === 'call' || params.kind === 'group_call' || params.kind === 'game_invite',
    ...(vibrate ? { vibrate } : {}),
    data: {
      kind: params.kind,
      tag: params.tag,
      targetType: params.targetType,
      targetId: params.targetId || '',
      callId: params.callId || '',
      callType: params.callType || 'voice',
    },
    actions,
  };

  try {
    const reg = await getActiveServiceWorkerRegistration();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(params.title, notifOptions);
      return;
    }

    const n = new Notification(params.title, {
      body: params.body,
      icon: iconUrl,
      tag: params.tag,
      silent: !prefs.soundEnabled,
      requireInteraction: notifOptions.requireInteraction,
    });
    n.onclick = () => {
      window.focus();
      n.close();
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('zapp-notification-events');
        bc.postMessage({
          type: 'ZAPP_NOTIFICATION_ACTION',
          action: 'open',
          kind: params.kind,
          targetType: params.targetType,
          targetId: params.targetId || '',
          callId: params.callId || '',
        });
        bc.close();
      }
    };
  } catch {
    // Ignore browser notification suppression
  }
}

/**
 * Shows a rich Android / Desktop OS notification with Accept & Decline action buttons
 * whenever the app is minimized or in a background tab.
 */
export async function showIncomingCallNotification(params: {
  callId: string;
  callerName: string;
  callType: CallKind;
}): Promise<void> {
  const title = `Incoming ${params.callType === 'video' ? 'Video Call' : 'Voice Call'}`;
  const body = `${params.callerName} is calling you on Zapp`;
  const tag = `zapp-call-${params.callId}`;
  await showSystemNotification({
    kind: 'call',
    title,
    body,
    tag,
    targetType: 'call',
    targetId: params.callId,
    callId: params.callId,
    callType: params.callType,
  });
}

export async function dismissIncomingCallNotification(callId: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await getActiveServiceWorkerRegistration();
    if (!reg) return;
    const notifications = await reg.getNotifications({ tag: `zapp-call-${callId}` });
    notifications.forEach((n) => n.close());
  } catch {
    // Ignore
  }
}

/**
 * Short-window event deduplicator so simultaneous Service Worker `postMessage` and
 * `BroadcastChannel` deliveries never double-trigger notification callbacks.
 */
export function createNotificationEventDeduper(windowMs = 1500): (key: string, nowMs?: number) => boolean {
  const seen = new Map<string, number>();
  return (key: string, nowMs = Date.now()): boolean => {
    const prev = seen.get(key);
    if (prev !== undefined && nowMs - prev < windowMs) {
      return false;
    }
    seen.set(key, nowMs);
    if (seen.size > 100) {
      for (const [k, ts] of seen.entries()) {
        if (nowMs - ts >= windowMs) seen.delete(k);
      }
    }
    return true;
  };
}

export function subscribeCallNotificationActions(
  onAction: (callId: string, action: CallNotificationAction) => void,
): () => void {
  const shouldProcess = createNotificationEventDeduper(1500);
  const dispatch = (raw: unknown) => {
    const payload = raw as { type?: string; action?: CallNotificationAction; callId?: string } | null;
    if (payload?.type === 'ZAPP_CALL_NOTIFICATION_ACTION' && payload.callId) {
      const action = payload.action || 'open';
      if (!shouldProcess(`call:${payload.callId}:${action}`)) return;
      onAction(payload.callId, action);
    }
  };

  const swHandler = (event: MessageEvent) => dispatch(event.data);

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', swHandler);
  }

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel('zapp-call-events');
    bc.onmessage = (event: MessageEvent) => dispatch(event.data);
  }

  return () => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swHandler);
    }
    if (bc) {
      bc.close();
    }
  };
}

/**
 * Subscribe to general Service Worker notification click actions & push arrival notices.
 */
export function subscribeNotificationEvents(callbacks: {
  onAction: (event: NotificationActionEvent) => void;
  onPushReceived?: (payload: ReceivedPushPayload) => void;
}): () => void {
  const shouldProcess = createNotificationEventDeduper(1500);

  const handleData = (raw: unknown) => {
    const msg = raw as {
      type?: string;
      action?: string;
      kind?: UserNotificationKind | 'test';
      targetType?: UserNotificationTargetType | 'settings';
      targetId?: string;
      callId?: string;
      payload?: ReceivedPushPayload;
    } | null;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'ZAPP_NOTIFICATION_ACTION') {
      const action = msg.action || 'open';
      const targetType = msg.targetType || 'chat';
      const targetId = msg.targetId || '';
      const callId = msg.callId || '';
      if (!shouldProcess(`act:${action}:${targetType}:${targetId}:${callId}`)) return;
      callbacks.onAction({
        action,
        kind: msg.kind || 'message',
        targetType,
        targetId,
        callId,
      });
    } else if (msg.type === 'ZAPP_PUSH_RECEIVED' && msg.payload) {
      const pushKey = `push:${msg.payload.tag || ''}:${msg.payload.kind || ''}:${msg.payload.targetId || ''}:${msg.payload.callId || ''}`;
      if (!shouldProcess(pushKey)) return;
      if (msg.payload.tag) {
        rememberHandledNotificationTag(msg.payload.tag);
      }
      callbacks.onPushReceived?.(msg.payload);
    }
  };

  const swHandler = (event: MessageEvent) => handleData(event.data);
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', swHandler);
  }

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel('zapp-notification-events');
    bc.onmessage = (event: MessageEvent) => handleData(event.data);
  }

  return () => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swHandler);
    }
    if (bc) {
      bc.close();
    }
  };
}
