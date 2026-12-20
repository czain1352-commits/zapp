import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ThemeProvider } from './theme/ThemeProvider.tsx';
import './index.css';

declare global {
  interface Window {
    __ZAPP_APPLY_SW_UPDATE__?: () => Promise<void>;
  }
}

const SW_UPDATE_INTERVAL_MS = 60 * 60 * 1000;

if (import.meta.env.PROD) {
  let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.__ZAPP_APPLY_SW_UPDATE__ = async () => {
        if (updateSWFn) {
          await updateSWFn(true);
        } else {
          window.location.reload();
        }
      };
      window.dispatchEvent(new CustomEvent('zapp:sw-update'));
    },
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('zapp:offline-ready'));
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check for new versions periodically and when returning to the app
      const checkUpdate = () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        registration.update().catch(() => {});
      };
      window.setInterval(checkUpdate, SW_UPDATE_INTERVAL_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkUpdate();
        }
      });
    },
    onRegisterError() {
      // Non-fatal: app still runs normally online without service worker caching
    },
  });
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // Register the push & notification service worker directly in dev without Vite HMR hooks
  navigator.serviceWorker.register('./sw-call-push.js', { scope: './' }).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </ThemeProvider>,
);
