/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useReducer } from 'react';
import GemsShop, { DAMAGE_SKINS } from './components/GemsShop';
import { SaveState, Weapon, Artifact, InventoryItem, Quest, ElementType, ArtifactSlot, UiThemeId, CharacterRole } from './types';
import { t, LanguageType } from './utils/i18n';
import { PLAYABLE_CHARACTERS } from './data/characters';
import { ARTIFACT_SETS } from './data/artifacts';
import { GDD_DATA } from './data/world';
import { checkQuestProgress, syncWeaponQuests } from './utils/questProgress';
import { applyQuestClaims } from './utils/questRewards';
import { recordGrantEarnings } from './utils/economyGrants';
import { refreshShopForHour, startShopRefresh } from './utils/shopRotation';
import { WEAPONS_DATABASE } from './data/weapons';
import LoginRewardModal from './components/LoginRewardModal';
import ElementalReactionsModal from './components/ElementalReactionsModal';
import SquadronQuestLedger from './components/SquadronQuestLedger';
import GameHome from './components/GameHome';
import { getCampaignResume } from './utils/campaignResume';
import { isAppleTouchDevice, isTouchGameDevice } from './utils/mobileDevice';
import MainMenu from './components/MainMenu';
import MainMenuCreditsModal from './components/MainMenuCreditsModal';
import MainMenuLeaveModal from './components/MainMenuLeaveModal';
import MainMenuSettingsModal from './components/MainMenuSettingsModal';
import CharacterRoleBadge from './components/CharacterRoleBadge';
import CloudAccountModal from './components/CloudAccountModal';
import CloudSaveConflictModal from './components/CloudSaveConflictModal';
import SavedTeamBuilds from './components/SavedTeamBuilds';
import PortraitEffectFrame from './components/PortraitEffectFrame';
import ElementSigil from './components/ElementSigil';
import InGameSettingsModal from './components/InGameSettingsModal';
import MobileControlEditor from './components/MobileControlEditor';
import PlayerStatsModal from './components/PlayerStatsModal';
import SaveStatusIndicator from './components/ui/SaveStatusIndicator';
import SlidingTabMarker from './components/ui/SlidingTabMarker';
import MenuSurface from './components/ui/MenuSurface';
import { writeTrackedLocalJson } from './save/localSaveFeedback';
import {
  getProgressStorage, getSaveProblem, preferences, readDeviceSave, readVolume,
  reportSaveProblem, subscribeSaveProblem, watchOtherTabs, writeDeviceProgress,
} from './save/browserStorage';
import { LOCAL_GAME_SAVE_KEY } from './cloud/cloudLocalStorage';
import DeviceSaveNotice from './components/ui/DeviceSaveNotice';
import { isMenuClickTarget } from './utils/menuPresentation';
import { 
  Shield, Sparkles, Coins, HelpCircle, History, RefreshCw, Star, 
  BookOpen, Compass, Sword, Landmark, Hammer, Trophy, DollarSign, 
  Info, Skull, LayoutGrid, X, Award, Maximize2, Minimize2, Users, Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AetheriaAudioEngine } from './utils/audio';
import { getArtifactFusionRule, getSavedBuildArtifactIds, isAvailableFusionMaterial, isSameArtifactPart } from './utils/artifactFusion';
import { normalizeArtifactEquipment, unequipAllArtifactsForCharacter } from './utils/artifactEquipment';
import { UI_THEME_UNLOCK_LEVEL, getUiTheme, isUiThemeUnlocked, normalizeUiTheme } from './utils/uiThemes';
import { getStandardFiveStarCharacters } from './utils/limitedBanners';
import { SPECIAL_ULTIMATE_UNLOCK_LEVEL } from './utils/specialUltimates';
import { assignUniqueWeaponOwner, equipAvailableStarter, normalizeUniqueEquippedWeapons } from './utils/equipmentRules';
import { getActivePartyResonances } from './utils/partyResonance';
import { unlockNextPortraitTier } from './utils/portraitEffects';
import mainMenuVideo from '../assets/main_menu_bg.mp4';
import gameLogoImg from '../assets/game_logo_256.png';
import StoryCutscene from './components/StoryCutscene';
import { getStageDialogue, getCharacterStoryScript, getStoryScene } from './data/storyStages';
import { personalizeCampaignScene } from './utils/storyDialoguePersonalization';
import type { StoryChoiceSelections, StoryScene } from './data/story';
import { campaignBlocker, getStoryPayout, settleStoryVictory, storyRecordKey } from './utils/storySettlement';
import { normalizeStoryProgress } from './data/story/progress';
import AetherCoreTransition from './components/AetherCoreTransition';
import RewardRevealLayer from './components/RewardRevealLayer';
import {
  createIdleTransition,
  getTransitionTimings,
  reduceAetherTransition,
  type AppScreen,
  type TransitionKind,
} from './utils/aetherTransition';
import {
  appendRewardEvents,
  normalizeRewardEvents,
  type RewardRevealEvent,
} from './utils/rewardReveal';
import type { ForgeOperationResult, ForgeVisualItem } from './utils/forgePresentation';
import { useCloudAccount } from './cloud/useCloudAccount';
import { createInitialSaveState, formatPlayTime, normalizeLoadedSaveState } from './save/gameSave';
import { GAME_VERSION } from './config/gameVersion';
import { tryLevelUpCharacter } from './utils/characterProgression';
import {
  loadMobileControlLayout,
  persistMobileControlLayout,
  type MobileControlLayout,
} from './utils/mobileControlLayout';

const GDDViewer = React.lazy(() => import('./components/GDDViewer'));
const GachaSimulator = React.lazy(() => import('./components/GachaSimulator'));
const CombatArena = React.lazy(() => import('./components/CombatArena'));
const InventoryManager = React.lazy(() => import('./components/InventoryManager'));
const RogueDungeon = React.lazy(() => import('./components/RogueDungeon'));
const StoryMode = React.lazy(() => import('./components/StoryMode'));

// Keep frame samples local: updating App here also re-renders the entire active menu.
function MenuFrameRate({ pillClass }: { pillClass: string }) {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    const visible = window.matchMedia('(min-width: 1221px)');
    let frame = 0;
    let start = 0;
    let count = 0;
    const tick = (now: number) => {
      count++;
      if (now - start >= 1000) {
        setFps(Math.round(count * 1000 / (now - start)));
        start = now;
        count = 0;
      }
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (!visible.matches || document.hidden) return;
      start = performance.now();
      count = 0;
      frame = requestAnimationFrame(tick);
    };
    sync();
    visible.addEventListener?.('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(frame);
      visible.removeEventListener?.('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return (
    <span className={`game-header__fps flex shrink-0 items-center gap-1.5 rounded border px-2 py-1.5 font-mono text-[10px] font-black ${pillClass}`}>
      <span className="size-1.5 rounded-full bg-current" /> FPS: {fps || '...'}
    </span>
  );
}

const ScreenLoadingFallback = () => (
  <div className="flex min-h-[240px] w-full items-center justify-center rounded-xl border border-white/10 bg-slate-950/70">
    <div className="flex items-center gap-3 font-mono text-[10px] font-black uppercase tracking-[0.24em] text-indigo-300">
      <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-400 shadow-[0_0_12px_rgba(129,140,248,0.8)]" />
      Loading game module
    </div>
  </div>
);

const isMobile = isTouchGameDevice(navigator)
  || new URLSearchParams(window.location.search).has('mobileGate');

type LockableScreenOrientation = {
  lock?: (orientation: 'landscape') => Promise<void>;
};

const isLandscapeViewport = () => window.matchMedia('(orientation: landscape)').matches;

interface TransitionOptions {
  kind?: TransitionKind;
  onCovered?: () => void;
  onComplete?: () => void;
}

const requestMobileGateFullscreen = async () => {
  if (document.fullscreenElement) {
    return true;
  }

  try {
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return true;
    }

    const webkitRequestFullscreen = (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }).webkitRequestFullscreen;
    if (webkitRequestFullscreen) {
      await webkitRequestFullscreen.call(document.documentElement);
    }

    return true;
  } catch {
    return false;
  }
};

const requestMobileLandscape = async () => {
  if (!isMobile || isLandscapeViewport()) {
    return true;
  }

  const orientation = screen.orientation as LockableScreenOrientation | undefined;
  if (!orientation?.lock) {
    return false;
  }

  try {
    await orientation.lock('landscape');
    return isLandscapeViewport();
  } catch {
    return isLandscapeViewport();
  }
};

type RewardTransactionStatus = 'pending' | 'accepted' | 'rejected';

type RewardTransactionCommit =
  | { type: 'quest'; questIds: string[]; completedQuestCountBefore: number }
  | { type: 'login'; day: number };

interface RewardTransactionNotification {
  message: string;
  solution?: string;
  type: 'success' | 'error' | 'info';
  delayMs?: number;
}

interface PendingRewardTransaction {
  id: string;
  lockKey: string;
  source: string;
  status: RewardTransactionStatus;
  rewards: Array<Pick<RewardRevealEvent, 'kind' | 'quantity'>>;
  commit?: RewardTransactionCommit;
  notifications: RewardTransactionNotification[];
  audio?: 'wave-clear' | 'ultimate';
  selectedCharacterId?: string;
  loginWeapon?: Weapon;
}

export default function App() {
  const [saveState, setSaveState] = useState<SaveState>(createInitialSaveState);
  const saveProblem = React.useSyncExternalStore(subscribeSaveProblem, getSaveProblem);
  const [localSaveReady, setLocalSaveReady] = useState(false);
  const [localSaveExistedAtLaunch, setLocalSaveExistedAtLaunch] = useState(false);
  const [enteredSimulationThisSession, setEnteredSimulationThisSession] = useState(false);

  // PWA installation states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBtn, setShowInstallBtn] = useState(false);
  const [showIosInstructions, setShowIosInstructions] = useState(false);

  useEffect(() => {
    // Check if already running in standalone mode
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
    if (isStandalone) {
      return;
    }

    // For iOS Safari (which doesn't support beforeinstallprompt)
    const isIos = isAppleTouchDevice(navigator);
    if (isIos) {
      setShowInstallBtn(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallBtn(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      setShowInstallBtn(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    AetheriaAudioEngine.playClick();
    const isIos = isAppleTouchDevice(navigator);
    if (isIos) {
      setShowIosInstructions(true);
      return;
    }

    if (!deferredPrompt) return;
    
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowInstallBtn(false);
    }
    setDeferredPrompt(null);
  };

  const handleMobileFullscreenGate = async () => {
    setMobileFullscreenGateMessage('');
    await AetheriaAudioEngine.resume();
    AetheriaAudioEngine.playClick();

    // Some mobile browsers prohibit fullscreen outside an installed app.
    // Landscape is still required, but a rejected request must not lock out play.
    await requestMobileGateFullscreen();
    setMobileFullscreenActivated(true);

    const enteredLandscape = await requestMobileLandscape();
    if (enteredLandscape) {
      setMobileFullscreenGateOpen(false);
      return;
    }

    setMobileFullscreenGateMessage('Rotate your device to landscape to continue.');
  };

  // Robust play time tracking using Date.now() and refs
  const sessionStartRef = useRef<number>(Date.now());
  const basePlayTimeRef = useRef<number>(0);
  const [displayPlayTime, setDisplayPlayTime] = useState(0);
  const getCurrentPlayTime = useCallback(() => {
    return basePlayTimeRef.current + Math.floor((Date.now() - sessionStartRef.current) / 1000);
  }, []);
  // Default to Main Menu as requested: 'menu'
  const [activeScreen, setActiveScreen] = useState<AppScreen>('menu');
  const [homeShortcut, setHomeShortcut] = useState<'stage' | 'rewards' | null>(null);
  const activeScreenRef = useRef<AppScreen>('menu');
  const [aetherTransition, dispatchAetherTransition] = useReducer(reduceAetherTransition, 'menu', createIdleTransition);
  const [rewardRevealQueue, setRewardRevealQueue] = useState<RewardRevealEvent[]>([]);
  const rewardRevealSequenceRef = useRef(0);
  const rewardTransactionSequenceRef = useRef(0);
  const pendingRewardTransactionsRef = useRef<Map<string, PendingRewardTransaction>>(new Map());
  const rewardTransactionLocksRef = useRef<Set<string>>(new Set());
  const deferredRewardRevealsRef = useRef<Map<string, RewardRevealEvent[]>>(new Map());
  const createRewardRevealEvent = useCallback((
    kind: RewardRevealEvent['kind'],
    quantity: number,
  ): RewardRevealEvent => ({
    id: `reward-${kind}-${Date.now()}-${++rewardRevealSequenceRef.current}`,
    kind,
    quantity,
  }), []);
  const enqueueRewardReveal = useCallback((
    events: readonly RewardRevealEvent[],
    sourceAnchor?: string,
  ) => {
    const normalizedEvents = normalizeRewardEvents(events.map(event => ({
      ...event,
      source: sourceAnchor ?? event.source,
    })));
    if (normalizedEvents.length === 0) return;

    setRewardRevealQueue(current => appendRewardEvents(current, normalizedEvents));
  }, []);
  const completeRewardReveal = useCallback((id: string) => {
    setRewardRevealQueue(current => current.filter(event => event.id !== id));
  }, []);
  const beginRewardTransaction = useCallback((lockKey: string, source: string) => {
    if (rewardTransactionLocksRef.current.has(lockKey)) return null;

    rewardTransactionLocksRef.current.add(lockKey);
    const transaction: PendingRewardTransaction = {
      id: `reward-transaction-${Date.now()}-${++rewardTransactionSequenceRef.current}`,
      lockKey,
      source,
      status: 'pending',
      rewards: [],
      notifications: [],
    };
    pendingRewardTransactionsRef.current.set(transaction.id, transaction);
    return transaction;
  }, []);
  const deferRewardReveal = useCallback((events: readonly RewardRevealEvent[], sourceAnchor: string) => {
    const deferred = deferredRewardRevealsRef.current.get(sourceAnchor) || [];
    deferredRewardRevealsRef.current.set(sourceAnchor, [...deferred, ...events]);
  }, []);
  const flushDeferredRewardReveals = useCallback((sourceAnchor: string) => {
    const deferred = deferredRewardRevealsRef.current.get(sourceAnchor);
    if (!deferred || deferred.length === 0) return;

    deferredRewardRevealsRef.current.delete(sourceAnchor);
    enqueueRewardReveal(deferred, sourceAnchor);
  }, [enqueueRewardReveal]);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const transitionRequestIdRef = useRef(0);
  const pendingLoginRewardsModalRef = useRef(false);
  const transitionTimersRef = useRef<number[]>([]);
  const [mobileFullscreenGateOpen, setMobileFullscreenGateOpen] = useState<boolean>(isMobile);
  const [mobileFullscreenGateMessage, setMobileFullscreenGateMessage] = useState<string>('');
  const [mobileFullscreenActivated, setMobileFullscreenActivated] = useState<boolean>(false);
  const [isFirstLoad, setIsFirstLoad] = useState<boolean>(true);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  useEffect(() => {
    if (!isMobile) {
      return;
    }

    const landscapeQuery = window.matchMedia('(orientation: landscape)');
    const handleOrientationChange = () => {
      if (!landscapeQuery.matches) {
        setMobileFullscreenGateOpen(true);
        setMobileFullscreenGateMessage('Rotate your device to landscape to continue.');
        return;
      }

      if (mobileFullscreenActivated) {
        setMobileFullscreenGateMessage('');
        setMobileFullscreenGateOpen(false);
      }
    };

    if (landscapeQuery.addEventListener) {
      landscapeQuery.addEventListener('change', handleOrientationChange);
      return () => landscapeQuery.removeEventListener('change', handleOrientationChange);
    }

    landscapeQuery.addListener(handleOrientationChange);
    return () => landscapeQuery.removeListener(handleOrientationChange);
  }, [mobileFullscreenActivated]);

  useEffect(() => {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleReducedMotionChange = () => setPrefersReducedMotion(reducedMotionQuery.matches);

    if (reducedMotionQuery.addEventListener) {
      reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
      return () => reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
    }

    reducedMotionQuery.addListener(handleReducedMotionChange);
    return () => reducedMotionQuery.removeListener(handleReducedMotionChange);
  }, []);

  const clearTransitionTimers = useCallback(() => {
    transitionTimersRef.current.forEach(timerId => window.clearTimeout(timerId));
    transitionTimersRef.current = [];
  }, []);

  const runWithTransition = useCallback((
    destination: AppScreen,
    coveredAction: () => void,
    options: TransitionOptions = {},
  ) => {
    clearTransitionTimers();

    const requestId = ++transitionRequestIdRef.current;
    const kind = options.kind ?? 'standard';
    const timings = getTransitionTimings(kind, prefersReducedMotion);
    const schedule = (callback: () => void, delay: number) => {
      transitionTimersRef.current.push(window.setTimeout(callback, delay));
    };

    dispatchAetherTransition({ type: 'request', requestId, destination, kind });
    schedule(() => {
      if (requestId !== transitionRequestIdRef.current) return;
      dispatchAetherTransition({ type: 'covered', requestId });
    }, timings.coverMs);
    schedule(() => {
      if (requestId !== transitionRequestIdRef.current) return;
      coveredAction();
      dispatchAetherTransition({ type: 'reveal', requestId });
    }, timings.swapMs);
    schedule(() => {
      if (requestId !== transitionRequestIdRef.current) return;
      dispatchAetherTransition({ type: 'complete', requestId });
      transitionTimersRef.current = [];
      options.onComplete?.();
    }, timings.totalMs);
  }, [clearTransitionTimers, prefersReducedMotion]);

  const navigateWithTransition = useCallback((
    destination: AppScreen,
    options: TransitionOptions = {},
  ) => {
    if (destination === activeScreenRef.current) return;

    runWithTransition(destination, () => {
      setHomeShortcut(null);
      options.onCovered?.();
      activeScreenRef.current = destination;
      setActiveScreen(destination);
    }, options);
  }, [runWithTransition]);

  useEffect(() => () => {
    transitionRequestIdRef.current += 1;
    clearTransitionTimers();
  }, [clearTransitionTimers]);

  useEffect(() => {
    if (isMobile && mobileFullscreenGateOpen) {
      return;
    }

    if (!isFirstLoad) return;
    setLoadProgress(0);
    const start = Date.now();
    const duration = prefersReducedMotion ? 0 : 650;
    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const progress = duration === 0 ? 100 : Math.min(100, Math.floor((elapsed / duration) * 100));
      setLoadProgress(progress);
      if (progress >= 100) {
        clearInterval(interval);
        setIsFirstLoad(false);
      }
    }, 25);
    return () => clearInterval(interval);
  }, [mobileFullscreenGateOpen]);
  const [storyBattleActive, setStoryBattleActive] = useState<boolean>(false);
  const [storyBattleConfig, setStoryBattleConfig] = useState<{
    stageId: string;
    isHardMode: boolean;
    isCharStory: boolean;
    choiceSelections: StoryChoiceSelections;
    charId?: string;
    act?: number;
    lastBest?: number;
    payout?: ReturnType<typeof getStoryPayout>;
  }>({ stageId: '1-1', isHardMode: false, isCharStory: false, choiceSelections: {} });
  const storyBattleOutcomeHandledRef = useRef(false);
  const storyVictorySavedRef = useRef(false);
  const [activeCutsceneScene, setActiveCutsceneScene] = useState<StoryScene | null>(null);
  const [pullHistory, setPullHistory] = useState<{ name: string; rarity: number; time: string }[]>([]);
  
  const [bgmVolume, setBgmVolume] = useState(() => readVolume(preferences, 'aetheria_bgm_volume'));
  const [sfxVolume, setSfxVolume] = useState(() => readVolume(preferences, 'aetheria_sfx_volume'));

  const [devCheatsEnabled, setDevCheatsEnabled] = useState<boolean>(false);

  const [partySearchQuery, setPartySearchQuery] = useState('');
  const [wikiInitialTab, setWikiInitialTab] = useState<'lore' | 'nations' | 'characters' | 'weapons' | 'systems' | 'tutorial'>('lore');
  const [wikiInitialCharId, setWikiInitialCharId] = useState<string>('aurelia');
  const [wikiInitialWeaponName, setWikiInitialWeaponName] = useState<string>('');
  const [showResonanceSheet, setShowResonanceSheet] = useState(false);
  const [showArtifactSheet, setShowArtifactSheet] = useState(false);
  const [showPartyFilters, setShowPartyFilters] = useState(false);
  const [showPartyLoadoutDetails, setShowPartyLoadoutDetails] = useState(false);
  const [partyElementFilter, setPartyElementFilter] = useState<'All' | ElementType>('All');
  const [partyWeaponFilter, setPartyWeaponFilter] = useState<'All' | 'Sword' | 'Claymore' | 'Polearm' | 'Bow' | 'Catalyst'>('All');
  const [partyRarityFilter, setPartyRarityFilter] = useState<'All' | 3 | 4 | 5>('All');
  const [partyRoleFilter, setPartyRoleFilter] = useState<'All' | CharacterRole>('All');

  const partyResonances = React.useMemo(() => {
    const activeChars = PLAYABLE_CHARACTERS.filter(c => saveState.partyIds.includes(c.id));
    return getActivePartyResonances(activeChars.map(character => character.element));
  }, [saveState.partyIds]);

  const activePartyArtifactSets = React.useMemo(() => {
    const activeChars = PLAYABLE_CHARACTERS.filter(c => saveState.partyIds.includes(c.id));
    const results: { charName: string; charId: string; activeSets: { setName: string; pieces: number; desc: string }[] }[] = [];

    activeChars.forEach(c => {
      const equipped = saveState.characterEquippedArtifacts?.[c.id] || {};
      const equippedArts = Object.values(equipped)
        .map(artId => (saveState.inventoryArtifacts || []).find(a => a.id === artId))
        .filter((a): a is Artifact => !!a);

      const setCounts: Record<string, number> = {
        Vanguard: 0,
        Guardian: 0,
        Celestial: 0,
        Chrono: 0
      };

      equippedArts.forEach(art => {
        if (art.set in setCounts) {
          setCounts[art.set]++;
        }
      });

      const activeSets: { setName: string; pieces: number; desc: string }[] = [];
      if (setCounts.Guardian >= 4) {
        activeSets.push({ setName: 'Guardian', pieces: 4, desc: "+55% Max HP" });
      } else if (setCounts.Guardian >= 2) {
        activeSets.push({ setName: 'Guardian', pieces: 2, desc: "+20% Max HP" });
      }

      if (setCounts.Vanguard >= 4) {
        activeSets.push({ setName: 'Vanguard', pieces: 4, desc: "+45% DMG" });
      } else if (setCounts.Vanguard >= 2) {
        activeSets.push({ setName: 'Vanguard', pieces: 2, desc: "+15% DMG" });
      }

      if (setCounts.Celestial >= 4) {
        activeSets.push({ setName: 'Celestial', pieces: 4, desc: "+25% Crit Rate / +55% Crit DMG" });
      } else if (setCounts.Celestial >= 2) {
        activeSets.push({ setName: 'Celestial', pieces: 2, desc: "+10% Crit Rate / +20% Crit DMG" });
      }

      if (setCounts.Chrono >= 4) {
        activeSets.push({ setName: 'Chrono', pieces: 4, desc: "+30% Skill CD Reduction" });
      } else if (setCounts.Chrono >= 2) {
        activeSets.push({ setName: 'Chrono', pieces: 2, desc: "+10% Skill CD Reduction" });
      }

      if (activeSets.length > 0) {
        results.push({ charName: c.name, charId: c.id, activeSets });
      }
    });

    return results;
  }, [saveState.partyIds, saveState.characterEquippedArtifacts, saveState.inventoryArtifacts]);

  const [language, setLanguage] = useState<LanguageType>(() => {
    const locale = preferences.getItem('rpg_language');
    return locale === 'zh' || locale === 'jp' || locale === 'ko' ? locale : 'en';
  });
  const [fpsLimit, setFpsLimit] = useState<'60' | 'none'>(() => {
    return preferences.getItem('rpg_fps_limit') === 'none' ? 'none' : '60';
  });
  const [screenShakeEnabled, setScreenShakeEnabled] = useState<boolean>(() => {
    const saved = preferences.getItem('aetheria_pref_screen_shake');
    return saved !== null ? saved === 'true' : true;
  });
  const [motionIntensity, setMotionIntensity] = useState<number>(() => {
    const saved = preferences.getItem('aetheria_pref_motion_intensity');
    const parsed = saved === null ? 70 : Number.parseInt(saved, 10);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : 70;
  });
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() => {
    return preferences.getItem('aetheria_pref_haptics') !== 'false';
  });
  const [combatSpeed, setCombatSpeed] = useState<number>(() => {
    const saved = preferences.getItem('aetheria_pref_combat_speed');
    const speed = Number(saved);
    return [1, 1.5, 2].includes(speed) ? speed : 1;
  });

  useEffect(() => {
    preferences.setItem('aetheria_pref_screen_shake', screenShakeEnabled.toString());
  }, [screenShakeEnabled]);

  useEffect(() => {
    preferences.setItem('aetheria_pref_motion_intensity', motionIntensity.toString());
  }, [motionIntensity]);

  useEffect(() => {
    preferences.setItem('aetheria_pref_haptics', hapticsEnabled.toString());
  }, [hapticsEnabled]);

  useEffect(() => {
    preferences.setItem('aetheria_pref_combat_speed', combatSpeed.toString());
  }, [combatSpeed]);

  // Sync settings to disk
  useEffect(() => {
    AetheriaAudioEngine.setBgmVolume(bgmVolume / 100);
    preferences.setItem('aetheria_bgm_volume', bgmVolume.toString());
  }, [bgmVolume]);

  useEffect(() => {
    AetheriaAudioEngine.setSfxVolume(sfxVolume / 100);
    preferences.setItem('aetheria_sfx_volume', sfxVolume.toString());
  }, [sfxVolume]);

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMobileControlEditor, setShowMobileControlEditor] = useState(false);
  const [mobileControlLayout, setMobileControlLayout] = useState<MobileControlLayout>(() => (
    loadMobileControlLayout(preferences)
  ));
  const [showPlayerStatsOverlay, setShowPlayerStatsOverlay] = useState(false);
  const [showCreditsModal, setShowCreditsModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showLoginRewardsModal, setShowLoginRewardsModal] = useState(false);
  const [showReactionsModal, setShowReactionsModal] = useState(false);
  const [isTerminated, setIsTerminated] = useState(false);
  useEffect(() => {
    if (isTerminated) AetheriaAudioEngine.setBgmContext(null);
    else AetheriaAudioEngine.changeBgmForScreen(activeScreen);
  }, [activeScreen, isTerminated]);
  const muteSfx = React.useSyncExternalStore(AetheriaAudioEngine.subscribe, () => AetheriaAudioEngine.getMuteState());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const menuBgmEnabled = React.useSyncExternalStore(AetheriaAudioEngine.subscribe, () => AetheriaAudioEngine.getMusicState());

  const isDungeonLocked = !devCheatsEnabled && (saveState.playerLevel || 1) < 10;
  const isWishLocked = !devCheatsEnabled && (saveState.playerLevel || 1) < 5;
  const isShopLocked = !devCheatsEnabled && (saveState.playerLevel || 1) < 5;
  const currentPlayerLevel = saveState.playerLevel || 1;
  const activeUiThemeId = normalizeUiTheme(saveState.activeUiTheme, currentPlayerLevel, devCheatsEnabled);
  const activeUiTheme = getUiTheme(activeUiThemeId);

  // Fullscreen handler
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Keep fullscreen state in sync with browser Esc key
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);


  // Modular In Game Alert System
  const [customNotification, setCustomNotification] = useState<{
    message: string;
    actionSolution?: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const notificationTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(notificationTimer.current), []);
  const showInGameAlert = useCallback((message: string, actionSolution?: string, type: 'success' | 'error' | 'info' = 'info') => {
    window.clearTimeout(notificationTimer.current);
    setCustomNotification({ message, actionSolution, type });
    notificationTimer.current = window.setTimeout(() => setCustomNotification(null), type === 'error' ? 5000 : 3400);
  }, []);

  const flushAcceptedRewardTransactions = useCallback((committedSaveState: SaveState) => {
    const completedTransactions: PendingRewardTransaction[] = [];

    pendingRewardTransactionsRef.current.forEach(transaction => {
      if (transaction.status === 'pending') return;

      const commitAccepted = transaction.status === 'accepted' && transaction.commit
        ? transaction.commit.type === 'quest'
          ? committedSaveState.completedQuestIds.length
              >= transaction.commit.completedQuestCountBefore + transaction.commit.questIds.length
            && transaction.commit.questIds.every(questId => committedSaveState.completedQuestIds.includes(questId))
          : (committedSaveState.loginRewardClaimedDays || []).includes(transaction.commit.day)
        : transaction.status === 'rejected';
      if (!commitAccepted) return;

      pendingRewardTransactionsRef.current.delete(transaction.id);
      rewardTransactionLocksRef.current.delete(transaction.lockKey);
      completedTransactions.push(transaction);
    });

    completedTransactions.forEach(transaction => {
      if (transaction.status === 'accepted') {
        enqueueRewardReveal(
          transaction.rewards.map(reward => createRewardRevealEvent(reward.kind, reward.quantity)),
          transaction.source,
        );
      }
      transaction.notifications.forEach(notification => {
        const notify = () => showInGameAlert(notification.message, notification.solution, notification.type);
        if (notification.delayMs) {
          window.setTimeout(notify, notification.delayMs);
        } else {
          notify();
        }
      });
      if (transaction.audio === 'wave-clear') AetheriaAudioEngine.playWaveClear();
      if (transaction.audio === 'ultimate') AetheriaAudioEngine.playUltimate();
    });
  }, [createRewardRevealEvent, enqueueRewardReveal, showInGameAlert]);

  useEffect(() => {
    flushAcceptedRewardTransactions(saveState);
  }, [flushAcceptedRewardTransactions, saveState]);

  useEffect(() => {
    if (!showPlayerStatsOverlay) return;
    const update = () => setDisplayPlayTime(getCurrentPlayTime());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [getCurrentPlayTime, showPlayerStatsOverlay]);


  useEffect(() => {
    const remember = () => {
      preferences.setItem('aetheria_music_enabled', String(AetheriaAudioEngine.getMusicState()));
      preferences.setItem('aetheria_effects_muted', String(AetheriaAudioEngine.getMuteState()));
    };
    AetheriaAudioEngine.setMute(preferences.getItem('aetheria_effects_muted') === 'true');
    AetheriaAudioEngine.restoreMusicPreference(preferences.getItem('aetheria_music_enabled') !== 'false');
    const unsubscribe = AetheriaAudioEngine.subscribe(remember);
    const unlock = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.key === 'Escape' || event.ctrlKey || event.metaKey || event.altKey)) return;
      const toggling = event.target instanceof Element && event.target.closest('[data-music-toggle]');
      if (!toggling && AetheriaAudioEngine.getMusicState()) AetheriaAudioEngine.startMusic();
      else AetheriaAudioEngine.resume();
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener('click', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('click', unlock, true);
    window.addEventListener('keydown', unlock, true);
    const updateConnection = () => AetheriaAudioEngine.updateConnection(navigator.onLine !== false);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      cleanup();
      unsubscribe();
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  // A bootstrap or cloud load must not count as a new player edit.
  const lastPersisted = useRef({ saveState, pullHistory });
  const adoptSave = useCallback((normalized: SaveState, history: typeof pullHistory) => {
    lastPersisted.current = { saveState: normalized, pullHistory: history };
    basePlayTimeRef.current = normalized.stats.playTime || 0;
    sessionStartRef.current = Date.now();
    setSaveState(normalized);
    setPullHistory(history);
  }, []);

  useEffect(() => {
    const device = readDeviceSave(getProgressStorage());
    if (device.status === 'ready') {
      setLocalSaveExistedAtLaunch(true);
      adoptSave(device.save, device.history);
    } else if (device.status !== 'empty') {
      reportSaveProblem(device.status);
    }
    setLocalSaveReady(true);
    return watchOtherTabs();
  }, [adoptSave]);

  const applyCloudBundle = useCallback((bundle: { saveState: SaveState; pullHistory: typeof pullHistory }) => {
    // The cloud coordinator already stored the accepted revision.
    adoptSave(normalizeLoadedSaveState(bundle.saveState), bundle.pullHistory.slice(0, 100));
  }, [adoptSave]);

  const persistProgress = useCallback(() => {
    if (!localSaveReady) return;
    const previous = lastPersisted.current;
    if (previous.saveState === saveState && previous.pullHistory === pullHistory) return;
    const storage = getProgressStorage();
    if (!storage) { reportSaveProblem('unavailable'); return; }
    try {
      writeDeviceProgress(storage, {
        saveState: previous.saveState === saveState ? undefined : saveState,
        pullHistory: previous.pullHistory === pullHistory ? undefined : pullHistory,
      });
      lastPersisted.current = { saveState, pullHistory };
    } catch { reportSaveProblem('full'); }
  }, [localSaveReady, saveState, pullHistory]);

  // React can replay updater functions. Write each committed snapshot once.
  React.useLayoutEffect(persistProgress, [persistProgress]);

  useEffect(() => {
    if (!enteredSimulationThisSession || !localSaveReady || saveProblem) return;
    const checkpoint = () => {
      if (document.hidden || getSaveProblem()) return;
      const playTime = getCurrentPlayTime();
      setSaveState(prev => playTime <= (prev.stats.playTime ?? 0) ? prev
        : { ...prev, stats: { ...prev.stats, playTime } });
    };
    const interval = window.setInterval(checkpoint, 30000);
    const onPageHide = () => {
      const storage = getProgressStorage();
      const latest = lastPersisted.current.saveState;
      if (!storage || getSaveProblem() || !latest.lastLoginDateStr) return;
      const playTime = getCurrentPlayTime();
      if (playTime <= (latest.stats.playTime ?? 0)) return;
      try {
        writeTrackedLocalJson(storage, LOCAL_GAME_SAVE_KEY, {
          ...latest, stats: { ...latest.stats, playTime },
        }, { acknowledgesProgress: false });
      } catch { reportSaveProblem('full'); }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [enteredSimulationThisSession, localSaveReady, saveProblem, getCurrentPlayTime]);

  const cloudAccount = useCloudAccount({
    saveState,
    pullHistory,
    localSaveReady,
    hasLocalProgress: localSaveExistedAtLaunch || enteredSimulationThisSession,
    localSyncBlocked: saveProblem !== null,
    applyCloudBundle
  });

  // Check and refresh shop hourly
  useEffect(() => {
    return startShopRefresh(activeScreen, localSaveReady, saveState.lastShopRefreshHour, currentHour => {
      triggerSaveUpdate(prev => refreshShopForHour(prev, currentHour));
    });
  }, [activeScreen, localSaveReady, saveState.lastShopRefreshHour]);

  // Periodic check to unlock next reward day if timer expires during active gameplay
  useEffect(() => {
    if (activeScreen === 'menu') return;
    const checkTimer = () => {
      const now = Date.now();
      if (
        saveState.nextRewardUnlockTime && 
        now >= saveState.nextRewardUnlockTime && 
        (saveState.unlockedDaysCount || 1) < 7
      ) {
        triggerSaveUpdate(prev => {
          if (prev.nextRewardUnlockTime && now >= prev.nextRewardUnlockTime && (prev.unlockedDaysCount || 1) < 7) {
            return {
              ...prev,
              unlockedDaysCount: (prev.unlockedDaysCount || 1) + 1,
              nextRewardUnlockTime: now + 24 * 60 * 60 * 1000
            };
          }
          return prev;
        });
      }
    };
    checkTimer();
    const interval = setInterval(checkTimer, 5000);
    return () => clearInterval(interval);
  }, [saveState.nextRewardUnlockTime, saveState.unlockedDaysCount, activeScreen]);

  const handleUpdateSaveState = (updater: React.SetStateAction<SaveState>) => {
    triggerSaveUpdate(prev => {
      if (typeof updater === 'function') {
        return (updater as (p: SaveState) => SaveState)(prev);
      }
      return updater;
    });
  };

  const handleSelectUiTheme = (themeId: UiThemeId) => {
    const level = saveState.playerLevel || 1;
    const theme = getUiTheme(themeId);
    AetheriaAudioEngine.playClick();

    if (!isUiThemeUnlocked(themeId, level, devCheatsEnabled)) {
      showInGameAlert(
        `${theme.label} UI Theme unlocks at Player Level ${UI_THEME_UNLOCK_LEVEL}.`,
        `Current progress: Level ${level} / ${UI_THEME_UNLOCK_LEVEL}`,
        'error'
      );
      return;
    }

    triggerSaveUpdate(prev => ({
      ...prev,
      activeUiTheme: themeId
    }));
    showInGameAlert(
      `${theme.label} UI Theme Equipped`,
      'Menus and HUD will keep this theme on your next login.',
      'success'
    );
  };

  // Update save states dynamically
  const triggerSaveUpdate = (updater: (prev: SaveState) => SaveState) => {
    const currentPlayTime = getCurrentPlayTime();
    setSaveState(prev => {
      const updated = updater(prev);
      // Always include the latest play time in saves
      const withPlayTime = {
        ...updated,
        characterEquippedWeapon: normalizeUniqueEquippedWeapons(updated.characterEquippedWeapon || {}),
        stats: { ...updated.stats, playTime: currentPlayTime }
      };
      return withPlayTime;
    });
  };

  useEffect(() => {
    if ((saveState.playerLevel || 1) < SPECIAL_ULTIMATE_UNLOCK_LEVEL || saveState.specialUltimateUnlockNotified) return;

    showInGameAlert(
      'SPECIAL ULTIMATE HAS UNLOCKED, HEAD INTO A BATTLE WITH 2 LIMITED 5 STAR HERO TO CHECK IT OUT!',
      'Valid pairs: Aurelia + Kaelen or Maelis + Veyra. Both Ultimate Gauges must be full.',
      'success'
    );
    triggerSaveUpdate(prev => ({
      ...prev,
      specialUltimateUnlockNotified: true
    }));
  }, [saveState.playerLevel, saveState.specialUltimateUnlockNotified]);

  const handleDevAddTenLevels = () => {
    AetheriaAudioEngine.playLevelUp();
    triggerSaveUpdate(prev => {
      let currentLevel = prev.playerLevel !== undefined ? prev.playerLevel : 1;
      if (currentLevel >= 80) {
        setTimeout(() => {
          showInGameAlert("DEV CHEAT CONTROLS", "Eldric Thorne is already at maximum level 80!", "info");
        }, 100);
        return prev;
      }
      let nextLevel = Math.min(80, currentLevel + 10);
      let nextExpMax = nextLevel * 100;
      let nextExp = nextLevel === 80 ? 0 : (prev.playerExp !== undefined ? prev.playerExp : 0);
      
      let lvlUpGems = 0;
      let lvlUpMora = 0;
      for (let lvl = currentLevel + 1; lvl <= nextLevel; lvl++) {
        lvlUpGems += lvl * 200;
        lvlUpMora += lvl * 2500;
      }

      setTimeout(() => {
        showInGameAlert(
          `✨ DEV CHEAT: +10 LEVELS! Reached LV.${nextLevel}!`,
          `+${lvlUpGems} Gems / +${lvlUpMora.toLocaleString()} Mora`,
          "success"
        );
      }, 100);

      const statsCopy = { ...prev.stats };
      statsCopy.totalGemsEarned = (statsCopy.totalGemsEarned || 0) + lvlUpGems;
      statsCopy.totalMoraEarned = (statsCopy.totalMoraEarned || 0) + lvlUpMora;

      return {
        ...prev,
        playerLevel: nextLevel,
        playerExp: nextExp,
        playerExpMax: nextExpMax,
        aetherGems: prev.aetherGems + lvlUpGems,
        mora: prev.mora + lvlUpMora,
        stats: statsCopy
      };
    });
  };

  const handleModifyCurrencies = (gemsDiff: number, moraDiff: number, expDiff: number = 0) => {
    const rewardEvents: RewardRevealEvent[] = [];
    if (gemsDiff > 0) rewardEvents.push(createRewardRevealEvent('gems', gemsDiff));
    if (moraDiff > 0) rewardEvents.push(createRewardRevealEvent('mora', moraDiff));
    if (expDiff > 0) {
      let projectedLevel = saveState.playerLevel !== undefined ? saveState.playerLevel : 1;
      let projectedExp = (saveState.playerExp !== undefined ? saveState.playerExp : 0) + expDiff;
      let projectedExpMax = saveState.playerExpMax !== undefined ? saveState.playerExpMax : 100;
      let levelRewardGems = 0;
      let levelRewardMora = 0;
      while (projectedExp >= projectedExpMax && projectedLevel < 80) {
        projectedExp -= projectedExpMax;
        projectedLevel += 1;
        projectedExpMax = projectedLevel * 100;
        levelRewardGems += projectedLevel * 200;
        levelRewardMora += projectedLevel * 2500;
      }
      if (levelRewardGems > 0) rewardEvents.push(createRewardRevealEvent('gems', levelRewardGems));
      if (levelRewardMora > 0) rewardEvents.push(createRewardRevealEvent('mora', levelRewardMora));
    }

    triggerSaveUpdate(prev => {
      let currentLevel = prev.playerLevel !== undefined ? prev.playerLevel : 1;
      let currentExp = prev.playerExp !== undefined ? prev.playerExp : 0;
      let currentExpMax = prev.playerExpMax !== undefined ? prev.playerExpMax : 100;

      let nextExp = currentExp + expDiff;
      let nextLevel = currentLevel;
      let nextExpMax = currentExpMax;
      
      let lvlUpGems = 0;
      let lvlUpMora = 0;
      let hasLeveledUp = false;

      while (nextExp >= nextExpMax && nextLevel < 80) {
        nextExp -= nextExpMax;
        nextLevel += 1;
        nextExpMax = nextLevel * 100;
        
        // Custom milestone rewards for leveling up
        lvlUpGems += nextLevel * 200;
        lvlUpMora += nextLevel * 2500;
        hasLeveledUp = true;
      }

      if (nextLevel >= 80) {
        nextLevel = 80;
        nextExp = 0;
      }

      if (hasLeveledUp) {
        setTimeout(() => {
          showInGameAlert(
            `Player level ${nextLevel} reached!`,
            `+${lvlUpGems} Gems / +${lvlUpMora.toLocaleString()} Mora`,
            "success"
          );
          AetheriaAudioEngine.playLevelUp();
        }, 100);
      }

      const statsCopy = { ...prev.stats };
      if (gemsDiff > 0) {
        statsCopy.totalGemsEarned = (statsCopy.totalGemsEarned || 0) + gemsDiff + lvlUpGems;
      } else if (lvlUpGems > 0) {
        statsCopy.totalGemsEarned = (statsCopy.totalGemsEarned || 0) + lvlUpGems;
      }
      
      if (moraDiff > 0) {
        statsCopy.totalMoraEarned = (statsCopy.totalMoraEarned || 0) + moraDiff + lvlUpMora;
      } else if (lvlUpMora > 0) {
        statsCopy.totalMoraEarned = (statsCopy.totalMoraEarned || 0) + lvlUpMora;
      }

      const newState = {
        ...prev,
        aetherGems: Math.max(0, prev.aetherGems + gemsDiff + lvlUpGems),
        mora: Math.max(0, prev.mora + moraDiff + lvlUpMora),
        playerLevel: nextLevel,
        playerExp: nextExp,
        playerExpMax: nextExpMax,
        stats: statsCopy
      };

      return checkQuestProgress(newState, 'mora_hoard', newState.mora);
    });

    enqueueRewardReveal(rewardEvents);
  };

  const handleUnlockCharacter = (id: string) => {
    triggerSaveUpdate(prev => {
      const currentPortraits = prev.characterPortraits || {};
      if (prev.unlockedCharacterIds.includes(id)) {
        const nextLvl = unlockNextPortraitTier(currentPortraits, id);
        const charTemplate = PLAYABLE_CHARACTERS.find(c => c.id === id);
        const charName = charTemplate?.name || "Hero";

        // setTimeout(() => {
        //   showInGameAlert(
        //     `✨ DUPLICATE SUMMON: ${charName.toUpperCase()} PORTRAIT UPGRADED!`,
        //     `${charName}'s Portrait Level is now P${nextLvl}! (Stats boosted in combat)`,
        //     "success"
        //   );
        // }, 100);

        const updated = recordGrantEarnings(prev, {
          ...prev,
          characterPortraits: {
            ...currentPortraits,
            [id]: nextLvl
          },
          inventoryItems: prev.inventoryItems.map(i => {
            if (i.type === 'char_xp') {
              return { ...i, count: i.count + 5 };
            }
            return i;
          }),
          mora: prev.mora + 2000
        });
        return checkQuestProgress(updated, 'mora_hoard', updated.mora);
      }

      const charTemplate = PLAYABLE_CHARACTERS.find(c => c.id === id);

      const updated = {
        ...prev,
        unlockedCharacterIds: [...prev.unlockedCharacterIds, id],
        characterLevels: { ...prev.characterLevels, [id]: 1 },
        characterPortraits: { ...currentPortraits, [id]: 0 },
        characterHp: { ...prev.characterHp, [id]: charTemplate?.baseStats.hp || 1000 },
        characterEquippedWeapon: equipAvailableStarter(prev, charTemplate),
        partyIds: prev.partyIds
      };

      // Sync character owned count progress quest
      return checkQuestProgress(updated, 'own_chars', updated.unlockedCharacterIds.length);
    });
  };

  // Add inventory items (Hero's Wit / Myconid Spore Catalyst)
  const handleAddItems = (itemType: 'char_xp' | 'ascension', amount: number, animateReward = true) => {
    triggerSaveUpdate(prev => ({
      ...prev,
      inventoryItems: prev.inventoryItems.map(item =>
        item.type === itemType ? { ...item, count: item.count + amount } : item
      )
    }));
    if (animateReward && amount > 0) {
      enqueueRewardReveal([createRewardRevealEvent('material', amount)]);
    }
  };

  const handleLevelUpCharacter = (id: string) => {
    triggerSaveUpdate(prev => {
      const updated = tryLevelUpCharacter(prev, id);
      return updated === prev ? prev : checkQuestProgress(updated, 'level_up', updated.characterLevels[id]);
    });
  };

  const handleEquipWeapon = (charId: string, weaponUid: string) => {
    triggerSaveUpdate(prev => ({
      ...prev,
      characterEquippedWeapon: assignUniqueWeaponOwner(prev.characterEquippedWeapon || {}, charId, weaponUid)
    }));
  };

  const handleAddWeapon = (weapon: Weapon) => {
    triggerSaveUpdate(prev => ({
      ...prev,
      inventoryWeapons: [...prev.inventoryWeapons, weapon]
    }));
    deferRewardReveal([createRewardRevealEvent('weapon', 1)], 'summon-results');
  };

  const handleUpgradeWeapon = (weaponId: string): ForgeOperationResult => {
    const weapon = saveState.inventoryWeapons.find(candidate => candidate.id === weaponId);
    if (!weapon) return { success: false };

    const upgradeCost = weapon.level * 200;
    if (saveState.mora < upgradeCost) {
      showInGameAlert(
        "Gold deficient! Mora is required to complete Forge activities.",
        devCheatsEnabled
          ? "Jump into the 'Combat Arena' tab to defeat ordinary slimes / world bosses, claim finished achievements in the 'Quest Log', or use the developer panel +100k cheats."
          : "Jump into the 'Combat Arena' tab to defeat ordinary slimes / world bosses, or claim finished achievements in the 'Quest Log'.",
        "error"
      );
      return { success: false };
    }

    if (weapon.level >= 50) {
      showInGameAlert(
        "Weapon has reached the absolute level cap of 50.",
        "Spend Mora to reinforce other party weapons and match element attributes to double character damage outputs!",
        "error"
      );
      return { success: false };
    }

    const previousLevel = weapon.level;
    const nextLevel = previousLevel + 1;
    const visualItem: ForgeVisualItem = {
      kind: 'weapon',
      id: weapon.id,
      name: weapon.name,
      rarity: weapon.rarity,
      level: nextLevel,
      primaryStat: `Base ATK ${weapon.baseAtk + 2} | ${weapon.statBonus}`,
      weaponType: weapon.weaponType,
    };

    triggerSaveUpdate(prev => {
      const currentWeapon = prev.inventoryWeapons.find(candidate => candidate.id === weaponId);
      if (!currentWeapon || currentWeapon.level !== previousLevel || currentWeapon.level >= 50 || prev.mora < upgradeCost) {
        return prev;
      }

      const updatedWeapons = prev.inventoryWeapons.map(w => {
        if (w.id === weaponId) {
          return {
            ...w,
            level: w.level + 1,
            baseAtk: w.baseAtk + 2
          };
        }
        return w;
      });

      return syncWeaponQuests({
        ...prev,
        mora: prev.mora - upgradeCost,
        inventoryWeapons: updatedWeapons
      }, nextLevel);
    });

    showInGameAlert(
      `${weapon.name} · Lv. ${nextLevel}`,
      `Base ATK ${weapon.baseAtk} → ${weapon.baseAtk + 2}`,
      "success"
    );
    AetheriaAudioEngine.playSlash();

    return {
      success: true,
      event: {
        operation: 'upgrade',
        item: visualItem,
        previousLevel,
        nextLevel,
        materialCount: Math.min(6, Math.max(1, Math.ceil(upgradeCost / 2000))),
      },
    };
  };

  const handleEquipArtifact = (charId: string, slot: ArtifactSlot, artifactId: string | null) => {
    triggerSaveUpdate(prev => {
      const currentEquipped = { ...(prev.characterEquippedArtifacts || {}) };
      const currentArtifacts = [...(prev.inventoryArtifacts || [])];

      if (artifactId === null) {
        // Unequip
        const prevArtId = currentEquipped[charId]?.[slot];
        if (prevArtId) {
          const idx = currentArtifacts.findIndex(a => a.id === prevArtId);
          if (idx !== -1) {
            currentArtifacts[idx] = { ...currentArtifacts[idx], equippedTo: undefined };
          }
        }
        if (currentEquipped[charId]) {
          const charRecord = { ...currentEquipped[charId] };
          delete charRecord[slot];
          currentEquipped[charId] = charRecord;
        }
      } else {
        // Equip
        const artIdx = currentArtifacts.findIndex(a => a.id === artifactId);
        if (artIdx !== -1) {
          const artifact = currentArtifacts[artIdx];
          if (artifact.slot !== slot) return prev;
          const prevEquippedCharId = artifact.equippedTo;

          // 1. Unequip from previous owner if any
          if (prevEquippedCharId && prevEquippedCharId !== charId) {
            if (currentEquipped[prevEquippedCharId]) {
              const prevCharRecord = { ...currentEquipped[prevEquippedCharId] };
              delete prevCharRecord[slot];
              currentEquipped[prevEquippedCharId] = prevCharRecord;
            }
          }

          // 2. Unequip whatever was currently in this character's slot
          const oldArtId = currentEquipped[charId]?.[slot];
          if (oldArtId) {
            const oldIdx = currentArtifacts.findIndex(a => a.id === oldArtId);
            if (oldIdx !== -1) {
              currentArtifacts[oldIdx] = { ...currentArtifacts[oldIdx], equippedTo: undefined };
            }
          }

          // 3. Mark the new artifact as equipped to charId
          currentArtifacts[artIdx] = { ...artifact, equippedTo: charId };

          // 4. Update the character equipped record
          currentEquipped[charId] = {
            ...(currentEquipped[charId] || {}),
            [slot]: artifactId
          };
        }
      }

      const normalized = normalizeArtifactEquipment(currentArtifacts, currentEquipped);
      return {
        ...prev,
        inventoryArtifacts: normalized.inventoryArtifacts,
        characterEquippedArtifacts: normalized.characterEquippedArtifacts
      };
    });
  };

  const handleUnequipAllArtifacts = (charId: string) => {
    const equippedCount = Object.keys(saveState.characterEquippedArtifacts?.[charId] || {}).length;
    if (equippedCount === 0) {
      showInGameAlert('No Artifacts Equipped', 'This character has no equipped artifacts to remove.', 'info');
      return;
    }

    triggerSaveUpdate(prev => {
      const result = unequipAllArtifactsForCharacter(
        prev.inventoryArtifacts || [],
        prev.characterEquippedArtifacts || {},
        charId,
      );
      return {
        ...prev,
        inventoryArtifacts: result.inventoryArtifacts,
        characterEquippedArtifacts: result.characterEquippedArtifacts,
      };
    });

    showInGameAlert(
      'All Artifacts Unequipped!',
      `Removed ${equippedCount} artifact${equippedCount === 1 ? '' : 's'} from this character.`,
      'success',
    );
    AetheriaAudioEngine.playClick();
  };

  const handleLockArtifact = (artId: string, lockState: boolean) => {
    triggerSaveUpdate(prev => {
      const currentArtifacts = [...(prev.inventoryArtifacts || [])];
      const idx = currentArtifacts.findIndex(a => a.id === artId);
      if (idx !== -1) {
        currentArtifacts[idx] = { ...currentArtifacts[idx], isLocked: lockState };
      }
      return {
        ...prev,
        inventoryArtifacts: currentArtifacts
      };
    });
  };

  const handleDeleteArtifact = (artId: string) => {
    triggerSaveUpdate(prev => {
      const currentArtifacts = (prev.inventoryArtifacts || []).filter(a => a.id !== artId);
      const currentEquipped = { ...(prev.characterEquippedArtifacts || {}) };

      Object.keys(currentEquipped).forEach(charId => {
        const slots = currentEquipped[charId];
        if (slots) {
          const newSlots = { ...slots };
          let modified = false;
          Object.keys(newSlots).forEach(slot => {
            if (newSlots[slot] === artId) {
              delete newSlots[slot];
              modified = true;
            }
          });
          if (modified) {
            currentEquipped[charId] = newSlots;
          }
        }
      });

      return {
        ...prev,
        inventoryArtifacts: currentArtifacts,
        characterEquippedArtifacts: currentEquipped
      };
    });
  };

  const handleAwardArtifact = (newArt: Artifact) => {
    triggerSaveUpdate(prev => ({
      ...prev,
      inventoryArtifacts: [...(prev.inventoryArtifacts || []), newArt]
    }));
    enqueueRewardReveal([createRewardRevealEvent('artifact', 1)]);
  };

  const handleAwardCombatArtifact = (newArt: Artifact) => {
    triggerSaveUpdate(prev => ({
      ...prev,
      inventoryArtifacts: [...(prev.inventoryArtifacts || []), newArt]
    }));
  };

  const handleAwardArtifacts = (newArtifacts: Artifact[]) => {
    triggerSaveUpdate(prev => ({
      ...prev,
      inventoryArtifacts: [...(prev.inventoryArtifacts || []), ...newArtifacts]
    }));
    enqueueRewardReveal([createRewardRevealEvent('artifact', newArtifacts.length)]);
  };

  const handleFuseArtifacts = (
    consumeArtifactIds: string[],
    upgradedArtifact: Artifact,
    costMora: number,
    costGems: number,
  ): ForgeOperationResult => {
    const artifacts = saveState.inventoryArtifacts || [];
    const consumeIdSet = new Set(consumeArtifactIds);
    const consumedArtifacts = artifacts.filter(artifact => consumeIdSet.has(artifact.id));
    const baseArtifact = consumedArtifacts[0];
    const fusionRule = baseArtifact ? getArtifactFusionRule(baseArtifact.rarity) : null;

    if (consumeIdSet.size !== 3 || !baseArtifact || consumedArtifacts.length !== 3 || !fusionRule) {
      showInGameAlert(
        "Artifact Fusion Failed!",
        "Select three matching blue or purple artifacts from the same exact set piece before fusing.",
        "error"
      );
      return { success: false };
    }

    const samePart = consumedArtifacts.every(artifact => isSameArtifactPart(artifact, baseArtifact));
    const reservedIds = getSavedBuildArtifactIds(saveState.savedTeamBuilds);
    const blockedArtifact = consumedArtifacts.some(artifact => !isAvailableFusionMaterial(artifact, reservedIds));
    if (!samePart || blockedArtifact) {
      showInGameAlert(
        "Artifact Fusion Blocked!",
        "Use three identical unlocked, unequipped copies that are not in any saved team build.",
        "error"
      );
      return { success: false };
    }

    const resultMismatch =
      upgradedArtifact.name !== baseArtifact.name
      || upgradedArtifact.set !== baseArtifact.set
      || upgradedArtifact.slot !== baseArtifact.slot
      || upgradedArtifact.rarity !== fusionRule.resultRarity
      || artifacts.some(artifact => artifact.id === upgradedArtifact.id)
      || costMora !== fusionRule.moraCost
      || costGems !== fusionRule.gemCost;
    if (resultMismatch) {
      showInGameAlert(
        "Artifact Fusion Matrix Mismatch!",
        "The fused artifact must keep the same artifact part and upgrade only the rarity tier.",
        "error"
      );
      return { success: false };
    }

    if (saveState.mora < costMora || saveState.aetherGems < costGems) {
      showInGameAlert(
        "Insufficient Fusion Currency!",
        `This fusion requires ${costMora.toLocaleString()} Mora and ${costGems.toLocaleString()} Gems.`,
        "error"
      );
      return { success: false };
    }

    const toVisualItem = (artifact: Artifact): ForgeVisualItem => ({
      kind: 'artifact',
      id: artifact.id,
      name: artifact.name,
      rarity: artifact.rarity,
      level: 1,
      primaryStat: `${artifact.set} ${artifact.slot}`,
      slot: artifact.slot,
    });

    triggerSaveUpdate(prev => {
      const currentArtifacts = prev.inventoryArtifacts || [];
      const currentConsumed = currentArtifacts.filter(artifact => consumeIdSet.has(artifact.id));
      const currentBase = currentConsumed[0];
      const currentRule = currentBase ? getArtifactFusionRule(currentBase.rarity) : null;
      const currentReservedIds = getSavedBuildArtifactIds(prev.savedTeamBuilds);
      const stillValid = currentConsumed.length === 3
        && Boolean(currentRule)
        && currentConsumed.every(artifact => isSameArtifactPart(artifact, currentBase))
        && currentConsumed.every(artifact => isAvailableFusionMaterial(artifact, currentReservedIds))
        && !currentArtifacts.some(artifact => artifact.id === upgradedArtifact.id)
        && prev.mora >= costMora
        && prev.aetherGems >= costGems;
      if (!stillValid) return prev;

      return {
        ...prev,
        mora: prev.mora - costMora,
        aetherGems: prev.aetherGems - costGems,
        inventoryArtifacts: [
          ...currentArtifacts.filter(artifact => !consumeIdSet.has(artifact.id)),
          upgradedArtifact,
        ],
      };
    });

    showInGameAlert(
      "Artifact Fusion Complete!",
      `${fusionRule.inputLabel} ${baseArtifact.name} fused into ${fusionRule.outputLabel}.`,
      "success"
    );
    AetheriaAudioEngine.playWaveClear();

    return {
      success: true,
      event: {
        operation: 'fusion',
        item: toVisualItem(upgradedArtifact),
        sourceItems: consumedArtifacts.map(toVisualItem) as [ForgeVisualItem, ForgeVisualItem, ForgeVisualItem],
      },
    };
  };


  // Stat Incrementor for Achievements
  const handleIncrementStat = (pk: string, val?: number) => {
    triggerSaveUpdate(prev => {
      const statsCopy = { ...prev.stats };
      let qType: any = '';
      let qIncrement = 1;

      if (pk === 'enemiesDefeated') {
        statsCopy.totalEnemiesDefeated++;
        qType = 'kill_enemy';
      } else if (pk === 'bossesBeaten') {
        statsCopy.totalBossesDefeated++;
        qType = 'kill_boss';
      } else if (pk === 'perfectDodges') {
        statsCopy.perfectDodges++;
        qType = 'parry';
      } else if (pk === 'successfulParries') {
        statsCopy.successfulParries++;
        qType = 'parry';
      } else if (pk === 'reactions') {
        statsCopy.reactionsTriggered++;
        qType = 'reaction';
      }

      const updated = {
        ...prev,
        stats: statsCopy
      };

      if (qType) {
        return checkQuestProgress(updated, qType, qIncrement);
      }
      return updated;
    });
  };

  const handleRogueRoomPaid = (before: SaveState, after: SaveState) => {
    const events: RewardRevealEvent[] = [];
    const gems = after.aetherGems - before.aetherGems;
    const mora = after.mora - before.mora;
    if (gems > 0) events.push(createRewardRevealEvent('gems', gems));
    if (mora > 0) events.push(createRewardRevealEvent('mora', mora));
    enqueueRewardReveal(events);

    const level = after.playerLevel ?? 1;
    const previous = before.playerLevel ?? 1;
    if (level > previous) {
      const levelsEarned = (level - previous) * (previous + 1 + level) / 2;
      showInGameAlert(
        `Player level ${level} reached!`,
        `+${levelsEarned * 200} Gems / +${(levelsEarned * 2500).toLocaleString()} Mora`,
        'success',
      );
      AetheriaAudioEngine.playLevelUp();
    }
  };

  const handleStartStoryBattle = (config: { stageId: string; isHardMode: boolean; isCharStory: boolean; choiceSelections: StoryChoiceSelections; charId?: string; act?: number }) => {
    const progress = normalizeStoryProgress(saveState.storyProgress);
    if (!saveState.partyIds.some(id => saveState.unlockedCharacterIds.includes(id))) {
      showInGameAlert('Party required', 'Choose a hero in Party Setup before starting a story battle.', 'info');
      return;
    }
    if (!config.isCharStory) {
      const blocker = campaignBlocker(progress, config.stageId, config.isHardMode, devCheatsEnabled);
      if (blocker) {
        showInGameAlert('Stage locked', blocker, 'info');
        return;
      }
    }
    storyBattleOutcomeHandledRef.current = false;
    storyVictorySavedRef.current = false;
    setStoryBattleConfig({
      ...config,
      lastBest: progress.fastestClearTimes[storyRecordKey(config.stageId, config.isHardMode)],
      payout: getStoryPayout(progress, config.stageId, config.isHardMode, config.choiceSelections),
    });
    runWithTransition('arena', () => {
      AetheriaAudioEngine.setBgmContext('story-battle');
      setStoryBattleActive(true);
    });
  };

  const handleExitStoryBattle = (coveredAction: () => void = () => {}) => {
    runWithTransition('story', () => {
      setStoryBattleActive(false);
      AetheriaAudioEngine.setBgmContext(storyBattleConfig.isCharStory
        ? 'character-stories-memories'
        : 'story-map');
      coveredAction();
    });
  };

  // Save at the victory boundary. Dismissing the results only advances the story.
  const handleStoryVictory = (result: { stars: number; duration: number }) => {
    if (storyVictorySavedRef.current) return;
    storyVictorySavedRef.current = true;
    const { stageId, isHardMode, choiceSelections } = storyBattleConfig;
    triggerSaveUpdate(prev => settleStoryVictory(prev, stageId, isHardMode, choiceSelections, result));
  };

  const handleStoryBattleEnd = (victory: boolean) => {
    if (storyBattleOutcomeHandledRef.current) return;
    storyBattleOutcomeHandledRef.current = true;

    if (!victory) {
      handleExitStoryBattle(() => {
        showInGameAlert("Story Battle Defeated!", "Adjust your party elements, upgrade character levels, or forge better weapons to try again!", "error");
      });
      return;
    }

    const { stageId, isCharStory, choiceSelections, payout } = storyBattleConfig;
    const storyRewardEvents: RewardRevealEvent[] = [];
    if (payout?.gems) storyRewardEvents.push(createRewardRevealEvent('gems', payout.gems));
    if (payout?.mora) storyRewardEvents.push(createRewardRevealEvent('mora', payout.mora));
    enqueueRewardReveal(storyRewardEvents, `story-${stageId}`);

    if (isCharStory) {
      const characterStoryScene = storyBattleConfig.charId && storyBattleConfig.act
        ? (() => {
            const authoredScene = getStoryScene(stageId, 'after', choiceSelections);
            const script = getCharacterStoryScript(storyBattleConfig.charId, storyBattleConfig.act);
            return authoredScene.slides.length > 0
              ? authoredScene
              : { slides: script.after, backgroundId: authoredScene.backgroundId };
          })()
        : null;
      handleExitStoryBattle(() => {
        if (characterStoryScene?.slides.length) {
          setActiveCutsceneScene(characterStoryScene);
        }
        if (!characterStoryScene?.slides.length) {
          showInGameAlert('Character Story Cleared', payout?.firstClear
            ? `+${payout.gems} Gems and +${payout.mora.toLocaleString()} Mora`
            : 'First-clear rewards already collected.', 'success');
        }
      });
      return;
    }

    const authoredScene = getStoryScene(stageId, 'after', choiceSelections);
    const dialogue = getStageDialogue(stageId);
    const sourceScene = authoredScene.slides.length > 0
      ? authoredScene
      : { slides: dialogue?.after ?? [], backgroundId: authoredScene.backgroundId };
    const scene = personalizeCampaignScene(sourceScene, cloudAccount.profile?.username);
    handleExitStoryBattle(() => {
      if (scene.slides.length > 0) {
        setActiveCutsceneScene(scene);
      } else {
        showInGameAlert('Victory!', payout?.firstClear ? 'First-clear rewards collected.' : 'Stage cleared again.', 'success');
      }
    });
  };

  const commitQuestRewards = (prev: SaveState, quests: Quest[], transaction: PendingRewardTransaction, all: boolean) => {
    const result = applyQuestClaims(prev, quests);
    if (!result.questIds.length) {
      transaction.status = 'rejected';
      return prev;
    }
    transaction.status = 'accepted';
    transaction.commit = {
      type: 'quest',
      questIds: result.questIds,
      completedQuestCountBefore: prev.completedQuestIds.length,
    };
    transaction.rewards = result.rewards;
    transaction.notifications = [{
      message: all ? 'Claimed All Quest Rewards!' : 'Claimed Quest Reward Successfully!',
      solution: `Received ${result.summary}.`,
      type: 'success',
    }];
    transaction.audio = all ? 'ultimate' : 'wave-clear';
    return recordGrantEarnings(prev, result.state);
  };

  const claimQuestReward = (questId: string) => {
    const transaction = beginRewardTransaction(`quest:${questId}`, `quest-${questId}`);
    if (!transaction) return;

    triggerSaveUpdate(prev => {
      const quest = prev.activeQuests.find(quest => quest.id === questId && quest.completed);
      if (!quest) {
        transaction.status = 'rejected';
        return prev;
      }
      transaction.source = `quest-${quest.id}`;
      return commitQuestRewards(prev, [quest], transaction, false);
    });
  };

  // Claim all completed quests at once
  const claimAllQuestRewards = () => {
    const transaction = beginRewardTransaction('quest:claim-all', 'quest-claim-all');
    if (!transaction) return;

    triggerSaveUpdate(prev => {
      const completedQuests = prev.activeQuests.filter(quest => quest.completed);
      if (completedQuests.length === 0) {
        transaction.status = 'rejected';
        transaction.notifications = [{
          message: 'No Completed Quests',
          solution: 'Resolve active objectives in Combat Arena or Summon tabs first!',
          type: 'info',
        }];
        return prev;
      }
      return commitQuestRewards(prev, completedQuests, transaction, true);
    });
  };

  const handleClaimLoginReward = (day: number) => {
    const transaction = beginRewardTransaction(`login:${day}`, `login-${day}`);
    if (!transaction) return;

    triggerSaveUpdate(prev => {
      const currentClaimed = prev.loginRewardClaimedDays || [];
      if (currentClaimed.includes(day)) {
        transaction.status = 'rejected';
        transaction.notifications = [{
          message: 'Reward already claimed!',
          solution: 'Keep checking in or claim subsequent days sequential rewards.',
          type: 'error',
        }];
        return prev;
      }
      if (day !== currentClaimed.length + 1) {
        transaction.status = 'rejected';
        transaction.notifications = [{
          message: 'Incorrect day sequence!',
          solution: 'You must claim rewards in order.',
          type: 'error',
        }];
        return prev;
      }
      if (day > (prev.unlockedDaysCount || 1)) {
        transaction.status = 'rejected';
        transaction.notifications = [{
          message: 'Day is locked!',
          solution: "Wait for the 24-hour timer to expire to unlock this day's reward.",
          type: 'error',
        }];
        return prev;
      }

      let gemsReward = 0;
      let moraReward = 0;
      let rewardMsg = "";

      if (day === 1) {
        // Day 1: 4-star hero
        const fourStarHeroes = PLAYABLE_CHARACTERS.filter(c => c.rarity === 4);
        const unowned = fourStarHeroes.filter(c => !prev.unlockedCharacterIds.includes(c.id));
        const chosen = PLAYABLE_CHARACTERS.find(character => character.id === transaction.selectedCharacterId)
          || (unowned.length > 0
            ? unowned[Math.floor(Math.random() * unowned.length)]
            : fourStarHeroes[Math.floor(Math.random() * fourStarHeroes.length)]);
        transaction.selectedCharacterId = chosen.id;
        
        rewardMsg = `Unlocked 4-Star Character: ${chosen.name}!`;
        
        const isOwned = prev.unlockedCharacterIds.includes(chosen.id);
        const currentPortraits = prev.characterPortraits || {};
        const nextLvl = isOwned
          ? unlockNextPortraitTier(currentPortraits, chosen.id)
          : 0;

        const newUnlockedIds = isOwned 
          ? prev.unlockedCharacterIds 
          : [...prev.unlockedCharacterIds, chosen.id];

        const updated = {
          ...prev,
          unlockedCharacterIds: newUnlockedIds,
          characterLevels: { ...prev.characterLevels, [chosen.id]: prev.characterLevels[chosen.id] || 1 },
          characterPortraits: { ...currentPortraits, [chosen.id]: nextLvl },
          characterHp: { ...prev.characterHp, [chosen.id]: prev.characterHp[chosen.id] || chosen.baseStats.hp },
          characterEquippedWeapon: isOwned ? prev.characterEquippedWeapon : equipAvailableStarter(prev, chosen),
          partyIds: prev.partyIds,
          loginRewardClaimedDays: [...currentClaimed, day]
        };

        const withProg = checkQuestProgress(updated, 'own_chars', updated.unlockedCharacterIds.length);
        transaction.status = 'accepted';
        transaction.commit = { type: 'login', day };
        transaction.rewards = [{ kind: isOwned ? 'progression' : 'character', quantity: 1 }];
        transaction.notifications = [
          ...(isOwned ? [{
            message: `✨ LOGIN REWARD DUPLICATE: ${chosen.name.toUpperCase()} PORTRAIT UPGRADED!`,
            solution: `${chosen.name}'s Portrait Level is now P${nextLvl}! (Stats boosted in combat)`,
            type: 'success' as const,
            delayMs: 100,
          }] : []),
          {
            message: rewardMsg,
            solution: 'View your newly unlocked character in the Character Roster!',
            type: 'success',
            delayMs: 300,
          },
        ];
        return withProg;

      } else if (day === 2) {
        // Day 2: 4-star weapon
        if (!transaction.loginWeapon) {
          const fourStarWeapons = WEAPONS_DATABASE.filter(w => w.rarity === 4);
          const chosen = fourStarWeapons[Math.floor(Math.random() * fourStarWeapons.length)];
          transaction.loginWeapon = {
            id: 'w_login_' + Date.now() + '_' + Math.floor(Math.random() * 100000),
            name: chosen.name,
            rarity: chosen.rarity as 3 | 4 | 5,
            weaponType: chosen.weaponType,
            baseAtk: chosen.baseAtk,
            statBonus: chosen.statBonus,
            level: 1
          };
        }
        const newWeapon = transaction.loginWeapon;

        rewardMsg = `Acquired 4-Star Weapon: ${newWeapon.name}!`;

        const updated = {
          ...prev,
          inventoryWeapons: [...prev.inventoryWeapons, newWeapon],
          loginRewardClaimedDays: [...currentClaimed, day]
        };

        transaction.status = 'accepted';
        transaction.commit = { type: 'login', day };
        transaction.rewards = [{ kind: 'weapon', quantity: 1 }];
        transaction.notifications = [{
          message: rewardMsg,
          solution: 'Equip it in your Hero Forge menu!',
          type: 'success',
          delayMs: 300,
        }];
        return updated;

      } else if (day === 3) {
        gemsReward = 3000;
        rewardMsg = `Claimed +3,000 Aether Gems!`;
      } else if (day === 4) {
        moraReward = 20000;
        rewardMsg = `Claimed +20,000 Mora Gold!`;
      } else if (day === 5) {
        moraReward = 50000;
        rewardMsg = `Claimed +50,000 Mora Gold!`;
      } else if (day === 6) {
        gemsReward = 5000;
        rewardMsg = `Claimed +5,000 Aether Gems!`;
      } else if (day === 7) {
        // Day 7: random non-limited 5-star hero
        const fiveStarHeroes = getStandardFiveStarCharacters(PLAYABLE_CHARACTERS);
        const unowned = fiveStarHeroes.filter(c => !prev.unlockedCharacterIds.includes(c.id));
        const chosen = PLAYABLE_CHARACTERS.find(character => character.id === transaction.selectedCharacterId)
          || (unowned.length > 0
            ? unowned[Math.floor(Math.random() * unowned.length)]
            : fiveStarHeroes[Math.floor(Math.random() * fiveStarHeroes.length)]);
        transaction.selectedCharacterId = chosen.id;

        rewardMsg = `Unlocked LEGENDARY 5-Star Character: ${chosen.name}!`;

        const isOwned = prev.unlockedCharacterIds.includes(chosen.id);
        const currentPortraits = prev.characterPortraits || {};
        const nextLvl = isOwned
          ? unlockNextPortraitTier(currentPortraits, chosen.id)
          : 0;

        const newUnlockedIds = isOwned 
          ? prev.unlockedCharacterIds 
          : [...prev.unlockedCharacterIds, chosen.id];

        const updated = {
          ...prev,
          unlockedCharacterIds: newUnlockedIds,
          characterLevels: { ...prev.characterLevels, [chosen.id]: prev.characterLevels[chosen.id] || 1 },
          characterPortraits: { ...currentPortraits, [chosen.id]: nextLvl },
          characterHp: { ...prev.characterHp, [chosen.id]: prev.characterHp[chosen.id] || chosen.baseStats.hp },
          characterEquippedWeapon: isOwned ? prev.characterEquippedWeapon : equipAvailableStarter(prev, chosen),
          partyIds: prev.partyIds,
          loginRewardClaimedDays: [...currentClaimed, day]
        };

        const withProg = checkQuestProgress(updated, 'own_chars', updated.unlockedCharacterIds.length);
        transaction.status = 'accepted';
        transaction.commit = { type: 'login', day };
        transaction.rewards = [{ kind: isOwned ? 'progression' : 'character', quantity: 1 }];
        transaction.notifications = [
          ...(isOwned ? [{
            message: `✨ LOGIN REWARD DUPLICATE: ${chosen.name.toUpperCase()} PORTRAIT UPGRADED!`,
            solution: `${chosen.name}'s Portrait Level is now P${nextLvl}! (Stats boosted in combat)`,
            type: 'success' as const,
            delayMs: 100,
          }] : []),
          {
            message: rewardMsg,
            solution: 'A god has descended to empower your line-up! Check your character screen.',
            type: 'success',
            delayMs: 300,
          },
        ];
        return withProg;
      }

      const updated = recordGrantEarnings(prev, {
        ...prev,
        aetherGems: prev.aetherGems + gemsReward,
        mora: prev.mora + moraReward,
        loginRewardClaimedDays: [...currentClaimed, day]
      });

      transaction.status = 'accepted';
      transaction.commit = { type: 'login', day };
      transaction.rewards = [
        ...(gemsReward > 0 ? [{ kind: 'gems' as const, quantity: gemsReward }] : []),
        ...(moraReward > 0 ? [{ kind: 'mora' as const, quantity: moraReward }] : []),
      ];
      transaction.notifications = [{
        message: rewardMsg,
        solution: 'Your currencies have been updated successfully.',
        type: 'success',
        delayMs: 300,
      }];

      if (moraReward > 0) {
        return checkQuestProgress(updated, 'mora_hoard', updated.mora);
      }
      return updated;
    });

  };

  const completeStartSimulation = () => {
    setEnteredSimulationThisSession(true);

    const todayStr = new Date().toDateString();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    pendingLoginRewardsModalRef.current = saveState.lastLoginDateStr !== todayStr
      && (saveState.loginRewardClaimedDays || []).length < 7;

    triggerSaveUpdate(prev => {
      let currentUnlocked = prev.unlockedDaysCount || 1;
      let currentNextTime = prev.nextRewardUnlockTime || 0;
      let newStreak = prev.stats.currentLoginStreak || 1;
      let longestStreak = prev.stats.longestLoginStreak || 1;
      
      // 1. Check/initialize the 24-hour unlock timer
      if (currentNextTime === 0) {
        currentNextTime = Date.now() + 24 * 60 * 60 * 1000;
        currentUnlocked = 1;
      } else if (Date.now() >= currentNextTime) {
        if (currentUnlocked < 7) {
          currentUnlocked += 1;
          currentNextTime = Date.now() + 24 * 60 * 60 * 1000;
        }
      }

      // 2. Check/update login streak
      if (prev.lastLoginDateStr) {
        const lastDate = new Date(prev.lastLoginDateStr);
        lastDate.setHours(0, 0, 0, 0);
        const diffTime = today.getTime() - lastDate.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        
        if (diffDays === 1) {
          newStreak += 1;
          if (newStreak > longestStreak) {
            longestStreak = newStreak;
          }
        } else if (diffDays > 1) {
          newStreak = 1;
        }
      } else {
        newStreak = 1;
        longestStreak = Math.max(longestStreak, 1);
      }

      return {
        ...prev,
        unlockedDaysCount: currentUnlocked,
        nextRewardUnlockTime: currentNextTime,
        lastLoginDateStr: todayStr,
        stats: {
          ...prev.stats,
          currentLoginStreak: newStreak,
          longestLoginStreak: longestStreak
        }
      };
    });
  };

  const handleStartSimulation = () => {
    AetheriaAudioEngine.resume();
    AetheriaAudioEngine.playClick();
    navigateWithTransition('home', {
      kind: 'title',
      onCovered: completeStartSimulation,
      onComplete: () => {
        if (pendingLoginRewardsModalRef.current) {
          pendingLoginRewardsModalRef.current = false;
          setShowLoginRewardsModal(true);
        }

      },
    });
  };

  const handleReturnToMenu = () => {
    AetheriaAudioEngine.playClick();
    setShowSettingsModal(false);
    navigateWithTransition('menu', { kind: 'title' });
  };

  const handleNavigateToDungeon = () => {
    if (isDungeonLocked) {
      showInGameAlert(
        "Reach Player Level 10 to unlock Rogue Ruins.",
        `Progress: Level ${saveState.playerLevel || 1} / 10`,
        "error"
      );
      return;
    }
    navigateWithTransition('dungeon');
  };

  const handleNavigateToWish = () => {
    if (isWishLocked) {
      showInGameAlert(
        "Reach Player Level 5 to unlock Celestial Summons.",
        `Progress: Level ${saveState.playerLevel || 1} / 5`,
        "error"
      );
      return;
    }
    navigateWithTransition('wish');
  };

  // Pity Counters updates per banner
  const handleUpdatePity = (bannerId: string, pity5: number, pity4: number, guaranteed5?: boolean) => {
    triggerSaveUpdate(prev => ({
      ...prev,
      gachaPity5Star: pity5,
      gachaPity4Star: pity4,
      bannerPity5Star: {
        ...(prev.bannerPity5Star || {}),
        [bannerId]: pity5
      },
      bannerPity4Star: {
        ...(prev.bannerPity4Star || {}),
        [bannerId]: pity4
      },
      bannerGuaranteed5Star: {
        ...(prev.bannerGuaranteed5Star || {}),
        [bannerId]: guaranteed5 !== undefined ? guaranteed5 : (prev.bannerGuaranteed5Star?.[bannerId] ?? false)
      }
    }));
  };

  // Log gacha pulls to list
  const handleLogPulls = (items: { name: string; rarity: number }[]) => {
    const count = items.length;
    if (!count) return;
    triggerSaveUpdate(prev => checkQuestProgress({
      ...prev,
      stats: { ...prev.stats, totalPulls: (prev.stats.totalPulls ?? 0) + count },
    }, 'gacha_pull', count));

    const timeStr = new Date().toLocaleTimeString();
    const logItems = items.map(item => ({
      name: item.name,
      rarity: item.rarity,
      time: timeStr
    }));
    setPullHistory(prev => [...logItems, ...prev].slice(0, 100));
  };

  const cloudSyncLabel = saveProblem ? 'NOT SAVING' : cloudAccount.syncStatus === 'error' ? 'SYNC FAILED' : cloudAccount.syncStatus === 'synced'
    ? 'SYNCED'
    : cloudAccount.syncStatus === 'saving'
      ? 'SAVING'
      : cloudAccount.syncStatus === 'offline'
        ? 'OFFLINE'
        : cloudAccount.syncStatus === 'conflict'
          ? 'ACTION REQUIRED'
          : cloudAccount.user
            ? 'CHECKING'
            : 'LOCAL ONLY';

  const withTransitionHost = (screen: React.ReactNode) => (
    <>
      {screen}
      {isMobile && mobileFullscreenActivated && mobileFullscreenGateOpen && (
        <div className="fixed inset-0 z-[110000] grid place-content-center justify-items-center gap-5 bg-[#040812] px-6 text-center text-white"
          role="status">
          <img src={gameLogoImg} alt="" className="size-16 rounded-lg" />
          <p className="font-display font-bold text-lg">Rotate your device to landscape to continue.</p>
        </div>
      )}
      {customNotification && !isTerminated && (
        <div role={customNotification.type === 'error' ? 'alert' : 'status'}
          className={`pointer-events-none fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-[160] mx-auto w-fit max-w-[min(92vw,440px)] border-l-2 bg-[#080e18]/95 px-4 py-2.5 shadow-xl rounded-r text-[13px] leading-snug ${
            customNotification.type === 'error' ? 'border-rose-400 text-rose-200'
              : customNotification.type === 'success' ? 'border-emerald-400 text-emerald-200'
              : 'border-cyan-400 text-cyan-200'
          }`}
        >
          <p className="font-bold">{customNotification.message}</p>
          {customNotification.actionSolution && (
            <p className="text-xs mt-0.5 text-slate-200">{customNotification.actionSolution}</p>
          )}
        </div>
      )}
      {saveProblem && <DeviceSaveNotice issue={saveProblem} onRetry={persistProgress} />}
      <div
        className="pointer-events-none fixed h-0 w-0"
        data-reward-target="inventory-fallback"
        style={{
          top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)',
          right: 'calc(env(safe-area-inset-right, 0px) + 0.75rem)',
        }}
      />
      <RewardRevealLayer
        events={rewardRevealQueue}
        onComplete={completeRewardReveal}
        lowGraphics={isMobile}
      />
      <AetherCoreTransition
        state={aetherTransition}
        lowGraphics={isMobile}
        reducedMotion={prefersReducedMotion}
      />
    </>
  );

  const cloudAccountOverlays = (
    <>
      <CloudAccountModal
        isOpen={cloudAccount.accountModalOpen}
        mode={cloudAccount.authMode}
        error={cloudAccount.authError}
        message={cloudAccount.authMessage}
        submitting={cloudAccount.authSubmitting}
        configured={cloudAccount.configured}
        userEmail={cloudAccount.user?.email ?? null}
        username={cloudAccount.profile?.username ?? null}
        playerId={cloudAccount.profile?.publicId ?? null}
        profileStatus={cloudAccount.profileStatus}
        profileError={cloudAccount.profileError}
        syncStatus={cloudAccount.syncStatus}
        lastSyncedAt={cloudAccount.lastSyncedAt}
        onClose={cloudAccount.closeAccountModal}
        onModeChange={cloudAccount.setAuthMode}
        onSignIn={cloudAccount.submitSignIn}
        onSignUp={cloudAccount.submitSignUp}
        onPasswordReset={cloudAccount.submitPasswordReset}
        onNewPassword={cloudAccount.submitNewPassword}
        onManualSync={cloudAccount.manualSync}
        onSignOut={cloudAccount.signOut}
      />
      <CloudSaveConflictModal
        conflict={cloudAccount.conflict}
        busy={cloudAccount.syncStatus === 'saving'}
        onUseCloud={cloudAccount.useCloudVersion}
        onUseDevice={cloudAccount.useDeviceVersion}
      />
    </>
  );

  if (isMobile && mobileFullscreenGateOpen && !mobileFullscreenActivated) {
    return withTransitionHost(
      <div className="mobile-entry fixed inset-0 z-[99999] flex min-h-[100dvh] items-center justify-center bg-black px-6 text-white font-sans">
        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
          <img
            src={gameLogoImg}
            alt=""
            className="h-20 w-20 rounded-xl object-cover shadow-[0_0_32px_rgba(250,204,21,0.2)] ring-1 ring-amber-300/25"
          />
          <div className="space-y-3">
            <p className="text-[9px] font-black uppercase tracking-[0.32em] text-amber-200">Dawning Core Mobile Client</p>
            <h1 className="font-display text-3xl font-black uppercase tracking-[0.08em] text-white">Elemental Battleground</h1>
            <p className="text-xs font-semibold text-slate-400">Enter full screen in landscape before loading the game.</p>
          </div>

          <button
            type="button"
            onClick={handleMobileFullscreenGate}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-lg border border-amber-200 bg-amber-400 px-6 py-4 text-xs font-black uppercase tracking-[0.18em] text-slate-950 shadow-[0_0_28px_rgba(250,204,21,0.24)] transition-all active:scale-95"
          >
            <Maximize2 className="h-4 w-4" />
            PLAY IN FULL SCREEN
          </button>

          {mobileFullscreenGateMessage ? (
            <p className="rounded-xl border border-red-400/40 bg-red-950/60 px-4 py-3 text-[11px] font-bold uppercase leading-relaxed tracking-wider text-red-100">
              {mobileFullscreenGateMessage}
            </p>
          ) : (
            <p className="font-mono text-[9px] uppercase tracking-wider text-slate-500">Tap once to enter in landscape.</p>
          )}
        </div>
      </div>
    );
  }

  // Custom simulation closing shutdown state (Immersive terminal leave replacement)
  if (isTerminated) {
    return withTransitionHost(
      <main className="min-h-dvh bg-[#050913] text-slate-100 grid place-items-center p-6 text-center">
        <div className="max-w-md space-y-5">
          <Sparkles className="size-9 mx-auto text-amber-300" aria-hidden="true" />
          <h1 className="font-serif text-3xl">Session ended</h1>
          <p className="text-sm leading-relaxed text-slate-300">
            {saveProblem ? 'Saving is unavailable. Closing this tab will discard unsaved changes.'
              : cloudAccount.syncStatus === 'saving' ? 'Cloud save in progress. Keep this tab open until it finishes.'
              : cloudAccount.user && cloudAccount.syncStatus !== 'synced'
                ? 'Cloud sync is not confirmed. Return to the title to check your account.'
                : 'You can close this tab or return to the title screen.'}
          </p>
          <button
            onClick={() => { setIsTerminated(false); AetheriaAudioEngine.resume(); }}
            className="min-h-12 rounded border border-cyan-300/40 bg-cyan-500/10 px-6 text-xs uppercase font-black text-cyan-100 hover:bg-cyan-400/20"
          >
            Return to title
          </button>
        </div>
      </main>
    );
  }
  if (activeScreen === 'menu') {
    return withTransitionHost(
      <div className="relative min-h-screen overflow-x-hidden text-slate-100">
        <MainMenu
          backgroundVideo={mainMenuVideo}
          logo={gameLogoImg}
          username={cloudAccount.profile?.username ?? null}
          email={cloudAccount.user?.email ?? null}
          signedIn={Boolean(cloudAccount.user)}
          syncLabel={cloudSyncLabel}
          saveStatus={<SaveStatusIndicator cloudStatus={cloudAccount.syncStatus} ready={localSaveReady} onAccount={cloudAccount.openAccountModal} />}
          bgmEnabled={menuBgmEnabled}
          onStart={handleStartSimulation}
          onAccount={() => {
            cloudAccount.openAccountModal();
            AetheriaAudioEngine.playClick();
          }}
          onSettings={() => {
            setShowSettingsModal(true);
            AetheriaAudioEngine.playClick();
          }}
          onCredits={() => {
            setShowCreditsModal(true);
            AetheriaAudioEngine.playClick();
          }}
          onExit={() => {
            setShowLeaveModal(true);
            AetheriaAudioEngine.playClick();
          }}
          onToggleBgm={() => {
            AetheriaAudioEngine.playClick();
            AetheriaAudioEngine.toggleMusic();
          }}
        />



        {showInstallBtn && (
          <button
            onClick={handleInstallClick}
            className="fixed bottom-6 left-6 z-30 p-2.5 px-4 bg-indigo-700 hover:bg-indigo-600 border border-indigo-500/40 text-indigo-100 text-xs font-black uppercase tracking-widest rounded-xl transition-all cursor-pointer shadow-[0_0_15px_rgba(99,102,241,0.25)] flex items-center gap-2 active:scale-95 hover:scale-105"
          >
            📥 Install App
          </button>
        )}

        {/* iOS PWA Installation instructions */}
        <AnimatePresence>
          {showIosInstructions && (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="fixed inset-0 bg-slate-950/95 z-55 flex items-center justify-center p-4 backdrop-blur-md"
              onClick={() => setShowIosInstructions(false)}
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: -20 }}
                className="bg-[#0b101e] max-w-sm w-full border border-white/10 rounded-2xl p-6 shadow-2xl relative space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex justify-between items-center border-b border-white/5 pb-2">
                  <h3 className="text-xs font-black text-slate-100 uppercase tracking-widest font-display flex items-center gap-2">
                    📥 Install on iPhone / iPad
                  </h3>
                  <button 
                    onClick={() => setShowIosInstructions(false)} 
                    className="p-1 text-slate-400 hover:text-white cursor-pointer hover:bg-white/5 rounded"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-4 text-xs text-slate-300">
                  <p className="leading-relaxed">
                    To install this game on your iPhone/iPad, please follow these instructions:
                  </p>
                  <ol className="list-decimal list-inside space-y-3 font-medium">
                    <li>
                      Tap the <span className="text-indigo-400 font-bold">Share button</span> (the rectangle with an arrow pointing up) at the bottom of Safari.
                    </li>
                    <li>
                      Scroll down the list of options and tap <span className="text-indigo-400 font-bold">"Add to Home Screen"</span>.
                    </li>
                    <li>
                      Tap <span className="text-amber-400 font-bold">"Add"</span> at the top-right corner of the screen to complete installation.
                    </li>
                  </ol>
                </div>

                <div className="pt-2 border-t border-white/5 flex justify-end">
                  <button
                    onClick={() => setShowIosInstructions(false)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-widest rounded-xl transition-all cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* First Load Loading Screen Overlay */}
        <AnimatePresence>
          {isFirstLoad && (
            <motion.div
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: 'easeInOut' }}
              className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-2xl animate-fade-in"
            >
              <div className="flex flex-col items-center gap-6 text-center select-none max-w-sm px-6">
                {/* Rotating detailed magic circle */}
                <div className="relative w-28 h-28 flex items-center justify-center">
                  <svg className="absolute w-full h-full text-indigo-500/30 animate-spin-slow" viewBox="0 0 100 100" style={{ animationDuration: '10s' }}>
                    <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
                  </svg>
                  <svg className="absolute w-full h-full text-indigo-400/60 animate-spin-slow" viewBox="0 0 100 100" style={{ animationDuration: '6s', animationDirection: 'reverse' }}>
                    <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="15 8" />
                  </svg>
                  <svg className="absolute w-full h-full text-pink-400 drop-shadow-[0_0_12px_rgba(244,114,182,0.6)] animate-spin-slow" viewBox="0 0 100 100" style={{ animationDuration: '4s' }}>
                    {/* Inner elemental geometric star (heptagram / double triangle) */}
                    <path d="M 50,18 L 78,74 L 22,74 Z" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.75" />
                    <path d="M 50,82 L 78,26 L 22,26 Z" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.75" />
                    <circle cx="50" cy="50" r="32" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="50 5" opacity="0.5" />
                  </svg>
                  {/* Central glowing core node */}
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-indigo-500 to-pink-500 animate-pulse shadow-[0_0_20px_rgba(129,140,248,0.8)] z-10" />
                </div>

                <div className="space-y-4 w-full">
                  {/* Dynamic Status Text */}
                  <div className="h-6 flex items-center justify-center">
                    <p className="text-[10px] sm:text-xs font-black uppercase tracking-[0.25em] pl-[0.25em] text-indigo-300 drop-shadow-[0_0_10px_rgba(129,140,248,0.4)] animate-pulse font-mono">
                      {loadProgress < 15 && "🌌 INITIALIZING AETHER CORE..."}
                      {loadProgress >= 15 && loadProgress < 30 && "🔥 SYNCING PYRO REGISTERS..."}
                      {loadProgress >= 30 && loadProgress < 45 && "💧 STABILIZING HYDRO CATALYST..."}
                      {loadProgress >= 45 && loadProgress < 60 && "⚡ CHARGING ELECTRO CHANNELS..."}
                      {loadProgress >= 60 && loadProgress < 75 && "🍃 ALIGNING ANEMO VORTEX..."}
                      {loadProgress >= 75 && loadProgress < 90 && "❄️ CONDENSING CRYO MATRIX..."}
                      {loadProgress >= 90 && "✨ ALIGNING LEYLINES..."}
                    </p>
                  </div>

                  {/* High quality glowing progress bar */}
                  <div className="relative w-64 mx-auto">
                    <div className="w-full h-1.5 bg-slate-900 border border-white/5 rounded-full overflow-hidden p-[1px]">
                      <div 
                        className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 rounded-full transition-all duration-150 ease-out shadow-[0_0_12px_rgba(168,85,247,0.7)]"
                        style={{ width: `${loadProgress}%` }}
                      />
                    </div>
                    {/* Glowing end node tip */}
                    <div 
                      className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-[0_0_10px_#fff,0_0_20px_#a855f7] transition-all duration-150 ease-out pointer-events-none"
                      style={{ left: `calc(${loadProgress}% - 6px)` }}
                    />
                  </div>

                  {/* Percentage counter */}
                  <div className="text-[9px] font-bold tracking-[0.3em] pl-[0.3em] text-slate-400 font-mono">
                    CONNECTING MATRIX {loadProgress}%
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <MainMenuSettingsModal
          open={showSettingsModal}
          bgmVolume={bgmVolume}
          sfxVolume={sfxVolume}
          screenShakeEnabled={screenShakeEnabled}
          motionIntensity={motionIntensity}
          hapticsEnabled={hapticsEnabled}
          devCheatsEnabled={devCheatsEnabled}
          playerLevel={currentPlayerLevel}
          activeThemeId={activeUiThemeId}
          isMobile={isMobile}
          onClose={() => setShowSettingsModal(false)}
          onBgmVolumeChange={(value) => {
            setBgmVolume(value);
            AetheriaAudioEngine.setBgmVolume(value / 100);
          }}
          onSfxVolumeChange={(value) => {
            setSfxVolume(value);
            AetheriaAudioEngine.setSfxVolume(value / 100);
          }}
          onScreenShakeChange={setScreenShakeEnabled}
          onMotionIntensityChange={setMotionIntensity}
          onHapticsChange={setHapticsEnabled}
          onSelectTheme={handleSelectUiTheme}
          onOpenMobileControlEditor={() => setShowMobileControlEditor(true)}
        />
        <MainMenuCreditsModal
          open={showCreditsModal}
          onClose={() => setShowCreditsModal(false)}
        />
        <MainMenuLeaveModal
          open={showLeaveModal}
          unsaved={saveProblem !== null}
          onClose={() => setShowLeaveModal(false)}
          onConfirm={() => {
            setShowLeaveModal(false);
            setIsTerminated(true);
          }}
        />
        <MobileControlEditor
          open={showMobileControlEditor}
          initialLayout={mobileControlLayout}
          onCancel={() => setShowMobileControlEditor(false)}
          onSave={(layout) => {
            setMobileControlLayout(layout);
            persistMobileControlLayout(preferences, layout);
            setShowMobileControlEditor(false);
          }}
        />
        {cloudAccountOverlays}
      </div>
    );
  }

  return withTransitionHost(
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans relative antialiased leading-normal overflow-x-hidden"
      data-menu-feedback={activeScreen !== 'arena' && activeScreen !== 'dungeon' && !storyBattleActive}
      onClickCapture={event => {
        if (activeScreen === 'arena' || activeScreen === 'dungeon' || storyBattleActive) return;
        const button = (event.target as Element).closest<HTMLButtonElement>('button');
        if (isMenuClickTarget(Boolean(button), button?.disabled ?? false, button?.getAttribute('aria-disabled') ?? null)) AetheriaAudioEngine.playClick();
      }}>
      {/* Immersive Game World Backdrop Simulation gradients */}
      <div className={`absolute inset-0 bg-gradient-to-b ${activeUiTheme.backdropClass} pointer-events-none`} />
      <div className={`absolute top-0 right-1/4 w-[600px] h-[400px] ${activeUiTheme.orbOneClass} rounded-full blur-[130px] pointer-events-none`} />
      <div className={`absolute bottom-10 left-1/4 w-[500px] h-[300px] ${activeUiTheme.orbTwoClass} rounded-full blur-[120px] pointer-events-none`} />



      {/* Top Main Navigation Header with Glass HUD styling */}
      <header className={`game-header border-b sticky top-0 z-40 flex justify-between items-center gap-3 shadow-xl transition-colors duration-300 ${activeUiTheme.headerClass}`}>
        {/* Logo and Game System Title */}
        <div className="flex items-center gap-3">
          <button 
            onClick={handleReturnToMenu}
            aria-label="Return to title"
            title="Return to title"
            className="w-10 h-10 rounded-xl overflow-hidden shadow-[0_0_16px_rgba(251,191,36,0.5)] ring-1 ring-amber-400/30 hover:scale-105 active:scale-95 transition-all"
          >
            <img src={gameLogoImg} alt="" className="w-full h-full object-cover" />
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-lg font-black tracking-widest text-[#f8fafc] font-display uppercase">
                ELEMENTAL BATTLEGROUND
              </h1>
              <span className="text-[8px] bg-amber-400/10 text-amber-300 border border-amber-300/20 px-1.5 py-0.5 rounded font-black tracking-wider uppercase">
                v{GAME_VERSION} LIVE
              </span>
            </div>

          </div>
        </div>

        {/* Player status and device save feedback */}
        <div className="game-header__stats flex min-w-0 overflow-x-auto scrollbar-none items-center gap-2 py-1 text-xs select-none">
          
          {activeScreen !== 'arena' && activeScreen !== 'dungeon' && !storyBattleActive && (
            <MenuFrameRate pillClass={activeUiTheme.pillClass} />
          )}

          {/* Player profile quick status */}
          <div className={`game-header__profile flex border px-2 py-1 rounded-lg flex-col items-start justify-center min-w-[132px] shrink-0 ${activeUiTheme.panelClass}`}>
            <div className="flex items-center gap-1.5 w-full justify-between">
              <span className="text-[10px] font-bold truncate max-w-32 text-slate-300 uppercase">{cloudAccount.profile?.username || 'Traveler'}</span>
              <div className="flex items-center gap-1">
                <span className="bg-amber-400 text-slate-950 text-[8px] px-1 font-black rounded-sm leading-none h-3 flex items-center">LV.{saveState.playerLevel || 1}</span>
                {devCheatsEnabled && (
                  <button
                    id="dev-lvl-plus-ten"
                    onClick={(e) => { e.stopPropagation(); handleDevAddTenLevels(); }}
                    className="bg-red-600 hover:bg-red-500 active:scale-95 text-[7px] text-white px-1 py-0.5 rounded font-bold cursor-pointer transition-all uppercase tracking-tighter leading-none h-3 select-none"
                    title="Dev Cheat: +10 Player Levels"
                  >
                    +10 Dev
                  </button>
                )}
              </div>
            </div>
            <div className="w-full h-1 bg-slate-950 rounded-full overflow-hidden mt-0.5 relative">
              <span 
                className="absolute top-0 left-0 h-full bg-gradient-to-r from-amber-400 to-amber-200 transition-all duration-350"
                style={{ width: `${Math.min(100, Math.max(0, ((saveState.playerExp || 0) / (saveState.playerExpMax || 100)) * 100))}%` }}
              />
            </div>
            <span className="text-[7px] font-mono text-slate-400 text-left mt-0.5">XP {saveState.playerExp || 0}/{saveState.playerExpMax || 100}</span>
          </div>

          {/* Mora Currency */}
          <SaveStatusIndicator cloudStatus={cloudAccount.syncStatus} ready={localSaveReady} onAccount={cloudAccount.openAccountModal} />
          <div data-reward-target="mora" className="flex items-center gap-1 md:gap-1.5 p-1 px-2 md:px-3 rounded-lg bg-black/40 border border-white/15 shrink-0">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline text-slate-400 font-mono text-[10px] uppercase">Mora:</span>
            <span className="font-black font-mono text-[10px] md:text-[11px] text-amber-400">{saveState.mora.toLocaleString()}</span>
          </div>

          {/* Aether Gems */}
          <div data-reward-target="gems" className={`flex items-center gap-1 md:gap-1.5 p-1 px-2 md:px-3 rounded-lg border shrink-0 ${activeUiTheme.pillClass}`}>
            <Sparkles className={`w-3.5 h-3.5 ${activeUiTheme.iconClass}`} />
            <span className="hidden md:inline text-slate-400 font-mono text-[10px] uppercase">Gems:</span>
            <span className="font-black font-mono text-[10px] md:text-[11px]">{saveState.aetherGems.toLocaleString()}</span>
          </div>


          {/* ENHANCED SETTINGS TRIGGER */}
          <button 
            type="button"
            onClick={() => {
              setShowSettingsModal(true);
              AetheriaAudioEngine.playClick();
            }}
            className={`p-1 md:p-1.5 px-2 md:px-3 border rounded-lg text-[9px] md:text-[10px] uppercase font-black tracking-wider transition-all active:scale-95 cursor-pointer flex items-center gap-1 shadow-md text-white font-sans shrink-0 ${activeUiTheme.panelClass}`}
            aria-label="Settings Panel"
            title="Settings Panel"
          >
            <LayoutGrid className={`w-3.5 h-3.5 ${activeUiTheme.iconClass}`} />
            <span className="hidden xl:inline">Settings</span>
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Enter Fullscreen'}
              className="p-1 md:p-1.5 px-2 md:px-2.5 bg-slate-900 border border-white/10 hover:border-amber-500/40 rounded-lg text-[9px] md:text-[10px] uppercase font-black tracking-wider transition-all active:scale-95 cursor-pointer flex items-center gap-1 shadow-md hover:shadow-amber-500/10 text-white font-sans shrink-0"
            >
              {isFullscreen
                ? <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
                : <Maximize2 className="w-3.5 h-3.5 text-amber-400" />}
            </button>
          )}
        </div>
      </header>

      {/* Primary Dashboard layout */}
      <main className="game-body flex-1 max-w-[1500px] w-full mx-auto grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
        
        {/* Primary screen container; Home expands across the full desktop grid. */}
        <div className={`${activeScreen === 'home' ? 'lg:col-span-4' : 'lg:col-span-3'} game-column min-w-0 space-y-4`}>
          
          {/* Main Action tab selectors */}
          <nav aria-label="Game screens" className={`game-tabs menu-tab-rail flex overflow-x-auto scrollbar-custom-tabs border rounded-lg w-full ${activeUiTheme.panelClass}`}>
            <SlidingTabMarker selection={activeScreen} />
            <button
              onClick={() => navigateWithTransition('home')}
              className={`game-tab ${
                activeScreen === 'home'
                  ? activeUiTheme.activeNavClass
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              id="dash_screen_home"
              aria-current={activeScreen === 'home' ? 'page' : undefined}
            >
              <Compass className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'home' ? 'text-current' : 'text-cyan-400'}`} />
              <span>Home</span>
            </button>

            <button
              onClick={() => navigateWithTransition('story')}
              className={`game-tab ${
                activeScreen === 'story'
                  ? `${activeUiTheme.activeNavClass} font-black`
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 font-black'
              }`}
              id="dash_screen_story"
              aria-current={activeScreen === 'story' ? 'page' : undefined}
            >
              <BookOpen className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'story' ? 'text-current' : 'text-emerald-400'}`} />
              <span className="hidden md:inline">Story Campaign</span>
              <span className="md:hidden">Story</span>
            </button>

            <button
              onClick={() => navigateWithTransition('arena')}
              className={`game-tab ${
                activeScreen === 'arena'
                  ? `${activeUiTheme.activeNavClass} font-black`
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 font-black'
              }`}
              id="dash_screen_arena"
              aria-current={activeScreen === 'arena' ? 'page' : undefined}
            >
              <Sword className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'arena' ? 'text-current' : 'text-rose-400'}`} />
              <span className="hidden md:inline">{t('combat_arena', language)}</span>
              <span className="md:hidden">Arena</span>
            </button>

            {isDungeonLocked ? (
              <button
                type="button"
                onClick={handleNavigateToDungeon}
                className="game-tab game-tab--locked"
                title={`Unlocks at Player Level 10 (Current: Level ${saveState.playerLevel || 1}/10)`}
              >
                <div className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-red-500/70" />
                  <span className="hidden md:inline">{t('rogue_ruins', language)}</span>
                  <span className="md:hidden">Rogue</span>
                </div>
                <span className="game-tab__unlock">Lv. 10</span>
              </button>
            ) : (
              <button
                onClick={handleNavigateToDungeon}
                className={`game-tab ${
                  activeScreen === 'dungeon'
                    ? `${activeUiTheme.activeNavClass} font-black`
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 font-black'
                }`}
                id="dash_screen_dungeon"
                aria-current={activeScreen === 'dungeon' ? 'page' : undefined}
              >
                <Landmark className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'dungeon' ? 'text-current' : 'text-violet-400'}`} />
                <span className="hidden md:inline">{t('rogue_ruins', language)}</span>
                <span className="md:hidden">Rogue</span>
              </button>
            )}

            {isWishLocked ? (
              <button
                type="button"
                onClick={handleNavigateToWish}
                className="game-tab game-tab--locked"
                title={`Unlocks at Player Level 5 (Current: Level ${saveState.playerLevel || 1}/5)`}
              >
                <div className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-red-500/70" />
                  <span className="hidden md:inline">{t('celestial_summons', language)}</span>
                  <span className="md:hidden">Summon</span>
                </div>
                <span className="game-tab__unlock">Lv. 5</span>
              </button>
            ) : (
              <button
                onClick={handleNavigateToWish}
                className={`game-tab ${
                  activeScreen === 'wish'
                    ? `${activeUiTheme.activeNavClass} font-black`
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 font-black'
                }`}
                id="dash_screen_wish"
                aria-current={activeScreen === 'wish' ? 'page' : undefined}
              >
                <Sparkles className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'wish' ? 'text-current' : 'text-amber-400'}`} />
                <span className="hidden md:inline">{t('celestial_summons', language)}</span>
                <span className="md:hidden">Summon</span>
              </button>
            )}

            <button
              data-reward-target="forge"
              onClick={() => navigateWithTransition('inventory')}
              className={`game-tab ${
                activeScreen === 'inventory'
                  ? `${activeUiTheme.activeNavClass} font-black`
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              id="dash_screen_inventory"
              aria-current={activeScreen === 'inventory' ? 'page' : undefined}
            >
              <Hammer className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'inventory' ? 'text-current' : 'text-orange-400'}`} />
              <span className="hidden md:inline">{t('forge_ascension', language)}</span>
              <span className="md:hidden">Forge</span>
            </button>

            <button
              onClick={() => navigateWithTransition('quest')}
              className={`game-tab ${
                activeScreen === 'quest'
                  ? `${activeUiTheme.activeNavClass} font-black`
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 font-black'
              }`}
              id="dash_screen_quest"
              aria-current={activeScreen === 'quest' ? 'page' : undefined}
            >
              <Trophy className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'quest' ? 'text-current' : 'text-yellow-400'}`} />
              <span className="hidden md:inline">{t('quest_log', language)}</span>
              <span className="md:hidden">Quest</span>
            </button>

            <button
              onClick={() => navigateWithTransition('party')}
              className={`game-tab ${
                activeScreen === 'party'
                  ? `${activeUiTheme.activeNavClass} font-black`
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 font-black'
              }`}
              id="dash_screen_party"
              aria-current={activeScreen === 'party' ? 'page' : undefined}
            >
              <Users className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'party' ? 'text-current' : 'text-blue-400'}`} />
              <span className="hidden md:inline">{t('party_setup', language)}</span>
              <span className="md:hidden">Party</span>
            </button>

            {isShopLocked ? (
              <button
                type="button"
                onClick={() => {
                  showInGameAlert(
                    "Reach Player Level 5 to unlock the Gems Shop.",
                    `Progress: Level ${saveState.playerLevel || 1} / 5`,
                    "error"
                  );
                }}
                className="game-tab game-tab--locked"
                title={`Unlocks at Player Level 5 (Current: Level ${saveState.playerLevel || 1}/5)`}
              >
                <div className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-red-500/70" />
                  <span className="hidden md:inline">Gems Shop</span>
                  <span className="md:hidden">Shop</span>
                </div>
                <span className="game-tab__unlock">Lv. 5</span>
              </button>
            ) : (
              <button
                onClick={() => navigateWithTransition('shop')}
                className={`game-tab ${
                  activeScreen === 'shop'
                    ? `${activeUiTheme.activeNavClass} font-black`
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 font-black'
                }`}
                id="dash_screen_shop"
                aria-current={activeScreen === 'shop' ? 'page' : undefined}
              >
                <Coins className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'shop' ? 'text-current' : 'text-teal-400'}`} />
                <span className="hidden md:inline">Gems Shop</span>
                <span className="md:hidden">Shop</span>
              </button>
            )}
            <button
              onClick={() => navigateWithTransition('wiki')}
              className={`game-tab ${
                activeScreen === 'wiki'
                  ? activeUiTheme.activeNavClass
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              id="dash_screen_wiki"
              aria-current={activeScreen === 'wiki' ? 'page' : undefined}
            >
              <BookOpen className={`w-3.5 h-3.5 shrink-0 ${activeScreen === 'wiki' ? 'text-current' : 'text-fuchsia-400'}`} />
              <span className="hidden md:inline">{t('lore_wiki', language)}</span>
              <span className="md:hidden">Wiki</span>
            </button>
          </nav>

          {/* Actual screens swap frame */}
          <div className="flex-1 justify-between flex flex-col">
            <MenuSurface screen={activeScreen} paused={storyBattleActive || showSettingsModal || mobileFullscreenGateOpen} lowGraphics={isMobile}>
            <React.Suspense fallback={<ScreenLoadingFallback />}>
              <AnimatePresence mode="wait">
              {activeScreen === 'home' && (
                <GameHome
                  greeting={`Welcome back, ${cloudAccount.profile?.username || 'Traveler'}.`}
                  storyProgress={saveState.storyProgress}
                  partyMembers={saveState.partyIds
                    .map(id => PLAYABLE_CHARACTERS.find(character => character.id === id))
                    .filter(character => character !== undefined)
                    .map(character => ({
                      id: character.id,
                      name: character.name,
                      element: character.element,
                      level: saveState.characterLevels[character.id] || 1,

                    }))}
                  readyQuestCount={saveState.activeQuests.filter(quest => quest.completed).length}
                  unlockedPortraits={saveState.characterPortraits || {}}
                  isDungeonLocked={isDungeonLocked}
                  isWishLocked={isWishLocked}
                  onStory={() => navigateWithTransition('story', { onCovered: () => setHomeShortcut('stage') })}
                  onArena={() => navigateWithTransition('arena')}
                  onRogue={handleNavigateToDungeon}
                  onParty={() => navigateWithTransition('party')}
                  onWish={handleNavigateToWish}
                  onForge={() => navigateWithTransition('inventory')}
                  onQuest={() => navigateWithTransition('quest', { onCovered: () => setHomeShortcut('rewards') })}
                />
              )}
              {activeScreen === 'shop' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="shop_scr"
                  className="w-full"
                >
                  <GemsShop 
                    saveState={saveState}
                    onUpdateSaveState={handleUpdateSaveState}
                    onShowAlert={showInGameAlert}
                    onRewardReveal={enqueueRewardReveal}
                  />
                </motion.div>
              )}

              {activeScreen === 'wiki' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="wiki_scr"
                >
                  <GDDViewer 
                    ownedCharacterIds={saveState.unlockedCharacterIds || []}
                    characterPortraits={saveState.characterPortraits || {}}
                    inventoryWeapons={saveState.inventoryWeapons || []}
                    inventoryArtifacts={saveState.inventoryArtifacts || []}
                    language={language}
                    unlockedLoreEntries={saveState.storyProgress?.unlockedLoreEntries || []}
                    completedCharacterStoryActs={saveState.storyProgress?.completedCharacterStoryActs || {}}
                    initialTab={wikiInitialTab}
                    initialCharacterId={wikiInitialCharId}
                    initialWeaponName={wikiInitialWeaponName}
                  />
                </motion.div>
              )}

              {activeScreen === 'arena' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  key="arena_scr"
                  className="fixed inset-0 z-50 overflow-hidden bg-slate-950"
                >
                  <CombatArena 
                    partyIds={saveState.partyIds}
                    onChangeParty={(partyIds) => triggerSaveUpdate(p => ({ ...p, partyIds }))}
                    onEarnRewards={(gems, mora, exp) => handleModifyCurrencies(gems, mora, exp)}
                    onIncrementStat={(pk) => handleIncrementStat(pk)}
                    ownedCharacterIds={saveState.unlockedCharacterIds || []}
                    characterLevels={saveState.characterLevels}
                    characterEquippedWeapon={saveState.characterEquippedWeapon}
                    inventoryWeapons={saveState.inventoryWeapons}
                    inventoryArtifacts={saveState.inventoryArtifacts || []}
                    characterEquippedArtifacts={saveState.characterEquippedArtifacts || {}}
                    characterPortraits={saveState.characterPortraits || {}}
                    highScoreWave={saveState.stats.highScoreWave || 1}
                    highScoreArtifactWave={saveState.stats.highScoreArtifactWave || 1}
                    onUpdateWaveRecord={(mode, wave, points) => {
                      triggerSaveUpdate(prev => {
                        const statsCopy = { ...prev.stats };
                        let mutated = false;
                        if (mode === 'endless-arena') {
                          if (wave > (statsCopy.highScoreWave || 0)) {
                            statsCopy.highScoreWave = wave;
                            mutated = true;
                          }
                          if (points > (statsCopy.highScorePoints || 0)) {
                            statsCopy.highScorePoints = points;
                            mutated = true;
                          }
                        } else if (wave > (statsCopy.highScoreArtifactWave || 0)) {
                          statsCopy.highScoreArtifactWave = wave;
                          mutated = true;
                        }
                        if (mutated) {
                          return { ...prev, stats: statsCopy };
                        }
                        return prev;
                      });
                    }}
                    onBackToMenu={() => navigateWithTransition('home')}
                    onExitToWiki={() => navigateWithTransition('home')}
                    onAddItems={(itemType, amount) => handleAddItems(itemType, amount, false)}
                    devCheatsEnabled={devCheatsEnabled}
                    playerLevel={saveState.playerLevel || 1}
                    screenShakeEnabled={screenShakeEnabled}
                    motionIntensity={motionIntensity}
                    hapticsEnabled={hapticsEnabled}
                    combatSpeed={combatSpeed}
                    fpsLimit={fpsLimit}
                    language={language}
                    onAwardArtifact={handleAwardCombatArtifact}
                    activeDamageSkin={saveState.activeDamageSkin || 'Default'}
                    disableGameplayCutscenes={saveState.disableGameplayCutscenes || false}
                    mobileControlLayout={mobileControlLayout}
                  />
                </motion.div>
              )}

              {activeScreen === 'dungeon' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="dungeon_scr"
                  className="w-full shrink-0"
                >
                  <RogueDungeon
                    saveState={saveState}
                    onUpdateRun={triggerSaveUpdate}
                    onRoomPaid={handleRogueRoomPaid}
                    onBackToMenu={() => navigateWithTransition('home')}
                    onExitToWiki={() => navigateWithTransition('home')}
                    devCheatsEnabled={devCheatsEnabled}
                    playerLevel={saveState.playerLevel || 1}
                    screenShakeEnabled={screenShakeEnabled}
                    motionIntensity={motionIntensity}
                    hapticsEnabled={hapticsEnabled}
                    combatSpeed={combatSpeed}
                    fpsLimit={fpsLimit}
                    language={language}
                    activeDamageSkin={saveState.activeDamageSkin || 'Default'}
                    disableGameplayCutscenes={saveState.disableGameplayCutscenes || false}
                    mobileControlLayout={mobileControlLayout}
                  />
                </motion.div>
              )}

              {activeScreen === 'wish' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="wish_scr"
                >
                  <GachaSimulator 
                    aetherGems={saveState.aetherGems}
                    mora={saveState.mora}
                    onModifyCurrencies={(g, m) => handleModifyCurrencies(g, m)}
                    ownedCharacterIds={saveState.unlockedCharacterIds || []}
                    onUnlockCharacter={(id) => handleUnlockCharacter(id)}
                    onAddWeapon={(w) => handleAddWeapon(w)}
                    onRewardSourceReady={flushDeferredRewardReveals}
                    inventoryWeapons={saveState.inventoryWeapons || []}
                    characterPortraits={saveState.characterPortraits || {}}
                    bannerPity5Star={saveState.bannerPity5Star || {}}
                    bannerPity4Star={saveState.bannerPity4Star || {}}
                    bannerGuaranteed5Star={saveState.bannerGuaranteed5Star || {}}
                    onUpdatePity={(bid, p5, p4, g5) => handleUpdatePity(bid, p5, p4, g5)}
                    onLogPulls={(items) => handleLogPulls(items)}
                    pullHistoryList={pullHistory}
                    onShowAlert={(msg, sol, typ) => showInGameAlert(msg, sol, typ)}
                    devCheatsEnabled={devCheatsEnabled}
                    language={language}
                    onNavigateToWikiChar={(charId) => {
                      setWikiInitialTab('characters');
                      setWikiInitialCharId(charId);
                      navigateWithTransition('wiki');
                    }}
                    onNavigateToWikiWeapon={(weapName) => {
                      setWikiInitialTab('weapons');
                      setWikiInitialWeaponName(weapName);
                      navigateWithTransition('wiki');
                    }}
                  />
                </motion.div>
              )}

              {activeScreen === 'inventory' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="inventory_scr"
                >
                  <InventoryManager 
                    ownedCharacterIds={saveState.unlockedCharacterIds || []}
                    characterLevels={saveState.characterLevels}
                    inventoryWeapons={saveState.inventoryWeapons || []}
                    inventoryItems={saveState.inventoryItems || []}
                    characterEquippedWeapon={saveState.characterEquippedWeapon || {}}
                    characterPortraits={saveState.characterPortraits || {}}
                    mora={saveState.mora}
                    aetherGems={saveState.aetherGems}
                    onEquipWeapon={(cid, wid) => handleEquipWeapon(cid, wid)}
                    onLevelUpCharacter={handleLevelUpCharacter}
                    onUpgradeWeapon={(wuid) => handleUpgradeWeapon(wuid)}
                    onAddItems={handleAddItems}
                    onShowAlert={(msg, sol, typ) => showInGameAlert(msg, sol, typ)}
                    onModifyCurrencies={(g, m) => handleModifyCurrencies(g, m)}
                    devCheatsEnabled={devCheatsEnabled}
                    language={language}
                    inventoryArtifacts={saveState.inventoryArtifacts || []}
                    characterEquippedArtifacts={saveState.characterEquippedArtifacts || {}}
                    onEquipArtifact={handleEquipArtifact}
                    onUnequipAllArtifacts={handleUnequipAllArtifacts}
                    onLockArtifact={handleLockArtifact}
                    onDeleteArtifact={handleDeleteArtifact}
                    onAwardArtifacts={handleAwardArtifacts}
                    fusionReservedIds={getSavedBuildArtifactIds(saveState.savedTeamBuilds)}
                    onFuseArtifacts={handleFuseArtifacts}
                    lowGraphics={isMobile}
                  />
                </motion.div>
              )}

              {activeScreen === 'quest' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="quest_scr"
                >
                  <SquadronQuestLedger
                    prioritizeRewards={homeShortcut === 'rewards'}
                    activeQuests={saveState.activeQuests}
                    completedQuestIds={saveState.completedQuestIds}
                    onClaimQuestReward={claimQuestReward}
                    onClaimAllQuestRewards={claimAllQuestRewards}
                    layout="full"
                  />
                </motion.div>
              )}

              {activeScreen === 'party' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="party_scr"
                  className="w-full"
                >
                  <div className="bg-[#0b0f19]/70 border border-white/10 p-6 rounded-xl shadow-[0_4px_30px_rgba(0,0,0,0.4)] backdrop-blur-md space-y-6">
                    <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center border-b border-white/5 pb-3">
                      <div>
                        <h3 className="text-sm font-black text-slate-200 uppercase tracking-widest flex items-center gap-2 font-display">
                          <Users className="w-4 h-4 text-[#10b981]" />
                          {t('party_setup', language)} ({saveState.partyIds.length}/4)
                        </h3>
                        <p className="text-[10px] text-slate-400 mt-1">
                          Deploy up to 4 heroes to sync elemental reaction triggers inside the active arena.
                        </p>
                      </div>
                      <SavedTeamBuilds saveState={saveState} onUpdate={updater => {
                        if (activeScreenRef.current !== 'party') return;
                        triggerSaveUpdate(prev => activeScreenRef.current === 'party' ? updater(prev) : prev);
                      }} />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        aria-label="Filters"
                        aria-expanded={showPartyFilters}
                        aria-controls="party-filter-panel"
                        onClick={() => {
                          AetheriaAudioEngine.playClick();
                          setShowPartyFilters(!showPartyFilters);
                        }}
                        className="px-3 py-2 rounded-lg border border-white/10 bg-slate-950/40 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:bg-slate-800 transition-all cursor-pointer"
                      >
                        Filters
                      </button>
                    </div>

                    {showPartyFilters && (
                    <div id="party-filter-panel" className="flex flex-col xl:flex-row gap-4 justify-between items-start xl:items-center bg-slate-950/40 border border-white/10 p-4 rounded-xl shadow-inner">
                      {/* Element, Weapon Class & Rarity Filter Panel */}
                      {/* Element Filters */}
                      <div className="space-y-2 w-full xl:w-auto">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block font-mono">Filter by Element:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {['All', 'Pyro', 'Hydro', 'Cryo', 'Electro', 'Anemo', 'Geo', 'Dendro'].map((el) => {
                            let colorClass = 'bg-slate-900/50 border-white/5 text-slate-400 hover:bg-slate-800 hover:text-slate-200';
                            if (partyElementFilter === el) {
                              if (el === 'All') colorClass = 'bg-indigo-500/80 border-indigo-400 text-white shadow-[0_0_12px_rgba(99,102,241,0.35)]';
                              else if (el === 'Pyro') colorClass = 'bg-red-950/80 border-red-500 text-red-400 shadow-[0_0_12px_rgba(239,68,68,0.35)]';
                              else if (el === 'Hydro') colorClass = 'bg-blue-950/80 border-blue-500 text-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.35)]';
                              else if (el === 'Cryo') colorClass = 'bg-sky-950/80 border-sky-400 text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.35)]';
                              else if (el === 'Electro') colorClass = 'bg-purple-950/80 border-purple-500 text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.35)]';
                              else if (el === 'Anemo') colorClass = 'bg-emerald-950/80 border-emerald-500 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.35)]';
                              else if (el === 'Geo') colorClass = 'bg-amber-950/80 border-amber-500 text-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.35)]';
                              else if (el === 'Dendro') colorClass = 'bg-green-950/80 border-green-500 text-green-400 shadow-[0_0_12px_rgba(16,185,129,0.35)]';
                            }
                            return (
                              <button
                                key={el}
                                onClick={() => {
                                  AetheriaAudioEngine.playClick();
                                  setPartyElementFilter(el as any);
                                }}
                                className={`flex items-center gap-1 px-3 py-1.5 text-[10px] font-black uppercase rounded-lg border transition-all cursor-pointer select-none active:scale-95 ${colorClass}`}
                              >
                                {el !== 'All' && <ElementSigil element={el as ElementType} className="h-3 w-3" />}
                                {el}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Weapon Type Filters */}
                      <div className="space-y-2 w-full xl:w-auto">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block font-mono">Filter by Weapon:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {['All', 'Sword', 'Claymore', 'Polearm', 'Bow', 'Catalyst'].map((wp) => {
                            const isSelected = partyWeaponFilter === wp;
                            return (
                              <button
                                key={wp}
                                onClick={() => {
                                  AetheriaAudioEngine.playClick();
                                  setPartyWeaponFilter(wp as any);
                                }}
                                className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg border transition-all cursor-pointer select-none active:scale-95 ${
                                  isSelected 
                                    ? 'bg-amber-400/90 border-amber-300 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.35)]' 
                                    : 'bg-slate-900/50 border-white/5 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                                }`}
                              >
                                {wp}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Rarity Filters */}
                      <div className="space-y-2 w-full xl:w-auto">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block font-mono">Filter by Rarity:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { value: 'All', label: 'All' },
                            { value: 5, label: '5★' },
                            { value: 4, label: '4★' },
                            { value: 3, label: '3★' }
                          ].map((item) => {
                            const isSelected = partyRarityFilter === item.value;
                            let colorClass = 'bg-slate-900/50 border-white/5 text-slate-400 hover:bg-slate-800 hover:text-slate-200';
                            if (isSelected) {
                              if (item.value === 'All') colorClass = 'bg-indigo-500/80 border-indigo-400 text-white shadow-[0_0_12px_rgba(99,102,241,0.35)]';
                              else if (item.value === 5) colorClass = 'bg-amber-950/80 border-amber-500 text-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.35)]';
                              else if (item.value === 4) colorClass = 'bg-purple-950/80 border-purple-500 text-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.35)]';
                              else if (item.value === 3) colorClass = 'bg-blue-950/80 border-blue-500 text-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.35)]';
                            }
                            return (
                              <button
                                key={item.label}
                                onClick={() => {
                                  AetheriaAudioEngine.playClick();
                                  setPartyRarityFilter(item.value as any);
                                }}
                                className={`px-3.5 py-1.5 text-[10px] font-black uppercase rounded-lg border transition-all cursor-pointer select-none active:scale-95 ${colorClass}`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2 w-full xl:w-auto">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block font-mono">Filter by Role:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(['All', 'dps', 'sub-dps', 'support', 'tank'] as const).map(role => (
                            <button
                              key={role}
                              onClick={() => {
                                AetheriaAudioEngine.playClick();
                                setPartyRoleFilter(role);
                              }}
                              className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg border transition-all cursor-pointer ${
                                partyRoleFilter === role
                                  ? 'bg-emerald-500/80 border-emerald-300 text-slate-950'
                                  : 'bg-slate-900/50 border-white/5 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {role === 'All' ? 'All' : role === 'sub-dps' ? 'Sub DPS' : role.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    )}

                    <div className="bg-slate-950/40 border border-white/10 p-4 rounded-xl space-y-3 shadow-inner">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest font-mono">Active Resonances</span>
                          {partyResonances.length > 0 ? partyResonances.map(res => (
                            <span key={res.key} className="rounded border border-emerald-500/25 bg-emerald-500/5 px-2 py-1 text-[9px] font-black uppercase tracking-wide text-emerald-400 font-mono">
                              {res.name}
                            </span>
                          )) : (
                            <span className="text-[9px] text-slate-500 font-mono uppercase">None active</span>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label="Loadout Details"
                          aria-expanded={showPartyLoadoutDetails}
                          aria-controls="party-loadout-details-panel"
                          onClick={() => {
                            AetheriaAudioEngine.playClick();
                            setShowPartyLoadoutDetails(!showPartyLoadoutDetails);
                          }}
                          className="shrink-0 px-3 py-2 rounded-lg border border-white/10 bg-slate-900/60 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:bg-slate-800 transition-all cursor-pointer"
                        >
                          Loadout Details
                        </button>
                      </div>
                    </div>

                    {showPartyLoadoutDetails && (
                    <div id="party-loadout-details-panel" className="bg-slate-950/40 border border-white/10 p-4.5 rounded-xl space-y-4 shadow-inner">
                      <div>
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block font-mono mb-2 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                          Active Resonance Bonuses
                        </span>
                        {partyResonances.length > 0 ? (
                          <div className="flex gap-2.5 flex-wrap">
                            {partyResonances.map(res => (
                              <div 
                                key={res.key}
                                className="flex flex-col p-3 rounded-lg border bg-emerald-500/5 border-emerald-500/25 text-left font-mono shadow-sm animate-fadeIn"
                              >
                                <span className="text-[10.5px] font-black text-emerald-400 flex items-center gap-1 uppercase">
                                  ✨ {res.name}
                                </span>
                                <span className="text-[9.5px] text-slate-300 mt-1">{res.desc}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 italic font-mono uppercase bg-black/20 p-3 rounded-lg border border-white/5 select-none">
                            No active resonances. Deploy 2 heroes of the same element or 4 unique elements to unlock team bonus matrix.
                          </div>
                        )}
                      </div>

                      {/* Active Artifact Set Effects */}
                      <div className="border-t border-white/5 pt-4">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block font-mono mb-2 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                          Active Artifact Set Effects
                        </span>
                        {activePartyArtifactSets.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {activePartyArtifactSets.map(item => (
                              <div key={item.charId} className="bg-black/25 border border-white/5 p-3 rounded-lg flex flex-col gap-1">
                                <div className="text-[10px] font-black text-amber-400 font-mono uppercase tracking-wide flex items-center gap-1">
                                  👤 {item.charName}
                                </div>
                                <div className="flex flex-col gap-1 pl-3.5 border-l border-white/10">
                                  {item.activeSets.map((set, idx) => (
                                    <div key={idx} className="text-[9.5px] font-mono text-slate-200">
                                      <span className="text-amber-500 font-bold">{set.setName} ({set.pieces}-Pc):</span> {set.desc}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 italic font-mono uppercase bg-black/20 p-3 rounded-lg border border-white/5 select-none">
                            No active artifact set effects on deployed heroes. Equip 2 or 4 artifacts of the same set in Roster &rarr; Artifacts to activate.
                          </div>
                        )}
                      </div>

                      {/* Artifact Set Sheet (Reference) */}
                      <div className="border-t border-white/5 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            AetheriaAudioEngine.playClick();
                            setShowArtifactSheet(!showArtifactSheet);
                          }}
                          className="text-[10.5px] font-black uppercase text-amber-400 hover:text-amber-300 transition-all flex items-center gap-1.5 cursor-pointer font-mono select-none"
                        >
                          {showArtifactSheet ? '📖 Hide Artifact Set Sheet' : '📖 View Artifact Set Sheet'}
                        </button>
                        
                        {showArtifactSheet && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3.5 animate-fadeIn">
                            {[
                              { 
                                name: "Vanguard's Valor", 
                                desc2: ARTIFACT_SETS.Vanguard.desc2pc, 
                                desc4: ARTIFACT_SETS.Vanguard.desc4pc, 
                                color: 'border-rose-500/20 text-rose-400 bg-rose-500/5' 
                              },
                              { 
                                name: "Guardian's Grace", 
                                desc2: ARTIFACT_SETS.Guardian.desc2pc, 
                                desc4: ARTIFACT_SETS.Guardian.desc4pc, 
                                color: 'border-emerald-500/20 text-emerald-400 bg-emerald-500/5' 
                              },
                              { 
                                name: "Celestial Catalyst", 
                                desc2: ARTIFACT_SETS.Celestial.desc2pc, 
                                desc4: ARTIFACT_SETS.Celestial.desc4pc, 
                                color: 'border-indigo-500/20 text-indigo-400 bg-indigo-500/5' 
                              },
                              { 
                                name: "Chrono Attunement", 
                                desc2: ARTIFACT_SETS.Chrono.desc2pc, 
                                desc4: ARTIFACT_SETS.Chrono.desc4pc, 
                                color: 'border-sky-500/20 text-sky-400 bg-sky-500/5' 
                              }
                            ].map(set => (
                              <div key={set.name} className={`p-3 rounded-xl border ${set.color} text-left font-mono flex flex-col justify-between shadow-sm`}>
                                <div className="text-[10px] font-black uppercase tracking-tight">
                                  🛡️ {set.name}
                                </div>
                                <div className="text-[9px] text-slate-300 mt-2 space-y-1 leading-relaxed font-sans font-medium">
                                  <div><span className="font-extrabold text-amber-400 font-mono">2-Pc:</span> {set.desc2}</div>
                                  <div><span className="font-extrabold text-amber-500 font-mono">4-Pc:</span> {set.desc4}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-white/5 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            AetheriaAudioEngine.playClick();
                            setShowResonanceSheet(!showResonanceSheet);
                          }}
                          className="text-[10.5px] font-black uppercase text-indigo-400 hover:text-indigo-300 transition-all flex items-center gap-1.5 cursor-pointer font-mono select-none"
                        >
                          {showResonanceSheet ? '📖 Hide Elemental Resonance Sheet' : '📖 View Elemental Resonance Sheet'}
                        </button>
                        
                        {showResonanceSheet && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3.5 animate-fadeIn">
                            {[
                              { name: 'Fervent Flames (2 Pyro)', desc: '+15% ATK boost.', element: 'Pyro', color: 'border-red-500/20 text-red-400 bg-red-500/5' },
                              { name: 'Soothing Waters (2 Hydro)', desc: '+20% Energy Recharge rate boost.', element: 'Hydro', color: 'border-blue-500/20 text-blue-400 bg-blue-500/5' },
                              { name: 'Shattering Ice (2 Cryo)', desc: '+15% Crit Rate against Frozen/Cryo targets.', element: 'Cryo', color: 'border-sky-500/20 text-sky-400 bg-sky-500/5' },
                              { name: 'High Voltage (2 Electro)', desc: '-20% Skill Cooldown reduction.', element: 'Electro', color: 'border-purple-500/20 text-purple-400 bg-purple-500/5' },
                              { name: 'Enduring Rock (2 Geo)', desc: '+15% Shield Strength and +15% DMG when shielded.', element: 'Geo', color: 'border-amber-500/20 text-amber-400 bg-amber-500/5' },
                              { name: 'Impetuous Winds (2 Anemo)', desc: '+15% Move Speed and -15% Skill cooldown.', element: 'Anemo', color: 'border-emerald-500/20 text-emerald-400 bg-emerald-500/5' },
                              { name: 'Sprawling Greenery (2 Dendro)', desc: '+50 Elemental Mastery.', element: 'Dendro', color: 'border-green-500/20 text-green-400 bg-green-500/5' },
                              { name: 'Protective Canopy (4 Unique)', desc: '+15% All Elemental/Physical DMG.', element: 'Unique', color: 'border-slate-500/20 text-slate-300 bg-slate-800/10' }
                            ].map(res => (
                              <div key={res.name} className={`p-3 rounded-xl border ${res.color} text-left font-mono flex flex-col justify-between shadow-sm`}>
                                <div className="text-[10px] font-black uppercase tracking-tight">
                                  {res.name}
                                </div>
                                <div className="text-[9.2px] text-slate-300 mt-1.5 leading-relaxed font-sans font-medium">
                                  {res.desc}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-white/5 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            AetheriaAudioEngine.playClick();
                            setShowReactionsModal(true);
                          }}
                          className="text-[10.5px] font-black uppercase text-indigo-400 hover:text-indigo-300 transition-all flex items-center gap-1.5 cursor-pointer font-mono select-none"
                        >
                          🧪 View Elemental Reaction Cheat Sheet
                        </button>
                      </div>

                      {/* Active Damage Skin Selector */}
                      <div className="border-t border-white/5 pt-4">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block font-mono mb-2.5 flex items-center gap-1.5 select-none">
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse"></span>
                          Equipped Damage Skin
                        </span>
                        
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                          {/* Default Skin */}
                          <button
                            onClick={() => {
                              AetheriaAudioEngine.playClick();
                              triggerSaveUpdate(prev => ({ ...prev, activeDamageSkin: 'Default' }));
                            }}
                            className={`p-2 rounded-lg border text-center font-mono flex flex-col items-center justify-between transition-all select-none ${
                              (saveState.activeDamageSkin || 'Default') === 'Default'
                                ? 'border-amber-400 bg-amber-400/10 shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                                : 'border-white/10 bg-black/40 hover:bg-black/60 cursor-pointer'
                            }`}
                          >
                            <span className="text-[8px] font-bold uppercase tracking-tight text-slate-500">
                              Default
                            </span>
                            <span className="text-xs font-black text-white my-1 drop-shadow">
                              1000
                            </span>
                            <span className="text-[7px] font-black uppercase tracking-widest text-slate-400">
                              {(saveState.activeDamageSkin || 'Default') === 'Default' ? 'Equipped' : 'Equip'}
                            </span>
                          </button>

                          {DAMAGE_SKINS.map(skin => {
                            const isUnlocked = (saveState.unlockedDamageSkins || ['Default']).includes(skin.id);
                            const isActive = (saveState.activeDamageSkin || 'Default') === skin.id;
                            
                            let rarityColor = 'text-slate-400';
                            let borderGlow = 'border-white/5 bg-black/20';
                            if (skin.rarity === 'Legendary') {
                              rarityColor = 'text-amber-400';
                            } else if (skin.rarity === 'Rare') {
                              rarityColor = 'text-purple-400';
                            } else if (skin.rarity === 'Common') {
                              rarityColor = 'text-blue-400';
                            }

                            if (isActive) {
                              borderGlow = 'border-amber-400 bg-amber-400/10 shadow-[0_0_12px_rgba(251,191,36,0.25)]';
                            } else if (isUnlocked) {
                              borderGlow = 'border-white/10 bg-black/40 hover:bg-black/60 cursor-pointer';
                            } else {
                              borderGlow = 'border-white/5 bg-black/10 opacity-40';
                            }

                            return (
                              <button
                                key={skin.id}
                                disabled={!isUnlocked}
                                onClick={() => {
                                  if (isUnlocked) {
                                    AetheriaAudioEngine.playClick();
                                    triggerSaveUpdate(prev => ({
                                      ...prev,
                                      activeDamageSkin: skin.id
                                    }));
                                  }
                                }}
                                className={`p-2 rounded-lg border text-center font-mono flex flex-col items-center justify-between transition-all select-none ${borderGlow}`}
                              >
                                <span className="text-[8px] font-bold uppercase tracking-tight text-slate-500">
                                  {skin.name}
                                </span>
                                <span className="text-xs font-black text-white my-1 drop-shadow">
                                  {skin.display}
                                </span>
                                <span className={`text-[7px] font-black uppercase tracking-widest ${rarityColor}`}>
                                  {isUnlocked ? (isActive ? 'Equipped' : 'Equip') : 'Locked'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                    </div>
                    )}

                      {/* Search Bar */}
                      <div className="border-t border-white/5 pt-4">
                        <div className="relative w-full">
                          <input
                            type="text"
                            value={partySearchQuery}
                            onChange={(e) => setPartySearchQuery(e.target.value)}
                            placeholder={t('search_placeholder', language)}
                            className="w-full bg-slate-900/60 border border-white/10 hover:border-white/20 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition-all uppercase tracking-wide font-mono font-bold"
                          />
                          {partySearchQuery && (
                            <button
                              onClick={() => setPartySearchQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-[10px] font-black cursor-pointer"
                            >
                              x
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-white/5 pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            AetheriaAudioEngine.playClick();
                            triggerSaveUpdate(prev => ({ ...prev, partyIds: [] }));
                          }}
                          disabled={saveState.partyIds.length === 0}
                          className={`w-full p-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${
                            saveState.partyIds.length === 0
                              ? 'bg-slate-950/30 border-white/5 text-slate-600 cursor-not-allowed'
                              : 'bg-red-500/10 border-red-500/35 text-red-300 hover:bg-red-500/20 hover:border-red-400 cursor-pointer'
                          }`}
                        >
                          Unequip All Heroes From Party
                        </button>
                      </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 max-h-[50vh] sm:max-h-none overflow-y-auto p-1">
                      {(() => {
                        const ownedCharacters = PLAYABLE_CHARACTERS.filter(c => (saveState.unlockedCharacterIds || []).includes(c.id));
                        const sortedOwnedCharacters = [...ownedCharacters].sort((a, b) => {
                          const levelA = saveState.characterLevels[a.id] || 1;
                          const levelB = saveState.characterLevels[b.id] || 1;
                          if (levelB !== levelA) {
                            return levelB - levelA; // highest level character first
                          }
                          return b.rarity - a.rarity; // then only rarity
                        });

                        const filteredCharacters = sortedOwnedCharacters.filter(c => {
                          const query = partySearchQuery.toLowerCase();
                          const matchesQuery = query === '' || 
                                               c.name.toLowerCase().includes(query) ||
                                               c.element.toLowerCase().includes(query) ||
                                               c.weaponType.toLowerCase().includes(query);
                          const matchesElement = partyElementFilter === 'All' || c.element === partyElementFilter;
                          const matchesWeapon = partyWeaponFilter === 'All' || c.weaponType === partyWeaponFilter;
                          const matchesRarity = partyRarityFilter === 'All' || c.rarity === partyRarityFilter;
                          const matchesRole = partyRoleFilter === 'All' || c.role === partyRoleFilter;
                          return matchesQuery && matchesElement && matchesWeapon && matchesRarity && matchesRole;
                        });

                        if (filteredCharacters.length === 0) {
                          return (
                            <div className="col-span-full text-center py-10 text-slate-500 text-xs italic font-mono uppercase">
                              No matching characters found in roster.
                            </div>
                          );
                        }

                        return filteredCharacters.map(c => {
                          const isChecked = saveState.partyIds.includes(c.id);
                          const charLvl = saveState.characterLevels[c.id] || 1;
                          const equippedWeaponId = saveState.characterEquippedWeapon[c.id];
                          const weaponObj = saveState.inventoryWeapons?.find(w => w.id === equippedWeaponId);

                          return (
                            <button
                              key={c.id}
                              onClick={() => {
                                if (isChecked) {
                                  if (saveState.partyIds.length <= 1) return; // Must have at least 1
                                  triggerSaveUpdate(prev => ({
                                    ...prev,
                                    partyIds: prev.partyIds.filter(pid => pid !== c.id)
                                  }));
                                } else {
                                  if (saveState.partyIds.length >= 4) return; // max 4
                                  triggerSaveUpdate(prev => ({
                                    ...prev,
                                    partyIds: [...prev.partyIds, c.id]
                                  }));
                                }
                                AetheriaAudioEngine.playClick();
                              }}
                              className={`p-4 rounded-xl border text-left flex flex-col justify-between min-h-[110px] h-auto transition-all relative overflow-hidden cursor-pointer ${
                                isChecked
                                  ? 'bg-[#0f172a] border-amber-400 text-white shadow-[0_0_18px_rgba(251,191,36,0.2)] ring-1 ring-amber-400/30'
                                  : 'bg-black/35 border-white/5 text-slate-400 hover:border-white/15'
                              }`}
                            >
                              {isChecked && (
                                <span className="absolute top-2 right-2 bg-amber-400 text-slate-950 font-black text-[7.5px] px-1.5 py-0.5 rounded uppercase tracking-wider">
                                  {t('active_hero', language)}
                                </span>
                              )}
                              <div>
                                <div className="flex items-center gap-2 w-full pr-10">
                                  <PortraitEffectFrame
                                    characterId={c.id}
                                    element={c.element}
                                    unlockedPortraits={saveState.characterPortraits || {}}
                                    showTier
                                    className={`h-9 w-9 shrink-0 rounded-lg border flex items-center justify-center text-xs font-black text-slate-950 ${c.avatarPlaceholder}`}
                                  >
                                    {c.name.charAt(0)}
                                  </PortraitEffectFrame>
                                  <span className="min-w-0 flex-1 font-black text-[12px] truncate uppercase tracking-tight text-slate-100">{c.name}</span>
                                  <span className="bg-slate-800 border border-slate-700 text-amber-500 font-mono text-[8px] px-1.5 py-0.5 rounded leading-none shrink-0">LV.{charLvl}</span>
                                </div>
                                <div className="flex shrink-0 gap-0.5 mt-1 select-none">
                                  {Array.from({ length: c.rarity }).map((_, i) => (
                                    <Star key={i} className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />
                                  ))}
                                </div>
                                <CharacterRoleBadge role={c.role} compact className="mt-2" />
                              </div>

                              <div className="mt-4 border-t border-white/5 pt-2 flex flex-col gap-0.5">
                                <div className="flex justify-between items-center text-[9px] font-mono text-slate-400 uppercase tracking-tight">
                                  <span className="font-bold text-indigo-400">{t(c.element, language)}</span>
                                  <span className="text-slate-400">{t(c.weaponType, language)} class</span>
                                </div>
                                {weaponObj ? (
                                  <div className="text-[8px] font-medium text-slate-300 truncate font-mono uppercase bg-black/45 px-1.5 py-0.5 rounded border border-white/5 mt-1 tracking-tighter">
                                    ⚙️ {weaponObj.name} (LV.{weaponObj.level})
                                  </div>
                                ) : (
                                  <div className="text-[8px] font-medium text-red-400/70 truncate font-mono uppercase bg-black/45 px-1.5 py-0.5 rounded border border-red-900/20 mt-1 tracking-tighter">
                                    ⚠️ {t('no_weapon', language)}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeScreen === 'story' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  key="story_scr"
                >
                  <StoryMode
                    continueCampaign={homeShortcut === 'stage'}
                    saveState={saveState}
                    onModifyCurrencies={handleModifyCurrencies}
                    onAddItems={handleAddItems}
                    onUpdateSaveState={triggerSaveUpdate}
                    onStartStoryBattle={handleStartStoryBattle}
                    devCheatsEnabled={devCheatsEnabled}
                    playerUsername={cloudAccount.profile?.username ?? null}
                    onShowAlert={showInGameAlert}
                  />
                </motion.div>
              )}
              </AnimatePresence>
            </React.Suspense>
            </MenuSurface>
          </div>
        </div>

        {/* Right Side Column: Quest Tracker and stats summary (takes 1 cell) */}
        {!isMobile && activeScreen !== 'home' && activeScreen !== 'arena' && !storyBattleActive && (
          <div className="space-y-6">
          
          {/* Squadron Quest Ledger Sidebar Layout */}
          {activeScreen !== 'quest' && (
            <SquadronQuestLedger
              activeQuests={saveState.activeQuests}
              completedQuestIds={saveState.completedQuestIds}
              onClaimQuestReward={claimQuestReward}
              onClaimAllQuestRewards={claimAllQuestRewards}
              layout="sidebar"
            />
          )}

          {/* Quick Character Inventory Party Panel  (HUD style with custom frames) */}
          <div className="bg-[#0b0f19]/70 border border-white/10 p-5 rounded-xl shadow-[0_4px_30px_rgba(0,0,0,0.4)] backdrop-blur-md space-y-4">
            <div className="border-b border-white/5 pb-2">
              <h4 className="text-xs font-black text-slate-300 uppercase tracking-widest flex items-center gap-1.5 font-display">
                <Compass className="w-3.5 h-3.5 text-sky-400" />
                {t('party_setup', language)} ({saveState.partyIds.length}/4)
              </h4>
            </div>

            <div className="grid grid-cols-2 gap-2.5 max-h-[280px] overflow-y-auto pr-1">
              {(() => {
                const ownedCharacters = PLAYABLE_CHARACTERS.filter(c => (saveState.unlockedCharacterIds || []).includes(c.id));
                const sortedOwnedCharacters = [...ownedCharacters].sort((a, b) => {
                  const levelA = saveState.characterLevels[a.id] || 1;
                  const levelB = saveState.characterLevels[b.id] || 1;
                  if (levelB !== levelA) {
                    return levelB - levelA; // highest level character first
                  }
                  return b.rarity - a.rarity; // then only rarity
                });

                const filtered = sortedOwnedCharacters.filter(c => {
                  const query = partySearchQuery.toLowerCase();
                  return c.name.toLowerCase().includes(query) ||
                         c.element.toLowerCase().includes(query) ||
                         c.weaponType.toLowerCase().includes(query);
                });

                if (filtered.length === 0) {
                  return (
                    <div className="col-span-2 text-center py-6 text-slate-500 text-[10px] italic font-mono uppercase">
                      No matches
                    </div>
                  );
                }

                return filtered.map(c => {
                  const isChecked = saveState.partyIds.includes(c.id);
                  const charLvl = saveState.characterLevels[c.id] || 1;
                  const equippedWeaponId = saveState.characterEquippedWeapon[c.id];
                  const weaponObj = saveState.inventoryWeapons?.find(w => w.id === equippedWeaponId);

                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        if (isChecked) {
                          if (saveState.partyIds.length <= 1) return; // Must have at least 1
                          triggerSaveUpdate(prev => ({
                            ...prev,
                            partyIds: prev.partyIds.filter(pid => pid !== c.id)
                          }));
                        } else {
                          if (saveState.partyIds.length >= 4) return; // max 4
                          triggerSaveUpdate(prev => ({
                            ...prev,
                            partyIds: [...prev.partyIds, c.id]
                          }));
                        }
                        AetheriaAudioEngine.playClick();
                      }}
                      className={`p-3 rounded-lg text-xs border text-left flex flex-col justify-between min-h-[82px] h-auto transition-all relative overflow-hidden cursor-pointer ${
                        isChecked
                          ? 'bg-[#0f172a] border-amber-400 text-white shadow-[0_0_15px_rgba(251,191,36,0.15)]'
                          : 'bg-black/30 border-white/5 text-slate-500 hover:border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5 w-full pr-8">
                          <PortraitEffectFrame
                            characterId={c.id}
                            element={c.element}
                            unlockedPortraits={saveState.characterPortraits || {}}
                            className={`h-7 w-7 shrink-0 rounded-md border flex items-center justify-center text-[9px] font-black text-slate-950 ${c.avatarPlaceholder}`}
                          >
                            {c.name.charAt(0)}
                          </PortraitEffectFrame>
                          <span className="min-w-0 flex-1 font-black text-[11px] truncate uppercase tracking-tighter text-slate-100">{c.name}</span>
                          <span className="bg-slate-800 border border-slate-700 text-amber-500 font-mono text-[8px] px-1 rounded-sm leading-none h-3.5 flex items-center shrink-0">LV.{charLvl}</span>
                        </div>
                        <div className="flex shrink-0 gap-0.5 mt-1 select-none">
                          {Array.from({ length: c.rarity }).map((_, i) => (
                            <Star key={i} className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />
                          ))}
                        </div>
                        <CharacterRoleBadge role={c.role} compact className="mt-1.5" />
                      </div>

                      <div className="mt-2.5 border-t border-white/5 pt-1.5 flex flex-col gap-0.5">
                        <div className="flex justify-between items-center text-[8.5px] font-mono text-slate-400 uppercase tracking-tight">
                          <span className="font-bold text-indigo-400">{t(c.element, language)}</span>
                          <span>{t(c.weaponType, language)} class</span>
                        </div>
                        {weaponObj ? (
                          <div className="text-[8px] font-medium text-slate-300 truncate font-mono uppercase bg-black/45 px-1 py-0.5 rounded border border-white/5 mt-0.5 tracking-tighter">
                            ⚙️ {weaponObj.name} (LV.{weaponObj.level})
                          </div>
                        ) : (
                          <div className="text-[7.5px] text-slate-600 truncate font-mono italic mt-0.5">
                            {t('no_weapon', language)}
                          </div>
                        )}
                      </div>
                      
                      {isChecked && (
                        <span className="absolute top-1.5 right-1.5 font-mono text-[7px] bg-amber-400 text-slate-950 font-black px-1 py-0.5 rounded-sm uppercase tracking-tight leading-none">
                          ACTIVE
                        </span>
                      )}
                    </button>
                  );
                });
              })()}
            </div>
            <p className="text-[9.5px] text-slate-500 leading-normal">
              *Deploy up to 4 heroes to sync elemental reaction triggers inside the active arena.
            </p>
          </div>

        </div>
        )}

      </main>

      <footer className="mt-auto py-5 text-center text-xs text-slate-400">
        Elemental Battleground
      </footer>

      <InGameSettingsModal
        open={showSettingsModal}
        activeUiTheme={activeUiTheme}
        activeUiThemeId={activeUiThemeId}
        playerLevel={currentPlayerLevel}
        devCheatsEnabled={devCheatsEnabled}
        muteSfx={muteSfx}
        bgmVolume={bgmVolume}
        sfxVolume={sfxVolume}
        screenShakeEnabled={screenShakeEnabled}
        motionIntensity={motionIntensity}
        hapticsEnabled={hapticsEnabled}
        disableGameplayCutscenes={Boolean(saveState.disableGameplayCutscenes)}
        combatSpeed={combatSpeed}
        fpsLimit={fpsLimit}
        language={language}
        isMobile={isMobile}
        cloudSyncLabel={cloudSyncLabel}
        cloudAccount={cloudAccount}
        onClose={() => setShowSettingsModal(false)}
        onOpenPlayerStats={() => {
          AetheriaAudioEngine.playClick();
          setShowPlayerStatsOverlay(true);
        }}
        onToggleMuteSfx={() => {
          AetheriaAudioEngine.setMute(!muteSfx);
          AetheriaAudioEngine.playClick();
        }}
        onBgmVolumeChange={(value) => {
          setBgmVolume(value);
          AetheriaAudioEngine.setBgmVolume(value / 100);
        }}
        onSfxVolumeChange={(value) => {
          setSfxVolume(value);
          AetheriaAudioEngine.setSfxVolume(value / 100);
        }}
        onToggleDevCheats={() => {
          setDevCheatsEnabled(!devCheatsEnabled);
          AetheriaAudioEngine.playClick();
        }}
        onSelectUiTheme={handleSelectUiTheme}
        onToggleScreenShake={() => {
          setScreenShakeEnabled(!screenShakeEnabled);
          AetheriaAudioEngine.playClick();
        }}
        onMotionIntensityChange={setMotionIntensity}
        onToggleHaptics={() => {
          setHapticsEnabled(!hapticsEnabled);
          AetheriaAudioEngine.playClick();
        }}
        onToggleGameplayCutscenes={() => {
          triggerSaveUpdate((previous) => ({
            ...previous,
            disableGameplayCutscenes: !previous.disableGameplayCutscenes
          }));
          AetheriaAudioEngine.playClick();
        }}
        onCombatSpeedChange={(speed) => {
          setCombatSpeed(speed);
          AetheriaAudioEngine.playClick();
        }}
        onFpsLimitChange={(limit) => {
          setFpsLimit(limit);
          preferences.setItem('rpg_fps_limit', limit);
        }}
        onLanguageChange={(nextLanguage) => {
          setLanguage(nextLanguage);
          preferences.setItem('rpg_language', nextLanguage);
        }}
        onOpenLoginRewards={() => {
          setShowSettingsModal(false);
          setShowLoginRewardsModal(true);
          AetheriaAudioEngine.playClick();
        }}
        onReturnToMenu={handleReturnToMenu}
        onOpenMobileControlEditor={() => setShowMobileControlEditor(true)}
      />

      <PlayerStatsModal
        open={showPlayerStatsOverlay}
        activeUiTheme={activeUiTheme}
        stats={[
          { label: 'Reactions Achieved', value: saveState.stats.reactionsTriggered || 0, color: 'text-sky-400' },
          { label: 'Highest Story Unlocked', value: `Stage ${getCampaignResume(saveState.storyProgress?.completedStages).stageId}`, color: 'text-indigo-400 font-extrabold' },
          { label: 'Summons Performed', value: saveState.stats.totalPulls || 0, color: 'text-amber-500 font-bold' },
          { label: 'Characters Owned', value: `${(saveState.unlockedCharacterIds || []).length} / ${PLAYABLE_CHARACTERS.length}`, color: 'text-emerald-400' },
          { label: 'Weapons Owned', value: (saveState.inventoryWeapons || []).length, color: 'text-pink-400' },
          { label: 'Play Time', value: formatPlayTime(displayPlayTime), color: 'text-slate-200' },
          { label: 'Adventure Level', value: `LV.${saveState.playerLevel || 1}`, color: 'text-indigo-400 font-black' },
          { label: 'Total Mora Earned', value: `🪙 ${(saveState.stats.totalMoraEarned || 0).toLocaleString()}`, color: 'text-yellow-500 font-extrabold' },
          { label: 'Total Gems Earned', value: `💎 ${(saveState.stats.totalGemsEarned || 0).toLocaleString()}`, color: 'text-cyan-400 font-bold' },
          { label: 'Highest Arena Wave Reached', value: saveState.stats.highScoreWave || 1, color: 'text-amber-400 font-extrabold' },
          { label: 'Best Arena Score', value: (saveState.stats.highScorePoints || 0).toLocaleString(), color: 'text-cyan-300' },
          { label: 'Highest Grind Wave Reached', value: saveState.stats.highScoreArtifactWave || 1, color: 'text-amber-300' },
          { label: 'Highest Room Cleared', value: `Room ${saveState.stats.highScoreRogueRoom || 0}`, color: 'text-purple-400' },
          { label: 'Longest Login Streak', value: `${saveState.stats.longestLoginStreak || 1} Days`, color: 'text-emerald-400' },
          { label: 'Current Login Streak', value: `${saveState.stats.currentLoginStreak || 1} Days`, color: 'text-emerald-500' }
        ]}
        onClose={() => setShowPlayerStatsOverlay(false)}
      />
      {/* 7-DAY LOGIN REWARD MODAL */}
      <AnimatePresence>
        {showLoginRewardsModal && (
          <LoginRewardModal
            isOpen={showLoginRewardsModal}
            onClose={() => setShowLoginRewardsModal(false)}
            claimedDays={saveState.loginRewardClaimedDays || []}
            unlockedDaysCount={saveState.unlockedDaysCount || 1}
            nextRewardUnlockTime={saveState.nextRewardUnlockTime || 0}
            onClaimDay={handleClaimLoginReward}
          />
        )}
      </AnimatePresence>

      {/* ELEMENTAL REACTIONS CHEAT SHEET MODAL */}
      <ElementalReactionsModal
        isOpen={showReactionsModal}
        onClose={() => setShowReactionsModal(false)}
      />

      {/* STORY MODE BATTLE ARENA OVERLAY */}
      {storyBattleActive && (
        <React.Suspense fallback={<div className="fixed inset-0 z-50 bg-slate-950"><ScreenLoadingFallback /></div>}>
          <motion.div
            data-reward-source={`story-${storyBattleConfig.stageId}`}
            className="fixed inset-0 z-50 w-screen h-screen bg-slate-950 overflow-hidden flex flex-col min-h-0"
            key="story_battle_arena"
          >
            <CombatArena
              partyIds={saveState.partyIds}
              onChangeParty={(partyIds) => triggerSaveUpdate(p => ({ ...p, partyIds }))}
              onEarnRewards={(gems, mora, exp) => handleModifyCurrencies(gems, mora, exp)}
              onIncrementStat={(pk) => handleIncrementStat(pk)}
              ownedCharacterIds={saveState.unlockedCharacterIds || []}
              characterLevels={saveState.characterLevels}
              characterEquippedWeapon={saveState.characterEquippedWeapon}
              inventoryWeapons={saveState.inventoryWeapons}
              characterPortraits={saveState.characterPortraits || {}}
              onBackToMenu={handleExitStoryBattle}
              onExitToWiki={handleExitStoryBattle}
              onAddItems={(itemType, amount) => handleAddItems(itemType, amount, false)}
              devCheatsEnabled={devCheatsEnabled}
              playerLevel={saveState.playerLevel || 1}
              screenShakeEnabled={screenShakeEnabled}
              motionIntensity={motionIntensity}
              hapticsEnabled={hapticsEnabled}
              combatSpeed={combatSpeed}
              fpsLimit={fpsLimit}
              language={language}
              storyMode={true}
              storyStageId={storyBattleConfig.stageId}
              storyIsCharacterStory={storyBattleConfig.isCharStory}
              storyCharacterName={PLAYABLE_CHARACTERS.find(c => c.id === storyBattleConfig.charId)?.name}
              storyAct={storyBattleConfig.act}
              storyBestClearSecs={storyBattleConfig.lastBest}
              storyPayout={storyBattleConfig.payout}
              onStoryVictory={handleStoryVictory}
              storyChoiceSelections={storyBattleConfig.choiceSelections}
              isHardMode={storyBattleConfig.isHardMode}
              saveState={saveState}
              onStoryBattleEnd={handleStoryBattleEnd}
              inventoryArtifacts={saveState.inventoryArtifacts || []}
              characterEquippedArtifacts={saveState.characterEquippedArtifacts || {}}
              onAwardArtifact={handleAwardCombatArtifact}
              activeDamageSkin={saveState.activeDamageSkin || 'Default'}
              disableGameplayCutscenes={saveState.disableGameplayCutscenes || false}
              mobileControlLayout={mobileControlLayout}
            />
          </motion.div>
        </React.Suspense>
      )}

      {/* STORY POST-BATTLE DIALOGUE & CUTSCENE OVERLAY */}
      <AnimatePresence>
        {activeCutsceneScene && (
          <StoryCutscene
            scene={activeCutsceneScene}
            onComplete={() => {
              setActiveCutsceneScene(null);
              showInGameAlert("Victory!", "Story battle resolved successfully. Spent drops added to inventory!", "success");
            }}
          />
        )}
      </AnimatePresence>

      {/* Developer Mode Active floating badge */}
      {devCheatsEnabled && (
        <div className="fixed bottom-4 right-4 z-50 bg-orange-500 text-slate-950 font-black font-mono text-[9px] uppercase tracking-wider px-3 py-1.5 rounded-lg border border-orange-300 shadow-[0_0_15px_rgba(249,115,22,0.6)] flex items-center gap-1.5 select-none animate-pulse">
          <span>🛠️</span>
          <span>Developer Mode Active</span>
        </div>
      )}
      <MobileControlEditor
        open={showMobileControlEditor}
        initialLayout={mobileControlLayout}
        onCancel={() => setShowMobileControlEditor(false)}
        onSave={(layout) => {
          setMobileControlLayout(layout);
          persistMobileControlLayout(preferences, layout);
          setShowMobileControlEditor(false);
        }}
      />
      {cloudAccountOverlays}
    </div>
  );
}
