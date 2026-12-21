import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_RELEASE } from '../config/gameVersion';
import { prepareUpdate, safeUpdateScreen, takeUpdateScreen, validRelease } from './gameUpdate';

test('only settled saves on Home and title may restart a running game', () => {
  for (const screen of ['menu', 'home'] as const) {
    for (const status of ['guest', 'unavailable', 'synced'] as const) {
      assert.equal(safeUpdateScreen(screen, status, false), screen);
      assert.equal(safeUpdateScreen(screen, status, true), null);
    }
    for (const status of ['checking', 'saving', 'conflict', 'error', 'offline'] as const) {
      assert.equal(safeUpdateScreen(screen, status, false), null);
    }
  }
  for (const screen of ['wiki', 'arena', 'wish', 'inventory', 'quest', 'dungeon', 'party', 'story', 'shop'] as const) {
    assert.equal(safeUpdateScreen(screen, 'synced', false), null);
  }
});

test('handoff is one-shot, never uses a mismatched route and only touches its own session key', () => {
  const entries = new Map([['player', 'untouched']]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  };
  const future = { version: '1.1.1', build: '608aeca' };
  assert.ok(prepareUpdate(storage, future, 'home'));
  assert.equal(takeUpdateScreen(storage), 'menu');
  assert.equal(prepareUpdate(storage, future, 'home'), false);
  assert.ok(prepareUpdate(storage, GAME_RELEASE, 'home'));
  assert.equal(takeUpdateScreen(storage), 'home');
  assert.equal(takeUpdateScreen(storage), 'menu');
  assert.deepEqual([...entries], [['player', 'untouched']]);
});

test('bad release responses never trigger a refresh', () => {
  assert.ok(validRelease({ version: '1.1.0', build: '068ae79' }));
  for (const value of [null, {}, 'unavailable', {build: 'invalid', version: false}, {version: '2.0.0', build: '/bad/id'}]) {
    assert.equal(validRelease(value), false);
  }
});

test('a damaged old session marker cannot permanently block future releases', () => {
  const entries = new Map([['eb:update', '{'], ['player', 'untouched']]);
  const storage = { getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value), removeItem: (key: string) => entries.delete(key) };
  assert.ok(prepareUpdate(storage, GAME_RELEASE, 'home'));
  assert.equal(takeUpdateScreen(storage), 'home');
  entries.set('eb:update', 'null');
  assert.equal(takeUpdateScreen(storage), 'menu');
  assert.deepEqual([...entries], [['player', 'untouched']]);
});
