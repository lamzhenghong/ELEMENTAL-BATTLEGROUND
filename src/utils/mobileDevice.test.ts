import assert from 'node:assert/strict';
import test from 'node:test';
import { isTouchGameDevice, isAppleTouchDevice } from './mobileDevice';

test('desktop UA iPads get controls, touch laptops keep desktop controls', () => {
  const ipad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', maxTouchPoints: 5 };
  assert.equal(isAppleTouchDevice(ipad), true);
  assert.equal(isTouchGameDevice(ipad), true);
  assert.equal(isTouchGameDevice({ ...ipad, maxTouchPoints: 0 }), false);
  assert.equal(isTouchGameDevice({ userAgent: 'Windows NT 10.0', maxTouchPoints: 10 }), false);
  assert.equal(isTouchGameDevice({ userAgent: 'Android', maxTouchPoints: 2 }), true);
});
