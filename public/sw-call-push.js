/* Service Worker handler for all Zapp background push notifications, sounds, vibration, and tap actions */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function resolveScopedUrl(relPath) {
  try {
    return new URL(relPath, self.registration.scope).href;
  } catch {
    return relPath;
  }
}

function buildNotificationSpec(payload) {
  const data = payload && typeof payload === 'object' ? payload.data || payload : {};
  const kind = typeof data.kind === 'string' ? data.kind : data.callId ? 'call' : 'message';
  const senderName = typeof data.senderName === 'string' && data.senderName
    ? data.senderName
    : typeof data.callerName === 'string' && data.callerName
      ? data.callerName
      : 'Zapp';

  const iconUrl = resolveScopedUrl('pwa-192x192.png');
  const badgeUrl = resolveScopedUrl('pwa-192x192.png');
  const appUrl = resolveScopedUrl('./');

  const baseData = {
    kind,
    tag: typeof data.tag === 'string' && data.tag ? data.tag : `zapp-${kind}-${Date.now()}`,
    targetType: typeof data.targetType === 'string' ? data.targetType : kind === 'call' ? 'call' : 'chat',
    targetId: typeof data.targetId === 'string' ? data.targetId : '',
    callId: typeof data.callId === 'string' ? data.callId : '',
    callType: data.callType === 'video' ? 'video' : 'voice',
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
    senderName,
    url: appUrl,
  };

  const timestamp = typeof data.sentAtMs === 'number' && Number.isFinite(data.sentAtMs)
    ? data.sentAtMs
    : Date.now();

  if (kind === 'call') {
    const callLabel = baseData.callType === 'video' ? 'Video Call' : 'Voice Call';
    return {
      title: payload.title || `Incoming ${callLabel}`,
      options: {
        body: payload.body || `${senderName} is calling you on Zapp`,
        icon: iconUrl,
        badge: badgeUrl,
        tag: baseData.callId ? `zapp-call-${baseData.callId}` : baseData.tag,
        renotify: true,
        silent: false,
        requireInteraction: true,
        timestamp,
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
        icon: iconUrl,
        badge: badgeUrl,
        tag: baseData.tag,
        renotify: true,
        silent: false,
        requireInteraction: true,
        timestamp,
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
        icon: iconUrl,
        badge: badgeUrl,
        tag: baseData.tag,
        renotify: true,
        silent: false,
        requireInteraction: true,
        timestamp,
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
        icon: iconUrl,
        badge: badgeUrl,
        tag: baseData.tag,
        renotify: true,
        silent: false,
        timestamp,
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
        icon: iconUrl,
        badge: badgeUrl,
        tag: baseData.tag,
        renotify: true,
        silent: false,
        timestamp,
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
      icon: iconUrl,
      badge: badgeUrl,
      tag: baseData.tag,
      renotify: true,
      silent: false,
      timestamp,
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

    // Strict check: only treat user as actively viewing Zapp when the tab is BOTH visible AND focused
    const hasFocusedClient = windowClients.some(
      (c) => c.focused === true && c.visibilityState === 'visible',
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

    // Always display OS notification when outside the app, unfocused, minimized, or for urgent alerts
    const kind = spec.options.data.kind;
    if (
      !hasFocusedClient ||
      kind === 'call' ||
      kind === 'group_call' ||
      kind === 'missed_call' ||
      kind === 'game_invite' ||
      kind === 'test'
    ) {
      try {
        await self.registration.showNotification(spec.title, spec.options);
      } catch {
        // Retry without actions/vibrate for maximum browser compatibility (e.g. Safari/iOS Web Push)
        await self.registration.showNotification(spec.title, {
          body: spec.options.body,
          icon: spec.options.icon,
          tag: spec.options.tag,
          data: spec.options.data,
        });
      }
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
      const targetUrl = resolveScopedUrl(query ? `./?${query}` : './');
      await self.clients.openWindow(targetUrl);
    }
  };

  event.waitUntil(handleAction());
});
