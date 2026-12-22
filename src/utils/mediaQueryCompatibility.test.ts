import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installMediaQueryCompatibility } from './mediaQueryCompatibility';

test('legacy query events use the original addListener/removeListener pair', () => {
  const listeners = new Set<EventListener>();
  const result = {
    addListener: (listener: EventListener) => listeners.add(listener),
    removeListener: (listener: EventListener) => listeners.delete(listener),
    matches: true,
  } as unknown as MediaQueryList;
  const host = { matchMedia: () => result };
  installMediaQueryCompatibility(host);
  const query = host.matchMedia();
  const listener = () => {};
  assert.equal(query.matches, true);
  query.addEventListener('change', listener);
  assert.equal(listeners.size, 1);
  query.removeEventListener('change', listener);
  assert.equal(listeners.size, 0);
});

test('modern queries retain the native implementation', () => {
  const original = () => ({ addEventListener() {} }) as unknown as MediaQueryList;
  const host = { matchMedia: original };
  installMediaQueryCompatibility(host);
  assert.equal(host.matchMedia, original);
});
