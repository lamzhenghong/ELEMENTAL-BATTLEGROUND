import type { CloudLocalMetadata, CloudSaveBundle } from './cloudSaveModel';
import { isCloudSaveBundle } from './cloudSaveModel';
import { writeTrackedLocalJson } from '../save/localSaveFeedback';

export const LOCAL_GAME_SAVE_KEY = 'aetheria_rpg_save_v3';
export const LOCAL_PULL_HISTORY_KEY = 'aetheria_pull_history';
export const CLOUD_LOCAL_METADATA_KEY = 'aetheria_cloud_meta_v1';
export const CLOUD_DEVICE_ID_KEY = 'aetheria_cloud_device_v1';
export const PROGRESS_TRANSACTION_KEY = 'aetheria_progress_transaction_v1';

// Two accounts can have byte-identical game data, so the progress keys alone
// cannot notify a tab that its active device save has changed owners.
export function isCloudOwnerChange({ key, oldValue, newValue }: Pick<StorageEvent, 'key' | 'oldValue' | 'newValue'>) {
  if (key !== CLOUD_LOCAL_METADATA_KEY || oldValue === newValue) return false;
  if (!oldValue || !newValue) return true;
  try {
    return JSON.parse(oldValue).userId !== JSON.parse(newValue).userId;
  } catch {
    return true;
  }
}

const makeDeviceId = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

export const getOrCreateCloudDeviceId = (
  storage: Storage,
  generateId: () => string = makeDeviceId
) => {
  const stored = storage.getItem(CLOUD_DEVICE_ID_KEY);
  if (stored) return stored;
  const created = generateId();
  storage.setItem(CLOUD_DEVICE_ID_KEY, created);
  return created;
};

export const hasLocalGameSave = (storage: Storage) => {
  const value = storage.getItem(LOCAL_GAME_SAVE_KEY);
  return value !== null && value !== 'null';
};

// Synchronization must distinguish a missing key from a denied read or damaged JSON.
export const readLocalCloudBundleStrict = <TSave>(storage: Storage): CloudSaveBundle<TSave> | null => {
  if (storage.getItem(PROGRESS_TRANSACTION_KEY) !== null) throw new Error('Device save recovery required.');
  const saveJson = storage.getItem(LOCAL_GAME_SAVE_KEY);
  if (saveJson === null) return null;
  const pullHistoryJson = storage.getItem(LOCAL_PULL_HISTORY_KEY);
  const bundle = {
    saveState: JSON.parse(saveJson),
    pullHistory: pullHistoryJson === null ? [] : JSON.parse(pullHistoryJson)
  };
  if (!isCloudSaveBundle(bundle)) throw new Error('Invalid device save.');
  return bundle as CloudSaveBundle<TSave>;
};

export const readLocalCloudBundle = <TSave>(storage: Storage): CloudSaveBundle<TSave> | null => {
  try {
    return readLocalCloudBundleStrict<TSave>(storage);
  } catch {
    return null;
  }
};

export const writeLocalCloudBundle = <TSave>(storage: Storage, bundle: CloudSaveBundle<TSave>) => {
  writeTrackedLocalJson(storage, LOCAL_GAME_SAVE_KEY, bundle.saveState);
  writeTrackedLocalJson(storage, LOCAL_PULL_HISTORY_KEY, bundle.pullHistory.slice(0, 100));
};

export const isCloudLocalMetadata = (value: unknown): value is CloudLocalMetadata => {
  if (!value || typeof value !== 'object') return false;
  const metadata = value as Partial<CloudLocalMetadata>;
  return typeof metadata.userId === 'string'
    && Number.isInteger(metadata.revision)
    && (metadata.revision ?? 0) > 0
    && typeof metadata.updatedAt === 'string'
    && typeof metadata.deviceId === 'string'
    && typeof metadata.lastSyncedFingerprint === 'string';
};

export const readCloudLocalMetadataStrict = (storage: Storage): CloudLocalMetadata | null => {
  if (storage.getItem(PROGRESS_TRANSACTION_KEY) !== null) throw new Error('Device save recovery required.');
  const value = storage.getItem(CLOUD_LOCAL_METADATA_KEY);
  if (value === null) return null;
  const parsed = JSON.parse(value);
  if (!isCloudLocalMetadata(parsed)) throw new Error('Invalid device sync metadata.');
  return parsed;
};

export const readCloudLocalMetadata = (storage: Storage): CloudLocalMetadata | null => {
  try {
    return readCloudLocalMetadataStrict(storage);
  } catch {
    return null;
  }
};

export const writeCloudLocalMetadata = (storage: Storage, metadata: CloudLocalMetadata) => {
  storage.setItem(CLOUD_LOCAL_METADATA_KEY, JSON.stringify(metadata));
};

export const clearCloudLocalMetadata = (storage: Storage) => {
  storage.removeItem(CLOUD_LOCAL_METADATA_KEY);
};
