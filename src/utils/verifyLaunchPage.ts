// A partial deployment can leave old HTML under a new Workbox revision.
// Workbox skips that key on subsequent installs, so verify it independently.
export async function verifyLaunchPage(cache: Pick<Cache, 'match' | 'put'>, key: string | undefined, build: string) {
  if (!key) throw new Error('Missing launch page');
  const matches = async (page?: Response) =>
    page?.ok && (await page.text()).includes('name="game-build" content="' + build + '"');
  if (await matches(await cache.match(key))) return;
  const url = new URL('index.html', key);
  url.searchParams.set('build', build);
  const fresh = await fetch(url, { cache: 'no-store', redirect: 'error' });
  if (!await matches(fresh.clone())) throw new Error('Incomplete game release');
  await cache.put(key, fresh);
}
