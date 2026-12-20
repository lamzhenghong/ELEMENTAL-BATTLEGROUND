import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getProgressStorage, getSaveProblem, reportSaveProblem } from '../save/browserStorage';
import { isCloudOwnerChange } from './cloudLocalStorage';
import type { SaveState } from '../types';
import { getCurrentCloudSyncStatus } from './cloudSyncStatus';
import { formatCloudAccountError, validateCloudCredentials } from './cloudAuthValidation';
import { createCloudSyncSession } from './cloudSyncSession';
import {
  fingerprintCloudBundle,
  type CloudPullHistoryEntry,
  type CloudSaveBundle,
  type CloudSaveRecord
} from './cloudSaveModel';
import { createCloudSaveRepository } from './cloudSaveRepository';
import {
  getUsernameChangeRemainingMs,
  normalizeUsername,
  validateUsername,
  type PlayerProfile
} from './playerProfile';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { createSupabaseCloudSaveDataSource } from './supabaseCloudSaveDataSource';
import { createSupabasePlayerProfileDataSource } from './supabasePlayerProfileDataSource';

export const AUTOSAVE_DELAY_MS = 3000;
export const SAFETY_SYNC_INTERVAL_MS = 30000;

export type CloudSyncStatus =
  | 'unavailable'
  | 'guest'
  | 'checking'
  | 'saving'
  | 'synced'
  | 'offline'
  | 'conflict'
  | 'error';

export type CloudAuthMode = 'sign-in' | 'sign-up' | 'forgot-password' | 'update-password';
export type CloudProfileStatus = 'idle' | 'loading' | 'ready' | 'error';
export type CloudProfileMutationStatus = 'idle' | 'saving' | 'success' | 'error';

export interface CloudSaveConflict {
  remote: CloudSaveRecord<SaveState>;
  localBundle: CloudSaveBundle<SaveState>;
}

interface UseCloudAccountOptions {
  saveState: SaveState;
  pullHistory: CloudPullHistoryEntry[];
  localSaveReady: boolean;
  localSyncBlocked?: boolean;
  hasLocalProgress: boolean;
  applyCloudBundle: (bundle: CloudSaveBundle<SaveState>) => void;
}

const repository = supabase
  ? createCloudSaveRepository<SaveState>(createSupabaseCloudSaveDataSource(supabase))
  : null;
const profileDataSource = supabase ? createSupabasePlayerProfileDataSource(supabase) : null;

const isBrowserOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

export const useCloudAccount = ({
  saveState,
  pullHistory,
  localSaveReady,
  localSyncBlocked = false,
  hasLocalProgress,
  applyCloudBundle
}: UseCloudAccountOptions) => {
  const [session, setSession] = useState<Session | null>(null);
  const [authResolved, setAuthResolved] = useState(!isSupabaseConfigured);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(isSupabaseConfigured ? 'checking' : 'unavailable');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncedFingerprint, setLastSyncedFingerprint] = useState<string | null>(null);
  const [conflict, setConflict] = useState<CloudSaveConflict | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<CloudAuthMode>('sign-in');
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [profileStatus, setProfileStatus] = useState<CloudProfileStatus>('idle');
  const [profileError, setProfileError] = useState('');
  const [profileMutationStatus, setProfileMutationStatus] = useState<CloudProfileMutationStatus>('idle');
  const [profileMutationMessage, setProfileMutationMessage] = useState('');
  const [profileMutationError, setProfileMutationError] = useState('');

  const currentBundle = useMemo<CloudSaveBundle<SaveState>>(() => ({
    saveState,
    pullHistory: pullHistory.slice(0, 100)
  }), [saveState, pullHistory]);
  const currentFingerprint = useMemo(() => fingerprintCloudBundle(currentBundle), [currentBundle]);

  const syncRef = useRef<ReturnType<typeof createCloudSyncSession> | null>(null);
  const localRef = useRef({ bundle: currentBundle, hasLocalProgress, localSyncBlocked, applyCloudBundle });
  const identityRef = useRef<{ userId: string | null }>({ userId: null });
  const [identity, setIdentity] = useState(identityRef.current);

  useEffect(() => {
    const checkOwner = (event: StorageEvent) => {
      if (!isCloudOwnerChange(event)) return;
      syncRef.current?.dispose();
      reportSaveProblem('changed');
    };
    window.addEventListener('storage', checkOwner);
    return () => window.removeEventListener('storage', checkOwner);
  }, []);

  useLayoutEffect(() => {
    localRef.current = { bundle: currentBundle, hasLocalProgress, localSyncBlocked, applyCloudBundle };
  }, [currentBundle, hasLocalProgress, localSyncBlocked, applyCloudBundle]);

  const acceptSession = useCallback((next: Session | null) => {
    const userId = next?.user.id ?? null;
    if (identityRef.current.userId !== userId) {
      // Invalidate now, not on the next render: a pending promise can settle first.
      syncRef.current?.dispose();
      syncRef.current = null;
      identityRef.current = { userId };
      setIdentity(identityRef.current);
      setConflict(null);
      setLastSyncedAt(null);
      setLastSyncedFingerprint(null);
    }
    setSession(next);
    setAuthResolved(true);
    if (!next) setSyncStatus('guest');
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let receivedEvent = false;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active || receivedEvent) return;
      if (error) setAuthError(formatCloudAccountError(error));
      acceptSession(data.session);
    }).catch(error => {
      if (!active || receivedEvent) return;
      setAuthError(formatCloudAccountError(error));
      acceptSession(null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      receivedEvent = true;
      acceptSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('update-password');
        setAccountModalOpen(true);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [acceptSession]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!profileDataSource || !userId) {
      setProfile(null);
      setProfileStatus('idle');
      setProfileError('');
      setProfileMutationStatus('idle');
      setProfileMutationMessage('');
      setProfileMutationError('');
      return;
    }

    let active = true;
    setProfile(null);
    setProfileStatus('loading');
    setProfileError('');
    setProfileMutationStatus('idle');
    setProfileMutationMessage('');
    setProfileMutationError('');
    void profileDataSource.fetch(userId).then((nextProfile) => {
      if (!active) return;
      if (!nextProfile) throw new Error('Player profile is missing.');
      setProfile(nextProfile);
      setProfileStatus('ready');
    }).catch(() => {
      if (!active) return;
      setProfile(null);
      setProfileStatus('error');
      setProfileError('Player profile could not be loaded. Sign out and try again.');
    });

    return () => {
      active = false;
    };
  }, [session?.user.id]);

  useLayoutEffect(() => {
    if (!repository || !authResolved || !localSaveReady || !identity.userId || identityRef.current !== identity) return;
    if (localSyncBlocked) {
      setSyncStatus('error');
      setConflict(null);
      return;
    }
    const sync = createCloudSyncSession({
      userId: identity.userId,
      repository,
      // The device guard can reject a write before React commits the block flag.
      getLocal: () => getSaveProblem() ? { ...localRef.current, localSyncBlocked: true } : localRef.current,
      getStorage: getProgressStorage,
      isOnline: isBrowserOnline,
      applyCloudBundle: bundle => localRef.current.applyCloudBundle(bundle),
      onStatus: (status, message) => {
        setSyncStatus(status);
        if (message) setAuthError(message);
      },
      onConflict: setConflict,
      onAcknowledged: metadata => {
        setLastSyncedAt(metadata.updatedAt);
        setLastSyncedFingerprint(metadata.lastSyncedFingerprint);
      }
    });
    syncRef.current = sync;
    return () => {
      sync.dispose();
      if (syncRef.current === sync) syncRef.current = null;
    };
  }, [authResolved, identity, localSaveReady, localSyncBlocked]);

  useEffect(() => {
    const sync = syncRef.current;
    if (!sync) return;
    const request = () => { void sync.request(); };
    request();
    const safetySyncInterval = window.setInterval(request, SAFETY_SYNC_INTERVAL_MS);
    window.addEventListener('online', request);
    return () => {
      clearInterval(safetySyncInterval);
      window.removeEventListener('online', request);
    };
  }, [authResolved, identity, localSaveReady, localSyncBlocked]);

  useEffect(() => {
    const sync = syncRef.current;
    if (!sync || conflict || !lastSyncedFingerprint || currentFingerprint === lastSyncedFingerprint) return;
    const autosaveTimer = window.setTimeout(() => { void sync.request(); }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(autosaveTimer);
  }, [identity, conflict, currentFingerprint, lastSyncedFingerprint, localSaveReady, localSyncBlocked]);

  const openAccountModal = useCallback((mode: CloudAuthMode = 'sign-in') => {
    setAuthMode(mode);
    setAuthError('');
    setAuthMessage('');
    setAccountModalOpen(true);
  }, []);

  const closeAccountModal = useCallback(() => {
    if (authSubmitting) return;
    setAccountModalOpen(false);
    setAuthError('');
    setAuthMessage('');
  }, [authSubmitting]);

  const submitSignIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return setAuthError('Cloud services are not configured.');
    const validation = validateCloudCredentials(email, password);
    if (validation) return setAuthError(validation);
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setAccountModalOpen(false);
    } catch (error) {
      setAuthError(formatCloudAccountError(error));
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const submitSignUp = useCallback(async (
    username: string,
    email: string,
    password: string,
    confirmation: string
  ) => {
    if (!supabase || !profileDataSource) return setAuthError('Cloud services are not configured.');
    const usernameValidation = validateUsername(username);
    if (usernameValidation) return setAuthError(usernameValidation);
    const validation = validateCloudCredentials(email, password, confirmation);
    if (validation) return setAuthError(validation);
    const normalizedUsername = normalizeUsername(username);
    setAuthSubmitting(true);
    setAuthError('');
    setAuthMessage('');
    try {
      const available = await profileDataSource.isUsernameAvailable(normalizedUsername);
      if (!available) {
        setAuthError('That username is already in use.');
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { username: normalizedUsername }
        }
      });
      if (error) throw error;
      if (data.session) {
        setAccountModalOpen(false);
      } else {
        setAuthMessage(
          'Check your email to confirm your account. If you already have an account, sign in or reset your password.'
        );
      }
    } catch (error) {
      setAuthError(formatCloudAccountError(error));
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const changeUsername = useCallback(async (username: string) => {
    setProfileMutationMessage('');
    setProfileMutationError('');
    if (!profileDataSource || !profile) {
      setProfileMutationStatus('error');
      setProfileMutationError('Player profile is not ready. Sign out and try again.');
      return false;
    }

    const validation = validateUsername(username);
    if (validation) {
      setProfileMutationStatus('error');
      setProfileMutationError(validation);
      return false;
    }

    const normalizedUsername = normalizeUsername(username);
    if (normalizedUsername.toLowerCase() === profile.username.toLowerCase()) {
      setProfileMutationStatus('error');
      setProfileMutationError('Choose a different username.');
      return false;
    }
    if (getUsernameChangeRemainingMs(profile) > 0) {
      setProfileMutationStatus('error');
      setProfileMutationError('You can change your username once every 24 hours.');
      return false;
    }

    setProfileMutationStatus('saving');
    try {
      const available = await profileDataSource.isUsernameAvailable(normalizedUsername);
      if (!available) throw new Error('username_taken');
      const updatedProfile = await profileDataSource.changeUsername(normalizedUsername);
      setProfile(updatedProfile);
      setProfileMutationStatus('success');
      setProfileMutationMessage('Username changed successfully.');
      return true;
    } catch (error) {
      setProfileMutationStatus('error');
      setProfileMutationError(formatCloudAccountError(error));
      return false;
    }
  }, [profile]);

  const submitPasswordReset = useCallback(async (email: string) => {
    if (!supabase) return setAuthError('Cloud services are not configured.');
    const validation = validateCloudCredentials(email, 'password');
    if (validation) return setAuthError(validation);
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin
      });
      if (error) throw error;
      setAuthMessage('Password reset link sent. Check your email.');
    } catch (error) {
      setAuthError(formatCloudAccountError(error));
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const submitNewPassword = useCallback(async (password: string, confirmation: string) => {
    if (!supabase) return setAuthError('Cloud services are not configured.');
    const validation = validateCloudCredentials('player@example.com', password, confirmation);
    if (validation) return setAuthError(validation);
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setAuthMessage('Password updated. Your account is ready.');
      setAuthMode('sign-in');
    } catch (error) {
      setAuthError(formatCloudAccountError(error));
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase || identityRef.current !== identity || !identity.userId) return;
    // Retain the device save's owner. Never flush queued changes or clear a
    // subsequent login's metadata when sign-out eventually returns.
    syncRef.current?.dispose();
    syncRef.current = null;
    const signingOut = { userId: identity.userId };
    identityRef.current = signingOut;
    setConflict(null);
    setSyncStatus('checking');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      if (identityRef.current === signingOut) acceptSession(null);
    } catch (error) {
      if (identityRef.current !== signingOut) return;
      setAuthError(formatCloudAccountError(error));
      setIdentity(signingOut);
    }
  }, [acceptSession, identity]);

  const requestUpload = useCallback(async () => {
    if (identityRef.current === identity && !localSyncBlocked) await syncRef.current?.request();
  }, [identity, localSyncBlocked]);

  const useCloudVersion = useCallback(() => {
    if (conflict) void syncRef.current?.resolve(conflict, 'cloud');
  }, [conflict]);

  const useDeviceVersion = useCallback(async () => {
    if (conflict) await syncRef.current?.resolve(conflict, 'device');
  }, [conflict]);

  return {
    configured: isSupabaseConfigured,
    session,
    user: session?.user ?? null,
    authResolved,
    syncStatus: getCurrentCloudSyncStatus(syncStatus, currentFingerprint, lastSyncedFingerprint),
    lastSyncedAt,
    conflict,
    accountModalOpen,
    authMode,
    authError,
    authMessage,
    authSubmitting,
    profile,
    profileStatus,
    profileError,
    profileMutationStatus,
    profileMutationMessage,
    profileMutationError,
    setAuthMode,
    openAccountModal,
    closeAccountModal,
    submitSignIn,
    submitSignUp,
    submitPasswordReset,
    submitNewPassword,
    changeUsername,
    signOut,
    manualSync: requestUpload,
    useCloudVersion,
    useDeviceVersion
  };
};
