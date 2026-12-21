import test from 'node:test';
import assert from 'node:assert/strict';
import { deferMicrotask } from './deferMicrotask';

test('legacy runtimes still notify asynchronously without queueMicrotask', async t => {
  const original = globalThis.queueMicrotask;
  t.after(() => { globalThis.queueMicrotask = original; });
  Object.defineProperty(globalThis, 'queueMicrotask', { value: undefined, configurable: true, writable: true });
  let called = false;
  deferMicrotask(() => { called = true; });
  assert.equal(called, false);
  await Promise.resolve();
  assert.equal(called, true);
});
