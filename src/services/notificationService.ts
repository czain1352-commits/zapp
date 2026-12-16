import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { COLLECTIONS } from '../core/constants';
import { app, db } from '../core/firebase';
import { CallKind } from '../models/types';

export type CallNotificationAction = 'accept' | 'decline' | 'open';

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestCallNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * Registers FCM Web Push token into /users/{uid}/private/account when VITE_FIREBASE_VAPID_KEY
 * is configured and notifications are granted.
 */
export async function syncFcmPushToken(uid: string): Promise<string | null> {
  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim();
  if (!vapidKey || typeof window === 'undefined') return null;
  if (!('Notification' in window) || Notification.permission !== 'granted') return null;

  try {
    const supported = await isSupported();
    if (!supported) return null;
    const swReg =
      'serviceWorker' in navigator ? await navigator.serviceWorker.ready.catch(() => undefined) : undefined;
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
    // Non-fatal if push service unavailable or VAPID invalid
  }
  return null;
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
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const title = `Incoming ${params.callType === 'video' ? 'Video Call' : 'Voice Call'}`;
  const body = `${params.callerName} is calling you on Zapp`;
  const tag = `zapp-call-${params.callId}`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: './pwa-192x192.png',
          badge: './pwa-192x192.png',
          tag,
          requireInteraction: true,
          data: { callId: params.callId, callType: params.callType },
          actions: [
            { action: 'accept', title: 'Accept' },
            { action: 'decline', title: 'Decline' },
          ],
        } as NotificationOptions);
        return;
      }
    }
    const n = new Notification(title, {
      body,
      icon: './pwa-192x192.png',
      tag,
      requireInteraction: true,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Ignore browser notification suppression
  }
}

export async function dismissIncomingCallNotification(callId: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const notifications = await reg.getNotifications({ tag: `zapp-call-${callId}` });
    notifications.forEach((n) => n.close());
  } catch {
    // Ignore
  }
}

export function subscribeCallNotificationActions(
  onAction: (callId: string, action: CallNotificationAction) => void,
): () => void {
  const swHandler = (event: MessageEvent) => {
    const payload = event.data as { type?: string; action?: CallNotificationAction; callId?: string } | null;
    if (payload?.type === 'ZAPP_CALL_NOTIFICATION_ACTION' && payload.callId) {
      onAction(payload.callId, payload.action || 'open');
    }
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', swHandler);
  }

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel('zapp-call-events');
    bc.onmessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; action?: CallNotificationAction; callId?: string } | null;
      if (payload?.type === 'ZAPP_CALL_NOTIFICATION_ACTION' && payload.callId) {
        onAction(payload.callId, payload.action || 'open');
      }
    };
  }

  return () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swHandler);
    }
    if (bc) {
      bc.close();
    }
  };
}
