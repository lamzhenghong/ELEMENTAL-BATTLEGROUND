/// <reference lib="webworker" />
import { PrecacheController, PrecacheRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { GAME_BUILD, GAME_RELEASE } from './config/gameVersion';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: PrecacheEntry[] };

const game = new PrecacheController();
game.addToCacheList(self.__WB_MANIFEST);
const pinsKey = new URL('__game_asset_owners', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(game.strategy.cacheName);
    // Clients predating the local font licenses reloaded on any controller
    // change, including mid-fight. Let those legacy tabs close naturally.
    const legacy = self.registration.active && !await cache.match(pinsKey)
      && !await cache.match('licenses/inter.txt', { ignoreSearch: true });
    await game.install(event);
    const shell = await game.matchPrecache('index.html');
    if (!shell?.ok || !(await shell.text()).includes('name="game-build" content="' + GAME_BUILD + '"')) {
      throw new Error('Incomplete game release');
    }
    if (!legacy) await self.skipWaiting();
  })());
});

// Workbox normally prunes the previous build on activation. An older, still
// running battle may lazy-load one of its hashed chunks after the handoff.
async function activateGame() {
  const cache = await caches.open(game.strategy.cacheName);
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const ids = windows.map(client => client.id);
  const existing: Record<string, string[]> = await (await cache.match(pinsKey))?.json() ?? {};
  const pinned: Record<string, string[]> = {};
  const current = new Set(game.getURLsToCacheKeys().values());
  for (const { url } of await cache.keys()) {
    if (url === pinsKey || current.has(url)) continue;
    const owners = existing[url]?.filter(id => ids.includes(id)) ?? ids;
    if (owners.length && new URL(url).pathname.startsWith('/assets/')) pinned[url] = owners;
    else await cache.delete(url);
  }
  await cache.put(pinsKey, new Response(JSON.stringify(pinned)));
  await self.clients.claim();
}

self.addEventListener('activate', event => event.waitUntil(activateGame()));
self.addEventListener('message', event => {
  if (event.data?.type === 'GAME_RELEASE') event.ports[0]?.postMessage(GAME_RELEASE);
});

registerRoute(new PrecacheRoute(game));
registerRoute(new NavigationRoute(game.createHandlerBoundToURL('index.html')));
registerRoute(
  ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith('/assets/'),
  async ({ request }) => (await caches.match(request, { cacheName: game.strategy.cacheName })) ?? fetch(request),
);
