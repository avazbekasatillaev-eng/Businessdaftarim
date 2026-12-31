import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ErrorBoundary } from './components/ErrorBoundary';
import { App } from './App';
import './index.css';

// Automatically check for and activate fresh PWA builds so installed mobile apps never stay stale
if (typeof window !== 'undefined') {
  const RELOAD_GUARD_KEY = 'daftarim_reloaded_build_v1';
  let checkingVersion = false;

  const checkRemoteVersion = async () => {
    if (checkingVersion || !navigator.onLine) return;
    checkingVersion = true;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const data = (await res.json()) as { buildId?: string };
      const remoteId = typeof data?.buildId === 'string' ? data.buildId : '';
      if (!remoteId || remoteId === __APP_BUILD_ID__) return;
      if (sessionStorage.getItem(RELOAD_GUARD_KEY) === remoteId) return;
      sessionStorage.setItem(RELOAD_GUARD_KEY, remoteId);
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => r.unregister())));
      }
      window.location.reload();
    } catch {
      // ignore network/offline errors
    } finally {
      checkingVersion = false;
    }
  };

  if (import.meta.env.PROD) {
    void checkRemoteVersion();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void checkRemoteVersion();
    });
    window.addEventListener('focus', () => void checkRemoteVersion());
    window.setInterval(() => void checkRemoteVersion(), 5 * 60 * 1000);
  }

  if ('serviceWorker' in navigator) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        const checkUpdate = () => {
          if (navigator.onLine) {
            void registration.update().catch(() => {});
          }
        };
        // Check immediately, on focus/visibility return, and every 5 minutes
        checkUpdate();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkUpdate();
        });
        window.addEventListener('focus', checkUpdate);
        window.setInterval(checkUpdate, 5 * 60 * 1000);
      },
    });
  }
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
