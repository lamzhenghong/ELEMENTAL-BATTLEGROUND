import { isGameSaveCandidate, writeDeviceProgress } from '../save/browserStorage';
import { normalizeLoadedSaveState } from '../save/gameSave';
import type { SaveState } from '../types';
import { formatCloudAccountError } from './cloudAuthValidation';
import {
  getOrCreateCloudDeviceId, readCloudLocalMetadataStrict,
  readLocalCloudBundleStrict, writeCloudLocalMetadata
} from './cloudLocalStorage';
import {
  decideInitialCloudSync, fingerprintCloudBundle, isCloudSaveBundle,
  type CloudLocalMetadata, type CloudSaveBundle, type CloudSaveRecord
} from './cloudSaveModel';
import { CloudRevisionConflictError, type createCloudSaveRepository } from './cloudSaveRepository';
import type { CloudSaveConflict, CloudSyncStatus } from './useCloudAccount';

type Bundle = CloudSaveBundle<SaveState>;
type Remote = CloudSaveRecord<SaveState>;
interface SyncOptions {
  userId: string;
  repository: ReturnType<typeof createCloudSaveRepository<SaveState>>;
  getLocal: () => { bundle: Bundle; hasLocalProgress: boolean; localSyncBlocked?: boolean };
  getStorage: () => Storage | null;
  isOnline: () => boolean;
  applyCloudBundle: (bundle: Bundle) => void;
  onStatus: (status: CloudSyncStatus, message?: string) => void;
  onConflict: (conflict: CloudSaveConflict | null) => void;
  onAcknowledged: (metadata: CloudLocalMetadata) => void;
}

// Each instance belongs to one signed-in tab. Shared metadata is a bootstrap
// baseline and a stale-writer check, never a source of newer upload revisions.
export function createCloudSyncSession(options: SyncOptions) {
  const { userId, repository, getLocal, onStatus, onConflict } = options;
  let acknowledged: CloudLocalMetadata | null = null;
  let replacedBundle: Bundle | null = null;
  let conflict: CloudSaveConflict | null = null;
  let conflictBaseline: CloudLocalMetadata | null = null;
  let disposed = false;
  let busy = false;
  let queued = false;
  const active = () => !disposed && !getLocal().localSyncBlocked;

  function storage() {
    const value = active() && options.getStorage();
    if (!value) throw new Error('Device storage is unavailable.');
    return value;
  }

  function verifyBaseline(expected: CloudLocalMetadata | null) {
    const current = readCloudLocalMetadataStrict(storage());
    if (current?.userId !== expected?.userId || current?.revision !== expected?.revision
      || current?.lastSyncedFingerprint !== expected?.lastSyncedFingerprint) {
      throw new Error('Device save changed in another session. Reload before syncing.');
    }
  }

  function validate(bundle: Bundle) {
    if (!isCloudSaveBundle(bundle) || !isGameSaveCandidate(bundle.saveState)) {
      throw new Error('Invalid game save. Synchronization stopped.');
    }
  }

  function loadedBundle(bundle: Bundle): Bundle {
    return {
      saveState: normalizeLoadedSaveState(bundle.saveState),
      pullHistory: bundle.pullHistory.slice(0, 100)
    };
  }

  async function fetchRemote() {
    const remote = await repository.fetch(userId);
    if (remote && active()) {
      validate(remote.bundle);
      remote.bundle = loadedBundle(remote.bundle);
    }
    return remote;
  }

  function showConflict(remote: Remote | null, baseline: CloudLocalMetadata | null) {
    if (!remote) throw new Error('Cloud save no longer exists.');
    verifyBaseline(baseline);
    conflictBaseline = baseline;
    conflict = { remote, localBundle: getLocal().bundle };
    onConflict(conflict);
    onStatus('conflict');
  }

  function accept(record: Remote, deviceId: string, apply: boolean, baseline: CloudLocalMetadata | null) {
    if (!active()) return;
    verifyBaseline(baseline);
    validate(record.bundle);
    const metadata = {
      userId, revision: record.revision, deviceId, updatedAt: record.updatedAt,
      lastSyncedFingerprint: fingerprintCloudBundle(record.bundle)
    };
    // Only a deliberate cloud load owns the save keys. An upload can finish
    // after the player has already saved another change on this device.
    if (apply) {
      writeDeviceProgress(storage(), { ...record.bundle, metadata });
      // React may not commit the downloaded state until after queued callbacks run.
      queued = false;
      replacedBundle = getLocal().bundle;
      options.applyCloudBundle(record.bundle);
    } else writeCloudLocalMetadata(storage(), metadata);
    acknowledged = metadata;
    conflict = null;
    onConflict(null);
    options.onAcknowledged(metadata);
    onStatus('synced');
  }

  async function upload(bundle: Bundle, revision: number | null, baseline: CloudLocalMetadata | null, deviceId: string) {
    if (!active()) return;
    validate(bundle);
    verifyBaseline(baseline);
    onStatus('saving');
    try {
      const record = revision === null
        ? await repository.create(userId, bundle, deviceId)
        : await repository.update(userId, revision, bundle, deviceId);
      accept(record, deviceId, false, baseline);
    } catch (error) {
      if (!active()) return;
      if (!(error instanceof CloudRevisionConflictError)) throw error;
      const remote = await fetchRemote();
      if (active()) showConflict(remote, baseline);
    }
  }

  function diskBundle() {
    const bundle = readLocalCloudBundleStrict<SaveState>(storage());
    if (bundle) validate(bundle);
    return bundle;
  }

  // pagehide can persist an extra checkpoint without a React commit. Only
  // adopt the newer clock if every other field (including history) matches.
  function adoptCheckpoint(disk: Bundle | null) {
    const { bundle } = getLocal();
    const playTime = disk?.saveState.stats?.playTime ?? 0;
    if (!disk || playTime <= (bundle.saveState.stats?.playTime ?? 0)) return null;
    const updated = {
      ...bundle,
      saveState: { ...bundle.saveState, stats: { ...bundle.saveState.stats, playTime } }
    };
    const loaded = loadedBundle(disk);
    const fingerprint = fingerprintCloudBundle(updated);
    if (fingerprint !== fingerprintCloudBundle(disk) && fingerprint !== fingerprintCloudBundle(loaded)) return null;
    replacedBundle = bundle;
    options.applyCloudBundle(loaded);
    return loaded;
  }

  const currentBundle = () => adoptCheckpoint(diskBundle()) ?? getLocal().bundle;

  async function initialize() {
    onStatus('checking');
    const local = diskBundle();
    const { bundle, hasLocalProgress } = getLocal();
    const fingerprint = fingerprintCloudBundle(bundle);
    const localFingerprint = fingerprintCloudBundle(local ?? bundle);
    const localMetadata = readCloudLocalMetadataStrict(storage());
    const deviceId = getOrCreateCloudDeviceId(storage());
    const remote = await fetchRemote();
    if (!active()) return;
    verifyBaseline(localMetadata);
    const otherOwner = localMetadata && localMetadata.userId !== userId && (local !== null || hasLocalProgress);
    if (otherOwner && !remote) {
      throw new Error('This device save belongs to another account. Sign in to its owner before syncing.');
    }
    const latest = getLocal();
    const changed = fingerprint !== fingerprintCloudBundle(latest.bundle)
      || hasLocalProgress !== latest.hasLocalProgress
      || localFingerprint !== fingerprintCloudBundle(diskBundle() ?? latest.bundle);
    if (changed) {
      if (remote) showConflict(remote, localMetadata);
      else queued = true;
      return;
    }
    // Bootstrap migrates the save in memory without rewriting the device.
    // Recognize both old raw acknowledgements and newly uploaded migrations.
    const migrated = local && localFingerprint !== fingerprint
      && fingerprintCloudBundle(loadedBundle(local)) === fingerprint;
    const syncFingerprint = migrated && localMetadata?.lastSyncedFingerprint !== localFingerprint
      ? fingerprint : localFingerprint;
    const decision = decideInitialCloudSync({
      userId, remote, hasLocalSave: hasLocalProgress || local !== null, localFingerprint: syncFingerprint, localMetadata
    });
    if (decision.action === 'conflict') return showConflict(remote, localMetadata);
    if (decision.action === 'load-cloud' && remote) return accept(remote, deviceId, true, localMetadata);
    const outgoing = adoptCheckpoint(local) ?? (migrated || !local ? latest.bundle : local);
    await upload(outgoing, remote?.revision ?? null, localMetadata, deviceId);
  }

  async function choose(choice: CloudSaveConflict, version: 'device' | 'cloud') {
    const baseline = conflictBaseline;
    verifyBaseline(baseline);
    const deviceId = getOrCreateCloudDeviceId(storage());
    if (version === 'device') {
      return upload(currentBundle(), choice.remote.revision, baseline, deviceId);
    }
    onStatus('saving');
    const remote = await fetchRemote();
    if (!active()) return;
    if (!remote || remote.revision !== choice.remote.revision
      || fingerprintCloudBundle(remote.bundle) !== fingerprintCloudBundle(choice.remote.bundle)
      || fingerprintCloudBundle(getLocal().bundle) !== fingerprintCloudBundle(choice.localBundle)) {
      return showConflict(remote, baseline);
    }
    accept(remote, deviceId, true, baseline);
  }

  async function run(choice?: CloudSaveConflict, version?: 'device' | 'cloud') {
    if (!active() || (choice ?? null) !== conflict) return;
    if (busy) {
      if (!choice) queued = true;
      return;
    }
    if (!options.isOnline()) return onStatus('offline');
    busy = true;
    try {
      if (choice && version) await choose(choice, version);
      else if (!acknowledged) await initialize();
      else {
        verifyBaseline(acknowledged);
        if (getLocal().bundle === replacedBundle) return;
        replacedBundle = null;
        const bundle = currentBundle();
        if (acknowledged.lastSyncedFingerprint !== fingerprintCloudBundle(bundle)) {
          await upload(bundle, acknowledged.revision, acknowledged, acknowledged.deviceId);
        } else onStatus('synced');
      }
    } catch (error) {
      queued = false;
      if (!active()) return;
      if (!options.isOnline() || formatCloudAccountError(error).includes('unreachable')) onStatus('offline');
      else onStatus('error', error instanceof Error ? error.message : 'Cloud synchronization failed.');
    } finally {
      busy = false;
    }
    if (queued && active()) {
      queued = false;
      await run();
    }
  }

  return {
    request: () => run(),
    resolve: (choice: CloudSaveConflict, version: 'device' | 'cloud') => run(choice, version),
    dispose() { disposed = true; queued = false; }
  };
}
