import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSaveState } from '../save/gameSave';
import { getShopForOffer, getShopHour, refreshShopForHour, startShopRefresh } from './shopRotation';

test('no bootstrap timer or save update before entry and readiness; leaving the game stops polling', t => {
  const timers = t.mock.method(globalThis, 'setInterval');
  const cancellations = t.mock.method(globalThis, 'clearInterval');
  const writes: number[] = [];
  const refresh = (hour: number) => writes.push(hour);
  for (const [screen, ready] of [['menu', false], ['menu', true], ['home', false]] as const) {
    const stop = startShopRefresh(screen, ready, 0, refresh);
    stop?.();
    assert.equal(timers.mock.callCount(), 0);
    assert.deepEqual(writes, []);
  }
  const stop = startShopRefresh('home', true, 0, refresh);
  stop?.();
  assert.equal(timers.mock.callCount(), 1);
  assert.equal(cancellations.mock.callCount(), 1);
  assert.deepEqual(writes, [getShopHour()]);
  startShopRefresh('menu', true, 0, refresh);
  assert.equal(timers.mock.callCount(), 1);
  assert.equal(writes.length, 1);
});

test('the purchase and refresh agree on the exact hour boundary in either order', () => {
  const boundary = 499300 * 3600000;
  const oldHour = getShopHour(boundary - 1);
  const newHour = getShopHour(boundary);
  assert.equal(newHour, oldHour + 1);
  const id = 'shop_item_3';
  for (const refreshFirst of [true, false]) {
    const save = { ...createInitialSaveState(), lastShopRefreshHour: oldHour, purchasedShopItemIds: [id] };
    const offer = getShopForOffer(refreshFirst ? refreshShopForHour(save, newHour) : save, newHour, newHour);
    assert.ok(offer);
    assert.deepEqual(offer.purchasedShopItemIds, []);
    assert.equal(offer.lastShopRefreshHour, newHour);
    const purchased = { ...offer, purchasedShopItemIds: [id] };
    const refreshed = refreshShopForHour(purchased, newHour);
    assert.equal(refreshed, purchased);
    assert.deepEqual(getShopForOffer(refreshed, newHour, newHour)?.purchasedShopItemIds, [id]);
    assert.deepEqual(save.purchasedShopItemIds, [id]);
  }
});

test('an expired offer and a late refresh cannot spend against or reset newer stock', () => {
  const save = { ...createInitialSaveState(), lastShopRefreshHour: 12, purchasedShopItemIds: ['shop_item_3'] };
  assert.equal(getShopForOffer(save, 11, 12), null);
  assert.equal(getShopForOffer(save, 11, 11), null);
  assert.equal(refreshShopForHour(save, 11), save);
  assert.deepEqual(save.purchasedShopItemIds, ['shop_item_3']);
});
