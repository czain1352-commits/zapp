/* Service Worker handler for all Zapp background push notifications, sounds, vibration, and tap actions */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function buildNotificationSpec(payload) {
  const data = payload && typeof payload === 'object' ? payload.data || payload : {};
  const kind = typeof data.kind === 'string' ? data.kind : data.callId ? 'call' : 'message';
  const senderName = typeof data.senderName === 'string' && data.senderName
    ? data.senderName
    : typeof data.callerName === 'string' && data.callerName
      ? data.callerName
      : 'Zapp';

  const baseData = {
    kind,
    tag: typeof data.tag === 'string' && data.tag ? data.tag : `zapp-${kind}-${Date.now()}`,
    targetType: typeof data.targetType === 'string' ? data.targetType : kind === 'call' ? 'call' : 'chat',
    targetId: typeof data.targetId === 'string' ? data.targetId : '',
    callId: typeof data.callId === 'string' ? data.callId : '',
    callType: data.callType === 'video' ? 'video' : 'voice',
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
    senderName,
    url: './',
  };

  if (kind === 'call') {
    const callLabel = baseData.callType === 'video' ? 'Video Call' : 'Voice Call';
    return {
      title: payload.title || `Incoming ${callLabel}`,
      options: {
        body: payload.body || `${senderName} is calling you on Zapp`,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
        tag: baseData.callId ? `zapp-call-${baseData.callId}` : baseData.tag,
        renotify: true,
        silent: false,
        requireInteraction: true,
        vibrate: [350, 150, 350, 150, 350, 150, 350],
        data: baseData,
        actions: [
          { action: 'accept', title: 'Accept' },
          { action: 'decline', title: 'Decline' },
        ],
      },
    };
  }

  if (kind === 'group_call') {
    return {
      title: payload.title || 'Group Call Started',
      options: {
        body: payload.body || `${senderName} started a hangout call`,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
        tag: baseData.tag,
        renotify: true,
        silent: false,
        requireInteraction: true,
        vibrate: [260, 120, 260, 120, 260],
        data: baseData,
        actions: [{ action: 'open', title: 'Join Room' }],
      },
    };
  }

  if (kind === 'game_invite') {
    return {
      title: payload.title || 'Gaming World Invite',
      options: {
        body: payload.body || `${senderName} invited you to play on Zapp`,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
        tag: baseData.tag,
        renotify: true,
        silent: false,
        requireInteraction: true,
        vibrate: [180, 70, 120, 70, 220],
        data: baseData,
        actions: [{ action: 'open', title: 'Open Game' }],
      },
    };
  }

  if (kind === 'friend_request' || kind === 'friend_accepted') {
    return {
      title: payload.title || (kind === 'friend_request' ? 'New Friend Request' : 'Friend Request Accepted'),
      options: {
        body: payload.body || `${senderName} connected with you on Zapp`,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
        tag: baseData.tag,
        renotify: true,
        silent: false,
        vibrate: [180, 90, 180],
        data: baseData,
        actions: [{ action: 'open', title: 'View Friends' }],
      },
    };
  }

  if (kind === 'missed_call') {
    return {
      title: payload.title || 'Missed Call',
      options: {
        body: payload.body || `You missed a call from ${senderName}`,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
        tag: baseData.tag,
        renotify: true,
        silent: false,
        vibrate: [200, 100, 200],
        data: baseData,
        actions: [{ action: 'open', title: 'Open Chat' }],
      },
    };
  }

  // message, room_message, shared_world, test, default
  const actionLabel =
    kind === 'room_message'
      ? 'Open Room'
      : kind === 'test'
        ? 'Open Zapp'
        : 'Open Chat';

  return {
    title: payload.title || senderName || 'Zapp',
    options: {
      body: payload.body || 'You have a new notification on Zapp',
      icon: './pwa-192x192.png',
      badge: './pwa-192x192.png',
      tag: baseData.tag,
      renotify: true,
      silent: false,
      vibrate: [160, 80, 160],
      data: baseData,
      actions: [{ action: 'open', title: actionLabel }],
    },
  };
}

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Zapp', body: event.data.text() };
  }

  const spec = buildNotificationSpec(payload);

  const handlePush = async () => {
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });

    const hasFocusedClient = windowClients.some(
      (c) => c.visibilityState === 'visible' || c.focused === true,
    );

    // Notify any open tabs so they can deduplicate and play foreground audio cleanly
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('zapp-notification-events');
        bc.postMessage({
          type: 'ZAPP_PUSH_RECEIVED',
          payload: {
            title: spec.title,
            body: spec.options.body,
            ...spec.options.data,
          },
        });
        bc.close();
      }
    } catch {
      // Ignore BroadcastChannel restriction
    }

    for (const client of windowClients) {
      try {
        client.postMessage({
          type: 'ZAPP_PUSH_RECEIVED',
          payload: {
            title: spec.title,
            body: spec.options.body,
            ...spec.options.data,
          },
        });
      } catch {
        // Ignore closed client
      }
    }

    // Always display OS notification when outside the app, minimized, or for calls & test alerts
    const kind = spec.options.data.kind;
    if (!hasFocusedClient || kind === 'call' || kind === 'test') {
      await self.registration.showNotification(spec.title, spec.options);
    }
  };

  event.waitUntil(handlePush());
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = notification.data || {};
  const action = event.action || 'open';
  const callId = data.callId || '';
  const targetType = data.targetType || (callId ? 'call' : 'chat');
  const targetId = data.targetId || '';

  notification.close();

  const handleAction = async () => {
    const notifMessage = {
      type: 'ZAPP_NOTIFICATION_ACTION',
      action,
      kind: data.kind || 'message',
      targetType,
      targetId,
      callId,
    };

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bcNotif = new BroadcastChannel('zapp-notification-events');
        bcNotif.postMessage(notifMessage);
        bcNotif.close();

        if (callId) {
          const bcCall = new BroadcastChannel('zapp-call-events');
          bcCall.postMessage({ type: 'ZAPP_CALL_NOTIFICATION_ACTION', action, callId });
          bcCall.close();
        }
      }
    } catch {
      // Ignore BroadcastChannel restriction
    }

    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });

    if (windowClients.length > 0) {
      const client = windowClients[0];
      if ('focus' in client) {
        await client.focus();
      }
      client.postMessage(notifMessage);
      if (callId) {
        client.postMessage({
          type: 'ZAPP_CALL_NOTIFICATION_ACTION',
          action,
          callId,
        });
      }
    } else if (self.clients.openWindow) {
      const params = new URLSearchParams();
      if (targetType) params.set('notifNav', targetType);
      if (targetId) params.set('targetId', targetId);
      if (callId) {
        params.set('callId', callId);
        params.set('callAction', action);
      }
      const query = params.toString();
      await self.clients.openWindow(query ? `./?${query}` : './');
    }
  };

  event.waitUntil(handleAction());
});
