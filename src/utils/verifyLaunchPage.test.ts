import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyLaunchPage } from './verifyLaunchPage';

test('repair a stale launch page only after the matching release is available', async t => {
  const key = 'https://example.org/index.html?__WB_REVISION__=next';
  const page = (build: string) => new Response('<meta name="game-build" content="' + build + '">');
  let stored = page('old');
  const cache = {
    match: async () => stored.clone(),
    put: async (target: RequestInfo | URL, response: Response) => {
      assert.equal(target, key);
      stored = response;
    }
  };
  let live = 'old';
  const request = t.mock.method(globalThis, 'fetch', async (url: URL) => {
    assert.equal(url.href, 'https://example.org/index.html?build=next');
    return page(live);
  });
  await assert.rejects(verifyLaunchPage(cache, key, 'next'), /Incomplete/);
  assert.match(await stored.clone().text(), /old/);
  live = 'next';
  await verifyLaunchPage(cache, key, 'next');
  assert.match(await stored.clone().text(), /next/);
  await verifyLaunchPage(cache, key, 'next');
  assert.equal(request.mock.callCount(), 2);
});
