import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '../../..');

describe('Background Notifications (Outside App / Locked Screen)', () => {
  it('uses strict focused && visible check and absolute scoped URLs in sw-call-push.js', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public/sw-call-push.js'), 'utf8');
    assert.match(sw, /resolveScopedUrl/);
    assert.match(sw, /self\.registration\.scope/);
    assert.match(sw, /c\.focused === true && c\.visibilityState === 'visible'/);
    assert.equal(sw.includes("c.visibilityState === 'visible' || c.focused === true"), false);
    assert.match(sw, /kind === 'call'/);
    assert.match(sw, /kind === 'group_call'/);
    assert.match(sw, /kind === 'missed_call'/);
    assert.match(sw, /kind === 'game_invite'/);
    assert.match(sw, /kind === 'test'/);
    assert.match(sw, /self\.registration\.showNotification/);
  });

  it('persists VAPID keys and push device registry in server.ts while validating loaded endpoints', () => {
    const server = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
    assert.match(server, /loadOrCreatePersistentVapidKeys/);
    assert.match(server, /loadPushDevicesFromDisk/);
    assert.match(server, /flushPushDevicesToDisk/);
    assert.match(server, /schedulePersistPushDevices/);
    assert.match(server, /isAllowedPushEndpoint/);
    assert.match(server, /persistPushSubscriptionToFirestore/);
    assert.match(server, /hydrateOwnPushSubscriptionsFromFirestore/);
  });

  it('ignores local .data/ directory in .gitignore and syncs push on reconnect in App.tsx', () => {
    const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    const app = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    const svc = fs.readFileSync(path.join(ROOT, 'src/services/notificationService.ts'), 'utf8');

    assert.match(gitignore, /\.data\//);
    assert.match(app, /addEventListener\('online', onOnlineSync\)/);
    assert.match(svc, /new URL\('pwa-192x192\.png', window\.location\.href\)\.href/);
    assert.match(svc, /sw-call-push\.js/);
  });
});
