import {
  CLOUD_LOCAL_METADATA_KEY, LOCAL_GAME_SAVE_KEY, LOCAL_PULL_HISTORY_KEY, PROGRESS_TRANSACTION_KEY,
  isCloudLocalMetadata
} from '../cloud/cloudLocalStorage';
import { isCloudSaveBundle, type CloudLocalMetadata, type CloudPullHistoryEntry } from '../cloud/cloudSaveModel';
import type { SaveState } from '../types';
import { normalizeLoadedSaveState } from './gameSave';
import { deferMicrotask } from '../utils/deferMicrotask';
import { writeTrackedLocalJson } from './localSaveFeedback';

export type SaveProblem = 'unavailable' | 'corrupt' | 'changed' | 'full';
const progressKeys = [LOCAL_GAME_SAVE_KEY, LOCAL_PULL_HISTORY_KEY, CLOUD_LOCAL_METADATA_KEY];
const guardedKeys = [...progressKeys, 'aetheria_ruins_save_v1', PROGRESS_TRANSACTION_KEY];

export function getBrowserStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; }
  catch { return null; }
}

// Preferences are optional. Progress must never take this silent fallback path.
export const preferences = {
  getItem(key: string) {
    try { return getBrowserStorage()?.getItem(key) ?? null; }
    catch { return null; }
  },
  setItem(key: string, value: string) {
    try { getBrowserStorage()?.setItem(key, value); }
    catch { /* Keep the setting in this session when storage is blocked. */ }
  },
};

export function readVolume(storage: Pick<Storage, 'getItem'>, key: string): number {
  const raw = storage.getItem(key);
  const volume = raw?.trim() ? Number(raw) : 100;
  return Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : 100;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

type ProgressUpdate = { saveState?: SaveState; pullHistory?: CloudPullHistoryEntry[]; metadata?: CloudLocalMetadata };
type ProgressWriter = Storage & { cancelPendingProgress?: () => void };
type Snapshot = (string | null)[];
const snapshot = (storage: Storage) => progressKeys.map(key => storage.getItem(key));
function validSnapshot(values: unknown): values is Snapshot {
  if (!Array.isArray(values) || values.length !== progressKeys.length
    || values.some(value => value !== null && typeof value !== 'string')) return false;
  const [save, history, metadata] = values;
  if (metadata !== null && !isCloudLocalMetadata(JSON.parse(metadata))) return false;
  if (save === null) return history === null || history === '[]';
  const saveState = JSON.parse(save);
  return isGameSaveCandidate(saveState) && isCloudSaveBundle({
    saveState, pullHistory: history === null ? [] : JSON.parse(history)
  });
}

// Metadata is always last. A complete snapshot is committed, even if the page
// closed before cleanup. Only an exact prefix of our writes may be rolled back.
function recoverProgress(storage: Storage, journal: string) {
  const entry: unknown = JSON.parse(journal);
  if (!record(entry) || !validSnapshot(entry.before) || !validSnapshot(entry.after)) {
    throw new Error('Invalid device save recovery record');
  }
  const { before, after } = entry;
  const current = snapshot(storage);
  const matches = (count: number) => current.every((value, i) => value === (i < count ? after[i] : before[i]));
  if (storage.getItem(PROGRESS_TRANSACTION_KEY) !== journal) throw new Error('Recovery record changed');
  if (!matches(progressKeys.length)) {
    if (!progressKeys.some((_, i) => matches(i))) throw new Error('Device save changed during recovery');
    for (let i = progressKeys.length - 2; i >= 0; i--) {
      if (current[i] === before[i]) continue;
      const original = before[i];
      if (original === null) storage.removeItem(progressKeys[i]);
      else storage.setItem(progressKeys[i], original);
    }
  }
  storage.removeItem(PROGRESS_TRANSACTION_KEY);
}

export function writeDeviceProgress(storage: ProgressWriter, update: ProgressUpdate) {
  if (storage.getItem(PROGRESS_TRANSACTION_KEY) !== null) throw new Error('Device save recovery required');
  const { saveState, pullHistory, metadata } = update;
  if (!metadata && (!saveState || !pullHistory)) {
    if (saveState) writeTrackedLocalJson(storage, LOCAL_GAME_SAVE_KEY, saveState);
    if (pullHistory) writeTrackedLocalJson(storage, LOCAL_PULL_HISTORY_KEY, pullHistory);
    return;
  }

  // Supersede a failed single-key edit even when the latest value has been
  // reverted to its original bytes and will therefore be skipped below.
  storage.cancelPendingProgress?.();
  const values = [saveState, pullHistory, metadata];
  const before = snapshot(storage);
  const after = values.map((value, i) => value === undefined ? before[i] : JSON.stringify(value));
  const changed = progressKeys.flatMap((_, i) => before[i] === after[i] ? [] : [i]);
  const journal = changed.length > 1 ? JSON.stringify({ before, after }) : null;
  if (journal) storage.setItem(PROGRESS_TRANSACTION_KEY, journal);
  try {
    for (const i of changed) {
      if (progressKeys[i] === CLOUD_LOCAL_METADATA_KEY) storage.setItem(progressKeys[i], after[i]!);
      else writeTrackedLocalJson(storage, progressKeys[i], values[i]);
    }
  } catch (error) {
    if (journal) recoverProgress(storage, journal);
    throw error;
  }
  if (journal) storage.removeItem(PROGRESS_TRANSACTION_KEY);
}

// Accept missing legacy fields, not malformed structures that the normalizer
// would silently turn into starter progress or pass on to the UI.
export function isGameSaveCandidate(value: unknown): value is Partial<SaveState> {
  if (!record(value) || !['mora', 'aetherGems', 'playerLevel', 'unlockedCharacterIds'].some(key => key in value)) return false;
  for (const key of ['mora', 'aetherGems', 'playerLevel', 'playerExp', 'playerExpMax']) {
    if (key in value && !Number.isFinite(value[key])) return false;
  }
  for (const key of ['partyIds', 'unlockedCharacterIds', 'completedQuestIds', 'purchasedShopItemIds']) {
    const items = value[key];
    if (key in value && (!Array.isArray(items) || !items.every(item => typeof item === 'string'))) return false;
  }
  for (const key of ['inventoryWeapons', 'inventoryArtifacts', 'inventoryItems', 'activeQuests']) {
    const items = value[key];
    if (key in value && (!Array.isArray(items) || !items.every(item => record(item) && typeof item.id === 'string'))) return false;
  }
  // The inventory and combat views consume these fields directly. Reject a
  // malformed present item rather than normalize and overwrite its raw save.
  if (Array.isArray(value.inventoryWeapons) && value.inventoryWeapons.some(weapon =>
    typeof weapon.name !== 'string' || typeof weapon.statBonus !== 'string' ||
    !Number.isFinite(weapon.baseAtk) || !Number.isFinite(weapon.level) ||
    ![3, 4, 5].includes(weapon.rarity) ||
    !['Sword', 'Claymore', 'Bow', 'Catalyst', 'Polearm'].includes(weapon.weaponType))) return false;
  if (Array.isArray(value.inventoryArtifacts) && value.inventoryArtifacts.some(artifact =>
    typeof artifact.name !== 'string' || ![3, 4, 5].includes(artifact.rarity) ||
    !['helmet', 'hands', 'leg', 'shoe'].includes(artifact.slot) ||
    !['Vanguard', 'Guardian', 'Celestial', 'Chrono'].includes(artifact.set))) return false;
  for (const key of ['stats', 'characterLevels', 'characterHp', 'characterPortraits', 'characterEquippedWeapon', 'characterEquippedArtifacts', 'storyProgress']) {
    if (key in value && !record(value[key])) return false;
  }
  if (record(value.stats) && 'playTime' in value.stats && !Number.isFinite(value.stats.playTime)) return false;
  if (record(value.storyProgress)) {
    for (const key of ['completedStages', 'unlockedLoreEntries', 'hardModeCompletedStages', 'hardModeUnlockedChapters']) {
      if (key in value.storyProgress && !Array.isArray(value.storyProgress[key])) return false;
    }
  }
  return !('loginRewardClaimedDays' in value) || Array.isArray(value.loginRewardClaimedDays);
}

type DeviceSave =
  | { status: 'ready'; save: SaveState; history: CloudPullHistoryEntry[] }
  | { status: 'empty' | 'unavailable' | 'corrupt' };

export function readDeviceSave(storage: Storage | null): DeviceSave {
  if (!storage) return { status: 'unavailable' };
  let raw: string | null;
  let history: string | null;
  try {
    if (storage.getItem(PROGRESS_TRANSACTION_KEY) !== null) {
      const recovered = createProgressStorage(storage, () => {});
      if (!recovered.isCurrent()) return { status: 'corrupt' };
      storage = recovered;
    }
    raw = storage.getItem(LOCAL_GAME_SAVE_KEY);
    history = storage.getItem(LOCAL_PULL_HISTORY_KEY);
  } catch { return { status: 'unavailable' }; }
  if (raw === null) return { status: history && history !== '[]' ? 'corrupt' : 'empty' };
  try {
    const save: unknown = JSON.parse(raw);
    const bundle = { saveState: save, pullHistory: history === null ? [] : JSON.parse(history) };
    if (!isCloudSaveBundle(bundle) || !isGameSaveCandidate(save)) return { status: 'corrupt' };
    return { status: 'ready', save: normalizeLoadedSaveState(save), history: bundle.pullHistory.slice(0, 100) };
  } catch { return { status: 'corrupt' }; }
}

export function createProgressStorage(disk: Storage, report: (issue: SaveProblem) => void) {
  // Compare exact bytes, not timestamps. A storage event can arrive after a
  // click, a pagehide handler or a delayed cloud response has already run.
  const expected = new Map(guardedKeys.map(key => [key, disk.getItem(key)]));
  const pending = new Map<string, string | null>();
  let invalidated = false;
  function isCurrent() {
    if (invalidated) return false;
    try {
      for (const [key, value] of expected) {
        if (disk.getItem(key) !== value) {
          invalidated = true;
          report('changed');
          return false;
        }
      }
      return true;
    } catch { invalidated = true; report('unavailable'); return false; }
  }

  function write(key: string, value: string | null) {
    if (expected.has(key) && !isCurrent()) throw new Error('Save changed in another tab');
    try {
      if (value === null) disk.removeItem(key);
      else disk.setItem(key, value);
      if (expected.has(key)) expected.set(key, value);
      pending.delete(key);
    } catch (error) {
      if (expected.has(key)) {
        if (key !== CLOUD_LOCAL_METADATA_KEY && key !== PROGRESS_TRANSACTION_KEY
          && expected.get(PROGRESS_TRANSACTION_KEY) === null) pending.set(key, value);
        report('full');
      }
      throw error;
    }
  }

  const guarded = {
    isCurrent,
    cancelPendingProgress() {
      pending.delete(LOCAL_GAME_SAVE_KEY);
      pending.delete(LOCAL_PULL_HISTORY_KEY);
    },
    retry() {
      if (!isCurrent()) throw new Error('Save changed in another tab');
      const journal = expected.get(PROGRESS_TRANSACTION_KEY);
      if (journal !== null && journal !== undefined) recoverProgress(guarded, journal);
      for (const [key, value] of pending) write(key, value);
    },
    get length() { return disk.length; },
    key: (index: number) => disk.key(index),
    getItem(key: string) {
      if (!expected.has(key)) return disk.getItem(key);
      if (!isCurrent()) throw new Error('Save changed in another tab');
      return expected.get(key) ?? null;
    },
    setItem: (key: string, value: string) => write(key, value),
    removeItem: (key: string) => write(key, null),
    clear: () => { throw new Error('Whole-device clearance is not a save operation'); },
  } satisfies ProgressWriter & { isCurrent: () => boolean; retry: () => void };

  // Recover through the same guard, so successful restores update expectations
  // one key at a time. Never reseed an existing tab from a different writer.
  const journal = expected.get(PROGRESS_TRANSACTION_KEY);
  if (journal !== null && journal !== undefined) {
    try { recoverProgress(guarded, journal); }
    catch {
      invalidated = true;
      report('corrupt');
    }
  }
  return guarded;
}

let tabStorage: ReturnType<typeof createProgressStorage> | undefined;
let problem: SaveProblem | null = null;
const listeners = new Set<() => void>();
export const getSaveProblem = () => problem;
export const subscribeSaveProblem = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};
export function reportSaveProblem(issue: SaveProblem) {
  if (problem && (problem !== 'full' || problem === issue)) return;
  problem = issue;
  deferMicrotask(() => listeners.forEach(notify => notify()));
}

export function retryDeviceWrites() {
  if (problem !== 'full' || !tabStorage?.isCurrent()) return false;
  try { tabStorage.retry(); }
  catch { return false; }
  problem = null;
  listeners.forEach(notify => notify());
  return true;
}

export function getProgressStorage(): Storage | null {
  if (problem && problem !== 'full') return null;
  try {
    const disk = getBrowserStorage();
    if (!disk) return null;
    tabStorage ??= createProgressStorage(disk, reportSaveProblem);
    return tabStorage.isCurrent() ? tabStorage : null;
  } catch { return null; }
}

export function watchOtherTabs() {
  const check = (event: StorageEvent) => {
    if (event.key === null || guardedKeys.includes(event.key)) tabStorage?.isCurrent();
  };
  window.addEventListener('storage', check);
  return () => window.removeEventListener('storage', check);
}
