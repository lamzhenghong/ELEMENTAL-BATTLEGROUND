import assert from 'node:assert/strict';
import test from 'node:test';
import { createProgressStorage, readDeviceSave } from '../save/browserStorage';
import { createInitialSaveState } from '../save/gameSave';
import type { SaveState } from '../types';
import {
  CLOUD_DEVICE_ID_KEY, CLOUD_LOCAL_METADATA_KEY, LOCAL_GAME_SAVE_KEY, LOCAL_PULL_HISTORY_KEY,
  readCloudLocalMetadata, readLocalCloudBundle, writeCloudLocalMetadata, writeLocalCloudBundle
} from './cloudLocalStorage';
import { fingerprintCloudBundle, type CloudSaveBundle } from './cloudSaveModel';
import { createCloudSaveRepository, type GameSaveRow } from './cloudSaveRepository';
import { createCloudSyncSession } from './cloudSyncSession';
import type { CloudSaveConflict, CloudSyncStatus } from './useCloudAccount';

class TestStorage implements Storage {
  private values = new Map<string, string>();
  writes: string[] = [];
  failRead = false;
  failWrite = '';
  get length() { return this.values.size; }
  key(i: number) { return [...this.values.keys()][i] ?? null; }
  clear() { this.values.clear(); }
  removeItem(key: string) { this.values.delete(key); }
  getItem(key: string) {
    if (this.failRead) throw new DOMException('Blocked', 'SecurityError');
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.failWrite === key) throw new DOMException('Rejected', 'QuotaExceededError');
    this.writes.push(key);
    this.values.set(key, value);
  }
}

function pause() {
  let resume!: () => void;
  const wait = new Promise<void>(resolve => { resume = resolve; });
  return { wait, resume };
}

const bundle = (playerLevel: number): CloudSaveBundle<SaveState> => ({
  saveState: { ...createInitialSaveState(), playerLevel }, pullHistory: []
});

function fixture() {
  const storage = new TestStorage();
  const initial = bundle(12);
  const db = {
    row: {
      user_id: 'a', revision: 7, save_data: initial.saveState, pull_history: [], save_version: 1,
      updated_at: '2026-07-20T15:00:00.000Z', last_device_id: 'd'
    } as GameSaveRow | null,
    fetchDelay: undefined as Promise<void> | undefined,
    uploadDelay: undefined as Promise<void> | undefined,
    updates: [] as number[],
    reads: 0
  };
  writeLocalCloudBundle(storage, initial);
  writeCloudLocalMetadata(storage, {
    userId: 'a', revision: 7, deviceId: 'd', updatedAt: db.row!.updated_at,
    lastSyncedFingerprint: fingerprintCloudBundle(initial)
  });
  const repository = createCloudSaveRepository<SaveState>({
    async selectByUserId() {
      db.reads++;
      const row = db.row;
      await db.fetchDelay;
      return row;
    },
    async insert(values) {
      db.updates.push(0);
      db.row = { ...values, updated_at: '2026-07-20T15:01:00.000Z' };
      await db.uploadDelay;
      return db.row;
    },
    async updateIfRevisionMatches(id, revision, values) {
      db.updates.push(revision);
      if (db.row?.user_id !== id || db.row.revision !== revision) return null;
      const updated = db.row = { ...db.row, ...values };
      await db.uploadDelay;
      return updated;
    },
    async deleteByUserId() { assert.fail('No delete expected'); }
  });
  function tab(getStorage?: () => Storage | null, apply?: (next: CloudSaveBundle<SaveState>) => void, userId = 'a') {
    const local = {
      bundle: initial, hasLocalProgress: true, localSyncBlocked: false,
      status: 'checking' as CloudSyncStatus, conflict: null as CloudSaveConflict | null,
      applied: 0, storage: storage as Storage | null
    };
    const sync = createCloudSyncSession({
      repository, userId, isOnline: () => true, getStorage: getStorage ?? (() => local.storage),
      getLocal: () => local,
      applyCloudBundle: apply ?? (next => { local.bundle = next; local.applied++; }),
      onStatus: status => { local.status = status; },
      onConflict: conflict => { local.conflict = conflict; },
      onAcknowledged: () => {}
    });
    function change(level: number) {
      local.bundle = bundle(level);
      writeLocalCloudBundle(storage, local.bundle);
    }
    return { local, sync, change };
  }
  return { storage, db, tab, disk: () => readLocalCloudBundle<SaveState>(storage)?.saveState.playerLevel };
}

test('an idle tab never borrows the other tab revision', async () => {
  const { tab, db, disk } = fixture();
  const a = tab(), b = tab();
  await a.sync.request();
  await b.sync.request();
  a.change(13);
  await a.sync.request();
  await b.sync.request();
  assert.deepEqual(db.updates, [7]);
  assert.equal(disk(), 13);
  b.local.bundle = bundle(14);
  await b.sync.request();
  assert.ok(!db.updates.includes(8));
  assert.equal(db.row?.revision, 8);
});

test('late upload acknowledges only its revision, never rewriting newer progress or history', async () => {
  const { tab, db, disk, storage } = fixture();
  const { sync, change, local } = tab();
  await sync.request();
  const delay = pause();
  db.uploadDelay = delay.wait;
  change(13);
  const upload = sync.request();
  change(14);
  local.bundle.pullHistory.push({ name: 'test', rarity: 3, time: '12:34' });
  writeLocalCloudBundle(storage, local.bundle);
  storage.writes = [];
  delay.resume();
  await upload;
  assert.equal(disk(), 14);
  assert.deepEqual(readLocalCloudBundle(storage)?.pullHistory, local.bundle.pullHistory);
  assert.ok(!storage.writes.includes(LOCAL_GAME_SAVE_KEY) && !storage.writes.includes(LOCAL_PULL_HISTORY_KEY));
  await sync.request();
  assert.deepEqual(db.updates, [7, 8]);
  assert.deepEqual(db.row?.save_data, local.bundle.saveState);
});

test('progress during initial fetch is not replaced by a stale load', async () => {
  const { tab, db, disk } = fixture();
  const { sync, change, local } = tab();
  const delay = pause();
  db.fetchDelay = delay.wait;
  const initial = sync.request();
  change(14);
  delay.resume();
  await initial;
  assert.equal(local.applied, 0);
  assert.equal(disk(), 14);
  assert.equal(local.conflict?.localBundle.saveState.playerLevel, 14);
  assert.deepEqual(db.updates, []);
});

test('a request queued before cloud adoption cannot upload the pre-render device state', async () => {
  const { tab, db, disk } = fixture();
  let pendingRender: CloudSaveBundle<SaveState> | undefined;
  const { sync, local } = tab(undefined, next => { pendingRender = next; });
  db.row!.revision++;
  db.row!.save_data = bundle(18).saveState;
  const delay = pause();
  db.fetchDelay = delay.wait;
  const initial = sync.request();
  const queued = sync.request();
  delay.resume();
  await Promise.all([initial, queued]);
  assert.equal(pendingRender?.saveState.playerLevel, 18);
  assert.equal(disk(), 18);
  await sync.request();
  assert.deepEqual(db.updates, []);
  local.bundle = pendingRender!;
  await sync.request();
  assert.deepEqual(db.updates, []);
});

test('conflict refresh and Use Device take current progress, not the rejected snapshot', async () => {
  const { tab, db, disk } = fixture();
  const { sync, change, local } = tab();
  await sync.request();
  db.row!.revision++;
  change(13);
  const delay = pause();
  db.fetchDelay = delay.wait;
  const rejected = sync.request();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(db.reads, 2);
  change(14);
  delay.resume();
  await rejected;
  assert.equal(local.conflict?.localBundle.saveState.playerLevel, 14);
  change(15);
  await sync.resolve(local.conflict!, 'device');
  assert.equal(disk(), 15);
  assert.deepEqual(db.row?.save_data, local.bundle.saveState);
  assert.equal(local.conflict, null);
});

test('Use Cloud rechecks both choices before replacing the device', async () => {
  const { tab, db, disk } = fixture();
  const { sync, local, change } = tab();
  db.row!.revision++;
  change(13);
  await sync.request();
  const first = local.conflict!;
  const delay = pause();
  db.fetchDelay = delay.wait;
  const choice = sync.resolve(first, 'cloud');
  change(14);
  delay.resume();
  await choice;
  assert.equal(disk(), 14);
  assert.equal(local.conflict?.localBundle.saveState.playerLevel, 14);
  await sync.resolve(first, 'device');
  assert.deepEqual(db.updates, []);
  db.row!.revision++;
  await sync.resolve(local.conflict!, 'cloud');
  assert.equal(local.conflict?.remote.revision, 9);
  assert.equal(local.applied, 0);
  await sync.resolve(local.conflict!, 'cloud');
  assert.equal(local.applied, 1);
  assert.equal(disk(), 12);
});

for (const reason of ['blocked', 'signed out'] as const) {
  test(reason + ': discard pending initial sync, queued uploads and late acknowledgments', async () => {
    for (const initial of [true, false]) {
      const { tab, db, storage } = fixture();
      const { sync, local, change } = tab();
      const delay = pause();
      if (initial) {
        db.fetchDelay = delay.wait;
        db.row = null;
      } else {
        await sync.request();
        change(13);
        db.uploadDelay = delay.wait;
      }
      const pending = sync.request();
      const queued = sync.request();
      if (reason === 'blocked') local.localSyncBlocked = true;
      else sync.dispose();
      const before = [...storage.writes];
      delay.resume();
      await Promise.all([pending, queued, sync.request()]);
      assert.deepEqual(db.updates, initial ? [] : [7]);
      assert.deepEqual(storage.writes, before);
      assert.equal(readCloudLocalMetadata(storage)?.revision, 7);
      assert.equal(local.conflict, null);
    }
  });
}

test('blocked storage prevents initialization, including device ID creation', async () => {
  const { tab, db, storage } = fixture();
  const { sync, local } = tab();
  local.localSyncBlocked = true;
  storage.writes = [];
  await sync.request();
  assert.deepEqual(storage.writes, []);
  assert.equal(db.reads, 0);
  assert.deepEqual(db.updates, []);
});

test('unavailable, denied, full or stale storage never crashes or applies an uncommitted save', async () => {
  for (const failure of ['null', 'read', CLOUD_DEVICE_ID_KEY, LOCAL_GAME_SAVE_KEY, CLOUD_LOCAL_METADATA_KEY]) {
    const { tab, db, storage } = fixture();
    const { sync, local } = tab();
    db.row!.revision++;
    db.row!.save_data = bundle(16).saveState;
    if (failure === 'null') local.storage = null;
    else if (failure === 'read') storage.failRead = true;
    else storage.failWrite = failure;
    await sync.request();
    assert.equal(local.status, 'error', failure);
    assert.equal(local.applied, 0);
    assert.deepEqual(db.updates, []);
  }
});

test('invalid cloud saves fail closed on initial and conflict fetches', async () => {
  for (const conflict of [false, true]) {
    for (const bad of [{ save_version: 2 }, { save_data: {} }, { save_data: { playerLevel: 5, stats: [] } }, { pull_history: [null] }]) {
      const { tab, db, storage } = fixture();
      const { sync, local, change } = tab();
      if (conflict) {
        await sync.request();
        change(13);
      }
      const applied = local.applied;
      db.row = { ...db.row!, revision: 8, ...bad };
      const before = storage.getItem(LOCAL_GAME_SAVE_KEY);
      await sync.request();
      assert.equal(local.status, 'error');
      assert.equal(local.applied, applied);
      assert.equal(local.conflict, null);
      assert.equal(storage.getItem(LOCAL_GAME_SAVE_KEY), before);
      assert.equal(readCloudLocalMetadata(storage)?.revision, 7);
    }
  }
});

test('an external change during fetch invalidates the real guarded storage before any commit', async () => {
  const { tab, db, storage, disk } = fixture();
  const issues: string[] = [];
  const guarded = createProgressStorage(storage, issue => issues.push(issue));
  const { sync, local } = tab(() => guarded.isCurrent() ? guarded : null);
  const delay = pause();
  db.fetchDelay = delay.wait;
  const pending = sync.request();
  writeLocalCloudBundle(storage, bundle(19));
  const before = [...storage.writes];
  delay.resume();
  await pending;
  assert.ok(issues.includes('changed'));
  assert.equal(local.applied, 0);
  assert.equal(local.status, 'error');
  assert.equal(disk(), 19);
  assert.deepEqual(storage.writes, before);
  assert.deepEqual(db.updates, []);
});

test('blocked conflict actions cannot write, including a pending cloud confirmation', async () => {
  const { tab, db, storage } = fixture();
  const { sync, local, change } = tab();
  db.row!.revision++;
  change(13);
  await sync.request();
  const delay = pause();
  db.fetchDelay = delay.wait;
  const before = [...storage.writes];
  const pending = sync.resolve(local.conflict!, 'cloud');
  local.localSyncBlocked = true;
  delay.resume();
  await pending;
  await sync.resolve(local.conflict!, 'device');
  assert.deepEqual(db.updates, []);
  assert.deepEqual(storage.writes, before);
  assert.equal(local.applied, 0);
});

test('a delayed upload cannot move another session metadata backwards', async () => {
  const { tab, db, storage } = fixture();
  const { sync, change } = tab();
  await sync.request();
  const delay = pause();
  db.uploadDelay = delay.wait;
  change(13);
  const upload = sync.request();
  const later = { ...readCloudLocalMetadata(storage)!, revision: 9 };
  writeCloudLocalMetadata(storage, later);
  delay.resume();
  await upload;
  assert.deepEqual(readCloudLocalMetadata(storage), later);
});

test('account switch cannot silently seed an empty account with a different user save', async () => {
  const { tab, db, storage } = fixture();
  writeCloudLocalMetadata(storage, { ...readCloudLocalMetadata(storage)!, userId: 'other' });
  db.row = null;
  const { sync, local } = tab();
  await sync.request();
  assert.deepEqual(db.updates, []);
  assert.equal(local.status, 'error');
  assert.equal(readCloudLocalMetadata(storage)?.userId, 'other');
});

test('signing back in after a menu-only edit does not reload the previous cloud theme', async () => {
  const { tab, storage, db } = fixture();
  const initial = bundle(32);
  db.row!.save_data = initial.saveState;
  storage.clear();
  const first = tab();
  first.local.hasLocalProgress = false;
  await first.sync.request();
  const edited = { ...first.local.bundle, saveState: { ...first.local.bundle.saveState, activeUiTheme: 'Gold' as const } };
  writeLocalCloudBundle(storage, edited);
  first.sync.dispose();
  const login = tab();
  login.local.hasLocalProgress = false; // Empty at launch, never entered simulation.
  login.local.bundle = edited;
  await login.sync.request();
  assert.equal(readLocalCloudBundle<SaveState>(storage)?.saveState.activeUiTheme, 'Gold');
  assert.deepEqual(db.updates, [7]);
  assert.equal((db.row!.save_data as SaveState).activeUiTheme, 'Gold');
});

for (const key of [LOCAL_GAME_SAVE_KEY, LOCAL_PULL_HISTORY_KEY, CLOUD_LOCAL_METADATA_KEY]) {
  test('failed account switch must not mix owners on retry or reload: ' + key, async () => {
    const { tab, db, storage, disk } = fixture();
    const original = db.row!;
    const other = { ...original, user_id: 'b', save_data: bundle(37).saveState,
      pull_history: [{ name: 'other', rarity: 3, time: '12:34' }] };
    const guarded = createProgressStorage(storage, () => {});
    db.row = other;
    const { sync, local } = tab(() => guarded, undefined, 'b');
    await sync.request();
    assert.equal(local.conflict?.remote.userId, 'b');
    storage.failWrite = key;
    await sync.resolve(local.conflict!, 'cloud');
    assert.equal(local.status, 'error');
    assert.equal(local.applied, 0);
    sync.dispose();
    storage.failWrite = '';
    guarded.retry();
    const beforeReload = disk();
    const history = readLocalCloudBundle(storage)?.pullHistory;
    db.row = original;
    const owner = tab();
    owner.local.bundle = readLocalCloudBundle<SaveState>(storage)!;
    await owner.sync.request();
    assert.deepEqual(db.updates, [], 'the prior account must not upload the failed download');
    assert.equal(beforeReload, 12);
    assert.deepEqual(history, []);
    assert.equal(readCloudLocalMetadata(storage)?.userId, 'a');
  });
}

test('an idle tab cannot report synced after the device owner changes with identical progress', async () => {
  const { tab, storage, db } = fixture();
  const { sync, local } = tab();
  await sync.request();
  writeCloudLocalMetadata(storage, { ...readCloudLocalMetadata(storage)!, userId: 'b' });
  await sync.request();
  assert.equal(local.status, 'error');
  assert.deepEqual(db.updates, []);
});

test('a device-only pagehide checkpoint survives reload and another sync without lowering playtime', async () => {
  for (const restoredPage of [false, true]) {
    const { tab, storage, db } = fixture();
    const checkpoint = bundle(12);
    checkpoint.saveState.stats.playTime = 75;
    storage.setItem(LOCAL_GAME_SAVE_KEY, JSON.stringify(checkpoint.saveState));
    const { sync, local } = tab();
    if (!restoredPage) {
      const device = readDeviceSave(storage);
      assert.equal(device.status, 'ready');
      local.bundle = { saveState: device.save, pullHistory: device.history };
    }
    await sync.request();
    assert.deepEqual(db.row!.save_data, local.bundle.saveState);
    assert.equal(readCloudLocalMetadata(storage)?.lastSyncedFingerprint, fingerprintCloudBundle(local.bundle));
    await sync.request();
    assert.equal((db.row!.save_data as SaveState).stats.playTime, 75);
    assert.equal(readLocalCloudBundle<SaveState>(storage)?.saveState.stats.playTime, 75);
    assert.deepEqual(db.updates, [7]);
  }
});

test('a migrated checkpoint uploads once and stays acknowledged across a fresh reload', async () => {
  for (const newerCloud of [false, true]) {
    const { tab, storage, db } = fixture();
    const checkpoint = bundle(12);
    checkpoint.saveState.stats.playTime = 75;
    checkpoint.pullHistory = [{ name: 'previous', rarity: 4, time: '12:34' }];
    const legacy: Partial<SaveState> = { ...checkpoint.saveState };
    delete legacy.lastShopRefreshHour;
    writeLocalCloudBundle(storage, { ...checkpoint, saveState: legacy });
    const raw = storage.getItem(LOCAL_GAME_SAVE_KEY);
    const reload = () => {
      const guarded = createProgressStorage(storage, () => assert.fail('unexpected storage failure'));
      const device = readDeviceSave(guarded);
      assert.equal(device.status, 'ready');
      const session = tab(() => guarded);
      session.local.bundle = { saveState: device.save, pullHistory: device.history };
      return session;
    };
    const first = reload();
    assert.notEqual(fingerprintCloudBundle(first.local.bundle), fingerprintCloudBundle(readLocalCloudBundle(storage)!));
    storage.writes = [];
    await first.sync.request();
    assert.deepEqual(db.row!.save_data, first.local.bundle.saveState);
    assert.deepEqual(db.row!.pull_history, checkpoint.pullHistory);
    assert.equal(readCloudLocalMetadata(storage)?.lastSyncedFingerprint, fingerprintCloudBundle(first.local.bundle));
    assert.equal(storage.getItem(LOCAL_GAME_SAVE_KEY), raw);
    assert.ok(!storage.writes.includes(LOCAL_GAME_SAVE_KEY) && !storage.writes.includes(LOCAL_PULL_HISTORY_KEY));
    first.sync.dispose();

    if (newerCloud) {
      db.row!.revision++;
      db.row!.save_data = { ...first.local.bundle.saveState, playerLevel: 18 };
    }
    const next = reload();
    await next.sync.request();
    await next.sync.request();
    assert.equal(next.local.status, 'synced');
    assert.equal(next.local.conflict, null);
    assert.equal(next.local.bundle.saveState.playerLevel, newerCloud ? 18 : 12);
    assert.equal(next.local.bundle.saveState.stats.playTime, 75);
    assert.deepEqual(next.local.bundle.pullHistory, checkpoint.pullHistory);
    assert.deepEqual(db.updates, [7]);
  }
});
