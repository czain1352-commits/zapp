/* Service Worker handler for background incoming call notifications and Accept/Decline actions */

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Zapp Call', body: event.data.text() };
  }

  const data = payload.data || payload;
  if (data.kind !== 'call' && !data.callId) return;

  const callId = data.callId || '';
  const callerName = data.callerName || 'Friend';
  const callType = data.callType === 'video' ? 'Video Call' : 'Voice Call';

  event.waitUntil(
    self.registration.showNotification(`Incoming ${callType}`, {
      body: `${callerName} is calling you on Zapp`,
      icon: './pwa-192x192.png',
      badge: './pwa-192x192.png',
      tag: `zapp-call-${callId}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [300, 150, 300, 150, 300],
      data: { callId, callType: data.callType || 'voice', url: './' },
      actions: [
        { action: 'accept', title: 'Accept' },
        { action: 'decline', title: 'Decline' },
      ],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = notification.data || {};
  const action = event.action || 'open';
  const callId = data.callId || '';

  notification.close();

  const handleAction = async () => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('zapp-call-events');
        bc.postMessage({ type: 'ZAPP_CALL_NOTIFICATION_ACTION', action, callId });
        bc.close();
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
      client.postMessage({
        type: 'ZAPP_CALL_NOTIFICATION_ACTION',
        action,
        callId,
      });
    } else if (self.clients.openWindow) {
      const targetUrl = callId
        ? `./?callId=${encodeURIComponent(callId)}&callAction=${encodeURIComponent(action)}`
        : './';
      await self.clients.openWindow(targetUrl);
    }
  };

  event.waitUntil(handleAction());
});
