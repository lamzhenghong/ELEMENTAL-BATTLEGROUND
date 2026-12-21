import { GAME_BUILD, GAME_VERSION, type GAME_RELEASE } from '../config/gameVersion';
import type { CloudSyncStatus } from '../cloud/useCloudAccount';
import type { AppScreen } from './aetherTransition';

export type Release = typeof GAME_RELEASE;
export type UpdateScreen = Extract<AppScreen, 'menu' | 'home'>;
const handoffKey = 'eb:update';
const intervalMs = 30_000;

function readHandoff(raw: string | null): { build: string; screen: UpdateScreen } | null {
  try {
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value.build === 'string' && (value.screen === 'home' || value.screen === 'menu') ? value : null;
  } catch { return null; }
}

export function safeUpdateScreen(screen: AppScreen, status: CloudSyncStatus, blocked: boolean): UpdateScreen | null {
  if (blocked || (screen !== 'menu' && screen !== 'home')) return null;
  return status === 'synced' || status === 'guest' || status === 'unavailable' ? screen : null;
}

export function validRelease(value: unknown): value is Release {
  return typeof value === 'object' && value !== null &&
    'build' in value && typeof value.build === 'string' && /^[a-z0-9]{6,16}$/i.test(value.build) &&
    'version' in value && typeof value.version === 'string' && /^\d+\.\d+\.\d+$/.test(value.version);
}

// Only the route is handed off, never a second copy of the player's save.
export function takeUpdateScreen(storage: Pick<Storage, 'getItem' | 'removeItem'>): UpdateScreen {
  const raw = storage.getItem(handoffKey);
  if (raw) {
    const marker = readHandoff(raw);
    if (!marker || marker.build === GAME_BUILD) {
      storage.removeItem(handoffKey);
      if (marker?.screen === 'home') return 'home';
    }
  }
  return 'menu';
}

export function prepareUpdate(storage: Pick<Storage, 'getItem' | 'setItem'>, target: Release, screen: UpdateScreen): boolean {
  // A stale proxy response must not put a client in a refresh loop.
  const marker = storage.getItem(handoffKey);
  if (readHandoff(marker)?.build === target.build) return false;
  storage.setItem(handoffKey, JSON.stringify({ build: target.build, screen }));
  return true;
}

export function getInitialScreen(): UpdateScreen {
  try { return takeUpdateScreen(window.sessionStorage); } catch { return 'menu'; }
}

function workerRelease(worker: ServiceWorker): Promise<Release | null> {
  return new Promise(resolve => {
    const ports = new MessageChannel();
    const finish = (value: unknown) => {
      clearTimeout(timeout);
      ports.port1.close();
      resolve(validRelease(value) ? value : null);
    };
    const timeout = setTimeout(() => finish(null), 4000);
    ports.port1.onmessage = event => finish(event.data);
    try { worker.postMessage({ type: 'GAME_RELEASE' }, [ports.port2]); }
    catch { finish(null); }
  });
}

async function fetchRelease() {
  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 10_000);
  try {
    const response = await fetch('/release.json', { cache: 'no-store', signal: request.signal });
    const metadata: unknown = response.ok ? await response.json() : null;
    return validRelease(metadata) ? metadata : null;
  } catch { return null; }
  finally { clearTimeout(timeout); }
}

export function watchGameUpdates(setReady: (release: Release | null) => void) {
  if (GAME_BUILD === 'dev') return;
  let stopped = false;
  let lastCheck = 0;
  let investigating = 0;
  let registration: ServiceWorkerRegistration | undefined;
  let checking = false;
  let workers: ServiceWorkerContainer | undefined;
  try { workers = navigator.serviceWorker; } catch { /* Some browsers disable workers. */ }

  const inspect = async () => {
    const token = ++investigating;
    const controller = workers?.controller;
    // A newer server manifest alone is not enough when an old worker controls
    // navigation. Only reload for a build the controller can actually serve.
    const next = controller ? await workerRelease(controller)
      : !registration ? await fetchRelease() : null;
    if (stopped || token !== investigating || controller !== workers?.controller) return;
    if (next) setReady(next.build === GAME_BUILD && next.version === GAME_VERSION ? null : next);
  };

  const check = async () => {
    if (stopped || document.hidden || navigator.onLine === false || checking) return;
    checking = true;
    lastCheck = Date.now();
    try {
      if (workers && !registration) {
        try {
          registration = await workers.register('/sw.js', { scope: '/', updateViaCache: 'none' });
        } catch { /* The network-only client can still check the release file. */ }
      }
      if (stopped) return;
      // Registration alone does not reliably refresh an existing mobile worker.
      // Check the server first to avoid fetching the large worker every poll.
      const latest = await fetchRelease();
      if (!stopped && registration && !registration.installing &&
          latest && latest.build !== GAME_BUILD) {
        await registration.update().catch(() => { /* Retry after a partial deployment. */ });
      }
    } finally {
      checking = false;
      if (!stopped) void inspect();
    }
  };
  const resume = () => {
    if (!document.hidden && Date.now() - lastCheck >= 10_000) void check();
  };
  const activated = () => { setReady(null); void inspect(); };
  workers?.addEventListener('controllerchange', activated);
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pageshow', resume);
  window.addEventListener('focus', resume);
  window.addEventListener('online', check);
  const timer = window.setInterval(check, intervalMs);
  void check();
  return () => {
    stopped = true;
    clearInterval(timer);
    workers?.removeEventListener('controllerchange', activated);
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('pageshow', resume);
    window.removeEventListener('focus', resume);
    window.removeEventListener('online', check);
  };
}
