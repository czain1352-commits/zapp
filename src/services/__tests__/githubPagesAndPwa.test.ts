import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DEFAULT_ALLOWED_CORS_ORIGINS,
  isAllowedCorsOrigin,
  isBackendApiAvailable,
  isStaticGitHubPagesHost,
  normalizeApiBaseUrl,
  parseAllowedCorsOrigins,
  resolveApiUrl,
} from '../../core/apiOrigin';

const ROOT = path.resolve(import.meta.dirname, '../../..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Step 8: GitHub Pages Deployment, PWA Compatibility & Backend Origin', () => {
  describe('HTTPS backend origin normalization & resolution', () => {
    it('accepts valid HTTPS origins and localhost HTTP origins', () => {
      assert.equal(normalizeApiBaseUrl('https://api.zapp.example'), 'https://api.zapp.example');
      assert.equal(normalizeApiBaseUrl('https://api.zapp.example///'), 'https://api.zapp.example');
      assert.equal(
        normalizeApiBaseUrl('https://api.zapp.example/backend/'),
        'https://api.zapp.example/backend',
      );
      assert.equal(normalizeApiBaseUrl('http://localhost:3000'), 'http://localhost:3000');
      assert.equal(normalizeApiBaseUrl('http://127.0.0.1:8080/'), 'http://127.0.0.1:8080');
    });

    it('rejects insecure remote HTTP, wildcards, credentials, query strings, hashes, and invalid URLs', () => {
      assert.equal(normalizeApiBaseUrl('http://api.zapp.example'), null);
      assert.equal(normalizeApiBaseUrl('*'), null);
      assert.equal(normalizeApiBaseUrl(''), null);
      assert.equal(normalizeApiBaseUrl('   '), null);
      assert.equal(normalizeApiBaseUrl(null), null);
      assert.equal(normalizeApiBaseUrl('javascript:alert(1)'), null);
      assert.equal(normalizeApiBaseUrl('https://user:pass@api.zapp.example'), null);
      assert.equal(normalizeApiBaseUrl('https://api.zapp.example?token=secret'), null);
      assert.equal(normalizeApiBaseUrl('https://api.zapp.example#frag'), null);
      assert.equal(normalizeApiBaseUrl('not-a-url'), null);
    });

    it('detects GitHub Pages hosts accurately', () => {
      assert.equal(isStaticGitHubPagesHost('czain1352-commits.github.io'), true);
      assert.equal(isStaticGitHubPagesHost('GITHUB.IO'), true);
      assert.equal(isStaticGitHubPagesHost('ais-dev-example.asia-northeast1.run.app'), false);
      assert.equal(isStaticGitHubPagesHost('localhost'), false);
    });

    it('returns null on GitHub Pages when VITE_API_BASE_URL is missing instead of broken 404 HTML requests', () => {
      assert.equal(
        resolveApiUrl('/api/push/status', {
          apiBaseUrl: null,
          hostname: 'czain1352-commits.github.io',
        }),
        null,
      );
      assert.equal(
        isBackendApiAvailable({
          apiBaseUrl: '',
          hostname: 'czain1352-commits.github.io',
        }),
        false,
      );
    });

    it('routes /api/* requests to the configured HTTPS backend origin on GitHub Pages', () => {
      assert.equal(
        resolveApiUrl('/api/push/status', {
          apiBaseUrl: 'https://zapp-api.run.app/',
          hostname: 'czain1352-commits.github.io',
        }),
        'https://zapp-api.run.app/api/push/status',
      );
      assert.equal(
        isBackendApiAvailable({
          apiBaseUrl: 'https://zapp-api.run.app',
          hostname: 'czain1352-commits.github.io',
        }),
        true,
      );
    });

    it('keeps relative /api/* paths on same-origin Express deployments and rejects non-/api paths', () => {
      assert.equal(
        resolveApiUrl('/api/admin/verify', {
          apiBaseUrl: null,
          hostname: 'ais-dev-example.asia-northeast1.run.app',
        }),
        '/api/admin/verify',
      );
      assert.equal(
        resolveApiUrl('api/health', {
          apiBaseUrl: null,
          hostname: 'localhost',
        }),
        '/api/health',
      );
      assert.equal(resolveApiUrl('/secret/internal', { apiBaseUrl: 'https://zapp-api.run.app' }), null);
    });
  });

  describe('Strict CORS allowlist policy', () => {
    it('includes GitHub Pages and Capacitor origins by default and merges valid extra origins', () => {
      const allowed = parseAllowedCorsOrigins(
        'https://admin.zapp.example, http://evil.example, *',
        'https://zapp-api.run.app',
      );
      for (const origin of DEFAULT_ALLOWED_CORS_ORIGINS) {
        assert.equal(allowed.has(origin), true, `Missing default CORS origin: ${origin}`);
      }
      assert.equal(allowed.has('https://admin.zapp.example'), true);
      assert.equal(allowed.has('https://zapp-api.run.app'), true);
      assert.equal(allowed.has('http://evil.example'), false);
      assert.equal(allowed.has('*'), false);
    });

    it('allows exact allowlisted and same-host origins while rejecting wildcards, null, and untrusted hosts', () => {
      const allowed = parseAllowedCorsOrigins('https://custom.zapp.example');
      assert.equal(
        isAllowedCorsOrigin({
          origin: 'https://czain1352-commits.github.io',
          allowedOrigins: allowed,
        }),
        'https://czain1352-commits.github.io',
      );
      assert.equal(
        isAllowedCorsOrigin({
          origin: 'capacitor://localhost',
          allowedOrigins: allowed,
        }),
        'capacitor://localhost',
      );
      assert.equal(
        isAllowedCorsOrigin({
          origin: 'https://zapp-api.run.app',
          allowedOrigins: allowed,
          requestHost: 'zapp-api.run.app',
        }),
        'https://zapp-api.run.app',
      );
      assert.equal(
        isAllowedCorsOrigin({
          origin: '*',
          allowedOrigins: allowed,
        }),
        null,
      );
      assert.equal(
        isAllowedCorsOrigin({
          origin: 'null',
          allowedOrigins: allowed,
        }),
        null,
      );
      assert.equal(
        isAllowedCorsOrigin({
          origin: 'https://evil.github.io',
          allowedOrigins: allowed,
          requestHost: 'zapp-api.run.app',
        }),
        null,
      );
      assert.equal(
        isAllowedCorsOrigin({
          origin: 'https://czain1352-commits.github.io/zapp',
          allowedOrigins: allowed,
        }),
        null,
      );
    });
  });

  describe('GitHub Pages workflow & Vite base configuration', () => {
    it('removed the misnamed root workflow file and keeps a valid .github/workflows/deploy.yml', () => {
      assert.equal(
        fs.existsSync(path.join(ROOT, 'dot github slash workflows slash deploy dot yml')),
        false,
        'Misnamed root workflow file must be removed',
      );
      const workflow = readRepoFile('.github/workflows/deploy.yml');
      assert.match(workflow, /bun run build -- --base=\/zapp\//);
      assert.match(workflow, /GITHUB_PAGES:\s*"true"/);
      assert.match(workflow, /VITE_BASE_PATH:\s*"\/zapp\/"/);
      assert.match(workflow, /VITE_API_BASE_URL:\s*\$\{\{\s*vars\.VITE_API_BASE_URL\s*\}\}/);
      assert.match(workflow, /touch dist\/\.nojekyll/);
      assert.match(workflow, /cp dist\/index\.html dist\/404\.html/);
      assert.doesNotMatch(workflow, /secrets\.VITE_/);
      assert.doesNotMatch(workflow, /AFFILIATE_POSTBACK_SECRET/);
      assert.doesNotMatch(workflow, /VAPID_PRIVATE_KEY/);
    });

    it('configures Vite base path, safe Workbox cache versioning, API NetworkOnly, and separated PWA icons', () => {
      const viteConfig = readRepoFile('vite.config.ts');
      assert.match(viteConfig, /resolveViteBase/);
      assert.match(viteConfig, /\/zapp\//);
      assert.match(viteConfig, /cacheId:\s*'zapp-pwa-v2'/);
      assert.match(viteConfig, /cleanupOutdatedCaches:\s*true/);
      assert.match(viteConfig, /skipWaiting:\s*true/);
      assert.match(viteConfig, /clientsClaim:\s*true/);
      assert.match(viteConfig, /navigateFallbackDenylist:\s*\[\/\^\\\/api\\\/\/,\s*\/\\\/api\\\/\/\]/);
      assert.match(viteConfig, /urlPattern:\s*\/\\\/api\\\/\.\*\/i/);
      assert.match(viteConfig, /handler:\s*'NetworkOnly'/);
      assert.match(viteConfig, /purpose:\s*'any'/);
      assert.match(viteConfig, /purpose:\s*'maskable'/);
    });
  });

  describe('Accessibility zoom & PWA update/offline UX', () => {
    it('removes user-scalable=no and scale locks from index.html and zoom blockers from src/main.tsx', () => {
      const html = readRepoFile('index.html');
      assert.doesNotMatch(html, /user-scalable\s*=\s*no/i);
      assert.doesNotMatch(html, /maximum-scale\s*=\s*1/i);
      assert.doesNotMatch(html, /minimum-scale\s*=\s*1/i);
      assert.match(html, /width=device-width,\s*initial-scale=1\.0,\s*viewport-fit=cover/);

      const main = readRepoFile('src/main.tsx');
      assert.doesNotMatch(main, /gesturestart/);
      assert.doesNotMatch(main, /gesturechange/);
      assert.doesNotMatch(main, /e\.ctrlKey.*preventDefault/s);
      assert.match(main, /onNeedRefresh/);
      assert.match(main, /onOfflineReady/);
      assert.match(main, /registration\.update\(\)/);
    });

    it('surfaces an honest offline message and non-blocking update prompt in PWAInstallButton.tsx', () => {
      const pwaUi = readRepoFile('src/components/PWAInstallButton.tsx');
      assert.match(pwaUi, /__ZAPP_APPLY_SW_UPDATE__/);
      assert.match(pwaUi, /New Zapp version ready/);
      assert.match(pwaUi, /pause until you reconnect/i);
    });
  });

  describe('All frontend /api/ callers route through resolveApiUrl', () => {
    const callers = [
      'src/services/notificationService.ts',
      'src/services/adminAuthService.ts',
      'src/services/shopService.ts',
      'src/services/analyticsService.ts',
      'src/services/vrConfigService.ts',
      'src/services/chatMediaService.ts',
      'src/features/admin/AdminAffiliateReviewPanel.tsx',
    ];

    for (const file of callers) {
      it(`${file} imports and uses resolveApiUrl`, () => {
        const src = readRepoFile(file);
        assert.match(src, /import\s*\{[^}]*resolveApiUrl[^}]*\}\s*from\s*['"][^'"]*apiOrigin['"]/);
        assert.match(src, /resolveApiUrl\(/);
      });
    }
  });

  describe('Server CORS & Firestore push subscription persistence', () => {
    it('enforces strict allowlisted CORS in server.ts without wildcard *', () => {
      const server = readRepoFile('server.ts');
      assert.match(server, /isAllowedCorsOrigin/);
      assert.match(server, /parseAllowedCorsOrigins/);
      assert.doesNotMatch(server, /Access-Control-Allow-Origin['"]?\s*,\s*['"]?\*/);
      assert.match(server, /Vary['"]?,\s*['"]Origin/);
      assert.match(server, /persistPushSubscriptionToFirestore/);
      assert.match(server, /deletePushSubscriptionFromFirestore/);
      assert.match(server, /hydrateOwnPushSubscriptionsFromFirestore/);
      assert.match(server, /pushSubscriptions/);
      assert.match(server, /persisted/);
    });

    it('protects pushSubscriptions with strict owner-only validation in firestore.rules', () => {
      const rules = readRepoFile('firestore.rules');
      assert.match(rules, /function isValidPushSubscription\(/);
      assert.match(rules, /match \/pushSubscriptions\/\{deviceId\}/);
      assert.match(rules, /isOwner\(userId\)/);
      assert.match(rules, /request\.time/);
      assert.match(rules, /https:\/\/\.+/);
    });
  });
});
