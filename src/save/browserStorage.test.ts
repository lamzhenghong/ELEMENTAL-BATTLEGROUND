import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLOUD_LOCAL_METADATA_KEY as META, LOCAL_GAME_SAVE_KEY as SAVE, LOCAL_PULL_HISTORY_KEY as HISTORY,
  PROGRESS_TRANSACTION_KEY as JOURNAL, readCloudLocalMetadataStrict, readLocalCloudBundleStrict
} from '../cloud/cloudLocalStorage';
import { createInitialSaveState } from './gameSave';
import { createProgressStorage, readDeviceSave, readVolume, writeDeviceProgress, type SaveProblem } from './browserStorage';

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
    clear: () => { values.clear(); },
    key: index => [...values.keys()][index] ?? null,
  };
}

const owner = (userId: string, revision = 7) => ({
  userId, revision, deviceId: 'd', updatedAt: '2026-12-20T17:00:00Z', lastSyncedFingerprint: 'test'
});

const progress = (playerLevel: number) => ({
  saveState: { ...createInitialSaveState(), playerLevel },
  pullHistory: [{ name: 'Entry' + playerLevel, rarity: 4, time: '10:01' }]
});

function snapshot(disk: Storage) {
  const copy = memoryStorage();
  for (let index = 0; index < disk.length; index++) {
    const key = disk.key(index)!;
    copy.setItem(key, disk.getItem(key)!);
  }
  return copy;
}

function seeded() {
  const disk = memoryStorage();
  const first = progress(12);
  disk.setItem(SAVE, JSON.stringify(first.saveState));
  disk.setItem(HISTORY, JSON.stringify(first.pullHistory));
  disk.setItem(META, JSON.stringify(owner('a')));
  return disk;
}

test('ordinary saves stay single-key and never reserialize or rewrite unchanged history', () => {
  const disk = seeded();
  const writes: string[] = [];
  const write = disk.setItem;
  disk.setItem = (key, value) => { writes.push(key); write(key, value); };
  const writer = createProgressStorage(disk, () => assert.fail());
  writeDeviceProgress(writer, { saveState: progress(13).saveState });
  writeDeviceProgress(writer, { saveState: progress(14).saveState });
  assert.deepEqual(writes, [SAVE, SAVE]);
  assert.equal(disk.getItem(HISTORY), JSON.stringify(progress(12).pullHistory));
  writeDeviceProgress(writer, { pullHistory: progress(14).pullHistory });
  assert.deepEqual(writes, [SAVE, SAVE, HISTORY]);
});

for (const mode of ['empty', 'local', 'switch'] as const) {
  test('fresh boot at every interruption boundary is consistent: ' + mode, () => {
    const disk = mode === 'empty' ? memoryStorage() : seeded();
    const states: Storage[] = [];
    const write = disk.setItem;
    disk.setItem = (key, value) => { write(key, value); states.push(snapshot(disk)); };
    const writer = createProgressStorage(disk, () => assert.fail());
    const update = mode === 'switch' ? { ...progress(20), metadata: owner('b') } : progress(20);
    writeDeviceProgress(writer, update);
    assert.equal(states.length, mode === 'switch' ? 4 : 3);
    assert.equal(disk.length, mode === 'empty' ? 2 : 3);
    for (const [index, interrupted] of states.entries()) {
      const committed = index === states.length - 1;
      const recovered = createProgressStorage(interrupted, () => assert.fail());
      const expected = committed ? progress(20) : mode === 'empty' ? null : progress(12);
      assert.equal(readDeviceSave(recovered).status, expected ? 'ready' : 'empty');
      assert.equal(interrupted.getItem(SAVE), expected && JSON.stringify(expected.saveState));
      assert.equal(interrupted.getItem(HISTORY), expected && JSON.stringify(expected.pullHistory));
      assert.equal(interrupted.getItem(META), mode === 'empty' ? null :
        JSON.stringify(owner(committed && mode === 'switch' ? 'b' : 'a')));
      assert.equal(interrupted.length, mode === 'empty' ? (committed ? 2 : 0) : 3);
      assert.ok(recovered.isCurrent(), 'recovery must reseed the guard to the recovered bytes');
      writeDeviceProgress(recovered, { saveState: progress(21).saveState });
      assert.equal(interrupted.getItem(SAVE), JSON.stringify(progress(21).saveState));
    }
  });
}

test('quota at preparation, save or history keeps the prior pair; retry accepts only the latest state', () => {
  for (const failure of ['prepare', SAVE, HISTORY]) {
    const disk = seeded();
    const events: SaveProblem[] = [];
    const writer = createProgressStorage(disk, issue => events.push(issue));
    const write = disk.setItem;
    disk.setItem = (key, value) => {
      if (key === failure || (failure === 'prepare' && key !== SAVE && key !== HISTORY)) {
        throw new DOMException('full', 'QuotaExceededError');
      }
      write(key, value);
    };
    assert.throws(() => writeDeviceProgress(writer, progress(15)), /full/);
    assert.ok(events.includes('full'));
    assert.equal(disk.getItem(SAVE), JSON.stringify(progress(12).saveState));
    assert.equal(disk.getItem(HISTORY), JSON.stringify(progress(12).pullHistory));
    assert.equal(disk.length, 3);
    disk.setItem = write;
    writer.retry();
    assert.equal(disk.getItem(HISTORY), JSON.stringify(progress(12).pullHistory));
    writeDeviceProgress(writer, progress(17));
    assert.equal(disk.getItem(SAVE), JSON.stringify(progress(17).saveState));
    assert.equal(disk.getItem(HISTORY), JSON.stringify(progress(17).pullHistory));
  }
});

function interruptRollback() {
  const disk = seeded();
  const writer = createProgressStorage(disk, () => {});
  const write = disk.setItem;
  let blocked = false;
  disk.setItem = (key, value) => {
    if (key === HISTORY) blocked = true;
    if (blocked) throw new DOMException('full', 'QuotaExceededError');
    write(key, value);
  };
  assert.throws(() => writeDeviceProgress(writer, progress(20)), /full/);
  assert.ok(disk.getItem(JOURNAL));
  disk.setItem = write;
  return { disk, writer };
}

test('failed rollback stays isolated until retry or fresh boot, including strict cloud reads', () => {
  const { disk, writer } = interruptRollback();
  const restarted = snapshot(disk);
  assert.throws(() => readLocalCloudBundleStrict(writer), /recovery/);
  assert.throws(() => readCloudLocalMetadataStrict(writer), /recovery/);
  assert.throws(() => writeDeviceProgress(writer, progress(33)), /recovery/);
  writer.retry();
  assert.ok(writer.isCurrent());
  assert.equal(disk.getItem(JOURNAL), null);
  assert.equal(disk.getItem(SAVE), JSON.stringify(progress(12).saveState));
  assert.equal(disk.getItem(HISTORY), JSON.stringify(progress(12).pullHistory));
  assert.equal(readDeviceSave(restarted).status, 'ready');
  assert.equal(restarted.getItem(SAVE), disk.getItem(SAVE));
  assert.equal(restarted.getItem(HISTORY), disk.getItem(HISTORY));
});

test('neither a stale retry nor restart may roll back a changed key or another owner', () => {
  for (const [key, newer] of [
    [SAVE, JSON.stringify(progress(32).saveState)],
    [HISTORY, JSON.stringify(progress(32).pullHistory)],
    [META, JSON.stringify(owner('b'))],
    [META, JSON.stringify(owner('a', 8))]
  ]) {
    const { disk, writer } = interruptRollback();
    disk.setItem(key, newer);
    const before = snapshot(disk);
    assert.throws(() => writer.retry(), /changed/);
    const issues: SaveProblem[] = [];
    const restarted = createProgressStorage(disk, issue => issues.push(issue));
    assert.ok(issues.length);
    assert.equal(restarted.isCurrent(), false);
    assert.throws(() => writeDeviceProgress(restarted, progress(99)));
    for (const field of [SAVE, HISTORY, META, JOURNAL]) assert.equal(disk.getItem(field), before.getItem(field));
  }
});

test('a changed account mid-transaction cannot receive progress via a stale rollback', () => {
  const disk = seeded();
  const store = createProgressStorage(disk, () => {});
  const write = disk.setItem;
  disk.setItem = (key, value) => {
    write(key, value);
    if (key !== SAVE) return;
    write(SAVE, JSON.stringify(progress(55).saveState));
    write(HISTORY, JSON.stringify(progress(55).pullHistory));
    write(META, JSON.stringify(owner('new-owner')));
    disk.removeItem(JOURNAL);
  };
  assert.throws(() => writeDeviceProgress(store, progress(20)), /changed/);
  assert.equal(disk.getItem(SAVE), JSON.stringify(progress(55).saveState));
  assert.equal(disk.getItem(HISTORY), JSON.stringify(progress(55).pullHistory));
  assert.equal(disk.getItem(META), JSON.stringify(owner('new-owner')));
});

test('damaged recovery data never seeds defaults or replaces valid saved bytes', () => {
  for (const damage of ['{', 'null', '[]', '{"before":[],"after":[]}']) {
    const disk = seeded();
    disk.setItem(JOURNAL, damage);
    const issues: SaveProblem[] = [];
    const writer = createProgressStorage(disk, issue => issues.push(issue));
    assert.equal(writer.isCurrent(), false);
    assert.equal(issues[0], 'corrupt');
    assert.equal(readDeviceSave(disk).status, 'corrupt');
    assert.equal(disk.getItem(JOURNAL), damage);
    assert.equal(disk.getItem(SAVE), JSON.stringify(progress(12).saveState));
  }
});

test('a malformed rollback payload cannot replace a valid save even when the prefix matches', () => {
  const { disk } = interruptRollback();
  const record = JSON.parse(disk.getItem(JOURNAL)!);
  record.before[0] = '{"playerLevel":"invalid"}';
  disk.setItem(JOURNAL, JSON.stringify(record));
  const before = snapshot(disk);
  assert.equal(readDeviceSave(disk).status, 'corrupt');
  for (const key of [SAVE, HISTORY, META, JOURNAL]) assert.equal(disk.getItem(key), before.getItem(key));
});

test('a stale reader cannot adopt a new owner or reseed its guard from a foreign transaction', () => {
  const disk = seeded();
  const old = createProgressStorage(disk, () => {});
  const current = createProgressStorage(disk, () => {});
  writeDeviceProgress(current, { ...progress(30), metadata: owner('new-owner') });
  assert.notEqual(readDeviceSave(old).status, 'ready');
  assert.throws(() => readLocalCloudBundleStrict(old), /changed/);
  assert.throws(() => writeDeviceProgress(old, progress(30)), /changed/);
  assert.equal(readDeviceSave(current).status, 'ready');
});

test('blocked reads and stale cleanup cannot re-enable a writer', () => {
  const disk = seeded();
  const issues: SaveProblem[] = [];
  const writer = createProgressStorage(disk, issue => issues.push(issue));
  const read = disk.getItem;
  disk.getItem = () => { throw new DOMException('denied', 'SecurityError'); };
  assert.equal(readDeviceSave(writer).status, 'unavailable');
  disk.getItem = read;
  assert.throws(() => writeDeviceProgress(writer, progress(22)), /changed/);
  assert.equal(issues[0], 'unavailable');
  assert.equal(disk.getItem(SAVE), JSON.stringify(progress(12).saveState));
});

test('reverting an unsaved edit and changing only history supersedes the old quota retry', () => {
  const disk = seeded();
  const writer = createProgressStorage(disk, () => {});
  const write = disk.setItem;
  disk.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  assert.throws(() => writeDeviceProgress(writer, { saveState: progress(17).saveState }));
  disk.setItem = write;
  writeDeviceProgress(writer, { saveState: progress(12).saveState, pullHistory: progress(22).pullHistory });
  writer.retry();
  assert.equal(disk.getItem(SAVE), JSON.stringify(progress(12).saveState));
  assert.equal(disk.getItem(HISTORY), JSON.stringify(progress(22).pullHistory));
});

test('same save bytes with another owner reject writes before the storage event, even after reseeding', () => {
  const disk = memoryStorage();
  disk.setItem(SAVE, JSON.stringify(createInitialSaveState()));
  disk.setItem(META, JSON.stringify(owner('a')));
  const issues: SaveProblem[] = [];
  const stale = createProgressStorage(disk, issue => issues.push(issue));
  const fresh = createProgressStorage(disk, () => assert.fail('active tab must advance its own metadata'));
  fresh.setItem(META, JSON.stringify(owner('b')));
  assert.throws(() => stale.setItem(SAVE, 'stale'), /changed/);
  assert.throws(() => stale.removeItem(HISTORY), /changed/);
  assert.throws(() => stale.setItem(META, JSON.stringify(owner('a'))), /changed/);
  assert.equal(disk.getItem(META), JSON.stringify(owner('b')));
  fresh.setItem(META, JSON.stringify(owner('a')));
  assert.equal(stale.isCurrent(), false, 'returning bytes cannot revive a known stale guard');
  assert.equal(issues[0], 'changed');
  assert.equal(fresh.isCurrent(), true);
});

test('a quota retry cannot replay a rejected metadata claim or cross a changed owner', () => {
  const disk = memoryStorage();
  disk.setItem(META, JSON.stringify(owner('a')));
  const writer = createProgressStorage(disk, () => {});
  const write = disk.setItem;
  disk.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); };
  assert.throws(() => writer.setItem(META, JSON.stringify(owner('b'))));
  disk.setItem = write;
  writer.retry();
  assert.equal(disk.getItem(META), JSON.stringify(owner('a')));
  disk.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); };
  assert.throws(() => writer.setItem(SAVE, 'old pending progress'));
  disk.setItem = write;
  disk.setItem(META, JSON.stringify(owner('b')));
  assert.throws(() => writer.retry(), /changed/);
  assert.equal(disk.getItem(SAVE), null);
});

test('a second tab cannot overwrite a more recent save or its associated summon history', () => {
  const disk = memoryStorage();
  disk.setItem(SAVE, JSON.stringify({playerLevel: 12, mora: 1024}));
  const issues: SaveProblem[] = [];
  const first = createProgressStorage(disk, () => assert.fail('the active tab should keep saving'));
  const second = createProgressStorage(disk, issue => issues.push(issue));
  const newSave = JSON.stringify({playerLevel: 13, mora: 2048});
  first.setItem(SAVE, newSave);
  first.setItem(HISTORY, '[]');
  assert.throws(() => second.setItem(SAVE, 'outdated'));
  assert.throws(() => second.setItem(HISTORY, 'outdated'));
  assert.equal(issues[0], 'changed');
  assert.equal(disk.getItem(SAVE), newSave);
  assert.equal(disk.getItem(HISTORY), '[]');
  first.setItem(SAVE, JSON.stringify({playerLevel: 14}));
  assert.equal(JSON.parse(disk.getItem(SAVE)!).playerLevel, 14);
});

test('even a history-only update or external save removal stops a stale write', () => {
  for (const key of [SAVE, HISTORY]) {
    const disk = memoryStorage();
    disk.setItem(key, '[]');
    const previous = createProgressStorage(disk, () => {});
    disk.removeItem(key);
    assert.throws(() => previous.setItem(SAVE, 'old'));
    assert.equal(disk.getItem(SAVE), null);
  }
});

test('invalid saves are not treated as new players and original bytes survive inspection', () => {
  const disk = memoryStorage();
  assert.equal(readDeviceSave(disk).status, 'empty');
  assert.equal(readDeviceSave(null).status, 'unavailable');
  for (const bad of ['{', '', 'null', '[]', '{}', '{"mora":30,"partyIds":false}', '{"playerLevel":2,"unlockedCharacterIds":null}', '{"mora":"bad","aetherGems":2}']) {
    disk.setItem(SAVE, bad);
    assert.equal(readDeviceSave(disk).status, 'corrupt', bad);
    assert.equal(disk.getItem(SAVE), bad);
  }
  const full = JSON.stringify(createInitialSaveState());
  disk.setItem(SAVE, full);
  disk.setItem(HISTORY, '[null]');
  assert.equal(readDeviceSave(disk).status, 'corrupt');
  assert.equal(disk.getItem(SAVE), full);
});

test('legacy, current, and storage-denied loads produce distinct safe results', () => {
  const disk = memoryStorage();
  disk.setItem(SAVE, JSON.stringify({playerLevel: 4, mora: 990, partyIds: ['marina']}));
  disk.setItem(HISTORY, JSON.stringify([{name: 'Marina', rarity: 4, time: '10:00'}]));
  const old = readDeviceSave(disk);
  assert.equal(old.status, 'ready');
  if (old.status !== 'ready') return;
  assert.equal(old.save.mora, 990);
  assert.equal(old.history[0].name, 'Marina');
  const save = createInitialSaveState();
  save.playerLevel = 50;
  disk.setItem(SAVE, JSON.stringify(save));
  const current = readDeviceSave(disk);
  assert.equal(current.status === 'ready' && current.save.playerLevel, 50);
  disk.getItem = () => { throw new DOMException('denied', 'SecurityError'); };
  assert.equal(readDeviceSave(disk).status, 'unavailable');
});

test('malformed equipment cannot silently replace a usable device save', () => {
  const disk = memoryStorage();
  for (const bad of [
    { ...createInitialSaveState(), inventoryWeapons: [{ id: 'broken' }] },
    { ...createInitialSaveState(), inventoryArtifacts: [{ id: 'broken', name: 'Broken', rarity: 5, slot: 'unknown', set: 'Guardian' }] },
  ]) {
    const raw = JSON.stringify(bad);
    disk.setItem(SAVE, raw);
    assert.equal(readDeviceSave(disk).status, 'corrupt');
    assert.equal(disk.getItem(SAVE), raw);
  }
});

test('a retry saves only the latest pending version after quota recovery', () => {
  const disk = memoryStorage();
  const store = createProgressStorage(disk, () => {});
  const write = disk.setItem;
  disk.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  assert.throws(() => store.setItem(SAVE, 'older'));
  assert.throws(() => store.setItem(SAVE, 'newer'));
  disk.setItem = write;
  store.retry();
  assert.equal(disk.getItem(SAVE), 'newer');
});

test('volume reads preserve zero and legacy settings without passing invalid gains to the audio engine', () => {
  const disk = memoryStorage();
  assert.equal(readVolume(disk, 'bgm'), 100);
  disk.setItem('bgm','0');
  assert.equal(readVolume(disk,'bgm'), 0);
  disk.setItem('bgm','42');
  assert.equal(readVolume(disk,'bgm'), 42);
  disk.setItem('bgm','invalid');
  assert.equal(readVolume(disk,'bgm'), 100);
  disk.setItem('bgm','421');
  assert.equal(readVolume(disk,'bgm'), 100);
});
