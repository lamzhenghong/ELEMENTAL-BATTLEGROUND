/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useLayoutEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useGameOverlay } from './ui/useGameOverlay';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import { PlayableCharacter, ElementType, CombatCharacter, Weapon, Artifact, ArtifactSlot } from '../types';
import { 
  Sword, Zap, ShieldAlert, Sparkles, HelpCircle, Trophy, RefreshCw, RefreshCcw, 
  Swords, Plus, Star, Pause, Play, Volume2, VolumeX, Save, Home, BookOpen,
  Sun, CloudRain, CloudLightning, Snowflake, Layers, Music, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AetheriaAudioEngine, SPECIAL_ULTIMATE_THEME_DURATION_MS } from '../utils/audio';
import { getCombatBgmTrack } from '../utils/bgm';
import { LanguageType, t } from '../utils/i18n';
import { generateRandomArtifact } from '../data/artifacts';
import ArtifactSlotIcon from './artifacts/ArtifactSlotIcon';
import { calculateCharacterBuildStats } from '../utils/characterBuildStats';
import { getActivePartyResonances, getPartyResonanceModifiers } from '../utils/partyResonance';
import {
  getWeaponAttackRangeMultiplier,
  getWeaponDamageMultiplier,
  resolveWeaponEffect,
} from '../utils/weaponEffects';
import { AetherEchoState, rollAetherEcho } from '../utils/aetherEcho';
import {
  SPECIAL_ULTIMATE_COOLDOWN_MS,
  getAvailableSpecialUltimate,
} from '../utils/specialUltimates';
import { BurstCutIn, ResonanceCutIn, type SpecialPresentation } from './combat/BattleCinematic';
import MobileJoystick from './MobileJoystick';
import ElementSigil from './ElementSigil';
import MobileControls from './MobileControls';
import CharacterRoleBadge from './CharacterRoleBadge';
import PortraitEffectFrame from './PortraitEffectFrame';
import { FloatingDamageTextDOM, type FloatingDamageTextEntry } from './combat/CombatVisuals';
import ArtifactSetEmblem from './artifacts/ArtifactSetEmblem';
import { DamageFeedbackManager } from './combat/DamageFeedbackManager';
import { ElementalChoreography } from './combat/ElementalChoreography';
import { ArenaFloor } from './combat/ArenaFloor';
import { getArenaLocation } from '../utils/arenaLocation';
import { arrangeEnemyFormation } from '../utils/enemyFormation';
import { ELEMENT_VISUALS } from '../utils/elementVisualLanguage';
import { drawEnemyDamageVisualState } from './combat/EnemyDamageVisualState';
import { drawArtifactResonanceAura } from './combat/ArtifactResonanceAura';
import { drawEnemyArchetypeEnemy } from './combat/enemyArchetypeVfx';
import { drawBossModel } from './combat/bossModelRenderer';
import { drawCombatTelegraph, type CombatTelegraphGeometry } from './combat/CombatTelegraphRenderer';
import {
  getCountdownTelegraphProgress,
  getGenericTelegraphProgress,
  getStalkerTelegraphProgress,
  getWarningCounterCue,
} from './combat/combatTelegraphs';
import {
  BOSS_TEMPLATES,
  CombatParticle,
  CrystalShard,
  FloatingDamageText,
  WORLD_HEIGHT,
  WORLD_WIDTH
} from './combat/canvasEffects';
import { getStageSpec, getStoryModifier, getStoryScene } from '../data/storyStages';
import { getStoryArtwork } from '../data/story/artwork';
import type { StoryChoiceSelections } from '../data/story';
import StoryRewards from './StoryRewards';
import { getStoryPayout } from '../utils/storySettlement';
import {
  getCombatSessionPresentation,
  getImprovedClearTime,
  getStoryElapsedSeconds,
  type CombatSessionContext,
} from '../utils/combatSessionPresentation';
import {
  resolveElementalHit,
  getStatScaledAttackDamage
} from '../utils/combatDamage';
import {
  ENEMY_VISUAL_VARIANTS,
  getRandomEnemyVisualVariant,
  sanitizeEnemyName
} from '../utils/enemyVisuals';
import {
  getBossIdentityForEnemy,
  getWorldBossIdentityForProfile
} from '../utils/bossIdentities';
import {
  applyEnemyArchetype,
  applyRelicCarrierArchetype,
  getBulwarkProtection,
  getRelicCarrierReward,
  shouldSpawnRelicCarrier,
  type EnemyArchetypeId,
  type EnemyArchetypeRuntimeState
} from '../utils/enemyArchetypes';
import {
  SIPHON_DRAIN_INTERVAL_FRAMES,
  chooseChannelerSupportAction,
  getArchetypeMoveDirection,
  getElapsedCombatFrames,
  getSiphonEnergyTransfer,
  getStalkerAmbushPosition,
  isAttackerFlanking,
  isRelicCarrierAtExit,
  tickSiphonDrainTimer
} from '../utils/enemyArchetypeCombat';
import {
  COMBO_TIMEOUT_FRAMES,
  CombatWeather,
  NormalWeather,
  WeatherRarity,
  getBossPhase,
  getBossMilestone,
  getComboMilestone,
  getWeatherAnnouncement,
  getWeatherDamageMultiplier,
  getWeatherDodgeCooldownMultiplier,
  getWeatherEnemySpeedMultiplier,
  getWeatherEnergyMultiplier,
  getWeatherHealingMultiplier,
  getWeatherIncomingDamageMultiplier,
  getWeatherMoveSpeedMultiplier,
  getWeatherRewardMultiplier,
  isNormalWeather,
  rollNextWeather
} from '../utils/combatPolish';
import {
  applyRoleStatModifiers,
  getRoleAdjustedCooldown,
  getRoleNormalAttackSpeedMultiplier
} from '../utils/characterRoles';
import { getCharacterKit, getKitEffect, type CharacterKitEffect } from '../utils/characterKits';
import {
  canTriggerElementalReaction,
  createReactionContext,
  type ReactionTriggerContext
} from '../utils/reactionSources';
import {
  applyCombatStatus,
  getStatusMovementMultiplier,
  getStatusOutgoingDamageMultiplier,
  isTargetRooted,
  isTargetStunned,
  tickCombatStatuses,
  type CombatStatusEffect,
  type CombatTargetClass
} from '../utils/combatStatusEffects';
import {
  activateVeyraDominion,
  addMaelisShield,
  addPeriodicField,
  addReactionField,
  addWhirlpool,
  advanceVeyraFieldTick,
  clearPartyEffects,
  consumePartyShield,
  createPartyEffectState,
  getReactionFieldModifiers,
  restorePartyShield,
  tickPartyEffects
} from '../utils/combatPartyEffects';
import {
  createPortraitCombatState,
  isPortraitTierActive,
  resolvePortraitCombatEvent,
  tickPortraitCombatState,
  type PortraitCombatEvent,
  type PortraitCombatProc
} from '../utils/fiveStarPortraits';
import {
  createCampaignBossMechanicState,
  stepCampaignBossMechanic,
  type CampaignBossAction,
} from '../utils/campaignBossMechanics';
import { useCombatKeyboardInput } from './combat/useCombatKeyboardInput';
import { isTouchGameDevice } from '../utils/mobileDevice';
import {
  DEFAULT_MOBILE_CONTROL_LAYOUT,
  MOBILE_CONTROL_IDS,
  readMobileMetrics,
  resolveMobileControlLayout,
  toMobileControlPixelRect,
  type MobileControlId,
  type MobileControlLayout,
} from '../utils/mobileControlLayout';
import {
  getCombatImpactProfile,
  createDamageTextBucket,
  getDirectionalKnockback,
  mergeDamageTextBucket,
  requestStrongestHitStop,
  selectImpactSoundRequest,
  type CombatImpactSource,
  type DamageTextBucket,
  type ImpactSoundRequest,
} from '../utils/combatImpact';
import {
  clearCombatActionQueue,
  createCombatActionQueue,
  enqueueCombatAction,
  tickCombatActionQueue,
  type QueuedCombatAction,
} from '../utils/combatActionQueue';
import {
  getCriticalVisualIdentity,
  getDamageNumberMotion,
  getEnemyDamageVisualState,
  getImpactShape,
  type CriticalVisualIdentity,
  type DamageNumberMotion,
  type FeedbackQuality,
} from '../utils/damageFeedback';
import { HapticManager } from '../utils/haptics';
import { getArtifactSetProgress, type ArtifactSetProgress } from '../utils/artifactSetVisuals';
import {
  activateBoilingPoint,
  activateLivingStormNetwork,
  clearSpecialUltimateEffects,
  createSpecialUltimateEffectState,
  getSpecialUltimateDamageMultiplier,
  getSpecialUltimateFollowupReadout,
  registerSpecialUltimateDirectHit,
  tickSpecialUltimateEffects,
  type SpecialUltimateEffectEvent,
} from '../utils/specialUltimateEffects';
import { drawSpecialUltimateFollowupVfx } from './combat/SpecialUltimateFollowupVfx';
import { drawPlayerCore } from './combat/PlayerCoreRenderer';
import {
  getCriticalHealthBlinkAlpha,
  getDamageSkinTextPresentation,
  getReadableDamageTextSize,
  isCriticalPlayerHealth,
} from '../utils/combatReadability';
import {
  CinematicCameraDirector,
  createNeutralCameraFrame,
  getBossFramingRadius,
  screenToWorld,
  worldToScreen,
  type CameraFrame,
} from '../utils/cinematicCamera';
import { getCombatActionMember, reconcileCombatParty, resolveActivePartyIndex } from '../utils/combatPartySelection';
import { tickCombatPartyTimers } from '../utils/combatPartyTimers';
import {
  advanceDodgeWindow, advanceFieldExposure, countCombatTicks, createCombatFrameClock,
  DODGE_WINDOW_FRAMES, remainingCombatTime,
} from '../utils/combatTiming';

const EMPTY_STORY_CHOICE_SELECTIONS: StoryChoiceSelections = {};
const EMPTY_CHARACTER_LEVELS: Record<string, number> = {};
const EMPTY_CHARACTER_WEAPONS: Record<string, string> = {};
const EMPTY_WEAPON_INVENTORY: Weapon[] = [];
const EMPTY_ARTIFACT_INVENTORY: Artifact[] = [];
const EMPTY_CHARACTER_ARTIFACTS: Record<string, Record<string, string>> = {};
const EMPTY_CHARACTER_PORTRAITS: Record<string, number> = {};
const EMPTY_DUNGEON_BUFFS: string[] = [];
const EMPTY_DUNGEON_PARTY_STATE: Record<string, number> = {};
const TAP_PARRY_SECONDS = 0.25;

interface WaveDrop {
  source: 'Grind' | 'Relic';
  artifact: Artifact;
}

const emptyWaveReceipt = () => ({ gems: 0, mora: 0, exp: 0, wit: 0, drops: [] as WaveDrop[] });

// The simulation stops during cinematics. Keep their wall-clock cues together so
// hiding the tab, rotating a phone or retrying cannot resolve an abandoned hit.
const createCastTimeline = () => {
  type Cue = { run: () => void; timer: ReturnType<typeof setTimeout> | null; remaining: number; started: number };
  const cues = new Set<Cue>();
  const arm = (cue: Cue) => {
    cue.started = performance.now();
    cue.timer = setTimeout(() => {
      if (cue.timer !== null && cues.delete(cue)) cue.run();
    }, cue.remaining);
  };
  return {
    get pending() { return cues.size > 0; },
    schedule(remaining: number, run: () => void) {
      const cue: Cue = { remaining, run, timer: null, started: 0 };
      cues.add(cue);
      arm(cue);
    },
    pause() {
      const now = performance.now();
      for (const cue of cues) {
        if (cue.timer === null) continue;
        clearTimeout(cue.timer);
        cue.timer = null;
        cue.remaining = Math.max(0, cue.remaining - (now - cue.started));
      }
    },
    resume() {
      for (const cue of cues) if (cue.timer === null) arm(cue);
    },
    clear() {
      for (const cue of cues) if (cue.timer !== null) clearTimeout(cue.timer);
      cues.clear();
    }
  };
};

// These pools can contain dozens of objects. A ref argument is evaluated on every HUD redraw.
const useCombatResource = <T,>(make: () => T) => {
  const [resource] = useState(make);
  return useRef(resource);
};

interface DamageTextMeta {
  targetId: string;
  source: CombatImpactSource;
  amount: number;
  reaction: string;
  isDot?: boolean;
  motion?: DamageNumberMotion;
  criticalStyle?: CriticalVisualIdentity;
}

interface CombatArenaProps {
  onEarnRewards: (gems: number, mora: number, exp: number) => void;
  ownedCharacterIds: string[];
  onIncrementStat: (pk: any, val?: number) => void;
  partyIds: string[];
  onChangeParty: (partyIds: string[]) => void;
  highScoreWave?: number;
  highScoreArtifactWave?: number;
  onUpdateWaveRecord?: (mode: 'endless-arena' | 'artifact-grind', wave: number, score: number) => void;
  onBackToMenu?: () => void;
  onExitToWiki?: () => void;
  onAddItems?: (itemType: 'char_xp' | 'ascension', amount: number) => void;
  characterLevels?: Record<string, number>;
  characterEquippedWeapon?: Record<string, string>;
  inventoryWeapons?: Weapon[];
  inventoryArtifacts?: Artifact[];
  characterEquippedArtifacts?: Record<string, Record<string, string>>;
  onAwardArtifact?: (artifact: Artifact) => void;
  characterPortraits?: Record<string, number>;
  devCheatsEnabled?: boolean;
  playerLevel?: number;
  screenShakeEnabled?: boolean;
  motionIntensity?: number;
  hapticsEnabled?: boolean;
  combatSpeed?: number;
  fpsLimit?: '60' | 'none';
  language?: LanguageType;
  // Rogue-like Dungeon mode props
  dungeonMode?: boolean;
  dungeonBuffs?: string[];
  dungeonPartyHp?: Record<string, number>;
  dungeonPartyUlt?: Record<string, number>;
  dungeonRoomType?: 'battle' | 'elite' | 'boss';
  dungeonRoomIdx?: number;
  onDungeonBattleEnd?: (victory: boolean, remainingHp: Record<string, number>, remainingUlt: Record<string, number>) => void;
  onDungeonAttemptChange?: (event: 'ready' | 'defeat' | 'victory', party: readonly CombatCharacter[]) => void;
  // Story Mode props
  storyMode?: boolean;
  storyStageId?: string;
  storyIsCharacterStory?: boolean;
  storyCharacterName?: string;
  storyAct?: number;
  storyBestClearSecs?: number;
  storyPayout?: ReturnType<typeof getStoryPayout>;
  onStoryVictory?: (result: { stars: number; duration: number }) => void;
  storyChoiceSelections?: StoryChoiceSelections;
  isHardMode?: boolean;
  onStoryBattleEnd?: (victory: boolean, stats: { stars: number; hp: Record<string, number>; ult: Record<string, number>; duration: number; deaths: number }) => void;
  saveState?: any;
  activeDamageSkin?: string;
  disableGameplayCutscenes?: boolean;
  mobileControlLayout?: MobileControlLayout;
}

export default function CombatArena({
  onEarnRewards,
  ownedCharacterIds,
  onIncrementStat,
  partyIds,
  onChangeParty,
  highScoreWave = 1,
  highScoreArtifactWave = 1,
  onUpdateWaveRecord,
  onBackToMenu,
  characterLevels = EMPTY_CHARACTER_LEVELS,
  characterEquippedWeapon = EMPTY_CHARACTER_WEAPONS,
  inventoryWeapons = EMPTY_WEAPON_INVENTORY,
  inventoryArtifacts = EMPTY_ARTIFACT_INVENTORY,
  characterEquippedArtifacts = EMPTY_CHARACTER_ARTIFACTS,
  onAwardArtifact,
  characterPortraits = EMPTY_CHARACTER_PORTRAITS,
  devCheatsEnabled = false,
  playerLevel = 1,
  screenShakeEnabled = true,
  motionIntensity = 70,
  hapticsEnabled = true,
  combatSpeed = 1.0,
  fpsLimit = '60',
  language = 'en',
  dungeonMode = false,
  dungeonBuffs = EMPTY_DUNGEON_BUFFS,
  dungeonPartyHp = EMPTY_DUNGEON_PARTY_STATE,
  dungeonPartyUlt = EMPTY_DUNGEON_PARTY_STATE,
  dungeonRoomType,
  dungeonRoomIdx = 0,
  onDungeonBattleEnd,
  onDungeonAttemptChange,
  onExitToWiki,
  onAddItems,
  storyMode = false,
  storyStageId = '',
  storyIsCharacterStory = false,
  storyCharacterName,
  storyAct,
  storyBestClearSecs,
  storyPayout,
  onStoryVictory,
  storyChoiceSelections = EMPTY_STORY_CHOICE_SELECTIONS,
  isHardMode = false,
  onStoryBattleEnd,
  saveState,
  activeDamageSkin = 'Default',
  disableGameplayCutscenes = false,
  mobileControlLayout = DEFAULT_MOBILE_CONTROL_LAYOUT
}: CombatArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Active party list mapped to combat instances
  const [combatParty, setCombatParty] = useState<CombatCharacter[]>([]);
  const [activePartyIndex, setActivePartyIndex] = useState<number>(0);
  const activeChar = combatParty[activePartyIndex] || null;
  const isActiveCharacterCritical = activeChar
    ? isCriticalPlayerHealth(activeChar.currentHp, activeChar.maxHp)
    : false;
  const artifactProgressByCharacter = useMemo<Record<string, ArtifactSetProgress[]>>(() => {
    const progress: Record<string, ArtifactSetProgress[]> = {};
    partyIds.forEach(characterId => {
      const equippedIds = Object.values(characterEquippedArtifacts[characterId] || {});
      const equipped = equippedIds
        .map(artifactId => inventoryArtifacts.find(artifact => artifact.id === artifactId))
        .filter((artifact): artifact is Artifact => Boolean(artifact));
      progress[characterId] = getArtifactSetProgress(equipped);
    });
    return progress;
  }, [characterEquippedArtifacts, inventoryArtifacts, partyIds]);
  const artifactProgressByCharacterRef = useRef(artifactProgressByCharacter);
  artifactProgressByCharacterRef.current = artifactProgressByCharacter;

  const activeResonances = useMemo(() => {
    return getActivePartyResonances(combatParty.map(character => character.element));
  }, [combatParty]);

  const [battleStarted, setBattleStarted] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState(false);
  const pausedAtRef = useRef<number | null>(null);
  const startingPartyRef = useRef<CombatCharacter[]>([]);
  const [activeUltCutscene, setActiveUltCutscene] = useState<CombatCharacter | null>(null);
  const [isUltCutsceneActive, setIsUltCutsceneActive] = useState<boolean>(false);
  const [specialUltimateCooldownReadyAt, setSpecialUltimateCooldownReadyAt] = useState<number>(0);
  const [specialUltimateNow, setSpecialUltimateNow] = useState<number>(() => Date.now());
  const [specialUltPresentation, setSpecialUltPresentation] = useState<SpecialPresentation | null>(null);
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [pendingAction, setPendingAction] = useState<'restart' | 'home' | 'wiki' | 'end_run' | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const specialUltimateCooldownReadyAtRef = useRef<number>(0);
  const [castTimeline] = useState(createCastTimeline);

  const availableSpecialUltimate = useMemo(() => getAvailableSpecialUltimate({
    partyIds,
    combatParty,
    activeCharacterId: activeChar?.id,
    playerLevel,
    devCheatsEnabled,
    cooldownReadyAt: specialUltimateCooldownReadyAt,
    now: specialUltimateNow
  }), [
    partyIds,
    combatParty,
    activeChar?.id,
    playerLevel,
    devCheatsEnabled,
    specialUltimateCooldownReadyAt,
    specialUltimateNow
  ]);

  // Clear countdown interval on unmount
  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      if (weatherAnnouncementTimerRef.current) clearTimeout(weatherAnnouncementTimerRef.current);
      if (comboPulseTimerRef.current) clearTimeout(comboPulseTimerRef.current);
      castTimeline.clear();
      AetheriaAudioEngine.stopSpecialUltimateTheme(false);
      partyEffectsRef.current = clearPartyEffects(partyEffectsRef.current);
      portraitCombatRef.current = createPortraitCombatState();
      specialUltimateEffectsRef.current = clearSpecialUltimateEffects(specialUltimateEffectsRef.current);
      specialUltimateDamageEventsRef.current = [];
    };
  }, []);

  useEffect(() => {
    specialUltimateCooldownReadyAtRef.current = specialUltimateCooldownReadyAt;
    if (isPaused || countdownValue !== null || specialUltimateCooldownReadyAt <= Date.now()) return;

    const intervalId = setInterval(() => setSpecialUltimateNow(Date.now()), 1000);
    return () => clearInterval(intervalId);
  }, [specialUltimateCooldownReadyAt, isPaused, countdownValue]);

  const startCountdown = (onComplete: () => void) => {
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    setCountdownValue(3);
    AetheriaAudioEngine.playClick();
    
    let val = 3;
    countdownIntervalRef.current = setInterval(() => {
      val--;
      if (val <= 0) {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setCountdownValue(null);
        onComplete();
      } else {
        setCountdownValue(val);
        AetheriaAudioEngine.playClick();
      }
    }, 1000);
  };

  const [showDesktopControls, setShowDesktopControls] = useState(false);

  // Combat status indicators
  const [perfectDodgeTriggered, setPerfectDodgeTriggered] = useState(false);
  const [isDashing, setIsDashing] = useState(false);
  const [isParrying, setIsParrying] = useState(false);
  const [dodgeCd, setDodgeCd] = useState(0);
  const [parryCd, setParryCd] = useState(0);
  const dodgeCdRef = useRef(0);
  const parryCdRef = useRef(0);
  const parryHeldRef = useRef(false);
  const parryTapTimeRef = useRef(0);
  const basicAttackCooldownRef = useRef(0);
  const combatActionQueueRef = useRef(createCombatActionQueue());
  const combatActionSequenceRef = useRef(0);
  const hitStopRemainingMsRef = useRef(0);
  const hitStopRenderPendingRef = useRef(false);
  const visualRecoilRef = useRef({ x: 0, y: 0, remainingMs: 0 });
  const attackAnticipationRef = useRef<{ remainingMs: number; x: number; y: number; color: string } | null>(null);
  const skillAnticipationRef = useRef<{ remainingMs: number; color: string } | null>(null);
  const pendingImpactSoundRef = useRef<{
    request: ImpactSoundRequest;
    element: ElementType;
    isCrit: boolean;
  } | null>(null);
  const impactSoundFlushScheduledRef = useRef(false);
  const [shieldActive, setShieldActive] = useState<ElementType | null>(null);
  const [shieldWeight, setShieldWeight] = useState(0);
  const partyEffectsRef = useRef(createPartyEffectState());
  const portraitCombatRef = useRef(createPortraitCombatState());
  const specialUltimateEffectsRef = useRef(createSpecialUltimateEffectState());
  const specialUltimateDamageEventsRef = useRef<SpecialUltimateEffectEvent[]>([]);
  const [, setPartyEffectRevision] = useState(0);

  // Time metrics inside arena
  const [timeDisordered, setTimeDisordered] = useState(0); // perfect dodge bullet time frame left
  const [gameScore, setGameScore] = useState(0);
  const scoreRef = useRef(0);
  const settledEnemies = useCombatResource(() => new WeakSet<object>());
  const [bossHp, setBossHp] = useState<number | null>(null);
  const [bossMaxHp, setBossMaxHp] = useState<number>(25000);
  const [bossName, setBossName] = useState<string>('');
  const [bossArrival, setBossArrival] = useState<ReturnType<typeof getBossIdentityForEnemy> | null>(null);
  const [isArtifactGrindMode, setIsArtifactGrindMode] = useState<boolean>(false);
  const [droppedArtifacts, setDroppedArtifacts] = useState<Artifact[]>([]);
  const waveReceipt = useCombatResource(emptyWaveReceipt);
  const [waveDrops, setWaveDrops] = useState<WaveDrop[]>([]);
  const [activeAetherEcho, setActiveAetherEcho] = useState<AetherEchoState | null>(null);
  const activeAetherEchoRef = useRef<AetherEchoState | null>(null);
  const [activeEchoNotification, setActiveEchoNotification] = useState<string | null>(null);
  const bossProjectilesRef = useRef<any[]>([]);
  const lastPlayerSkillRef = useRef<{ name: string; element: ElementType; damage: number } | null>(null);
  const hasRevivedRef = useRef<boolean>(false);
  const waveResolvingRef = useRef<boolean>(false);

  const combatBgmTrack = getCombatBgmTrack({
    storyMode,
    dungeonMode,
    artifactGrindMode: isArtifactGrindMode
  });

  useEffect(() => {
    AetheriaAudioEngine.setBgmContext(combatBgmTrack);
  }, [combatBgmTrack]);

  // Weather, stamina and premium visual states
  const [currentWeather, setCurrentWeather] = useState<CombatWeather>('Sunny');
  const weatherTimerRef = useRef<number>(1200); // 20 seconds at 60fps
  const weatherRef = useRef<CombatWeather>('Sunny');
  const normalWeatherCursorRef = useRef<NormalWeather>('Sunny');
  const [weatherRarity, setWeatherRarity] = useState<WeatherRarity>('Normal');
  const [weatherAnnouncement, setWeatherAnnouncement] = useState<{ title: string; subtitle: string; color: string; rarity: WeatherRarity } | null>(null);
  const weatherAnnouncementTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const weatherMeteorTimerRef = useRef<number>(0);
  const [stamina, setStamina] = useState<number>(100);
  const staminaRef = useRef<number>(100);
  const [domDamageTexts, setDomDamageTexts] = useState<FloatingDamageTextEntry[]>([]);
  const damageTextBucketsRef = useRef(new Map<string, {
    id: string;
    bucket: DamageTextBucket;
    timeoutId: ReturnType<typeof setTimeout>;
  }>());
  const damageTextPoolCursorRef = useRef(0);
  const damageTextGenerationRef = useRef(new Map<string, number>());
  const damageTextExpiryRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const damageFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearDamageTextTimers = () => {
    damageTextExpiryRef.current.forEach(timer => clearTimeout(timer));
    damageTextExpiryRef.current.clear();
    if (damageFlashTimerRef.current !== null) clearTimeout(damageFlashTimerRef.current);
    damageFlashTimerRef.current = null;
    const flash = document.getElementById('celestial-flash-overlay');
    if (flash) flash.style.backgroundColor = 'transparent';
  };
  const isMobile = isTouchGameDevice(navigator);
  const damageFeedbackRef = useCombatResource(() => new DamageFeedbackManager(isMobile ? 12 : 24));
  const elementalChoreographyRef = useCombatResource(() => new ElementalChoreography());
  const arenaFloorRef = useCombatResource(() => new ArenaFloor());
  const cameraDirectorRef = useCombatResource(() => new CinematicCameraDirector());
  const cameraFrameRef = useRef<CameraFrame>(createNeutralCameraFrame({
    playerX: 1000,
    playerY: 1000,
    viewportWidth: 800,
    viewportHeight: 400,
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    motionIntensity,
  }));
  const motionIntensityRef = useRef(motionIntensity);
  motionIntensityRef.current = motionIntensity;
  const damageHitIndexRef = useRef(0);
  const lightningWarningRef = useRef<{ x: number; y: number; timer: number } | null>(null);
  const lightningStrikeVisualRef = useRef<{ x: number; y: number; duration: number } | null>(null);
  const lightningTimerRef = useRef<number>(0);

  const [comboCount, setComboCount] = useState<number>(0);
  const comboCountRef = useRef<number>(0);
  const comboTimeoutRef = useRef<number>(0);
  const comboMilestonesRef = useRef<Set<number>>(new Set());
  const [comboPulse, setComboPulse] = useState<{ hits: number; color: string; until: number } | null>(null);
  const comboPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const perfectDodgeWindowRef = useRef<number>(0);
  const perfectDodgeCooldownRef = useRef<number>(0);
  const perfectDodgeDamageBuffRef = useRef<number>(0);
  const [perfectDodgeFlash, setPerfectDodgeFlash] = useState<boolean>(false);
  const bossPhaseMilestonesRef = useRef<Set<string>>(new Set());

  // Dungeon Mode status
  const [dungeonVictory, setDungeonVictory] = useState<boolean>(false);

  // Story Mode status
  const [storyVictory, setStoryVictory] = useState<boolean>(false);
  const [storyStarsEarned, setStoryStarsEarned] = useState<number>(0);
  const [storyElapsedSecs, setStoryElapsedSecs] = useState<number>(0);
  const characterDeathsRef = useRef<number>(0);
  const battleStartTimeRef = useRef<number | null>(null);

  const formatWithDamageSkin = (textStr: string, skin: string) => {
    const hasNumber = /\d+/.test(textStr);
    if (!hasNumber) return textStr;
    if (
      textStr.includes('COOLDOWN') || 
      textStr.includes('ENERGY') || 
      textStr.includes('Wit') || 
      textStr.includes('DROPPED') || 
      textStr.includes('WAVE') || 
      textStr.includes('RESET') || 
      textStr.includes('Shield') || 
      textStr.includes('DODGE') || 
      textStr.includes('TIME')
    ) {
      return textStr;
    }
    const replaceNumber = (numStr: string) => {
      switch (skin) {
        case 'Ice': return `❄${numStr}❄`;
        case 'Void': return `◈${numStr}◈`;
        case 'Celestial': return `✦✦${numStr}✦✦`;
        default: return numStr;
      }
    };
    return textStr.replace(/\d+/, replaceNumber);
  };

  const spawnFloatingDamageText = (
    x: number,
    y: number,
    text: string,
    color: string,
    size: number = 14,
    isCrit: boolean = false,
    isWorldSpace: boolean = true,
    damageMeta?: DamageTextMeta,
  ) => {
    let id = '';
    let generation = 0;
    
    let renderX = x;
    let renderY = y;
    
    if (isWorldSpace) {
      const projected = worldToScreen({ x, y }, cameraFrameRef.current);
      renderX = projected.x;
      renderY = projected.y;
    }

    let bucketKey: string | null = null;
    let damageBucket: DamageTextBucket | null = null;
    let displayText = text;
    if (damageMeta) {
      const event = {
        targetId: damageMeta.targetId,
        source: damageMeta.source,
        amount: damageMeta.amount,
        isCrit,
        reaction: damageMeta.reaction,
        at: performance.now(),
      };
      bucketKey = [
        event.targetId,
        event.source,
        event.isCrit ? 'crit' : 'normal',
        event.reaction,
        activeDamageSkin,
      ].join('|');
      const existing = damageTextBucketsRef.current.get(bucketKey);
      const merged = existing ? mergeDamageTextBucket(existing.bucket, event) : null;
      if (existing && merged) {
        const existingGeneration = damageTextGenerationRef.current.get(existing.id) || 0;
        clearTimeout(existing.timeoutId);
        const mergedText = `${merged.isCrit ? 'CRIT ' : ''}${merged.amount}${merged.hitCount > 1 ? ` x${merged.hitCount}` : ''}`;
        setDomDamageTexts(previous => previous.map(entry => (
          entry.id === existing.id
            ? { ...entry, text: formatWithDamageSkin(mergedText, activeDamageSkin) }
            : entry
        )));
        const timeoutId = setTimeout(() => {
          if (damageTextGenerationRef.current.get(existing.id) !== existingGeneration) return;
          damageTextExpiryRef.current.delete(existing.id);
          setDomDamageTexts(previous => previous.filter(entry => entry.id !== existing.id));
          if (damageTextBucketsRef.current.get(bucketKey!)?.id === existing.id) {
            damageTextBucketsRef.current.delete(bucketKey!);
          }
        }, 750);
        damageTextExpiryRef.current.set(existing.id, timeoutId);
        damageTextBucketsRef.current.set(bucketKey, { id: existing.id, bucket: merged, timeoutId });
        return;
      }
      damageBucket = createDamageTextBucket(event);
      displayText = `${isCrit ? 'CRIT ' : ''}${damageBucket.amount}`;
    }

    id = `damage-${damageTextPoolCursorRef.current}`;
    damageTextPoolCursorRef.current = (damageTextPoolCursorRef.current + 1) % 24;
    const oldExpiry = damageTextExpiryRef.current.get(id);
    if (oldExpiry !== undefined) clearTimeout(oldExpiry);
    damageTextBucketsRef.current.forEach((entry, key) => {
      if (entry.id !== id) return;
      clearTimeout(entry.timeoutId);
      damageTextBucketsRef.current.delete(key);
    });
    generation = (damageTextGenerationRef.current.get(id) || 0) + 1;
    damageTextGenerationRef.current.set(id, generation);

    const formattedText = formatWithDamageSkin(displayText, activeDamageSkin);

    // 2. Celestial screen flash sparkle effect on crits (via direct overlay DOM style update)
    if (isCrit && activeDamageSkin === 'Celestial' && motionIntensityRef.current > 0) {
      const flashEl = document.getElementById('celestial-flash-overlay');
      if (flashEl) {
        flashEl.style.backgroundColor = 'rgba(253, 224, 71, 0.12)';
        if (damageFlashTimerRef.current !== null) clearTimeout(damageFlashTimerRef.current);
        damageFlashTimerRef.current = setTimeout(() => {
          damageFlashTimerRef.current = null;
          if (flashEl) flashEl.style.backgroundColor = 'rgba(253, 224, 71, 0)';
        }, 160);
      }
    }

    // Spawn gorgeous visual skin-specific particles directly on the canvas!
    // Spawns 1 particle on critical hit, 0 on normal hits to maximize performance.
    if (activeDamageSkin && activeDamageSkin !== 'Default') {
      const count = isCrit ? 1 : 0;
      for (let i = 0; i < count; i++) {
        let pColor = color;
        let pRadius = 2.5;
        if (activeDamageSkin === 'Ice') {
          pColor = Math.random() > 0.5 ? '#38bdf8' : '#e0f2fe'; // Blue/Cyan
        } else if (activeDamageSkin === 'Void') {
          pColor = Math.random() > 0.5 ? '#d946ef' : '#1e1b4b'; // Abyssal
        } else if (activeDamageSkin === 'Celestial') {
          pColor = Math.random() > 0.5 ? '#fde047' : '#ffffff'; // Gold/white
        }
        
        // Target particles to spawn at impact world coordinate (x, y)
        const particle = new CombatParticle(x, y, pColor, pRadius);
        particle.vx = (Math.random() - 0.5) * 4;
        particle.vy = (Math.random() - 0.5) * 4 - 2; // Drift upwards
        particlesRef.current.push(particle);
      }
    }

    const readableSize = damageMeta
      ? getReadableDamageTextSize(size, { isCrit, isDot: damageMeta.isDot === true })
      : size;
    const skinPresentation = getDamageSkinTextPresentation(
      activeDamageSkin,
      isCrit,
      damageMeta?.isDot === true,
    );
    const nextEntry: FloatingDamageTextEntry = {
      id,
      x: renderX,
      y: renderY,
      text: formattedText,
      color,
      size: Math.max(readableSize, skinPresentation.minimumSize),
      isCrit: damageMeta?.isDot ? false : isCrit,
      skin: activeDamageSkin,
      isDot: damageMeta?.isDot,
      motion: damageMeta?.motion,
      criticalStyle: damageMeta?.criticalStyle,
      simpleMotion: motionIntensityRef.current === 0,
    };
    setDomDamageTexts(previous => {
      const next = [...previous.filter(entry => entry.id !== id), nextEntry];
      if (next.length <= 24) return next;
      const oldestNonCritical = next.findIndex(entry => !entry.isCrit);
      next.splice(oldestNonCritical >= 0 ? oldestNonCritical : 0, 1);
      return next;
    });
    const timeoutId = setTimeout(() => {
      if (damageTextGenerationRef.current.get(id) !== generation) return;
      damageTextExpiryRef.current.delete(id);
      setDomDamageTexts(previous => previous.filter(entry => entry.id !== id));
      if (bucketKey && damageTextBucketsRef.current.get(bucketKey)?.id === id) {
        damageTextBucketsRef.current.delete(bucketKey);
      }
    }, 750);
    damageTextExpiryRef.current.set(id, timeoutId);
    if (bucketKey && damageBucket) {
      damageTextBucketsRef.current.set(bucketKey, { id, bucket: damageBucket, timeoutId });
    }
  };
  const spawnTextRef = useRef(spawnFloatingDamageText);
  spawnTextRef.current = spawnFloatingDamageText;

  const showWeatherAnnouncement = (weather: CombatWeather, rarity: WeatherRarity) => {
    if (weather === 'Rain') {
      setWeatherAnnouncement(null);
      if (weatherAnnouncementTimerRef.current) clearTimeout(weatherAnnouncementTimerRef.current);
      return;
    }

    const announcement = getWeatherAnnouncement(weather, rarity);
    setWeatherAnnouncement(announcement);
    if (weatherAnnouncementTimerRef.current) clearTimeout(weatherAnnouncementTimerRef.current);
    weatherAnnouncementTimerRef.current = setTimeout(() => {
      setWeatherAnnouncement(null);
    }, 1900);
    spawnTextRef.current(
      dimensions.width / 2,
      96,
      `${announcement.title} - ${announcement.subtitle}`,
      announcement.color,
      rarity === 'Legendary' ? 17 : 14,
      rarity !== 'Normal',
      false
    );
  };

  const setCombatWeather = (weather: CombatWeather, rarity: WeatherRarity, replacedNormal: NormalWeather) => {
    weatherRef.current = weather;
    normalWeatherCursorRef.current = replacedNormal;
    setWeatherRarity(rarity);
    setCurrentWeather(weather);
    lightningTimerRef.current = 0;
    weatherMeteorTimerRef.current = 0;
    lightningWarningRef.current = null;
    lightningStrikeVisualRef.current = null;
    showWeatherAnnouncement(weather, rarity);
  };

  const advanceCombatWeather = () => {
    const next = rollNextWeather(normalWeatherCursorRef.current);
    setCombatWeather(next.weather, next.rarity, next.replacedNormalWeather);
  };

  const resetWeatherState = () => {
    weatherRef.current = 'Sunny';
    normalWeatherCursorRef.current = 'Sunny';
    weatherTimerRef.current = 1200;
    lightningTimerRef.current = 0;
    weatherMeteorTimerRef.current = 0;
    lightningWarningRef.current = null;
    lightningStrikeVisualRef.current = null;
    setWeatherRarity('Normal');
    setCurrentWeather('Sunny');
    setWeatherAnnouncement(null);
  };

  const resetComboState = () => {
    comboCountRef.current = 0;
    comboTimeoutRef.current = 0;
    comboMilestonesRef.current.clear();
    setComboCount(0);
    setComboPulse(null);
  };

  const resetCombatPolishState = (resetWeather: boolean = false) => {
    combatActionQueueRef.current = clearCombatActionQueue();
    hitStopRemainingMsRef.current = 0;
    hitStopRenderPendingRef.current = false;
    visualRecoilRef.current = { x: 0, y: 0, remainingMs: 0 };
    attackAnticipationRef.current = null;
    skillAnticipationRef.current = null;
    pendingImpactSoundRef.current = null;
    clearDamageTextTimers();
    damageTextBucketsRef.current.clear();
    damageTextGenerationRef.current.clear();
    damageTextPoolCursorRef.current = 0;
    damageFeedbackRef.current.clear();
    cameraDirectorRef.current.reset();
    specialUltimateEffectsRef.current = clearSpecialUltimateEffects(specialUltimateEffectsRef.current);
    specialUltimateDamageEventsRef.current = [];
    HapticManager.stop();
    setDomDamageTexts([]);
    resetComboState();
    perfectDodgeWindowRef.current = 0;
    setIsDashing(false);
    perfectDodgeCooldownRef.current = 0;
    perfectDodgeDamageBuffRef.current = 0;
    bossPhaseMilestonesRef.current.clear();
    setPerfectDodgeTriggered(false);
    setPerfectDodgeFlash(false);
    setComboPulse(null);
    if (resetWeather) {
      resetWeatherState();
    }
  };

  const applyWeatherRewards = (gems: number, mora: number, exp: number) => {
    const rewardMultiplier = getWeatherRewardMultiplier(weatherRef.current);
    return {
      gems: Math.round(gems * rewardMultiplier),
      mora: Math.round(mora * rewardMultiplier),
      exp,
      boosted: rewardMultiplier > 1
    };
  };

  // Pay immediately. The between-wave receipt only reports what was granted,
  // including carrier drops and kills that landed before the clear bonus.
  const grantBattleCurrency = (gems: number, mora: number, exp: number) => {
    onEarnRewards(gems, mora, exp);
    const receipt = waveReceipt.current;
    receipt.gems += gems;
    receipt.mora += mora;
    receipt.exp += exp;
  };

  const grantBattleWit = (amount: number) => {
    if (!onAddItems) return;
    onAddItems('char_xp', amount);
    waveReceipt.current.wit += amount;
  };

  const grantBattleArtifact = (artifact: Artifact, source: WaveDrop['source']) => {
    if (!onAwardArtifact) return;
    onAwardArtifact(artifact);
    waveReceipt.current.drops.push({ artifact, source });
    setDroppedArtifacts(previous => [...previous, artifact]);
  };

  const awardCombatRewards = (gems: number, mora: number, exp: number) => {
    const rewards = applyWeatherRewards(gems, mora, exp);
    grantBattleCurrency(rewards.gems, rewards.mora, rewards.exp);
    if (rewards.boosted) {
      spawnTextRef.current(playerRef.current.x, playerRef.current.y - 86, 'BLOOD MOON REWARD +20%', '#ef4444', 12, true);
    }
  };

  const requestCombatImpactSound = (
    tier: ImpactSoundRequest['tier'],
    element: ElementType,
    isCrit: boolean,
  ) => {
    const incoming = { tier, at: performance.now() };
    const current = pendingImpactSoundRef.current;
    if (!current) {
      pendingImpactSoundRef.current = { request: incoming, element, isCrit };
    } else {
      const selected = selectImpactSoundRequest(current.request, incoming);
      if (selected === incoming) {
        pendingImpactSoundRef.current = { request: incoming, element, isCrit };
      }
    }
    if (impactSoundFlushScheduledRef.current) return;
    impactSoundFlushScheduledRef.current = true;
    queueMicrotask(() => {
      impactSoundFlushScheduledRef.current = false;
      const pending = pendingImpactSoundRef.current;
      pendingImpactSoundRef.current = null;
      if (pending) {
        AetheriaAudioEngine.playCombatImpact(
          pending.request.tier,
          pending.element,
          pending.isCrit,
        );
      }
    });
  };

  const registerComboHit = (x: number, y: number) => {
    comboTimeoutRef.current = 0;
    const nextCombo = comboCountRef.current + 1;
    comboCountRef.current = nextCombo;
    setComboCount(nextCombo);

    const milestone = getComboMilestone(nextCombo);
    if (milestone && !comboMilestonesRef.current.has(milestone.hits)) {
      comboMilestonesRef.current.add(milestone.hits);
      setComboPulse({ hits: milestone.hits, color: milestone.color, until: Date.now() + 900 });
      if (comboPulseTimerRef.current) clearTimeout(comboPulseTimerRef.current);
      comboPulseTimerRef.current = setTimeout(() => setComboPulse(null), 900);
      spawnTextRef.current(x, y - 80, milestone.label, milestone.color, milestone.hits >= 50 ? 18 : 14, true);
      if (milestone.shake > 0 && screenShakeEnabled) {
        shakeRef.current.intensity = milestone.shake;
      }
      if (milestone.hits >= 100) {
        AetheriaAudioEngine.playWaveClear();
      }
    }
  };

  // Canvas size and coordinate track
  const [dimensions, setDimensions] = useState({ width: 800, height: 400 });

  // Wave Survival, Pauses & Audio states
  const [currentWave, setCurrentWave] = useState<number>(1);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [waveClearMessage, setWaveClearMessage] = useState<string | null>(null);

  const rogueDeepestRoom = saveState?.stats?.highScoreRogueRoom || 0;
  const rogueFastestClearSecs = saveState?.stats?.fastestRogueClearSecs;
  const sessionContext: CombatSessionContext = storyMode
    ? storyIsCharacterStory
      ? {
          mode: 'character-story',
          stageId: storyStageId,
          characterName: storyCharacterName || 'Character',
          act: storyAct || 1,
          bestClearSecs: storyBestClearSecs,
        }
      : { mode: 'story-campaign', stageId: storyStageId, bestClearSecs: storyBestClearSecs, isHardMode }
    : dungeonMode
      ? {
          mode: 'rogue-ruins',
          room: dungeonRoomIdx + 1,
          roomCount: 10,
          roomType: dungeonRoomType || 'battle',
          deepestRoom: rogueDeepestRoom,
          fastestClearSecs: rogueFastestClearSecs,
        }
      : isArtifactGrindMode
        ? { mode: 'artifact-grind', wave: currentWave, bestWave: highScoreArtifactWave }
        : { mode: 'endless-arena', wave: currentWave, bestWave: highScoreWave };
  const sessionPresentation = getCombatSessionPresentation(sessionContext);
  const showSpecialUltimateButton = Boolean(
    availableSpecialUltimate &&
    battleStarted &&
    !isPaused &&
    !isGameOver &&
    countdownValue === null &&
    !isUltCutsceneActive &&
    !specialUltPresentation
  );

  // Refs for keyboard controls to prevent scope-binding loss in standard fast loops
  const keyboardState = useRef<Record<string, boolean>>({});
  const arenaLocationRef = useRef(getArenaLocation({
    storyStageId: storyMode ? storyStageId : null,
    rogueRoom: dungeonMode ? dungeonRoomType : undefined,
    artifactGrind: isArtifactGrindMode,
  }));
  arenaLocationRef.current = getArenaLocation({
    storyStageId: storyMode ? storyStageId : null,
    rogueRoom: dungeonMode ? dungeonRoomType : undefined,
    artifactGrind: isArtifactGrindMode,
  });
  const feedbackQuality: FeedbackQuality = isMobile ? 'low' : fpsLimit === 'none' ? 'high' : 'medium';
  useEffect(() => {
    HapticManager.setEnabled(hapticsEnabled);
    return () => HapticManager.stop();
  }, [hapticsEnabled]);
  useEffect(() => {
    if (isPaused || isGameOver) HapticManager.stop();
  }, [isPaused, isGameOver]);
  const [mobileViewport, setMobileViewport] = useState(() => ({
    width: Math.max(1, window.innerWidth),
    height: Math.max(1, window.innerHeight),
    safeInsets: { top: 60, right: 0, bottom: 0, left: 0 },
  }));
  useLayoutEffect(() => {
    if (!isMobile) return;
    const updateViewport = () => setMobileViewport(readMobileMetrics());
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, [isMobile]);
  const mobileControlStyles = useMemo(() => {
    const metrics = mobileViewport;
    const clamped = resolveMobileControlLayout(mobileControlLayout, metrics);
    return Object.fromEntries(MOBILE_CONTROL_IDS.map(id => {
      const rect = toMobileControlPixelRect(id, clamped[id], metrics);
      return [id, {
        position: 'fixed',
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        right: 'auto',
        bottom: 'auto',
        transform: 'none',
      } satisfies React.CSSProperties];
    })) as Record<MobileControlId, React.CSSProperties>;
  }, [mobileControlLayout, mobileViewport]);
  const mobileJoystickState = useRef({ active: false, x: 0, y: 0 });
  const playerRef = useRef({ x: 1000, y: 1000, radius: 26, lastDirX: 1, lastDirY: 0, skillCc: 0 });
  const enemiesRef = useRef<any[]>([]);
  const particlesRef = useRef<CombatParticle[]>([]);
  const textsRef = useRef<FloatingDamageText[]>([]);
  const shardsRef = useRef<CrystalShard[]>([]);

  // Put active combat states in a Ref to prevent stale closures in event listeners and canvas loop
  const loopStateRef = useRef({
    combatParty,
    activePartyIndex,
    isParrying,
    isDashing,
    shieldActive,
    shieldWeight,
    dimensions,
    timeDisordered,
    activeChar,
    isPaused,
    isGameOver,
    battleStarted: false,
    countdownValue: null as number | null,
    fpsLimit,
    dungeonBuffs,
    dungeonMode,
    storyMode,
    isUltCutsceneActive: false,
    currentWave,
    gameScore,
    waveClearMessage,
    storyVictory,
    dungeonVictory,
    isArtifactGrindMode,
    activeResonances
  });

  // Screenshake ref
  const shakeRef = useRef({ x: 0, y: 0, intensity: 0 });

  // Keep the loopStateRef fully synchronized on every single render
  useLayoutEffect(() => {
    loopStateRef.current = {
      combatParty,
      activePartyIndex,
      isParrying,
      isDashing,
      shieldActive,
      shieldWeight,
      dimensions,
      timeDisordered,
      activeChar,
      isPaused,
      isGameOver,
      battleStarted,
      countdownValue,
      fpsLimit,
      dungeonBuffs,
      dungeonMode,
      storyMode,
      isUltCutsceneActive,
      currentWave,
      gameScore,
      waveClearMessage,
      storyVictory,
      dungeonVictory,
      isArtifactGrindMode,
      activeResonances
    };
  }, [combatParty, activePartyIndex, isParrying, isDashing, shieldActive, shieldWeight, dimensions, timeDisordered, activeChar, isPaused, isGameOver, battleStarted, countdownValue, fpsLimit, dungeonBuffs, dungeonMode, storyMode, isUltCutsceneActive, currentWave, gameScore, waveClearMessage, storyVictory, dungeonVictory, isArtifactGrindMode, activeResonances]);

  const getEnemyTargetClass = (enemy: any): CombatTargetClass =>
    enemy.type === 'Boss' ? 'boss' : enemy.type === 'Elite' ? 'elite' : 'normal';

  const updatePartyEffects = (nextState: ReturnType<typeof createPartyEffectState>) => {
    partyEffectsRef.current = nextState;
    setPartyEffectRevision(revision => revision + 1);
  };

  function applyPortraitProcs(
    procs: PortraitCombatProc[],
    sourceCharacter: CombatCharacter,
    target?: any
  ) {
    procs.forEach(proc => {
      if (proc.kind === 'shield-restore') {
        updatePartyEffects(restorePartyShield(partyEffectsRef.current, proc.amount));
      } else if (proc.kind === 'shield-restore-percent') {
        const shield = partyEffectsRef.current.shield;
        if (shield) updatePartyEffects(restorePartyShield(partyEffectsRef.current, shield.maxHp * proc.percent));
      } else if (proc.kind === 'advance-field-tick') {
        updatePartyEffects(advanceVeyraFieldTick(partyEffectsRef.current, proc.seconds));
      } else if (proc.kind === 'reaction-buff' || proc.kind === 'apply-sigil') {
        // The timed buff and sigil counts are stored by the portrait state resolver.
      } else if (target && target.hp > 0) {
        const damage = proc.kind === 'def-damage'
          ? sourceCharacter.def * proc.multiplier
          : proc.kind === 'bonus-damage'
            ? sourceCharacter.atk * proc.bonusMultiplier
            : sourceCharacter.atk * proc.multiplier;
        applySkillDamage(
          target,
          damage,
          proc.element,
          createReactionContext('persistent-field', true, false),
          false,
          false
        );
      }

      const x = target?.x ?? playerRef.current.x;
      const y = target ? target.y - target.radius - 48 : playerRef.current.y - 72;
      spawnTextRef.current(x, y, proc.label, '#fde68a', 11, true);
    });
  }

  function dispatchPortraitEvent(event: PortraitCombatEvent, target?: any) {
    const sourceCharacter = loopStateRef.current.combatParty.find(character => character.id === event.characterId);
    if (!sourceCharacter) return [] as PortraitCombatProc[];
    const outcome = resolvePortraitCombatEvent(portraitCombatRef.current, event);
    portraitCombatRef.current = outcome.state;
    applyPortraitProcs(outcome.procs, sourceCharacter, target);
    return outcome.procs;
  }

  const applyKitStatusEffect = (
    enemy: any,
    effect: CharacterKitEffect,
    sourceCharacterId: string,
    sourceAbility: 'normal-attack' | 'skill' | 'burst',
    snapshotAtk: number
  ) => {
    const targetClass = getEnemyTargetClass(enemy);
    const fieldModifiers = getReactionFieldModifiers(partyEffectsRef.current, enemy.x, enemy.y);
    const sourcePortraitLevel = loopStateRef.current.combatParty.find(character => character.id === sourceCharacterId)?.portraitLevel ?? 0;
    let status: CombatStatusEffect | null = null;

    if (effect.kind === 'burn') {
      const aureliaBurnDuration = sourceCharacterId === 'aurelia' && sourceAbility === 'skill' && isPortraitTierActive(sourcePortraitLevel, 3)
        ? effect.duration + 2
        : effect.duration;
      const aureliaBurnStrength = sourceCharacterId === 'aurelia'
        ? (sourceAbility === 'burst' && isPortraitTierActive(sourcePortraitLevel, 5) ? 1 : effect.attackMultiplier)
          * (isPortraitTierActive(sourcePortraitLevel, 1) ? 1.2 : 1)
        : effect.attackMultiplier;
      status = {
        id: `burn:${sourceCharacterId}:${sourceAbility}`,
        type: 'burn',
        sourceCharacterId,
        sourceAbility,
        duration: aureliaBurnDuration,
        remainingDuration: aureliaBurnDuration,
        strength: aureliaBurnStrength,
        stackBehavior: 'strongest',
        visualKind: 'burning',
        tickInterval: effect.tickInterval,
        timeUntilNextTick: effect.tickInterval,
        snapshotAtk
      };
    } else if (effect.kind === 'slow') {
      const kaelenP3Slow = sourceCharacterId === 'kaelen'
        && sourceAbility === 'skill'
        && isPortraitTierActive(sourcePortraitLevel, 3);
      status = {
        id: `slow:${sourceCharacterId}:${sourceAbility}`,
        type: 'slow',
        sourceCharacterId,
        sourceAbility,
        duration: (kaelenP3Slow ? 4 : effect.duration) * fieldModifiers.crowdControlDurationMultiplier,
        remainingDuration: (kaelenP3Slow ? 4 : effect.duration) * fieldModifiers.crowdControlDurationMultiplier,
        strength: kaelenP3Slow ? 0.5 : effect.strength,
        stackBehavior: 'refresh',
        visualKind: 'slow'
      };
    } else if (effect.kind === 'damage-down') {
      if (Math.random() >= effect.procChance) return;
      status = {
        id: `damage-down:${sourceCharacterId}:${sourceAbility}`,
        type: 'damage-down',
        sourceCharacterId,
        sourceAbility,
        duration: effect.duration,
        remainingDuration: effect.duration,
        strength: effect.strength,
        stackBehavior: 'strongest',
        visualKind: 'weakened'
      };
    } else if (effect.kind === 'stun') {
      if (effect.procChance !== undefined && Math.random() >= effect.procChance) return;
      const baseDuration = targetClass === 'elite' ? effect.eliteDuration : effect.normalDuration;
      status = {
        id: `stun:${sourceCharacterId}:${sourceAbility}`,
        type: 'stun',
        sourceCharacterId,
        sourceAbility,
        duration: baseDuration * fieldModifiers.crowdControlDurationMultiplier,
        remainingDuration: baseDuration * fieldModifiers.crowdControlDurationMultiplier,
        strength: 1,
        stackBehavior: 'refresh',
        visualKind: 'stunned'
      };
    }

    if (!status) return;
    const currentStatuses = (enemy.statusEffects ??= []) as CombatStatusEffect[];
    const result = applyCombatStatus(currentStatuses, status, targetClass);
    enemy.statusEffects = result.statuses;
    if (!result.immune && sourceCharacterId === 'kaelen' && effect.kind === 'slow') {
      dispatchPortraitEvent({
        kind: 'kaelen-control', characterId: 'kaelen', portraitLevel: sourcePortraitLevel,
        targetId: String(enemy.id)
      }, enemy);
    }
    if (result.immune && 'bossesImmune' in effect && effect.bossesImmune) {
      if (
        sourceCharacterId === 'veyra'
        && sourceAbility === 'skill'
        && isPortraitTierActive(sourcePortraitLevel, 3)
      ) {
        enemy.veyraVulnerabilityTimer = 4;
        enemy.veyraVulnerabilityMultiplier = 1.12;
        spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 62, 'PRISM EXPOSED 4s', '#c084fc', 11, true);
      }
      const now = performance.now();
      if (!enemy.lastKitImmuneFeedbackAt || now - enemy.lastKitImmuneFeedbackAt > 900) {
        enemy.lastKitImmuneFeedbackAt = now;
        spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 42, 'IMMUNE', '#f8fafc', 11, true);
      }
    }
  };

  const getElementColorHex = (element: ElementType) => ELEMENT_VISUALS[element].color;

  const setWaveAetherEcho = (echo: AetherEchoState | null) => {
    activeAetherEchoRef.current = echo;
    setActiveAetherEcho(echo);
  };

  const getAetherEchoPosition = () => {
    const dirX = playerRef.current.lastDirX || 1;
    const dirY = playerRef.current.lastDirY || 0;
    const sideOffset = isMobile ? 34 : 46;
    const backOffset = isMobile ? 12 : 18;

    return {
      x: Math.max(32, Math.min(WORLD_WIDTH - 32, playerRef.current.x - dirY * sideOffset - dirX * backOffset)),
      y: Math.max(32, Math.min(WORLD_HEIGHT - 32, playerRef.current.y + dirX * sideOffset - dirY * backOffset))
    };
  };

  const spawnAetherEchoPulse = (label: string, echo: AetherEchoState, size: number = 11) => {
    const pos = getAetherEchoPosition();
    const particleCount = isMobile ? 5 : 10;
    for (let i = 0; i < particleCount; i++) {
      const part = new CombatParticle(pos.x, pos.y, echo.auraColor, isMobile ? 2.2 : 3.2);
      part.vx *= 1.4;
      part.vy *= 1.4;
      particlesRef.current.push(part);
    }
    spawnFloatingDamageText(pos.x, pos.y - 34, label, echo.auraColor, size, echo.rarity === 'Legendary');
  };

  const rollAetherEchoForWave = () => {
    if (dungeonMode || storyMode) {
      setWaveAetherEcho(null);
      setActiveEchoNotification(null);
      return;
    }

    const availableParty = (loopStateRef.current.combatParty.length > 0 ? loopStateRef.current.combatParty : combatParty)
      .filter(c => c.currentHp > 0)
      .map(c => ({ id: c.id, name: c.name, element: c.element }));

    const echo = rollAetherEcho(availableParty);
    setWaveAetherEcho(echo);

    if (!echo) {
      setActiveEchoNotification(null);
      return;
    }

    const message = echo.notification || `${echo.rarity.toUpperCase()} AETHER ECHO AWAKENED`;
    setActiveEchoNotification(message);
    spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 96, message, echo.auraColor, echo.rarity === 'Legendary' ? 18 : 14, echo.rarity === 'Legendary');
    spawnAetherEchoPulse(`Echo: ${echo.characterName}`, echo, 11);
    if (echo.rarity === 'Legendary') {
      AetheriaAudioEngine.playUltimate();
    } else {
      AetheriaAudioEngine.playWaveClear();
    }
  };

  useEffect(() => {
    if (!activeEchoNotification || !activeAetherEcho || !battleStarted || isPaused || countdownValue !== null) return;
    const timeout = setTimeout(() => setActiveEchoNotification(null), activeAetherEcho.rarity === 'Legendary' ? 3600 : 2600);
    return () => clearTimeout(timeout);
  }, [activeAetherEcho?.id, activeEchoNotification, battleStarted, isPaused, countdownValue]);

  // Convert templates dynamically
  useEffect(() => {
    const previousActiveCharacterId =
      loopStateRef.current.combatParty[loopStateRef.current.activePartyIndex]?.id;
    const list: CombatCharacter[] = [];
    partyIds.forEach(id => {
      const charTemplate = PLAYABLE_CHARACTERS.find(c => c.id === id);
      if (charTemplate) {
        const charLvl = characterLevels[id] || 1;
        const equippedWeaponUid = characterEquippedWeapon[id] || '';
        const equippedWeapon = inventoryWeapons.find(w => w.id === equippedWeaponUid);

        const pLvl = characterPortraits?.[charTemplate.id] ?? 0;

        // --- ARTIFACT STATS CALCULATION ---
        const equippedArtifactIds = characterEquippedArtifacts?.[charTemplate.id] || {};
        const equippedArts = Object.entries(equippedArtifactIds)
          .map(([slot, artId]) => inventoryArtifacts.find(a => a.id === artId))
          .filter((a): a is Artifact => !!a);

        const sharedBuild = calculateCharacterBuildStats({
          character: charTemplate,
          level: charLvl,
          equippedWeapon,
          equippedArtifacts: equippedArts,
          portraitLevel: pLvl,
        });
        const partyResonanceModifiers = getPartyResonanceModifiers(
          getActivePartyResonances(partyIds
            .map(partyId => PLAYABLE_CHARACTERS.find(character => character.id === partyId)?.element)
            .filter((element): element is ElementType => Boolean(element))),
        );

        let baseHp = sharedBuild.finalHp;
        let baseDef = sharedBuild.finalDef;
        let baseAtk = sharedBuild.finalAtk;
        if (partyResonanceModifiers.atkPercent > 0) {
          baseAtk = Math.round(baseAtk * (1 + partyResonanceModifiers.atkPercent));
        }
        let baseCritRate = sharedBuild.finalCritRate / 100;
        let baseCritDmg = sharedBuild.finalCritDmg / 100;
        const artBonusCdReduction = sharedBuild.finalCooldownReduction / 100;

        // Apply Rogue-like dungeon buffs if active
        if (dungeonMode) {
          if (dungeonBuffs.includes('Aetheric Edge')) {
            baseAtk = Math.round(baseAtk * 1.25);
          }
          if (dungeonBuffs.includes('Crystalline Focus')) {
            baseCritRate += 0.15;
          }
        }

        const roleStats = applyRoleStatModifiers({ atk: baseAtk, hp: baseHp, def: baseDef }, charTemplate.role);
        baseAtk = roleStats.atk;
        baseHp = roleStats.hp;
        baseDef = roleStats.def;

        // Determine starting health (persisted if dungeon mode)
        const startingHp = dungeonMode && dungeonPartyHp[charTemplate.id] !== undefined
          ? dungeonPartyHp[charTemplate.id]
          : baseHp;

        // Determine starting ultimate energy (persisted if dungeon mode)
        const startingUlt = dungeonMode && dungeonPartyUlt[charTemplate.id] !== undefined
          ? dungeonPartyUlt[charTemplate.id]
          : 40;

        const equippedWeaponName = equippedWeapon ? equippedWeapon.name : '';

        list.push({
          id: charTemplate.id,
          role: charTemplate.role,
          name: charTemplate.name,
          element: charTemplate.element,
          weaponType: charTemplate.weaponType,
          level: charLvl,
          maxHp: baseHp,
          currentHp: startingHp,
          atk: baseAtk,
          def: baseDef,
          critRate: baseCritRate,
          critDmg: baseCritDmg,
          skillCooldownRemaining: 0,
          ultimateEnergy: startingUlt,
          ultimateMaxEnergy: 80,
          skills: charTemplate.skills,
          equippedWeaponName: equippedWeaponName,
          royalStacks: 0,
          widsithBuffTimer: 0,
          widsithCooldown: 0,
          widsithBuffAtk: 0,
          widsithBuffEle: 0,
          sacrificialCooldown: 0,
          swapBuffTimer: 0,
          swapBuffAtk: 0,
          swapBuffCooldown: 0,
          crescentPikeTimer: 0,
          debateClubTimer: 0,
          debateClubCd: 0,
          scepterBubbleCd: 0,
          spearDoubleCd: 0,
          favoniusCooldown: 0,
          cooldownReduction: artBonusCdReduction,
          energyRecharge: sharedBuild.finalEnergyRecharge + partyResonanceModifiers.energyRecharge,
          elementalMastery: sharedBuild.finalElementalMastery + partyResonanceModifiers.elementalMastery,
          elementalDamageBonus: sharedBuild.finalElementalDamageBonus,
          portraitLevel: pLvl,
          portraitNormalHitCount: 0,
          portraitUltimateTimer: 0,
          physicalDamageBonus: sharedBuild.weaponPhysicalDamagePercent,
        });
      }
    });

    startingPartyRef.current = list;
    if (list.length > 0) {
      const nextParty = reconcileCombatParty(loopStateRef.current.combatParty, list);
      loopStateRef.current.combatParty = nextParty;
      setCombatParty(nextParty);
      setActivePartyIndex(resolveActivePartyIndex(nextParty, previousActiveCharacterId));
    }
  }, [partyIds, characterLevels, characterEquippedWeapon, inventoryWeapons, inventoryArtifacts, characterEquippedArtifacts, dungeonMode, dungeonBuffs, dungeonPartyHp, dungeonPartyUlt, characterPortraits]);

  // Handle resizing observer
  useEffect(() => {
    if (containerRef.current) {
      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          const w = Math.max(1, Math.round(width));
          const h = Math.max(1, Math.round(height));
          setDimensions(prev => {
            if (prev.width === w && prev.height === h) {
              return prev;
            }
            return { width: w, height: h };
          });
        }
      });
      resizeObserver.observe(containerRef.current);
      return () => resizeObserver.disconnect();
    }
  }, [isMobile]);

// Keyboard binding trackers moved below trigger functions to satisfy block scope compilation rules

  // Spawn enemies by progressive Wave — procedurally generated, scales with wave number and dungeon depth
  const recordWave = (wave: number) => {
    const combatState = loopStateRef.current;
    if (combatState.storyMode || combatState.dungeonMode) return;
    onUpdateWaveRecord?.(
      combatState.isArtifactGrindMode ? 'artifact-grind' : 'endless-arena',
      wave,
      scoreRef.current,
    );
  };

  const triggerSpawnWave = (waveNum: number) => {
    waveResolvingRef.current = false;
    setWaveClearMessage(null);
    waveReceipt.current = emptyWaveReceipt();
    setWaveDrops([]);
    bossPhaseMilestonesRef.current.clear();
    damageFeedbackRef.current.clear();
    elementalChoreographyRef.current.clear();
    specialUltimateEffectsRef.current = clearSpecialUltimateEffects(specialUltimateEffectsRef.current);
    specialUltimateDamageEventsRef.current = [];
    HapticManager.stop();
    loopStateRef.current.currentWave = waveNum;
    setCurrentWave(waveNum);
    if (waveNum > 1) recordWave(waveNum);
    setIsGameOver(false);
    setIsPaused(false);
    if (waveNum === 1) {
      updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
      portraitCombatRef.current = createPortraitCombatState();
    }
    lastPlayerSkillRef.current = null;
    
    // Reposition player to the center of the world at wave start
    playerRef.current.x = WORLD_WIDTH / 2;
    playerRef.current.y = WORLD_HEIGHT / 2;
    
    const list: any[] = [];
    const centerX = WORLD_WIDTH / 2;
    const centerY = WORLD_HEIGHT / 2;

    const createRandomSlime = (id: string, scale: number) => {
      const tpl = getRandomEnemyVisualVariant(ENEMY_VISUAL_VARIANTS.slice(0, 7));
      const baseHp = 500 + Math.random() * 200;
      const hp = Math.round(baseHp * scale);
      const speed = 1.2 + Math.random() * 0.4;
      return applyEnemyArchetype({
        id,
        name: tpl.name,
        type: 'Normal' as const,
        color: tpl.color,
        x: centerX + (Math.random() - 0.5) * 800,
        y: centerY + (Math.random() - 0.5) * 800,
        radius: 23,
        hp,
        maxHp: hp,
        speed,
        activeElements: [] as ElementType[],
        telegraphTimer: 0,
        isFrozen: 0,
        burningTicks: 0
      });
    };

    const createRandomElite = (id: string, scale: number) => {
      const eliteTypes = [
        { name: 'Abyss Berserker', color: '#78350f', baseHp: 3500, radius: 36, speed: 1.0, telegraphType: 'circle' as const },
        { name: 'Abyss Channeler', color: '#0284c7', baseHp: 2800, radius: 35, speed: 0.9, telegraphType: 'line' as const },
        { name: 'Epoch Ruin Guard', color: '#4b5563', baseHp: 4500, radius: 40, speed: 1.1, telegraphType: (Math.random() > 0.5 ? 'circle' : 'line') as ('circle' | 'line') }
      ];
      const tpl = eliteTypes[Math.floor(Math.random() * eliteTypes.length)];
      const hp = Math.round(tpl.baseHp * scale);
      return applyEnemyArchetype({
        id,
        name: tpl.name,
        type: 'Elite' as const,
        color: tpl.color,
        x: centerX + (Math.random() - 0.5) * 900,
        y: centerY + (Math.random() - 0.5) * 900,
        radius: tpl.radius,
        hp,
        maxHp: hp,
        speed: tpl.speed,
        activeElements: [] as ElementType[],
        telegraphTimer: 0,
        telegraphType: tpl.telegraphType,
        isFrozen: 0,
        burningTicks: 0
      });
    };

    const spawnRandomBoss = (id: string, scale: number) => {
      const bossTpl = BOSS_TEMPLATES[Math.floor(Math.random() * BOSS_TEMPLATES.length)];
      const bossIdentity = getWorldBossIdentityForProfile(bossTpl.bossType);
      const hp = Math.round(bossTpl.maxHp * scale);
      return {
        id,
        name: bossIdentity.name,
        type: 'Boss' as const,
        bossType: bossTpl.bossType,
        bossIdentityId: bossIdentity.id,
        color: bossIdentity.color,
        x: centerX,
        y: centerY - 80,
        radius: bossTpl.radius,
        hp,
        maxHp: hp,
        speed: bossTpl.speed,
        activeElements: [] as ElementType[],
        telegraphTimer: 0,
        telegraphType: 'circle' as const,
        isFrozen: 0,
        burningTicks: 0,
        phase: 1,
        attackCooldown: 0
      };
    };

    if (storyMode && storyStageId) {
      const spec = getStageSpec(storyStageId, storyChoiceSelections);
      const modifier = getStoryModifier(storyStageId, storyChoiceSelections);
      const recommendedLvl = isHardMode ? spec.recommendedLevel + 20 : spec.recommendedLevel;
      const scaleMultiplier = 1 + (recommendedLvl - 1) * 0.12;

      spec.enemies.forEach((enemySpec, idx) => {
        const enemyId = `story_${storyStageId}_${idx}_${Date.now()}`;
        const hpMultiplier = enemySpec.type === 'Boss' ? 1 : modifier?.enemyHpMultiplier ?? 1;
        const speedMultiplier = enemySpec.type === 'Boss' ? 1 : modifier?.enemySpeedMultiplier ?? 1;
        if (enemySpec.type === 'Boss') {
          const bossTpl = BOSS_TEMPLATES.find(b => b.bossType === enemySpec.bossType) || BOSS_TEMPLATES[0];
          const bossIdentity = getBossIdentityForEnemy(enemySpec.name, bossTpl.bossType);
          const hp = Math.round(bossTpl.maxHp * scaleMultiplier);
          const boss = {
            id: enemyId,
            name: enemySpec.name.trim() || bossIdentity.name,
            type: 'Boss' as const,
            bossType: bossTpl.bossType,
            bossIdentityId: bossIdentity.id,
            color: bossIdentity.color,
            x: centerX,
            y: centerY - 80,
            radius: bossTpl.radius,
            hp,
            maxHp: hp,
            speed: bossTpl.speed,
            activeElements: [] as ElementType[],
            telegraphTimer: 0,
            telegraphType: 'circle' as const,
            isFrozen: 0,
            burningTicks: 0,
            phase: 1,
            attackCooldown: 0,
            campaignMechanicId: enemySpec.campaignMechanicId,
            campaignMechanicState: createCampaignBossMechanicState()
          };
          setBossMaxHp(boss.maxHp);
          setBossHp(boss.hp);
          setBossName(boss.name);
          list.push(boss);
          AetheriaAudioEngine.setBossFightActive(true);
        } else if (enemySpec.type === 'Elite') {
          const eliteTypes = [
            { name: 'Abyss Berserker', color: '#78350f', baseHp: 3500, radius: 36, speed: 1.0, telegraphType: 'circle' as const },
            { name: 'Abyss Channeler', color: '#0284c7', baseHp: 2800, radius: 35, speed: 0.9, telegraphType: 'line' as const },
            { name: 'Epoch Ruin Guard', color: '#4b5563', baseHp: 4500, radius: 40, speed: 1.1, telegraphType: 'circle' as const }
          ];
          const neutralName = sanitizeEnemyName(enemySpec.name);
          const tpl = eliteTypes.find(e => e.name === neutralName) || eliteTypes[0];
          const hp = Math.round(tpl.baseHp * scaleMultiplier * hpMultiplier);
          list.push(applyEnemyArchetype({
            id: enemyId,
            name: neutralName || tpl.name,
            type: 'Elite' as const,
            color: tpl.color,
            x: centerX + (Math.random() - 0.5) * 800,
            y: centerY + (Math.random() - 0.5) * 800,
            radius: tpl.radius,
            hp,
            maxHp: hp,
            speed: tpl.speed * speedMultiplier,
            activeElements: [] as ElementType[],
            telegraphTimer: 0,
            telegraphType: tpl.telegraphType,
            isFrozen: 0,
            burningTicks: 0
          }));
        } else {
          const tpl = getRandomEnemyVisualVariant(ENEMY_VISUAL_VARIANTS.slice(0, 7));
          const baseHp = 500 + Math.random() * 200;
          const hp = Math.round(baseHp * scaleMultiplier * hpMultiplier);
          const speed = (1.2 + Math.random() * 0.4) * speedMultiplier;
          list.push(applyEnemyArchetype({
            id: enemyId,
            name: sanitizeEnemyName(enemySpec.name) || tpl.name,
            type: 'Normal' as const,
            color: tpl.color,
            x: centerX + (Math.random() - 0.5) * 800,
            y: centerY + (Math.random() - 0.5) * 800,
            radius: 23,
            hp,
            maxHp: hp,
            speed,
            activeElements: [] as ElementType[],
            telegraphTimer: 0,
            isFrozen: 0,
            burningTicks: 0
          }));
        }
      });
      setBossHp(list.some(e => e.type === 'Boss') ? list.find(e => e.type === 'Boss').hp : null);
    } else if (dungeonMode && dungeonRoomType) {
      const scaleMultiplier = 1 + dungeonRoomIdx * 0.15;
      if (dungeonRoomType === 'boss') {
        const boss = spawnRandomBoss('dungeon_boss_' + Date.now(), scaleMultiplier);
        setBossMaxHp(boss.maxHp);
        setBossHp(boss.hp);
        setBossName(boss.name);
        list.push(boss);
        AetheriaAudioEngine.setBossFightActive(true);
      } else if (dungeonRoomType === 'elite') {
        const numElites = 2 + Math.floor(dungeonRoomIdx / 4);
        for (let i = 0; i < numElites; i++) {
          list.push(createRandomElite(`dungeon_elite_${i}_${Date.now()}`, scaleMultiplier));
        }
        const numSlimes = 1 + Math.floor(dungeonRoomIdx / 6);
        for (let i = 0; i < numSlimes; i++) {
          list.push(createRandomSlime(`dungeon_slime_${i}_${Date.now()}`, scaleMultiplier));
        }
        setBossHp(null);
      } else {
        const numSlimes = 4 + Math.floor(dungeonRoomIdx / 2);
        for (let i = 0; i < numSlimes; i++) {
          list.push(createRandomSlime(`dungeon_slime_${i}_${Date.now()}`, scaleMultiplier));
        }
        if (dungeonRoomIdx >= 4) {
          list.push(createRandomElite(`dungeon_elite_helper_${Date.now()}`, scaleMultiplier));
        }
        setBossHp(null);
      }
    } else {
      const { isArtifactGrindMode } = loopStateRef.current;
      const isGrindBossWave = isArtifactGrindMode && waveNum % 10 === 0;
      const isNormalBossWave = !isArtifactGrindMode && waveNum % 5 === 0;
      
      if (isGrindBossWave || isNormalBossWave) {
        const scaleMultiplier = Math.max(1, 1 + (waveNum - 5) * 0.25);
        const boss = spawnRandomBoss('world_boss_' + Date.now(), scaleMultiplier);
        setBossMaxHp(boss.maxHp);
        setBossHp(boss.hp);
        setBossName(boss.name);
        list.push(boss);
        AetheriaAudioEngine.setBossFightActive(true);
      } else {
        const themes = ['slimes', 'elites', 'mix'] as const;
        let theme: 'slimes' | 'elites' | 'mix' = 'mix';
        if (waveNum === 1) {
          theme = 'slimes';
        } else if (waveNum === 2) {
          theme = Math.random() > 0.5 ? 'slimes' : 'mix';
        } else {
          theme = themes[Math.floor(Math.random() * themes.length)];
        }
        
        const scaleMultiplier = 1 + (waveNum - 1) * 0.15;
        
        if (theme === 'slimes') {
          const numSlimes = 4 + Math.floor(waveNum / 2);
          for (let i = 0; i < numSlimes; i++) {
            list.push(createRandomSlime(`w${waveNum}_slime_${i}`, scaleMultiplier));
          }
        } else if (theme === 'elites') {
          const numElites = Math.min(4, 1 + Math.floor(waveNum / 3));
          for (let i = 0; i < numElites; i++) {
            list.push(createRandomElite(`w${waveNum}_elite_${i}`, scaleMultiplier));
          }
        } else {
          const numSlimes = Math.max(2, 3 + Math.floor(waveNum / 3));
          const numElites = Math.max(1, Math.floor(waveNum / 4));
          for (let i = 0; i < numSlimes; i++) {
            list.push(createRandomSlime(`w${waveNum}_mix_slime_${i}`, scaleMultiplier));
          }
          for (let i = 0; i < numElites; i++) {
            list.push(createRandomElite(`w${waveNum}_mix_elite_${i}`, scaleMultiplier));
          }
        }
        setBossHp(null);
      }
    }

    if (shouldSpawnRelicCarrier()) {
      const strongestNonBossHp = Math.max(
        0,
        ...list
          .filter(enemy => enemy.type !== 'Boss')
          .map(enemy => enemy.maxHp)
      );
      const relicHp = Math.max(650, Math.round((strongestNonBossHp || 1400) * 0.7));
      list.push(applyRelicCarrierArchetype({
        id: `relic_carrier_wave_${waveNum}`,
        name: 'Relic Carrier',
        type: 'Normal' as const,
        color: '#facc15',
        x: centerX + (Math.random() - 0.5) * 360,
        y: centerY + (Math.random() - 0.5) * 360,
        radius: 24,
        hp: relicHp,
        maxHp: relicHp,
        speed: 1.55,
        activeElements: [] as ElementType[],
        telegraphTimer: 0,
        isFrozen: 0,
        burningTicks: 0
      }));
    }

    enemiesRef.current = arrangeEnemyFormation(list, WORLD_WIDTH, WORLD_HEIGHT)
      .map(enemy => ({ ...enemy, statusEffects: [] as CombatStatusEffect[] }));
    enemiesRef.current.forEach(enemy => {
      if (enemy.type !== 'Boss' && enemy.archetypeId !== 'relic-carrier') {
        elementalChoreographyRef.current.entrance(enemy.x, enemy.y, enemy.color);
      }
    });
    const spawnedBoss = enemiesRef.current.find(enemy => enemy.type === 'Boss');
    if (spawnedBoss) {
      const bossIdentity = getBossIdentityForEnemy(spawnedBoss.name, spawnedBoss.bossType);
      setBossArrival(bossIdentity);
      cameraDirectorRef.current.triggerBossIntro(
        spawnedBoss.x,
        spawnedBoss.y,
        getBossFramingRadius(spawnedBoss.radius, bossIdentity.visualKind),
      );
    } else setBossArrival(null);
    shardsRef.current = [];
    particlesRef.current = [];
    bossProjectilesRef.current = [];
    hasRevivedRef.current = false;
    rollAetherEchoForWave();
  };

  // Run on startup to spawn correct wave/dungeon enemies once battle starts
  // triggerSpawnWave internally handles dungeonMode + dungeonRoomType branching
  useLayoutEffect(() => {
    if (castTimeline.pending) {
      castTimeline.clear();
      setIsUltCutsceneActive(false);
      setActiveUltCutscene(null);
      setSpecialUltPresentation(null);
      setTimeDisordered(0);
      AetheriaAudioEngine.stopSpecialUltimateTheme(false);
    }
    if (!battleStarted) return;
    triggerSpawnWave(1);
  }, [battleStarted, dungeonMode, dungeonRoomIdx, dungeonRoomType, storyMode, storyStageId, storyChoiceSelections, isHardMode]);

  // Entering the field includes deployment and fallback, not just a manual swap.
  useLayoutEffect(() => {
    const member = loopStateRef.current.activeChar;
    if (!battleStarted || !member || member.currentHp <= 0 || (member.widsithCooldown ?? 0) > 0) return;
    const effect = resolveWeaponEffect(member.equippedWeaponName);
    if (effect?.id !== 'widsith') return;

    const atkSong = Math.random() < 0.5;
    const atk = atkSong ? (effect.widsithAtkPercent ?? 0) : 0;
    const elemental = atkSong ? 0 : (effect.widsithElementalPercent ?? 0);
    setCombatParty(party => party.map(c => c.id !== member.id ? c : {
      ...c,
      widsithBuffTimer: (effect.widsithDurationSeconds ?? 0) * 60,
      widsithCooldown: (effect.widsithCooldownSeconds ?? 0) * 60,
      widsithBuffAtk: atk,
      widsithBuffEle: elemental,
    }));
    const { x, y } = playerRef.current;
    spawnTextRef.current(x, y - 55, `WIDSITH: ${atkSong ? 'ATK' : 'ELEMENTAL'} +${Math.round((atk || elemental) * 100)}%`,
      atkSong ? '#facc15' : '#c084fc', 12, true);
  }, [battleStarted, activeChar?.id]);

  // A wave delay belongs to this arena only; never resume a paused or replaced battle.
  useEffect(() => {
    if (!waveClearMessage || !battleStarted || isPaused || countdownValue !== null || isGameOver || storyMode || dungeonMode) return;
    const timeout = setTimeout(() => deferredCombatRef.current.triggerSpawnWave(currentWave + 1), 2200);
    return () => clearTimeout(timeout);
  }, [waveClearMessage, currentWave, battleStarted, isPaused, countdownValue, isGameOver, storyMode, dungeonMode]);

  const getActionMember = (index?: number) => getCombatActionMember<CombatCharacter>(loopStateRef.current, index);

  const swapPartyIndex = (idx: number) => {
    const { combatParty: currentParty, activePartyIndex: currentPartyIndex } = loopStateRef.current;
    const swapped = getActionMember(idx);
    if (!swapped || idx === currentPartyIndex) return;
    combatActionQueueRef.current = clearCombatActionQueue();
    attackAnticipationRef.current = null;
    skillAnticipationRef.current = null;
    setActivePartyIndex(idx);
    const echo = activeAetherEchoRef.current;
    if (echo) {
      const nextEcho = {
        ...echo,
        characterId: swapped.id,
        characterName: swapped.name,
        element: swapped.element
      };
      setWaveAetherEcho(nextEcho);
      spawnAetherEchoPulse(`Echo Swap: ${swapped.name}`, nextEcho, 10);
    }

    const px = playerRef.current.x;
    const py = playerRef.current.y;
    elementalChoreographyRef.current.handoff(currentParty[currentPartyIndex].element, swapped.element, px, py);

    // Swapping trigger Resonance reaction check
    spawnFloatingDamageText(px, py - 40, `SWAP: ${swapped.name}!`, getElementColorHex(swapped.element), 13);

    // Weapon Swapping passive triggers
    setCombatParty(pList => pList.map((c, i) => {
      let charObj = { ...c };
      
      // If this is the incoming character
      if (i === idx) {
        // Thrilling Tales swap-out bonus: the centralized definition controls value and duration.
        const outgoing = pList[currentPartyIndex];
        const outgoingWeaponEffect = resolveWeaponEffect(outgoing?.equippedWeaponName);
        if (outgoingWeaponEffect?.id === 'thrilling-tales') {
          if (!outgoing.swapBuffCooldown || outgoing.swapBuffCooldown <= 0) {
            charObj.swapBuffTimer = (outgoingWeaponEffect.swapDurationSeconds || 0) * 60;
            charObj.swapBuffAtk = outgoingWeaponEffect.swapAtkPercent || 0;
            spawnFloatingDamageText(px, py - 65, `HERITAGE: ATK +${Math.round((outgoingWeaponEffect.swapAtkPercent || 0) * 100)}%`, '#60a5fa', 11, true);
          }
        }
      }

      // If this is the outgoing character
      if (i === currentPartyIndex) {
        const outgoingEffect = resolveWeaponEffect(charObj.equippedWeaponName);
        if (outgoingEffect?.id === 'thrilling-tales') {
          if (!charObj.swapBuffCooldown || charObj.swapBuffCooldown <= 0) {
            charObj.swapBuffCooldown = (outgoingEffect.swapCooldownSeconds || 0) * 60;
          }
        }
      }

      return charObj;
    }));
  };

  const isPlayerInsidePendingEnemyStrike = (enemy: any) => {
    if (enemy.hp <= 0) return false;
    if (enemy.archetypeId === 'stalker') {
      const strikeFrames = enemy.archetypeState?.strikeFrames ?? 0;
      return strikeFrames > 0 && strikeFrames <= DODGE_WINDOW_FRAMES
        && Math.hypot(playerRef.current.x - enemy.x, playerRef.current.y - enemy.y) < 105;
    }
    if (enemy.isFrozen > 0 || isTargetStunned(enemy.statusEffects ?? [])) return false;
    if (enemy.telegraphTimer < 115 - DODGE_WINDOW_FRAMES || enemy.telegraphTimer >= 115) return false;
    const dmgDist = Math.hypot(playerRef.current.x - enemy.x, playerRef.current.y - enemy.y);
    return dmgDist < 60;
  };

  const isPlayerInsidePendingHazard = (hazard: any) => {
    if (!hazard) return false;
    if (
      hazard.type !== 'meteor_warning'
      && hazard.type !== 'lightning_strike_warning'
      && hazard.type !== 'archetype_artillery_warning'
      && hazard.type !== 'archetype_mimic_warning'
      && hazard.type !== 'campaign_boss_warning'
    ) return false;
    if (hazard.timer <= 0 || hazard.timer > DODGE_WINDOW_FRAMES) return false;
    const distance = Math.hypot(
      playerRef.current.x - hazard.x,
      playerRef.current.y - hazard.y,
    );
    return distance < hazard.radius && (hazard.innerRadius === undefined || distance > hazard.innerRadius);
  };

  const hasPerfectDodgeThreat = () => {
    if (enemiesRef.current.some(isPlayerInsidePendingEnemyStrike)) return true;
    if (bossProjectilesRef.current.some(isPlayerInsidePendingHazard)) return true;
    const lightningWarning = lightningWarningRef.current;
    if (lightningWarning && lightningWarning.timer <= DODGE_WINDOW_FRAMES) {
      return Math.hypot(playerRef.current.x - lightningWarning.x, playerRef.current.y - lightningWarning.y) < 45 + playerRef.current.radius;
    }
    return false;
  };

  const triggerDodgeDash = () => {
    const currentActiveChar = getActionMember();
    if (!currentActiveChar || dodgeCdRef.current > 0) return;
    
    // Stamina sprint requirement: dash costs 20 stamina
    if (staminaRef.current < 20) {
      spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 45, '⚠️ EXHAUSTED: NEED STAMINA!', '#ef4444', 11);
      return;
    }
    staminaRef.current = Math.max(0, staminaRef.current - 20);
    setStamina(Math.round(staminaRef.current));

    // Set cooldown (reduce by 30% if Zephyr Pace is active in Dungeon)
    const baseCd = (loopStateRef.current.dungeonMode && loopStateRef.current.dungeonBuffs.includes('Zephyr Pace') ? 0.7 : 1.0) *
      getWeatherDodgeCooldownMultiplier(weatherRef.current);
    dodgeCdRef.current = baseCd;
    setDodgeCd(baseCd);

    setIsDashing(true);
    perfectDodgeWindowRef.current = DODGE_WINDOW_FRAMES;
    // Check the position being evaded before moving out of the warning.
    if (hasPerfectDodgeThreat()) triggerPerfectDodge();
    if (currentActiveChar.id === 'veyra') {
      dispatchPortraitEvent({
        kind: 'veyra-dodge', characterId: 'veyra', portraitLevel: currentActiveChar.portraitLevel ?? 0
      });
    }
    
    // Play SFX
    AetheriaAudioEngine.playDodge();

    // Propel player forward even if standing still!
    const dirX = playerRef.current.lastDirX;
    const dirY = playerRef.current.lastDirY;
    const dashDistance = 85;
    cameraDirectorRef.current.triggerDash(dirX, dirY);

    // Move player position immediate/slide in facing direction
    playerRef.current.x = Math.max(25, Math.min(WORLD_WIDTH - 25, playerRef.current.x + dirX * dashDistance));
    playerRef.current.y = Math.max(25, Math.min(WORLD_HEIGHT - 25, playerRef.current.y + dirY * dashDistance));

    // Push gorgeous visual wind/trail particles
    for (let i = 0; i < 18; i++) {
      const part = new CombatParticle(
        playerRef.current.x - dirX * (Math.random() * 40),
        playerRef.current.y - dirY * (Math.random() * 40),
        '#cbd5e1',
        2.2
      );
      part.vx = -dirX * 2 + (Math.random() - 0.5) * 2;
      part.vy = -dirY * 2 + (Math.random() - 0.5) * 2;
      particlesRef.current.push(part);
    }

    const echo = activeAetherEchoRef.current;
    if (echo) {
      spawnAetherEchoPulse('Echo Dodge', echo, 10);
    }

  };

  // Later hits in this frame need the new HP and energy before React commits.
  // Only queue a pure update: React may replay it, even for a lethal hit.
  const updateLiveParty = (change: (c: CombatCharacter, index: number) => CombatCharacter) => {
    const state = loopStateRef.current;
    state.combatParty = state.combatParty.map(change);
    state.activeChar = state.combatParty[state.activePartyIndex] ?? null;
    setCombatParty(party => party.map(change));
  };

  const updateEnergy = (nextEnergy: (c: CombatCharacter) => number) => {
    updateLiveParty(c => {
      const ultimateEnergy = Math.max(0, Math.min(c.ultimateMaxEnergy, nextEnergy(c)));
      return ultimateEnergy === c.ultimateEnergy ? c : { ...c, ultimateEnergy };
    });
  };

  const grantEnergy = (id: string, amount: number) => {
    updateEnergy(c => c.id === id ? c.ultimateEnergy + amount : c.ultimateEnergy);
  };

  const grantAttackEnergy = (character: CombatCharacter, amount: number) => {
    const { dungeonMode, dungeonBuffs } = loopStateRef.current;
    const matrix = dungeonMode && dungeonBuffs.includes('Recharge Matrix') ? 1.5 : 1;
    grantEnergy(character.id, amount * matrix * (1 + (character.energyRecharge ?? 0)) * getWeatherEnergyMultiplier(weatherRef.current));
  };

  const triggerPerfectDodge = () => {
    if (perfectDodgeCooldownRef.current > 0) return false;
    const { activePartyIndex: currentPartyIndex } = loopStateRef.current;
    perfectDodgeCooldownRef.current = 24;
    perfectDodgeDamageBuffRef.current = 1;
    setPerfectDodgeTriggered(true);
    setPerfectDodgeFlash(true);
    setTimeDisordered(t => Math.max(t, 30)); // about 0.5s at 60fps
    onIncrementStat('perfectDodges');

    // Play SFX
    AetheriaAudioEngine.playWaveClear();

    // Reward a small ultimate charge and empower the next player hit.
    grantEnergy(loopStateRef.current.combatParty[currentPartyIndex].id, 10);

    // Alert floats
    const px = playerRef.current.x;
    const py = playerRef.current.y;
    spawnFloatingDamageText(px, py - 88, 'PERFECT DODGE', '#bfdbfe', 16, true);
    spawnFloatingDamageText(px, py - 44, '+10 ULT ENERGY / NEXT HIT +50%', '#60a5fa', 11);
    if (screenShakeEnabled) {
      shakeRef.current.intensity = 7;
    }
    setTimeout(() => setPerfectDodgeFlash(false), 180);

    setTimeout(() => {
      setPerfectDodgeTriggered(false);
    }, 700);
    return true;
  };

  const triggerParryBlock = (held = true) => {
    if (!getActionMember() || parryCdRef.current > 0) return;

    // Set 1.0 second cooldown
    parryCdRef.current = 1.0;
    setParryCd(1.0);

    parryHeldRef.current = held;
    parryTapTimeRef.current = TAP_PARRY_SECONDS;
    loopStateRef.current.isParrying = true;
    setIsParrying(true);
    
    // Play SFX
    AetheriaAudioEngine.playParry();
  };

  const releaseParry = (immediate = false) => {
    parryHeldRef.current = false;
    if (immediate) parryTapTimeRef.current = 0;
    if (!parryTapTimeRef.current) {
      loopStateRef.current.isParrying = false;
      setIsParrying(false);
    }
  };

  const healFromSkill = (ratio: number, ticks: number, targetIndex?: number) => {
    const strength = ratio * getWeatherHealingMultiplier(weatherRef.current);
    updateLiveParty((c, i) => {
      if ((targetIndex !== undefined && i !== targetIndex) || c.currentHp <= 0 || c.currentHp >= c.maxHp) return c;
      const amount = Math.round(c.maxHp * strength) * ticks;
      return { ...c, currentHp: Math.min(c.maxHp, c.currentHp + amount) };
    });
  };

  const newShieldHp = (amount: number) => {
    const { shieldStrength } = getPartyResonanceModifiers(loopStateRef.current.activeResonances);
    return Math.round(amount * (1 + shieldStrength));
  };

  const replacePersonalShield = (element: ElementType | null, weight: number) => {
    // A magma pulse belongs to this shield, not to the hero or to later Pyro shards.
    const state = partyEffectsRef.current;
    if (state.effects.some(effect => effect.sourceCharacterId === 'ignis')) {
      updatePartyEffects({ ...state, effects: state.effects.filter(effect => effect.sourceCharacterId !== 'ignis') });
    }
    loopStateRef.current.shieldWeight = weight;
    setShieldWeight(weight);
    setShieldActive(element);
  };

  const resolveElementalSkill = (action: QueuedCombatAction) => {
    const { combatParty: currentParty, activePartyIndex: currentPartyIndex } = loopStateRef.current;
    const currentActiveChar = currentParty[currentPartyIndex] || null;
    if (!currentActiveChar) return;
    if (currentActiveChar.id !== action.characterId || currentActiveChar.currentHp <= 0) return;

    const isRaijinRecast = currentActiveChar.id === 'raijin'
      && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 3)
      && portraitCombatRef.current.raijinSkillRecastAvailable
      && portraitCombatRef.current.raijinSkillRecastWindow > 0;
    if (currentActiveChar.skillCooldownRemaining > 0 && !isRaijinRecast) {
      // Feedback for skill on cooldown
      const px = playerRef.current.x;
      const py = playerRef.current.y;
      textsRef.current.push(new FloatingDamageText(
        px,
        py - 55,
        `⚠️ COOLDOWN: ${Math.ceil(currentActiveChar.skillCooldownRemaining)}s`,
        '#ef4444',
        13
      ));
      AetheriaAudioEngine.playClick();
      return;
    }

    skillAnticipationRef.current = null;
    // Play SFX
    AetheriaAudioEngine.playSkill();

    const px = playerRef.current.x;
    const py = playerRef.current.y;
    const pColor = getElementColorHex(currentActiveChar.element);
    const skillKit = getCharacterKit(currentActiveChar.id);
    const skillDealsDirectDamage = skillKit?.skill.directDamage ?? true;
    const skillReactionContext = createReactionContext('elemental-skill', skillDealsDirectDamage);
    const weaponEffect = resolveWeaponEffect(currentActiveChar.equippedWeaponName);
    // Each hit can roll, but the cast commits the reset and weapon lockout together.
    let sacrificialReset = false;
    const hitWithSkill = (enemy: any, multiplier: number) => {
      applySkillDamage(
        enemy,
        getStatScaledAttackDamage(currentActiveChar.atk, currentActiveChar.skills.skill.damageMultiplier, multiplier),
        currentActiveChar.element,
        skillReactionContext
      );
      if (!sacrificialReset && weaponEffect?.sacrificialChance && (currentActiveChar.sacrificialCooldown ?? 0) <= 0
        && Math.random() < weaponEffect.sacrificialChance) {
        sacrificialReset = true;
        spawnTextRef.current(px, py - 45, '🔄 SACRIFICIAL RESET!', '#38bdf8', 12, true);
      }
    };
    lastPlayerSkillRef.current = {
      name: currentActiveChar.skills.skill.name,
      element: currentActiveChar.element,
      damage: Math.max(120, Math.round(currentActiveChar.atk * currentActiveChar.skills.skill.damageMultiplier * 0.22))
    };

    // Dynamic Skill animations and radial hit registration
    for (let i = 0; i < 35; i++) {
      particlesRef.current.push(new CombatParticle(px, py, pColor, 4));
    }

    spawnFloatingDamageText(px, py - 55, `Skill: ${currentActiveChar.skills.skill.name}!`, pColor, 14);

    const shieldEffect = skillKit ? getKitEffect(skillKit.skill, 'party-shield') : undefined;
    if (shieldEffect?.kind === 'party-shield') {
      const shieldCap = currentActiveChar.id === 'maelis' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 3)
        ? 4000
        : shieldEffect.cap;
      partyEffectsRef.current = addMaelisShield(partyEffectsRef.current, newShieldHp(shieldEffect.amount), shieldCap);
      setPartyEffectRevision(revision => revision + 1);
      spawnFloatingDamageText(px, py - 78, `PARTY SHIELD ${partyEffectsRef.current.shield?.currentHp}/${shieldCap}`, '#4ade80', 13, true);
    }

    if (currentActiveChar.id === 'chloe' || currentActiveChar.id === 'marina') {
      healFromSkill(currentActiveChar.id === 'chloe' ? 0.05 : 0.06, 1, currentPartyIndex);
    } else if (currentActiveChar.id === 'flora') {
      updatePartyEffects({ ...partyEffectsRef.current, floraHealingRemaining: 3 });
    } else if (currentActiveChar.id === 'ignis' || currentActiveChar.id === 'brock') {
      const magma = currentActiveChar.id === 'ignis';
      const amount = newShieldHp(currentActiveChar.maxHp * (magma ? 0.10 : 0.06));
      if (amount >= loopStateRef.current.shieldWeight) {
        replacePersonalShield(currentActiveChar.element, amount);
        if (magma) {
          updatePartyEffects(addPeriodicField(partyEffectsRef.current, {
            sourceCharacterId: 'ignis', x: px, y: py, radius: 150, duration: Number.POSITIVE_INFINITY,
            snapshotAtk: currentActiveChar.atk, attackMultiplier: 0.2, tickInterval: 2
          }));
        }
      }
    } else if (currentActiveChar.id === 'goliath') {
      const shieldMultiplier = isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 2) ? 1.2 : 1;
      const goliathShield = newShieldHp(currentActiveChar.def * 4 * shieldMultiplier);
      replacePersonalShield('Geo', Math.max(loopStateRef.current.shieldWeight, goliathShield));
      spawnFloatingDamageText(px, py - 78, `OBSIDIAN AEGIS ${goliathShield}`, '#fbbf24', 13, true);
    }

    const zephyrBounceRange = currentActiveChar.id === 'zephyr'
      && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 1)
      ? 1.5
      : 1;
    const skillRadius = skillKit?.skill.shape === 'full-aoe'
      ? Number.POSITIVE_INFINITY
      : 150 * (skillKit?.skill.rangeMultiplier ?? 1) * zephyrBounceRange;
    let portraitSkillEventResolved = false;
    if (skillDealsDirectDamage) {
      enemiesRef.current.forEach(enemy => {
        if (enemy.hp <= 0) return;
        const dist = Math.hypot(enemy.x - px, enemy.y - py);
        if (dist >= skillRadius + enemy.radius) return;

        let skillDamageMultiplier = 1;
        if (currentActiveChar.id === 'zephyr' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 3)) {
          skillDamageMultiplier *= 1 + Math.min(4, portraitCombatRef.current.zephyrRecordedElements.length) * 0.1;
        }
        if (isRaijinRecast) skillDamageMultiplier *= 0.8;
        hitWithSkill(enemy, skillDamageMultiplier);
        if (currentActiveChar.id === 'verdant' && enemy.hp > 0) {
          const duration = 2 * getReactionFieldModifiers(partyEffectsRef.current, enemy.x, enemy.y).crowdControlDurationMultiplier;
          enemy.statusEffects = applyCombatStatus(enemy.statusEffects ?? [], {
            id: 'root:verdant:skill', type: 'root', sourceCharacterId: 'verdant', sourceAbility: 'skill',
            duration, remainingDuration: duration, strength: 1, stackBehavior: 'refresh', visualKind: 'rooted'
          }, getEnemyTargetClass(enemy)).statuses;
        }
        skillKit?.skill.effects.forEach(effect => {
          if (effect.kind !== 'party-shield') {
            applyKitStatusEffect(enemy, effect, currentActiveChar.id, 'skill', currentActiveChar.atk);
          }
        });

        if (!portraitSkillEventResolved && currentActiveChar.id === 'lyra') {
          portraitSkillEventResolved = true;
          dispatchPortraitEvent({
            kind: 'lyra-skill', characterId: 'lyra', portraitLevel: currentActiveChar.portraitLevel ?? 0,
            targetId: String(enemy.id), targetIsFrozen: enemy.isFrozen > 0
          }, enemy);
        } else if (!portraitSkillEventResolved && currentActiveChar.id === 'goliath') {
          portraitSkillEventResolved = true;
          dispatchPortraitEvent({
            kind: 'goliath-skill', characterId: 'goliath', portraitLevel: currentActiveChar.portraitLevel ?? 0
          }, enemy);
        } else if (!portraitSkillEventResolved && currentActiveChar.id === 'raijin') {
          portraitSkillEventResolved = true;
          dispatchPortraitEvent({
            kind: 'raijin-skill', characterId: 'raijin', portraitLevel: currentActiveChar.portraitLevel ?? 0,
            targetId: String(enemy.id)
          }, enemy);
        }
      });
    }
    if (!portraitSkillEventResolved && currentActiveChar.id === 'raijin') {
      dispatchPortraitEvent({
        kind: 'raijin-skill', characterId: 'raijin', portraitLevel: currentActiveChar.portraitLevel ?? 0
      });
    }

    if (currentActiveChar.id === 'lyra' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 3)) {
      updatePartyEffects(addPeriodicField(partyEffectsRef.current, {
        sourceCharacterId: 'lyra', x: px, y: py, radius: 260, duration: 4,
        snapshotAtk: currentActiveChar.atk, attackMultiplier: 0.6, tickInterval: 1
      }));
    }

    const echo = activeAetherEchoRef.current;
    if (echo && skillDealsDirectDamage) {
      const echoPos = getAetherEchoPosition();
      spawnAetherEchoPulse(`Echo Skill x${echo.damageMultiplier}`, echo, 11);
      enemiesRef.current.forEach(enemy => {
        if (enemy.hp <= 0) return;
        const dx = enemy.x - echoPos.x;
        const dy = enemy.y - echoPos.y;
        const dist = Math.hypot(dx, dy);

        if (dist < skillRadius + enemy.radius) {
          hitWithSkill(enemy, echo.damageMultiplier);
          spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 35, `ECHO x${echo.damageMultiplier}`, echo.auraColor, 10, echo.rarity === 'Legendary');
        }
      });
    }

    // Reset skill cooldowns
    grantAttackEnergy(currentActiveChar, 25);
    setCombatParty(pList => pList.map((c, i) => {
      if (i === currentPartyIndex) {
        const has2Electro = loopStateRef.current.activeResonances.some(r => r.key === 'electro');
        const has2Anemo = loopStateRef.current.activeResonances.some(r => r.key === 'anemo');

        let cdMultiplier = 1.0;
        if (has2Electro) cdMultiplier *= 0.80;
        if (has2Anemo) cdMultiplier *= 0.85;
        if (weaponEffect?.skillCooldownReduction) cdMultiplier *= (1 - weaponEffect.skillCooldownReduction);
        if (c.cooldownReduction) cdMultiplier *= (1 - c.cooldownReduction);

        const portraitCooldownReduction = isPortraitTierActive(c.portraitLevel ?? 0, 3)
          ? c.id === 'aurelia' || c.id === 'kaelen' || c.id === 'maelis' || c.id === 'veyra' || c.id === 'zephyr' || c.id === 'goliath'
            ? 2
            : c.id === 'lyra' ? 1.5 : 0
          : 0;
        const roleAdjustedCooldown = getRoleAdjustedCooldown(c.skills.skill.cooldown, c.role ?? 'sub-dps', 'skill');
        const skillCdMax = Math.max(0, roleAdjustedCooldown * cdMultiplier - portraitCooldownReduction);

        let debateTimerVal = c.debateClubTimer || 0;
        if (weaponEffect?.id === 'debate-club') {
          debateTimerVal = (weaponEffect.aoeProcDurationSeconds || 0) * 60;
        }

        return { 
          ...c, 
          skillCooldownRemaining: sacrificialReset ? 0 : skillCdMax,
          sacrificialCooldown: sacrificialReset ? (weaponEffect?.sacrificialCooldownSeconds ?? 0) * 60 : c.sacrificialCooldown,
          debateClubTimer: debateTimerVal,
        };
      }
      return c;
    }));
  };

  const triggerElementalSkill = () => {
    const currentActiveChar = getActionMember();
    if (!currentActiveChar) return;
    const isRaijinRecast = currentActiveChar.id === 'raijin'
      && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 3)
      && portraitCombatRef.current.raijinSkillRecastAvailable
      && portraitCombatRef.current.raijinSkillRecastWindow > 0;
    if (currentActiveChar.skillCooldownRemaining > 0 && !isRaijinRecast) {
      spawnTextRef.current(
        playerRef.current.x,
        playerRef.current.y - 55,
        `COOLDOWN: ${Math.ceil(currentActiveChar.skillCooldownRemaining)}s`,
        '#ef4444',
        13,
      );
      AetheriaAudioEngine.playClick();
      return;
    }
    if (combatActionQueueRef.current.actions.some(action => (
      action.kind === 'elemental-skill' && action.characterId === currentActiveChar.id
    ))) return;

    skillAnticipationRef.current = {
      remainingMs: 70,
      color: getElementColorHex(currentActiveChar.element),
    };
    combatActionSequenceRef.current += 1;
    combatActionQueueRef.current = enqueueCombatAction(combatActionQueueRef.current, {
      id: `skill-${combatActionSequenceRef.current}`,
      kind: 'elemental-skill',
      characterId: currentActiveChar.id,
      remainingMs: 70,
      direction: { x: playerRef.current.lastDirX, y: playerRef.current.lastDirY },
    });
  };

  const triggerUltimate = () => {
    if (specialUltPresentation || loopStateRef.current.isUltCutsceneActive) return;
    if (!enemiesRef.current.some(enemy => enemy.hp > 0)) return;

    const currentActiveChar = getActionMember();
    if (!currentActiveChar) return;

    if (currentActiveChar.ultimateEnergy < currentActiveChar.ultimateMaxEnergy) {
      // Feedback for ultimate not ready yet
      const px = playerRef.current.x;
      const py = playerRef.current.y;
      spawnFloatingDamageText(
        px,
        py - 55,
        `⚠️ ENERGY LEVEL: ${Math.round(currentActiveChar.ultimateEnergy)}/${currentActiveChar.ultimateMaxEnergy} (Swing to charge!)`,
        '#f59e0b',
        12
      );
      AetheriaAudioEngine.playClick();
      return;
    }

    // Enter Ultimate Cutscene mode unless the player disabled gameplay cutscenes.
    if (!disableGameplayCutscenes) {
      setIsUltCutsceneActive(true);
      setActiveUltCutscene(currentActiveChar);
    }

    // Play SFX
    AetheriaAudioEngine.playUltimate();

    // Reset energy immediately to prevent double cast
    updateEnergy(c => c.id === currentActiveChar.id ? 0 : c.ultimateEnergy);

    const resolveUltimateImpact = () => {
      const { applySkillDamage, applyKitStatusEffect, dispatchPortraitEvent } = deferredCombatRef.current;
      setIsUltCutsceneActive(false);
      setActiveUltCutscene(null);

      const px = playerRef.current.x;
      const py = playerRef.current.y;
      const pColor = getElementColorHex(currentActiveChar.element);
      const burstReactionContext = createReactionContext('elemental-burst', true);
      const burstKit = getCharacterKit(currentActiveChar.id);
      const largeExplosion = burstKit ? getKitEffect(burstKit.burst, 'large-explosion') : undefined;
      const burstRadius = largeExplosion ? 650 : Number.POSITIVE_INFINITY;

      // Massive cinematic circle lines
      for (let i = 0; i < 70; i++) {
         const part = new CombatParticle(px, py, pColor, 5);
         part.vx *= 2.5;
         part.vy *= 2.5;
         particlesRef.current.push(part);
      }

      spawnFloatingDamageText(px, py - 70, `💥 CELESTIAL ULTIMATE: ${currentActiveChar.skills.ultimate.name}! 💥`, '#fca5a5', 18, true);

      // Trigger powerful screen shake on ultimate cast!
      if (screenShakeEnabled) {
        shakeRef.current.intensity = 18;
        shakeRef.current.x = (Math.random() - 0.5) * 18;
        shakeRef.current.y = (Math.random() - 0.5) * 18;
        const arenaEl = document.getElementById('combat-arena-container');
        if (arenaEl) {
          arenaEl.classList.add('animate-shake');
          setTimeout(() => arenaEl.classList.remove('animate-shake'), 400);
        }
      }

      // Mega damage across all targets
      enemiesRef.current.forEach(enemy => {
         if (enemy.hp <= 0) return;
         if (Math.hypot(enemy.x - px, enemy.y - py) >= burstRadius + enemy.radius) return;
         let portraitBurstMultiplier = 1;
         if (isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5)) {
           if (currentActiveChar.id === 'aurelia') portraitBurstMultiplier = 1.25;
           if (currentActiveChar.id === 'lyra') portraitBurstMultiplier = 1.30;
         }
         applySkillDamage(enemy, getStatScaledAttackDamage(
           currentActiveChar.atk,
           currentActiveChar.skills.ultimate.damageMultiplier,
           portraitBurstMultiplier
         ), currentActiveChar.element, burstReactionContext, true, false);
         burstKit?.burst.effects.forEach(effect => {
           applyKitStatusEffect(enemy, effect, currentActiveChar.id, 'burst', currentActiveChar.atk);
         });
         if (currentActiveChar.id === 'kaelen' && enemy.type !== 'Boss') {
           dispatchPortraitEvent({
             kind: 'kaelen-control', characterId: 'kaelen', portraitLevel: currentActiveChar.portraitLevel ?? 0,
             targetId: String(enemy.id)
           }, enemy);
         }
         if (currentActiveChar.id === 'lyra' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5)) {
           enemy.lyraCryoVulnerabilityTimer = 10;
           enemy.lyraCryoVulnerabilityMultiplier = 1.12;
         }
      });

      const echo = activeAetherEchoRef.current;
      if (echo) {
        spawnAetherEchoPulse(`Echo Ultimate x${echo.damageMultiplier}`, echo, echo.rarity === 'Legendary' ? 13 : 11);
        enemiesRef.current.forEach(enemy => {
          if (enemy.hp <= 0) return;
          if (Math.hypot(enemy.x - px, enemy.y - py) >= burstRadius + enemy.radius) return;
          applySkillDamage(enemy, getStatScaledAttackDamage(currentActiveChar.atk, currentActiveChar.skills.ultimate.damageMultiplier, echo.damageMultiplier), currentActiveChar.element, burstReactionContext, true, false);
          spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 45, `ECHO ULT x${echo.damageMultiplier}`, echo.auraColor, 11, echo.rarity === 'Legendary');
        });
      }

      burstKit?.burst.effects.forEach(effect => {
        if (effect.kind === 'whirlpool') {
          const kaelenP5 = currentActiveChar.id === 'kaelen' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5);
          partyEffectsRef.current = addWhirlpool(partyEffectsRef.current, { x: px, y: py }, {
            duration: effect.duration + (kaelenP5 ? 1 : 0),
            snapshotAtk: currentActiveChar.atk,
            endDamageMultiplier: kaelenP5 ? 1.5 : undefined
          });
        } else if (effect.kind === 'reaction-field') {
          const maelisP5 = currentActiveChar.id === 'maelis' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5);
          partyEffectsRef.current = addReactionField(partyEffectsRef.current, { x: px, y: py }, {
            duration: maelisP5 ? 18 : effect.duration,
            enemyDamageMultiplier: maelisP5 ? 0.75 : 1 - effect.damageDown,
            reactionMultiplier: effect.reactionMultiplier,
            crowdControlDurationMultiplier: effect.crowdControlDurationMultiplier
          });
        } else if (effect.kind === 'dominion-field') {
          const veyraP5 = currentActiveChar.id === 'veyra' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5);
          partyEffectsRef.current = activateVeyraDominion(partyEffectsRef.current, {
            x: px,
            y: py,
            snapshotAtk: currentActiveChar.atk,
            duration: veyraP5 ? 12.5 : effect.duration,
            fieldAttackMultiplier: veyraP5 ? 1.25 : effect.fieldAttackMultiplier,
            fieldTickInterval: effect.fieldTickInterval
          });
        }
      });
      if (currentActiveChar.id === 'zephyr') {
        const zephyrP5 = isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5);
        updatePartyEffects(addPeriodicField(partyEffectsRef.current, {
          sourceCharacterId: 'zephyr', x: px, y: py, radius: 420,
          duration: zephyrP5 ? 9 : 6, snapshotAtk: currentActiveChar.atk,
          attackMultiplier: 0.55, tickInterval: 1
        }));
        if (zephyrP5) {
          const absorbedElement = portraitCombatRef.current.zephyrRecordedElements[0];
          if (absorbedElement) enemiesRef.current.forEach(enemy => {
            enemy.zephyrResistanceElement = absorbedElement;
            enemy.zephyrResistanceTimer = 9;
          });
        }
      } else if (currentActiveChar.id === 'goliath' && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5)) {
        updatePartyEffects(addPeriodicField(partyEffectsRef.current, {
          sourceCharacterId: 'goliath', x: px, y: py, radius: 360,
          duration: 4, snapshotAtk: currentActiveChar.def,
          attackMultiplier: 0.65, tickInterval: 1
        }));
      } else if (currentActiveChar.id === 'raijin') {
        const raijinP5 = isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 5);
        currentActiveChar.portraitUltimateTimer = raijinP5 ? 12.5 : 10;
        updatePartyEffects(addPeriodicField(partyEffectsRef.current, {
          sourceCharacterId: 'raijin', x: px, y: py, radius: 380,
          duration: raijinP5 ? 12.5 : 10, snapshotAtk: currentActiveChar.atk,
          attackMultiplier: raijinP5 ? 0.5625 : 0.45, tickInterval: 1
        }));
      }
      if (burstKit?.burst.effects.some(effect =>
        effect.kind === 'whirlpool' || effect.kind === 'reaction-field' || effect.kind === 'dominion-field'
      )) {
        setPartyEffectRevision(revision => revision + 1);
      }
      cameraDirectorRef.current.triggerUltimateRecovery(px, py);
    };

    if (disableGameplayCutscenes) {
      resolveUltimateImpact();
    } else {
      // Delay damage and visual explosion resolution by 750ms to match the cutscene duration.
      castTimeline.schedule(750, resolveUltimateImpact);
    }
  };

  const triggerSpecialUltimate = () => {
    const currentActiveChar = getActionMember();
    if (!currentActiveChar || specialUltPresentation || !enemiesRef.current.some(enemy => enemy.hp > 0)) return;
    const now = Date.now();
    const available = getAvailableSpecialUltimate({
      partyIds,
      combatParty: loopStateRef.current.combatParty,
      activeCharacterId: currentActiveChar.id,
      playerLevel,
      devCheatsEnabled,
      cooldownReadyAt: specialUltimateCooldownReadyAtRef.current,
      now
    });
    if (!available) {
      AetheriaAudioEngine.playClick();
      return;
    }

    const combo = available.combo;
    const specialUltimateReactionContext = createReactionContext('special-ultimate', true);
    const participantIds = new Set(combo.requiredCharacterIds);
    const specialDamage = getStatScaledAttackDamage(currentActiveChar.atk, combo.damageMultiplier);
    const px = playerRef.current.x;
    const py = playerRef.current.y;
    const impactColor = combo.style === 'vapor' ? '#fb923c' : '#a855f7';
    const secondaryColor = combo.style === 'vapor' ? '#22d3ee' : '#22c55e';
    const resetParticipantEnergy = () => {
      updateEnergy(c => participantIds.has(c.id) ? 0 : c.ultimateEnergy);
    };
    const resolveSpecialUltimateImpact = () => {
      const { applySkillDamage } = deferredCombatRef.current;
      if (!disableGameplayCutscenes) {
        setSpecialUltPresentation(prev => prev ? { ...prev, phase: 'impact' } : prev);
      }

      for (let i = 0; i < (isMobile ? 24 : 48); i++) {
        const particle = new CombatParticle(px, py, Math.random() > 0.45 ? impactColor : secondaryColor, 5);
        particle.vx *= combo.style === 'vapor' ? 3.2 : 2.5;
        particle.vy *= combo.style === 'vapor' ? 3.2 : 2.8;
        particlesRef.current.push(particle);
      }

      enemiesRef.current.forEach(enemy => {
        if (enemy.hp <= 0) return;
        applySkillDamage(enemy, specialDamage, combo.damageElement, specialUltimateReactionContext, true, false);
        spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 58, combo.impactText, impactColor, 13, true);
      });

      const followupTargets = enemiesRef.current
        .filter(enemy => enemy.hp > 0)
        .map(enemy => ({ id: String(enemy.id), targetClass: getEnemyTargetClass(enemy) }));
      if (combo.followup === 'boiling-point') {
        specialUltimateEffectsRef.current = activateBoilingPoint(
          specialUltimateEffectsRef.current,
          followupTargets,
          currentActiveChar.atk,
        );
        spawnTextRef.current(px, py - 105, 'VAPOR PRESSURE \u00b7 10s', '#67e8f9', 14, true);
      } else if (combo.followup === 'living-storm-network') {
        specialUltimateEffectsRef.current = activateLivingStormNetwork(
          specialUltimateEffectsRef.current,
          followupTargets,
          currentActiveChar.atk,
        );
        spawnTextRef.current(px, py - 105, 'LIVING STORM NETWORK \u00b7 12s', '#86efac', 14, true);
      }

      if (screenShakeEnabled) {
        shakeRef.current.intensity = 24;
        shakeRef.current.x = (Math.random() - 0.5) * 24;
        shakeRef.current.y = (Math.random() - 0.5) * 24;
        const arenaEl = document.getElementById('combat-arena-container');
        if (arenaEl) {
          arenaEl.classList.add('animate-shake');
          setTimeout(() => arenaEl.classList.remove('animate-shake'), 500);
        }
      }
      cameraDirectorRef.current.triggerUltimateRecovery(px, py);
    };

    castTimeline.clear();
    setSpecialUltimateCooldownReadyAt(now + SPECIAL_ULTIMATE_COOLDOWN_MS);
    specialUltimateCooldownReadyAtRef.current = now + SPECIAL_ULTIMATE_COOLDOWN_MS;
    setSpecialUltimateNow(now);

    if (disableGameplayCutscenes) {
      AetheriaAudioEngine.playSpecialUltimate();
      resetParticipantEnergy();
      resolveSpecialUltimateImpact();
      setSpecialUltPresentation(null);
      setIsUltCutsceneActive(false);
      setTimeDisordered(0);
      return;
    }

    setIsUltCutsceneActive(true);
    setActiveUltCutscene(null);
    setTimeDisordered(80);
    setSpecialUltPresentation({ combo, phase: 'dialogue', dialogueIndex: 0 });
    AetheriaAudioEngine.playSpecialUltimateTheme();
    AetheriaAudioEngine.playSpecialUltimate();

    resetParticipantEnergy();

    castTimeline.schedule(2200, () => {
      setSpecialUltPresentation(prev => prev ? { ...prev, dialogueIndex: 1 } : prev);
    });
    castTimeline.schedule(4800, () => {
      setSpecialUltPresentation(prev => prev ? { ...prev, phase: 'name' } : prev);
      spawnFloatingDamageText(px, py - 90, `SPECIAL ULTIMATE: ${combo.name}`, '#fef3c7', 22, true);
    });
    castTimeline.schedule(6800, resolveSpecialUltimateImpact);
    castTimeline.schedule(SPECIAL_ULTIMATE_THEME_DURATION_MS, () => {
      setSpecialUltPresentation(null);
      setIsUltCutsceneActive(false);
      setTimeDisordered(0);
      AetheriaAudioEngine.stopSpecialUltimateTheme();
    });
  };

  const resolveBasicAttack = (action: QueuedCombatAction) => {
    const { combatParty: currentParty, activePartyIndex: currentPartyIndex } = loopStateRef.current;
    const currentActiveChar = currentParty[currentPartyIndex] || null;
    if (!currentActiveChar) return;
    if (currentActiveChar.id !== action.characterId || currentActiveChar.currentHp <= 0) return;
    const normalAttackReactionContext = createReactionContext('normal-attack', true, false);
    const normalAttackKit = getCharacterKit(currentActiveChar.id);
    const activeDominion = partyEffectsRef.current.effects.find(effect =>
      effect.kind === 'veyra-dominion' && effect.sourceCharacterId === currentActiveChar.id
    );

    // Play SFX
    attackAnticipationRef.current = null;

    const px = playerRef.current.x;
    const py = playerRef.current.y;
    const dirX = action.direction.x;
    const dirY = action.direction.y;
    const pColor = getElementColorHex(currentActiveChar.element);

    // Throw particles in front of looking direction
    const swipeX = px + dirX * 35;
    const swipeY = py + dirY * 35;

    for (let i = 0; i < 8; i++) {
      const part = new CombatParticle(swipeX, swipeY, pColor, 2.5);
      part.vx = dirX * 5 + (Math.random() - 0.5) * 3;
      part.vy = dirY * 5 + (Math.random() - 0.5) * 3;
      particlesRef.current.push(part);
    }

    const echo = activeAetherEchoRef.current;
    if (echo) {
      spawnAetherEchoPulse(`Echo Strike x${echo.damageMultiplier}`, echo, 10);
    }

    // Check hit collision
    let hitSomething = false;
    const activeWeaponEffect = resolveWeaponEffect(currentActiveChar.equippedWeaponName);
    const basicAttackRange = 40
      * getWeaponAttackRangeMultiplier(currentActiveChar.equippedWeaponName)
      * (normalAttackKit?.normalAttack.rangeMultiplier ?? 1)
      * (activeDominion?.kind === 'veyra-dominion' ? activeDominion.normalAttackRangeMultiplier : 1);

    enemiesRef.current.forEach(enemy => {
      if (enemy.hp <= 0) return;
      const dx = enemy.x - swipeX;
      const dy = enemy.y - swipeY;
      const dist = Math.hypot(dx, dy);

      if (dist < basicAttackRange + enemy.radius) {
        // Cryo resonance: +15% Crit Rate against Frozen/Cryo targets
        const has2Cryo = loopStateRef.current.activeResonances.some(r => r.key === 'cryo');
        let charCritRate = currentActiveChar.critRate;
        if (has2Cryo && (enemy.activeElements.includes('Cryo') || enemy.isFrozen > 0)) {
          charCritRate += 0.15;
        }

        // Royal Claymore focus stacks use the centralized per-stack value and cap.
        if (activeWeaponEffect?.royalCritRatePerStack) {
          const stacks = currentActiveChar.royalStacks || 0;
          charCritRate += stacks * activeWeaponEffect.royalCritRatePerStack;
        }

        // Vigorous (Harbinger of Dawn): when HP is above 90%, +14% Crit Rate
        if (activeWeaponEffect?.minimumHpRatio !== undefined
          && currentActiveChar.currentHp / currentActiveChar.maxHp >= activeWeaponEffect.minimumHpRatio) {
          charCritRate += activeWeaponEffect.conditionalCritRate || 0;
        }

        const crit = Math.random() < charCritRate;
        let baseDmg = getStatScaledAttackDamage(
          currentActiveChar.atk,
          currentActiveChar.skills.basic.damageMultiplier,
          normalAttackKit?.normalAttack.damageMultiplier ?? 1
        );
        if (activeDominion?.kind === 'veyra-dominion') {
          baseDmg *= activeDominion.normalAttackDamageMultiplier;
        }
        if (activeWeaponEffect?.id === 'crescent-pike' && currentActiveChar.crescentPikeTimer > 0) {
          baseDmg *= 1 + (activeWeaponEffect.echoDamagePercent ?? 0);
        }

        if (crit) {
          baseDmg *= (1 + currentActiveChar.critDmg);
          // Royal Claymore reset stacks on crit
          if (activeWeaponEffect?.royalCritRatePerStack) {
            currentActiveChar.royalStacks = 0;
          }
        } else {
          // Royal Claymore add stack on non-crit hit
          if (activeWeaponEffect?.royalCritRatePerStack) {
            currentActiveChar.royalStacks = Math.min(activeWeaponEffect.royalMaxStacks || 0, (currentActiveChar.royalStacks || 0) + 1);
          }
        }

        if (currentActiveChar.id === 'aurelia') {
          const isSunBranded = (enemy.statusEffects ?? []).some((status: CombatStatusEffect) => (
            status.type === 'burn' && status.remainingDuration > 0
          ));
          const procs = dispatchPortraitEvent({
            kind: 'aurelia-direct-hit', characterId: 'aurelia', portraitLevel: currentActiveChar.portraitLevel ?? 0,
            targetId: String(enemy.id), targetIsSunBranded: isSunBranded
          }, enemy);
          if (procs.some(proc => proc.label === 'SOLAR RUPTURE')) {
            enemy.statusEffects = (enemy.statusEffects ?? []).map((status: CombatStatusEffect) => status.type === 'burn'
              ? { ...status, remainingDuration: status.remainingDuration + 1.5, duration: status.duration + 1.5 }
              : status);
          }
        } else if (currentActiveChar.id === 'veyra') {
          dispatchPortraitEvent({
            kind: 'veyra-normal-hit', characterId: 'veyra', portraitLevel: currentActiveChar.portraitLevel ?? 0,
            duringDominion: Boolean(activeDominion)
          }, enemy);
        } else if (currentActiveChar.id === 'lyra') {
          currentActiveChar.portraitNormalHitCount = (currentActiveChar.portraitNormalHitCount ?? 0) + 1;
          if (currentActiveChar.portraitNormalHitCount >= 6) {
            currentActiveChar.portraitNormalHitCount = 0;
            dispatchPortraitEvent({
              kind: 'lyra-combo-finisher', characterId: 'lyra', portraitLevel: currentActiveChar.portraitLevel ?? 0,
              targetId: String(enemy.id)
            }, enemy);
          }
        } else if (currentActiveChar.id === 'raijin') {
          dispatchPortraitEvent({
            kind: 'raijin-normal-hit', characterId: 'raijin', portraitLevel: currentActiveChar.portraitLevel ?? 0,
            targetId: String(enemy.id), duringUltimate: (currentActiveChar.portraitUltimateTimer ?? 0) > 0
          }, enemy);
        }
        const zephyr = currentParty.find(character => character.id === 'zephyr');
        if (zephyr) {
          dispatchPortraitEvent({
            kind: 'zephyr-direct-or-reaction', characterId: 'zephyr', portraitLevel: zephyr.portraitLevel ?? 0
          }, enemy);
        }

        applySkillDamage(enemy, baseDmg, currentActiveChar.element, normalAttackReactionContext, false, crit);
        normalAttackKit?.normalAttack.effects.forEach(effect => {
          if (effect.kind !== 'damage-multiplier') {
            applyKitStatusEffect(enemy, effect, currentActiveChar.id, 'normal-attack', currentActiveChar.atk);
          }
        });

        if (echo && enemy.hp > 0) {
          applySkillDamage(enemy, baseDmg * echo.damageMultiplier, currentActiveChar.element, normalAttackReactionContext, false, crit);
          spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 35, `ECHO x${echo.damageMultiplier}`, echo.auraColor, 10, echo.rarity === 'Legendary');
        }

        // Primordial Jade Spear double strike combo
        if (activeWeaponEffect?.id === 'primordial-jade-winged-spear' && (!currentActiveChar.spearDoubleCd || currentActiveChar.spearDoubleCd <= 0)) {
          applySkillDamage(enemy, baseDmg * (activeWeaponEffect.echoDamagePercent || 0), currentActiveChar.element, normalAttackReactionContext, false, crit);
          currentActiveChar.spearDoubleCd = (activeWeaponEffect.echoCooldownSeconds || 0) * 60;
          spawnTextRef.current(enemy.x + 10, enemy.y - 20, '⚔️ Dual Strike!', '#eab308', 10);
        }

        // Abyssal Ocean Scepter Bubble Splash
        if (activeWeaponEffect?.id === 'abyssal-ocean-scepter' && (!currentActiveChar.scepterBubbleCd || currentActiveChar.scepterBubbleCd <= 0)) {
          enemiesRef.current.forEach(other => {
            if (other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) < 90) {
              applySkillDamage(other, currentActiveChar.atk * (activeWeaponEffect.aoeProcDamagePercent || 0), 'Hydro', normalAttackReactionContext, false, false);
            }
          });
          for (let k = 0; k < 12; k++) {
            particlesRef.current.push(new CombatParticle(enemy.x, enemy.y, '#3b82f6', 4));
          }
          currentActiveChar.scepterBubbleCd = (activeWeaponEffect.aoeProcCooldownSeconds || 0) * 60;
          spawnTextRef.current(enemy.x, enemy.y - 30, '🌊 Bubble Splash!', '#3b82f6', 10);
        }

        // Debate Club Blunt conclusion AoE explosion
        if (activeWeaponEffect?.id === 'debate-club' && currentActiveChar.debateClubTimer > 0 && (!currentActiveChar.debateClubCd || currentActiveChar.debateClubCd <= 0)) {
          enemiesRef.current.forEach(other => {
            if (other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) < 75) {
              applySkillDamage(other, currentActiveChar.atk * (activeWeaponEffect.aoeProcDamagePercent || 0), currentActiveChar.element, normalAttackReactionContext, false, false);
            }
          });
          for (let k = 0; k < 10; k++) {
            particlesRef.current.push(new CombatParticle(enemy.x, enemy.y, '#e2e8f0', 3.5));
          }
          currentActiveChar.debateClubCd = (activeWeaponEffect.aoeProcCooldownSeconds || 0) * 60;
          spawnTextRef.current(enemy.x, enemy.y - 25, '💥 Blunt conclusion!', '#e2e8f0', 10);
        }

        hitSomething = true;
      }
    });

    grantAttackEnergy(currentActiveChar, hitSomething ? 2 : 1);
  };

  const triggerBasicAttack = () => {
    const currentActiveChar = getActionMember();
    if (!currentActiveChar || basicAttackCooldownRef.current > 0) return;

    basicAttackCooldownRef.current = 0.18 / getRoleNormalAttackSpeedMultiplier(currentActiveChar.role ?? 'sub-dps');
    AetheriaAudioEngine.playSlash();
    const direction = { x: playerRef.current.lastDirX, y: playerRef.current.lastDirY };
    attackAnticipationRef.current = {
      remainingMs: 45,
      x: direction.x,
      y: direction.y,
      color: getElementColorHex(currentActiveChar.element),
    };
    combatActionSequenceRef.current += 1;
    combatActionQueueRef.current = enqueueCombatAction(combatActionQueueRef.current, {
      id: `attack-${combatActionSequenceRef.current}`,
      kind: 'normal-attack',
      characterId: currentActiveChar.id,
      remainingMs: 45,
      direction,
    });
  };

  const resolveAllEnemiesDefeated = () => {
    const combatState = loopStateRef.current;
    if (
      waveResolvingRef.current ||
      combatState.waveClearMessage ||
      combatState.storyVictory ||
      combatState.dungeonVictory ||
      combatState.isGameOver
    ) return;
    const hasEnemies = enemiesRef.current.length > 0;
    const anyAlive = enemiesRef.current.some(e => e.hp > 0);
    if (!hasEnemies || anyAlive) return;
    resetCombatPolishState(combatState.storyMode || combatState.dungeonMode);

    waveResolvingRef.current = true;

    if (combatState.storyMode) {
      updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
      const elapsed = Math.max(1, getStoryElapsedSeconds(battleStartTimeRef.current));
      let stars = 1;
      if (characterDeathsRef.current === 0) stars++;
      if (elapsed < 60) stars++;

      onStoryVictory?.({ stars, duration: elapsed });
      setStoryStarsEarned(stars);
      setStoryElapsedSecs(elapsed);
      setStoryVictory(true);
      AetheriaAudioEngine.playWaveClear();
      AetheriaAudioEngine.setBossFightActive(false);
      spawnTextRef.current(450, 250, 'STAGE SECURED!', '#f59e0b', 22, true, false);
      return;
    }

    if (combatState.dungeonMode) {
      updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
      setDungeonVictory(true);
      AetheriaAudioEngine.playWaveClear();
      spawnTextRef.current(400, 200, 'ROOM CLEANSED!', '#10b981', 20, true, false);
      return;
    }

    const waveNumber = combatState.currentWave;
    const rewardGems = 40 + waveNumber * 15;
    const rewardMora = 500 + waveNumber * 200;
    const rewardExp = 30 + waveNumber * 15;

    AetheriaAudioEngine.playWaveClear();
    awardCombatRewards(rewardGems, rewardMora, rewardExp);

    const witReward = 1 + Math.floor(waveNumber / 3);
    grantBattleWit(witReward);
    spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 60, `+${witReward} Hero's Wit`, '#a78bfa', 13, true);

    if (combatState.isArtifactGrindMode) {
      grantBattleArtifact(generateRandomArtifact(waveNumber), 'Grind');
    }

    const { gems, mora, exp, wit, drops } = waveReceipt.current;
    setWaveDrops(drops.slice());
    setWaveClearMessage(`+${gems} Gems · +${mora} Mora · +${exp} XP${wit ? ` · +${wit} Hero's Wit` : ''}`);
  };

  const restoreSiphonedEnergy = (enemy: DamageTarget) => {
    const beam = enemy.archetypeState;
    if (!beam) return;
    const refunds = beam.stolenEnergyByHero;
    beam.stolenEnergyByHero = undefined;
    beam.stolenEnergy = 0;
    beam.beamFrames = 0;
    beam.abilityCooldownFrames = SIPHON_DRAIN_INTERVAL_FRAMES;
    let returned = 0;
    if (refunds) {
      for (const c of loopStateRef.current.combatParty) {
        returned += Math.min(c.ultimateMaxEnergy - c.ultimateEnergy, refunds[c.id] ?? 0);
      }
      updateEnergy(c => refunds[c.id] ? Math.round((c.ultimateEnergy + refunds[c.id]) * 100) / 100 : c.ultimateEnergy);
    }
    const text = returned > 0 ? `BEAM BROKEN · +${Math.round(returned * 100) / 100} ENERGY` : 'BEAM BROKEN';
    spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 28, text, '#e9d5ff', 11, true);
  };

  const awardRelicCarrierBonus = (enemy: any) => {
    const reward = getRelicCarrierReward();
    const eliteMultiplier = enemy.type === 'Elite' ? 1.5 : 1;
    if (reward.kind === 'gems') {
      const amount = Math.round(reward.amount * eliteMultiplier);
      grantBattleCurrency(amount, 0, 0);
      spawnTextRef.current(enemy.x, enemy.y - 38, `RELIC CACHE +${amount} GEMS`, '#67e8f9', 13, true);
      return;
    }
    if (reward.kind === 'mora') {
      const amount = Math.round(reward.amount * eliteMultiplier);
      grantBattleCurrency(0, amount, 0);
      spawnTextRef.current(enemy.x, enemy.y - 38, `RELIC CACHE +${amount} MORA`, '#fde68a', 13, true);
      return;
    }
    if (storyMode || !onAwardArtifact) {
      const fallbackGems = Math.round(160 * eliteMultiplier);
      grantBattleCurrency(fallbackGems, 0, 0);
      spawnTextRef.current(enemy.x, enemy.y - 38, `RELIC CACHE +${fallbackGems} GEMS`, '#67e8f9', 13, true);
      return;
    }
    const artifact = generateRandomArtifact(Math.max(1, loopStateRef.current.currentWave));
    grantBattleArtifact(artifact, 'Relic');
    spawnTextRef.current(enemy.x, enemy.y - 38, `RELIC ARTIFACT · ${artifact.name}`, '#facc15', 13, true);
  };

  type DamageTarget = {
    hp: number;
    type: string;
    name: string;
    x: number;
    y: number;
    radius: number;
    archetypeId?: EnemyArchetypeId;
    archetypeState?: EnemyArchetypeRuntimeState;
    isSummonedMinion?: boolean;
  };

  // Damage sources share one settlement, including unattended splash and weather.
  // A Channeler can revive this object, but that is not another paid spawn.
  const subtractEnemyHp = (enemy: DamageTarget, damage: number, source: 'party' | 'weather' = 'party') => {
    if (enemy.hp <= 0 || !(damage > 0)) return;
    const dealt = Math.min(enemy.hp, damage);
    enemy.hp -= dealt;
    if (source === 'party' && enemy.type !== 'Boss' && enemy.archetypeId === 'siphon' && (enemy.archetypeState?.beamFrames ?? 0) > 0) {
      restoreSiphonedEnergy(enemy);
    }
    const { dungeonMode: inDungeon, dungeonBuffs: buffs, activePartyIndex: recipient } = loopStateRef.current;
    if (source === 'party' && inDungeon && buffs.includes('Vampiric Grace')) {
      const heal = Math.round(dealt * 0.03 * getWeatherHealingMultiplier(weatherRef.current));
      if (heal > 0) {
        updateLiveParty((c, i) => i === recipient && c.currentHp > 0
          ? { ...c, currentHp: Math.min(c.maxHp, c.currentHp + heal) }
          : c);
        spawnTextRef.current(playerRef.current.x + (Math.random() - 0.5) * 20, playerRef.current.y - 30, `+${heal} HP`, '#10b981', 11);
      }
    }
    if (enemy.type === 'Boss') setBossHp(enemy.hp);
    if (enemy.hp > 0 || settledEnemies.current.has(enemy) || enemy.archetypeState?.escaped) return;
    settledEnemies.current.add(enemy);

    scoreRef.current += 100;
    setGameScore(scoreRef.current);
    if (!loopStateRef.current.isArtifactGrindMode) recordWave(loopStateRef.current.currentWave);
    onIncrementStat('enemiesDefeated');

    if (!enemy.isSummonedMinion && !dungeonMode && Math.random() < 0.30) {
      grantBattleWit(1);
      spawnFloatingDamageText(enemy.x, enemy.y - 20, "+1 Hero's Wit", '#a78bfa', 11, false);
    }
    if (enemy.type === 'Boss') {
      onIncrementStat('bossesBeaten');
      awardCombatRewards(500, 25000, 150);
      if (!dungeonMode) grantBattleWit(8);
      AetheriaAudioEngine.setBossFightActive(false);
      spawnTextRef.current(enemy.x, enemy.y, `${enemy.name.toUpperCase()} DEFEATED!`, '#f59e0b', 24, true);
    } else if (!enemy.isSummonedMinion) {
      if (enemy.archetypeId === 'relic-carrier') awardRelicCarrierBonus(enemy);
      awardCombatRewards(50, 400, 15);
    }
  };

  const applySkillDamage = (
    enemy: any,
    baseDmg: number,
    type: ElementType,
    reactionContext: ReactionTriggerContext,
    isUlt: boolean = false,
    isCrit: boolean = false,
    maxFinalDamage?: number,
  ) => {
    const { combatParty: currentParty, activePartyIndex: currentPartyIndex, shieldWeight: currentShieldWeight } = loopStateRef.current;
    const currentActiveChar = currentParty[currentPartyIndex] || null;
    if (!currentActiveChar || enemy.hp <= 0) return;

    let finalDmg = baseDmg;
    const source = reactionContext.source;
    const impactSource: CombatImpactSource = source === 'normal-attack'
      ? 'normal-attack'
      : source === 'elemental-skill'
        ? 'elemental-skill'
        : source === 'elemental-burst'
          ? 'ultimate'
          : source === 'special-ultimate'
            ? 'special-ultimate'
            : source === 'damage-over-time'
              ? 'dot'
              : 'persistent-field';
    const usesActiveAttackerModifiers = source !== 'damage-over-time'
      && source !== 'persistent-field'
      && source !== 'reaction'
      && source !== 'environment';

    if (usesActiveAttackerModifiers && type === currentActiveChar.element) {
      finalDmg *= (1 + (currentActiveChar.elementalDamageBonus || 0));
    }
    if ((enemy.veyraVulnerabilityTimer ?? 0) > 0) {
      finalDmg *= enemy.veyraVulnerabilityMultiplier ?? 1.12;
    }
    if (type === 'Cryo' && (enemy.lyraCryoVulnerabilityTimer ?? 0) > 0) {
      finalDmg *= enemy.lyraCryoVulnerabilityMultiplier ?? 1.12;
    }
    if (type === enemy.zephyrResistanceElement && (enemy.zephyrResistanceTimer ?? 0) > 0) {
      finalDmg *= 1.12;
    }
    const maelis = currentParty.find(character => character.id === 'maelis');
    const insideMaelisField = partyEffectsRef.current.effects.some(effect => effect.kind === 'reaction-field'
      && effect.remainingDuration > 0
      && Math.hypot(enemy.x - effect.x, enemy.y - effect.y) <= effect.radius);
    if (
      type === 'Dendro'
      && insideMaelisField
      && maelis
      && isPortraitTierActive(maelis.portraitLevel ?? 0, 5)
    ) {
      finalDmg *= 1.12;
    }

    // Apply Widsith theme song buff
    if (usesActiveAttackerModifiers && currentActiveChar.widsithBuffTimer && currentActiveChar.widsithBuffTimer > 0) {
      if (currentActiveChar.widsithBuffAtk && currentActiveChar.widsithBuffAtk > 0) {
        finalDmg *= (1 + currentActiveChar.widsithBuffAtk);
      }
      if (currentActiveChar.widsithBuffEle && currentActiveChar.widsithBuffEle > 0) {
        finalDmg *= (1 + currentActiveChar.widsithBuffEle);
      }
    }

    // Apply Thrilling Tales buff
    if (usesActiveAttackerModifiers && currentActiveChar.swapBuffTimer && currentActiveChar.swapBuffTimer > 0 && currentActiveChar.swapBuffAtk) {
      finalDmg *= (1 + currentActiveChar.swapBuffAtk);
    }

    const weaponEffect = resolveWeaponEffect(currentActiveChar.equippedWeaponName);
    if (usesActiveAttackerModifiers) {
      const weaponSource = source === 'normal-attack'
        ? 'normal-attack'
        : source === 'elemental-skill'
          ? 'elemental-skill'
          : source === 'elemental-burst'
            ? 'ultimate'
            : source === 'special-ultimate'
              ? 'special-ultimate'
              : 'other';
      finalDmg *= getWeaponDamageMultiplier(currentActiveChar.equippedWeaponName, {
        source: weaponSource,
        targetElements: enemy.isFrozen > 0
          ? [...(enemy.activeElements || []), 'Cryo']
          : enemy.activeElements,
        targetName: enemy.name,
        distance: Math.hypot(enemy.x - playerRef.current.x, enemy.y - playerRef.current.y),
        isElemental: true,
      });
      if (weaponSource === 'normal-attack') {
        finalDmg *= 1 + (currentActiveChar.physicalDamageBonus || 0);
      }
    }

    // Apply 4 Unique element resonance (+15% DMG)
    const has4Unique = loopStateRef.current.activeResonances.some(r => r.key === 'unique');
    if (usesActiveAttackerModifiers && has4Unique) {
      finalDmg *= 1.15;
    }

    // Apply 2 Geo resonance (+15% DMG when protected by a shield)
    if (usesActiveAttackerModifiers && (currentShieldWeight > 0 || (partyEffectsRef.current.shield?.currentHp ?? 0) > 0)) {
      finalDmg *= 1 + getPartyResonanceModifiers(loopStateRef.current.activeResonances).shieldedDamagePercent;
    }

    let reactionName = '';
    let damageColor = getElementColorHex(type) || '#ffffff';
    const reactionEligible = canTriggerElementalReaction(reactionContext);
    const weatherDamageSource = source === 'normal-attack'
      ? 'basic'
      : source === 'elemental-skill'
        ? 'skill'
        : 'ultimate';

    if (usesActiveAttackerModifiers) {
      finalDmg *= getWeatherDamageMultiplier(weatherRef.current, weatherDamageSource, type);
    }

    if (usesActiveAttackerModifiers && perfectDodgeDamageBuffRef.current > 0) {
      perfectDodgeDamageBuffRef.current = Math.max(0, perfectDodgeDamageBuffRef.current - 1);
      finalDmg *= 1.5;
      spawnTextRef.current(playerRef.current.x, playerRef.current.y - 62, 'PERFECT DODGE STRIKE +50%', '#bfdbfe', 12, true);
    }

    // Apply element reaction engine
    const activeDebuffs = (enemy.activeElements ??= []) as ElementType[];

    // Calamity Blaze applies its controlled stagger only to direct normal hits.
    if (usesActiveAttackerModifiers && source === 'normal-attack' && weaponEffect?.knockbackDistance && enemy.type !== 'Boss') {
      const pushAngle = Math.atan2(enemy.y - playerRef.current.y, enemy.x - playerRef.current.x);
      enemy.x = Math.max(50, Math.min(WORLD_WIDTH - 50, enemy.x + Math.cos(pushAngle) * weaponEffect.knockbackDistance));
      enemy.y = Math.max(50, Math.min(WORLD_HEIGHT - 50, enemy.y + Math.sin(pushAngle) * weaponEffect.knockbackDistance));
    }

    // Favonius Windfall energy generation uses an internal cooldown shared by rapid multi-hits.
    if (usesActiveAttackerModifiers
      && isCrit
      && weaponEffect?.favoniusChance
      && (!currentActiveChar.favoniusCooldown || currentActiveChar.favoniusCooldown <= 0)
      && Math.random() < weaponEffect.favoniusChance) {
      currentActiveChar.favoniusCooldown = (weaponEffect.favoniusCooldownSeconds || 0) * 60;
      grantEnergy(currentActiveChar.id, weaponEffect.favoniusEnergy ?? 0);
      setCombatParty(pList => pList.map((c, i) => {
        if (i === currentPartyIndex) {
          return {
            ...c,
            favoniusCooldown: (weaponEffect.favoniusCooldownSeconds || 0) * 60,
          };
        }
        return c;
      }));
      spawnTextRef.current(playerRef.current.x, playerRef.current.y - 30, `+${weaponEffect.favoniusEnergy || 0} ENERGY`, '#a855f7', 10);
    }

    const maelisShieldedMastery = partyEffectsRef.current.shield
      && maelis
      && isPortraitTierActive(maelis.portraitLevel ?? 0, 2)
      ? 50
      : 0;
    const shatters = reactionEligible && enemy.isFrozen > 0
      && (type === 'Anemo' || type === 'Geo' || type === 'Pyro' || type === 'Electro');
    const elementalHit = reactionEligible && !shatters
      ? resolveElementalHit(activeDebuffs, type, finalDmg, (currentActiveChar.elementalMastery || 0) + maelisShieldedMastery)
      : null;
    if (elementalHit) enemy.activeElements = elementalHit.nextElements;
    const reactionOutcome = elementalHit?.outcome;
    let reactionConsumedElement: ElementType | undefined;
    
    // Check Shatter Combo (Frozen State broken by heavy elemental strikes)
    if (shatters) {
      finalDmg = Math.round(finalDmg * 2.6);
      enemy.isFrozen = 0; // shatter breaks freeze
      reactionName = '🌀❄️ TRIPLE HYPER-BLIZZARD SHATTER! ❄️🌀';
      damageColor = '#bae6fd';
      onIncrementStat('reactions');

      // A few motes support the shared fracture sequence without covering the target.
      for (let i = 0; i < (isMobile ? 2 : 4); i++) {
        particlesRef.current.push(new CombatParticle(enemy.x, enemy.y, '#bae6fd', 4.5));
        particlesRef.current.push(new CombatParticle(enemy.x, enemy.y, '#38bdf8', 3));
      }

      // Freeze and shock all other combatants in area limits
      enemiesRef.current.forEach(other => {
        if (other.id !== enemy.id && other.hp > 0) {
          const bDist = Math.hypot(other.x - enemy.x, other.y - enemy.y);
          if (bDist < 160) {
            subtractEnemyHp(other, 600);
            registerComboHit(other.x, other.y);
            other.isFrozen = 120; // secondary freeze loop
            spawnTextRef.current(other.x, other.y - 25, `600 ❄️ FREZ!`, '#38bdf8', 11, false);
          }
        }
      });
    }
    else if (reactionOutcome) {
      finalDmg = reactionOutcome.finalDamage;
      // Hydro + Pyro = Vaporize (2x damage)
      if (reactionOutcome.reactionId === 'vaporize') {
        reactionName = 'VAPORIZE (2x!)';
        damageColor = '#f97316';
        onIncrementStat('reactions');
      }
      // Hydro + Cryo = Frozen (Freeze 3.5s)
      else if (reactionOutcome.reactionId === 'frozen') {
        const fieldModifiers = getReactionFieldModifiers(partyEffectsRef.current, enemy.x, enemy.y);
        enemy.isFrozen = Math.round(200 * fieldModifiers.crowdControlDurationMultiplier); // freeze timer frames
        reactionName = '🎨 FROZEN! 🎨';
        damageColor = '#38bdf8';
        onIncrementStat('reactions');
      }
      // Dendro + Hydro = Bloom Eruption
      else if (reactionOutcome.reactionId === 'bloom-eruption') {
        reactionName = '🌿 BLOOM ERUPTION! 🌿';
        damageColor = '#22c55e';
        onIncrementStat('reactions');

        for(let i = 0; i < (isMobile ? 2 : 4); i++) {
          particlesRef.current.push(new CombatParticle(enemy.x, enemy.y, '#22c55e', 4.5));
          particlesRef.current.push(new CombatParticle(enemy.x, enemy.y, '#3b82f6', 3.5));
        }

        // Deal splash damage to all other targets!
        enemiesRef.current.forEach(other => {
          if (other.id !== enemy.id && other.hp > 0) {
            const splDist = Math.hypot(other.x - enemy.x, other.y - enemy.y);
            if (splDist < 120) {
              const splashDmg = Math.max(1, Math.round(finalDmg * 0.35));
              subtractEnemyHp(other, splashDmg);
              registerComboHit(other.x, other.y);
              const isOtherCrit = Math.random() < 0.15;
              spawnTextRef.current(other.x, other.y - 20, `${isOtherCrit ? 'CRIT ' : ''}${splashDmg} 🌿`, '#22c55e', 11, isOtherCrit);
            }
          }
        });
      }
      // Dendro + Electro = Hyperbloom Quasar
      else if (reactionOutcome.reactionId === 'hyperbloom-quasar') {
        reactionName = '⚡ HYPERBLOOM QUASAR ⚡';
        damageColor = '#10b981';
        onIncrementStat('reactions');

        // Trigger chain sparks to all nearby slimes!
        let sparkTargets = 0;
        enemiesRef.current.forEach(other => {
          if (other.id !== enemy.id && other.hp > 0 && sparkTargets < 3) {
            const chDist = Math.hypot(other.x - enemy.x, other.y - enemy.y);
            if (chDist < 150) {
              sparkTargets++;
              const shockDmg = Math.round(finalDmg * 0.4);
              subtractEnemyHp(other, shockDmg);
              registerComboHit(other.x, other.y);
              spawnTextRef.current(other.x, other.y - 12, `${shockDmg} ⚡`, '#a855f7', 10, false);
              for(let j = 0; j < (isMobile ? 1 : 3); j++) {
                particlesRef.current.push(new CombatParticle(other.x, other.y, '#a855f7', 3));
              }
            }
          }
        });
      }
      // Pyro + Electro = Overloaded (Knockback + Red crit explosion)
      else if (reactionOutcome.reactionId === 'overloaded') {
        reactionName = '💥 OVERLOADED 💥';
        damageColor = '#ec4899';
        onIncrementStat('reactions');
        // Shunt/push coordinates
        const pushAngle = Math.atan2(enemy.y - playerRef.current.y, enemy.x - playerRef.current.x);
        enemy.x += Math.cos(pushAngle) * 50;
        enemy.y += Math.sin(pushAngle) * 50;
      }
      // Cryo + Pyro = Melt (2x damage)
      else if (reactionOutcome.reactionId === 'melt') {
        reactionName = 'MELT (2x!)';
        damageColor = '#f59e0b';
        onIncrementStat('reactions');
      }
      // Hydro + Electro = Electro-Charged (Continuous tick shock & chain)
      else if (reactionOutcome.reactionId === 'electro-charged') {
        reactionName = '⚡ ELECTRO-CHARGED ⚡';
        damageColor = '#a855f7';
        onIncrementStat('reactions');

        // Spark chains to nearby targets
        let shockCount = 0;
        enemiesRef.current.forEach(other => {
          if (other.id !== enemy.id && other.hp > 0 && shockCount < 3) {
            const dist = Math.hypot(other.x - enemy.x, other.y - enemy.y);
            if (dist < 150) {
              shockCount++;
              const chainDmg = Math.max(1, Math.round(finalDmg * 0.28));
              subtractEnemyHp(other, chainDmg);
              registerComboHit(other.x, other.y);
              spawnTextRef.current(other.x, other.y - 12, `${chainDmg} ⚡`, '#a855f7', 10);
              if (!other.activeElements.includes('Electro')) {
                other.activeElements.push('Electro');
              }
            }
          }
        });
      }
      // Cryo + Electro = Superconduct (DEF Shred applied)
      else if (reactionOutcome.reactionId === 'superconduct') {
        reactionName = '⚡ SUPERCONDUCT (DEF SHRED) ⚡';
        damageColor = '#c084fc';
        onIncrementStat('reactions');
        enemy.defShredTimer = 300; // 5 seconds at 60 FPS
      }
      // Dendro + Pyro = Burning
      else if (reactionOutcome.reactionId === 'burning') {
        enemy.burningTicks = 120; // 120 frames tick damage
        enemy.burningTickDamage = Math.max(20, Math.round(finalDmg * 0.08));
        reactionName = '🔥 BURNING 🔥';
        damageColor = '#e11d48';
        onIncrementStat('reactions');
      }
      // Geo + any Element = Crystallize drops
      else if (reactionOutcome.reactionId === 'crystallize') {
        const shardElement = activeDebuffs[0]; // grab the trigger
        shardsRef.current.push(new CrystalShard(enemy.x, enemy.y, shardElement, getElementColorHex(shardElement)));
        reactionName = '💎 CRYSTALLIZE SHARD DROPPED 💎';
        damageColor = '#eab308';
        onIncrementStat('reactions');
      }
      // Anemo + any Element = Swirl spreads and consumes elements
      else if (reactionOutcome.reactionId === 'swirl-splash') {
        const swirledElement = activeDebuffs[0];
        reactionConsumedElement = swirledElement;
        reactionName = '🌀 SWIRL SPLASH! 🌀';
        damageColor = '#34d399';
        onIncrementStat('reactions');

        // Spread swirled elemental application to nearby slimes
        enemiesRef.current.forEach(other => {
          if (other.id !== enemy.id && other.hp > 0) {
            const odx = other.x - enemy.x;
            const ody = other.y - enemy.y;
            if (Math.hypot(odx, ody) < 150) {
              if (!other.activeElements.includes(swirledElement)) {
                other.activeElements.push(swirledElement);
              }
            }
          }
        });

      }
    }

    if (reactionName) {
      elementalChoreographyRef.current.reaction(
        reactionName.includes('SHATTER') ? 'hyper-shatter' : reactionOutcome?.reactionId ?? 'unknown',
        enemy.x,
        enemy.y,
      );
      const fieldModifiers = getReactionFieldModifiers(partyEffectsRef.current, enemy.x, enemy.y);
      finalDmg *= fieldModifiers.reactionMultiplier;
      if (enemy.statusEffects?.some((status: CombatStatusEffect) =>
        status.type === 'root' && status.sourceCharacterId === 'verdant' && status.remainingDuration > 0
      )) finalDmg *= 1.10;
      if (portraitCombatRef.current.maelisReactionBuffDuration > 0) finalDmg *= 1.18;

      const kaelen = currentParty.find(c => c.id === 'kaelen' && c.currentHp > 0);
      if (kaelen && isPortraitTierActive(kaelen.portraitLevel ?? 0, 6)) {
        dispatchPortraitEvent({
          kind: 'kaelen-reaction', characterId: 'kaelen', portraitLevel: kaelen.portraitLevel ?? 0,
          targetId: String(enemy.id)
        }, enemy);
      }
      if (maelis) {
        dispatchPortraitEvent({
          kind: 'maelis-reaction', characterId: 'maelis', portraitLevel: maelis.portraitLevel ?? 0,
          insideField: insideMaelisField, shielded: Boolean(partyEffectsRef.current.shield)
        }, enemy);
      }
      const zephyr = currentParty.find(character => character.id === 'zephyr');
      if (zephyr) {
        if (type === 'Anemo') {
          dispatchPortraitEvent({
            kind: 'zephyr-swirl', characterId: 'zephyr', portraitLevel: zephyr.portraitLevel ?? 0,
            element: reactionConsumedElement
          }, enemy);
        }
        dispatchPortraitEvent({
          kind: 'zephyr-direct-or-reaction', characterId: 'zephyr', portraitLevel: zephyr.portraitLevel ?? 0
        }, enemy);
      }
    }

    if (usesActiveAttackerModifiers && source !== 'normal-attack' && currentActiveChar.id === 'aurelia') {
      const isSunBranded = (enemy.statusEffects ?? []).some((status: CombatStatusEffect) => status.type === 'burn' && status.remainingDuration > 0);
      const procs = dispatchPortraitEvent({
        kind: 'aurelia-direct-hit', characterId: 'aurelia', portraitLevel: currentActiveChar.portraitLevel ?? 0,
        targetId: String(enemy.id), targetIsSunBranded: isSunBranded
      }, enemy);
      if (procs.some(proc => proc.label === 'SOLAR RUPTURE')) {
        enemy.statusEffects = (enemy.statusEffects ?? []).map((status: CombatStatusEffect) => status.type === 'burn'
          ? { ...status, remainingDuration: status.remainingDuration + 1.5, duration: status.duration + 1.5 }
          : status);
      }
    }

    // Trigger screen shake on reactions
    if (reactionName && screenShakeEnabled) {
      const intensity = isUlt ? 8 : 4;
      shakeRef.current.intensity = intensity;
      shakeRef.current.x = (Math.random() - 0.5) * intensity;
      shakeRef.current.y = (Math.random() - 0.5) * intensity;
    }

    // Apply Superconduct DEF Shred damage multiplier (+40% DMG)
    if (enemy.defShredTimer && enemy.defShredTimer > 0) {
      finalDmg = Math.round(finalDmg * 1.4);
    }

    finalDmg *= getSpecialUltimateDamageMultiplier(specialUltimateEffectsRef.current, String(enemy.id));

    const wasShielded = enemy.type !== 'Boss'
      && enemy.archetypeId === 'bulwark'
      && (enemy.archetypeState?.shieldHp ?? 0) > 0;

    if (enemy.type !== 'Boss' && finalDmg > 0) {
      if (
        enemy.archetypeId === 'bulwark'
        && (enemy.archetypeState?.shieldHp ?? 0) > 0
        && !isAttackerFlanking(playerRef.current, enemy)
      ) {
        const absorbedDamage = Math.min(
          Math.round(finalDmg * 0.5),
          enemy.archetypeState.shieldHp
        );
        enemy.archetypeState.shieldHp -= absorbedDamage;
        finalDmg -= absorbedDamage;
        spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 28, `SHIELD ${absorbedDamage}`, '#93c5fd', 10);
        if (enemy.archetypeState.shieldHp <= 0) {
          spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 45, 'BULWARK SHIELD BROKEN', '#dbeafe', 12, true);
        }
      } else {
        const protection = getBulwarkProtection(enemy, enemiesRef.current, finalDmg);
        if (protection.bulwarkId) {
          const bulwark = enemiesRef.current.find(candidate => candidate.id === protection.bulwarkId);
          if (bulwark?.archetypeState) {
            bulwark.archetypeState.shieldHp = Math.max(
              0,
              (bulwark.archetypeState.shieldHp ?? 0) - protection.absorbedDamage
            );
            spawnTextRef.current(bulwark.x, bulwark.y - bulwark.radius - 28, `GUARD ${protection.absorbedDamage}`, '#93c5fd', 10);
            if (bulwark.archetypeState.shieldHp <= 0) {
              spawnTextRef.current(bulwark.x, bulwark.y - bulwark.radius - 45, 'BULWARK SHIELD BROKEN', '#dbeafe', 12, true);
            }
          }
          finalDmg = protection.damage;
        }
      }
    }

    // Visual feedback reads the result after combat math has finished; it never changes damage.
    finalDmg = Math.round(Math.min(finalDmg, maxFinalDamage ?? Number.POSITIVE_INFINITY));
    const enemyWasAlive = enemy.hp > 0;
    subtractEnemyHp(enemy, finalDmg);
    const premiumHitIndex = damageHitIndexRef.current++;
    const damageMotion = getDamageNumberMotion({
      attackDirectionX: playerRef.current.lastDirX,
      source: impactSource,
      isCrit,
      hitIndex: premiumHitIndex,
      upwardLaunch: reactionName.includes('OVERLOADED'),
    });
    const criticalStyle = getCriticalVisualIdentity(type, activeDamageSkin);
    const impactShape = getImpactShape({
      weaponType: currentActiveChar.weaponType,
      source: impactSource,
    });
    if (finalDmg > 0) {
      damageFeedbackRef.current.spawnImpact({
        x: enemy.x,
        y: enemy.y,
        directionX: playerRef.current.lastDirX,
        directionY: playerRef.current.lastDirY,
        shape: impactShape,
        color: damageColor,
        strength: finalDmg / Math.max(1, currentActiveChar.atk),
        critical: isCrit,
      });
    }
    
    const impactProfile = getCombatImpactProfile({
      source: impactSource,
      isCrit,
      targetClass: enemy.type === 'Boss' ? 'boss' : enemy.type === 'Elite' ? 'elite' : 'normal',
      combatSpeed,
      screenShakeEnabled,
      shielded: wasShielded,
    });
    if (finalDmg > 0 && impactSource === 'elemental-skill') {
      cameraDirectorRef.current.triggerHeavyImpact(
        playerRef.current.lastDirX,
        playerRef.current.lastDirY,
        finalDmg / Math.max(1, currentActiveChar.atk),
      );
    }
    if (finalDmg > 0 && impactProfile.hitStopMs > 0) {
      hitStopRemainingMsRef.current = requestStrongestHitStop(
        hitStopRemainingMsRef.current,
        impactProfile.hitStopMs,
      );
      hitStopRenderPendingRef.current = true;
      if (impactProfile.recoilPx >= Math.hypot(visualRecoilRef.current.x, visualRecoilRef.current.y)) {
        visualRecoilRef.current = {
          x: -playerRef.current.lastDirX * impactProfile.recoilPx,
          y: -playerRef.current.lastDirY * impactProfile.recoilPx,
          remainingMs: 90,
        };
      }
    }

    const hasConfiguredKnockback = reactionName.includes('OVERLOADED')
      || Boolean(weaponEffect?.knockbackDistance);
    if (finalDmg > 0 && impactProfile.knockbackDistance > 0 && !hasConfiguredKnockback) {
      const knockback = getDirectionalKnockback(playerRef.current, enemy, impactProfile.knockbackDistance);
      enemy.x = Math.max(enemy.radius, Math.min(WORLD_WIDTH - enemy.radius, enemy.x + knockback.x));
      enemy.y = Math.max(enemy.radius, Math.min(WORLD_HEIGHT - enemy.radius, enemy.y + knockback.y));
    }
    requestCombatImpactSound(impactProfile.soundTier, type, isCrit);
    if (finalDmg > 0) {
      registerComboHit(enemy.x, enemy.y);
      if (source === 'normal-attack' || source === 'elemental-skill' || source === 'elemental-burst') {
        const followup = registerSpecialUltimateDirectHit(
          specialUltimateEffectsRef.current,
          String(enemy.id),
          finalDmg,
        );
        specialUltimateEffectsRef.current = followup.state;
        specialUltimateDamageEventsRef.current.push(...followup.events);
      }
      if (impactSource === 'normal-attack') {
        HapticManager.trigger(isCrit ? 'M1_CRITICAL' : 'M1_HIT');
      } else if (impactSource === 'ultimate' || impactSource === 'special-ultimate') {
        HapticManager.trigger('ULTIMATE_IMPACT');
      }
      if (enemyWasAlive && enemy.hp <= 0 && enemy.type !== 'Boss') {
        damageFeedbackRef.current.spawnFinalHit({
          x: enemy.x,
          y: enemy.y,
          radius: enemy.radius,
          color: damageColor,
          isBoss: false,
        });
        HapticManager.trigger('FINAL_HIT');
        AetheriaAudioEngine.playFinalHit(type);
        hitStopRemainingMsRef.current = requestStrongestHitStop(hitStopRemainingMsRef.current, 58);
        if (screenShakeEnabled) {
          shakeRef.current.intensity = Math.max(shakeRef.current.intensity, 3);
        }
      }
    }
    

    let dmgText = `${isCrit ? 'CRIT ' : ''}${finalDmg}`;
    let textFontSize = 14;
    if (source === 'normal-attack') {
      textFontSize = isCrit ? 16 : 13;
    } else if (source === 'elemental-skill') {
      textFontSize = isCrit ? 20 : 16;
    } else if (source === 'elemental-burst' || source === 'special-ultimate') {
      textFontSize = isCrit ? 26 : 20;
    } else if (impactSource === 'dot' || impactSource === 'persistent-field') {
      textFontSize = isCrit ? 19 : 14;
    }

    // Floating damage integer (DOM Floaters)
    const finalTextColor = isCrit ? '#facc15' : damageColor;
    spawnTextRef.current(
      enemy.x + (Math.random() - 0.5) * 20,
      enemy.y - enemy.radius - 10,
      dmgText,
      finalTextColor,
      textFontSize,
      isCrit,
      true,
      {
        targetId: String(enemy.id),
        source: impactSource,
        amount: finalDmg,
        reaction: reactionName,
        isDot: impactSource === 'dot' || impactSource === 'persistent-field',
        motion: damageMotion,
        criticalStyle,
      },
    );

    if (reactionName) {
      spawnTextRef.current(
        enemy.x + (Math.random() - 0.5) * 20,
        enemy.y - enemy.radius - 35,
        reactionName,
        damageColor,
        13,
        true
      );
    }

  };

  // Keep the cast snapshot, but resolve delayed hits and waves with live mode/reward handlers.
  const deferredCombatRef = useRef({ applySkillDamage, applyKitStatusEffect, dispatchPortraitEvent, triggerSpawnWave });
  // Keep a single frame clock, but run the latest committed combat logic and callbacks.
  const combatFrameRef = useRef<(now: number, delta: number) => void>(() => {});
  useLayoutEffect(() => {
    deferredCombatRef.current = { applySkillDamage, applyKitStatusEffect, dispatchPortraitEvent, triggerSpawnWave };
    const ctx = canvasRef.current?.getContext('2d');
    const genericTelegraphShape: CombatTelegraphGeometry = { x: 0, y: 0, radius: 60 };
    const stalkerTelegraphShape: CombatTelegraphGeometry = { x: 0, y: 0, radius: 105 };
    const weatherTelegraphShape: CombatTelegraphGeometry = { x: 0, y: 0, radius: 45, color: '#c084fc' };

    const applyCampaignBossActions = (enemy: any, actions: CampaignBossAction[]) => {
      actions.forEach((action, actionIndex) => {
        const id = `campaign_${enemy.id}_${performance.now()}_${actionIndex}`;
        if (action.kind === 'projectile') {
          bossProjectilesRef.current.push({
            id,
            type: action.projectileType,
            x: action.x,
            y: action.y,
            vx: action.vx,
            vy: action.vy,
            radius: action.radius,
            damage: action.damage,
            element: action.element,
            color: action.color,
            timer: action.timer,
            ownerId: enemy.id,
          });
          return;
        }

        if (action.kind === 'warning') {
          bossProjectilesRef.current.push({
            id,
            type: 'campaign_boss_warning',
            x: action.x,
            y: action.y,
            radius: action.radius,
            innerRadius: action.innerRadius,
            damage: action.damage,
            element: action.element,
            color: action.color,
            timer: action.delayFrames,
            maxTimer: action.delayFrames,
            impactLabel: action.label,
            knockback: action.knockback,
            ownerId: enemy.id,
          });
          return;
        }

        if (action.kind === 'patch') {
          bossProjectilesRef.current.push({
            id,
            type: 'campaign_boss_patch',
            x: action.x,
            y: action.y,
            radius: action.radius,
            damage: action.damage,
            element: action.element,
            color: action.color,
            timer: action.durationFrames,
            maxTimer: action.durationFrames,
            impactLabel: action.label,
            ownerId: enemy.id,
          });
          return;
        }

        if (action.kind === 'pull') {
          const pullAngle = Math.atan2(
            enemy.y - playerRef.current.y,
            enemy.x - playerRef.current.x,
          );
          playerRef.current.x = Math.max(
            25,
            Math.min(WORLD_WIDTH - 25, playerRef.current.x + Math.cos(pullAngle) * action.strength),
          );
          playerRef.current.y = Math.max(
            25,
            Math.min(WORLD_HEIGHT - 25, playerRef.current.y + Math.sin(pullAngle) * action.strength),
          );
          return;
        }

        spawnTextRef.current(
          enemy.x,
          enemy.y - enemy.radius - 28,
          action.text,
          action.color,
          action.emphasized ? 13 : 10,
          action.emphasized,
        );
      });
    };

    combatFrameRef.current = (now, delta) => {
      const {
        combatParty: currentParty,
        activePartyIndex: currentPartyIndex,
        isParrying: currentIsParrying,
        shieldActive: currentShieldActive,
        shieldWeight: currentShieldWeight,
        dimensions: currentDimensions,
        isDashing: currentIsDashing,
        timeDisordered: currentTimeDisordered,
        isPaused: currentIsPaused,
        isGameOver: currentIsGameOver,
        battleStarted: currentBattleStarted,
        countdownValue: currentCountdownValue,
        isUltCutsceneActive: currentIsUltCutsceneActive
      } = loopStateRef.current;

      const currentActiveChar = currentParty[currentPartyIndex] || null;
      if (!ctx || !canvasRef.current || !currentActiveChar) return;

      // Retain the last real frame. Overlays handle countdown and pause without a full-screen redraw.
      if (!currentBattleStarted || currentIsPaused || currentIsGameOver || currentCountdownValue !== null
        || currentIsUltCutsceneActive || loopStateRef.current.storyVictory || loopStateRef.current.dungeonVictory
        || loopStateRef.current.waveClearMessage) return;

      if (hitStopRemainingMsRef.current > 0) {
        if (!hitStopRenderPendingRef.current) {
          hitStopRemainingMsRef.current = Math.max(0, hitStopRemainingMsRef.current - delta);
          return;
        }
        hitStopRenderPendingRef.current = false;
      }

      const elapsedFrames = getElapsedCombatFrames(delta, combatSpeed);
      const frameSeconds = elapsedFrames / 60;
      const combatDeltaMs = frameSeconds * 1000;

      if (visualRecoilRef.current.remainingMs > 0) {
        const previousRemaining = visualRecoilRef.current.remainingMs;
        const nextRemaining = Math.max(0, previousRemaining - delta);
        const decay = previousRemaining > 0 ? nextRemaining / previousRemaining : 0;
        visualRecoilRef.current = {
          x: visualRecoilRef.current.x * decay,
          y: visualRecoilRef.current.y * decay,
          remainingMs: nextRemaining,
        };
      }
      if (attackAnticipationRef.current) {
        attackAnticipationRef.current.remainingMs = Math.max(
          0,
          attackAnticipationRef.current.remainingMs - combatDeltaMs,
        );
      }
      if (skillAnticipationRef.current) {
        skillAnticipationRef.current.remainingMs = Math.max(
          0,
          skillAnticipationRef.current.remainingMs - combatDeltaMs,
        );
      }

      const specialUltimateEventsToResolve = specialUltimateDamageEventsRef.current;
      specialUltimateDamageEventsRef.current = [];

      const actionTick = tickCombatActionQueue(
        combatActionQueueRef.current,
        combatDeltaMs,
        false,
      );
      combatActionQueueRef.current = actionTick.queue;
      actionTick.ready.forEach(action => {
        if (action.kind === 'normal-attack') resolveBasicAttack(action);
        else resolveElementalSkill(action);
      });

      if (enemiesRef.current.length > 0 && enemiesRef.current.every(e => e.hp <= 0)) {
        resolveAllEnemiesDefeated();
        return;
      }

      if (comboCountRef.current > 0) {
        comboTimeoutRef.current += elapsedFrames;
        if (comboTimeoutRef.current >= COMBO_TIMEOUT_FRAMES) {
          resetComboState();
        }
      }
      const dodge = advanceDodgeWindow(perfectDodgeWindowRef.current, elapsedFrames);
      if (perfectDodgeCooldownRef.current > 0) {
        perfectDodgeCooldownRef.current = remainingCombatTime(perfectDodgeCooldownRef.current - elapsedFrames);
      }

      // Keep bossHp and bossMaxHp in sync with the boss in enemiesRef.current
      const currentBoss = enemiesRef.current.find(e => e.type === 'Boss');
      if (currentBoss) {
        setBossHp(prev => (prev !== currentBoss.hp ? currentBoss.hp : prev));
        setBossMaxHp(prev => (prev !== currentBoss.maxHp ? currentBoss.maxHp : prev));
        const event = getBossMilestone(currentBoss.hp / currentBoss.maxHp, bossPhaseMilestonesRef.current);
        if (event) {
          spawnTextRef.current(currentBoss.x, currentBoss.y - currentBoss.radius - 72, event.label, event.color, event.key === '75' ? 14 : 18, true);
          if (screenShakeEnabled) shakeRef.current.intensity = event.shake;
        }
      } else {
        setBossHp(prev => (prev !== null ? null : prev));
      }

      // Weather Rotation timer (60fps * 20s = 1200 frames)
      weatherTimerRef.current -= elapsedFrames;
      if (weatherTimerRef.current <= 0) {
        weatherTimerRef.current = 1200; // 20s
        advanceCombatWeather();
      }

      // Apply Thunderstorm lightning strikes
      if (weatherRef.current === 'Thunderstorm') {
        if (lightningStrikeVisualRef.current) {
          lightningStrikeVisualRef.current.duration -= elapsedFrames;
          if (lightningStrikeVisualRef.current.duration <= 0) {
            lightningStrikeVisualRef.current = null;
          }
        }

        if (lightningWarningRef.current === null) {
          lightningTimerRef.current += elapsedFrames;
          if (lightningTimerRef.current >= 210) { // every 3.5s
            lightningTimerRef.current = 0;
            let tx = Math.random() * WORLD_WIDTH;
            let ty = Math.random() * WORLD_HEIGHT;
            const rand = Math.random();
            if (rand < 0.4) {
              tx = playerRef.current.x;
              ty = playerRef.current.y;
            } else if (rand < 0.8 && enemiesRef.current.filter(e => e.hp > 0).length > 0) {
              const aliveEnemies = enemiesRef.current.filter(e => e.hp > 0);
              const randEnemy = aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
              tx = randEnemy.x;
              ty = randEnemy.y;
            }
            lightningWarningRef.current = { x: tx, y: ty, timer: 50 };
          }
        } else {
          const warning = lightningWarningRef.current;
          warning.timer = remainingCombatTime(warning.timer - elapsedFrames);
          
          if (warning.timer <= 0) {
            // Set lightning strike visual bolt duration (e.g. 6 frames)
            lightningStrikeVisualRef.current = { x: warning.x, y: warning.y, duration: 6 };
            
            for (let p = 0; p < 15; p++) {
              particlesRef.current.push(new CombatParticle(warning.x, warning.y, '#a855f7', 3.5));
            }
            
            const playerDist = Math.hypot(playerRef.current.x - warning.x, playerRef.current.y - warning.y);
            if (playerDist < 45 + playerRef.current.radius && handlePlayerHit(null, 450) !== 'dodged') {
              spawnTextRef.current(playerRef.current.x, playerRef.current.y, '⚡ LIGHTNING! -450', '#a855f7', 12, true);
            }
            
            enemiesRef.current.forEach(enemy => {
              if (enemy.hp > 0) {
                const enemyDist = Math.hypot(enemy.x - warning.x, enemy.y - warning.y);
                if (enemyDist < 45 + enemy.radius) {
                  subtractEnemyHp(enemy, 1200, 'weather');
                  spawnTextRef.current(enemy.x, enemy.y - 10, '1200 ⚡', '#a855f7', 12, true);
                }
              }
            });
            
            if (screenShakeEnabled) {
              shakeRef.current.intensity = 10;
            }
            
            lightningWarningRef.current = null;
          }
        }
      } else {
        lightningStrikeVisualRef.current = null;
        lightningWarningRef.current = null;
      }

      if (weatherRef.current === 'Meteor Shower') {
        weatherMeteorTimerRef.current += elapsedFrames;
        if (weatherMeteorTimerRef.current >= 165) {
          weatherMeteorTimerRef.current = 0;
          const aliveEnemies = enemiesRef.current.filter(e => e.hp > 0);
          const targetEnemy = aliveEnemies.length > 0 && Math.random() < 0.55
            ? aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)]
            : null;
          bossProjectilesRef.current.push({
            id: 'weather_meteor_' + Date.now(),
            type: 'meteor_warning',
            source: 'weather_meteor',
            x: targetEnemy ? targetEnemy.x : playerRef.current.x + (Math.random() - 0.5) * 260,
            y: targetEnemy ? targetEnemy.y : playerRef.current.y + (Math.random() - 0.5) * 260,
            radius: 48,
            damage: 150,
            color: '#fb923c',
            timer: 55,
            maxTimer: 55
          });
        }
      } else {
        weatherMeteorTimerRef.current = 0;
      }

      // Local slow down factor for bullet frames
      const isBulletTime = currentTimeDisordered > 0;
      const speedModifier = isBulletTime ? 0.35 : 1.0;
      if (isBulletTime) setTimeDisordered(t => Math.max(0, t - elapsedFrames));

      // Decrement dodge and parry cooldowns (scaled by combatSpeed)
      if (dodgeCdRef.current > 0) {
        dodgeCdRef.current = remainingCombatTime(dodgeCdRef.current - frameSeconds);
        setDodgeCd(dodgeCdRef.current);
      }
      if (parryCdRef.current > 0) {
        parryCdRef.current = remainingCombatTime(parryCdRef.current - frameSeconds);
        setParryCd(parryCdRef.current);
      }
      if (parryTapTimeRef.current > 0) {
        parryTapTimeRef.current = remainingCombatTime(parryTapTimeRef.current - frameSeconds);
        if (!parryHeldRef.current && !parryTapTimeRef.current) releaseParry();
      }
      if (basicAttackCooldownRef.current > 0) {
        basicAttackCooldownRef.current = remainingCombatTime(basicAttackCooldownRef.current - frameSeconds);
      }

      portraitCombatRef.current = tickPortraitCombatState(portraitCombatRef.current, frameSeconds);
      const specialUltimateTick = tickSpecialUltimateEffects(specialUltimateEffectsRef.current, frameSeconds);
      specialUltimateEffectsRef.current = specialUltimateTick.state;
      // Timed pulses are due now. Hit-triggered echoes stay queued for the next frame.
      specialUltimateEventsToResolve.push(...specialUltimateTick.events);

      let impactCenters: Map<string, { x: number; y: number; radius: number }> | undefined;
      let stormRoots: Map<string, number> | undefined;
      specialUltimateEventsToResolve.forEach(event => {
        if (event.kind === 'root') {
          (stormRoots ??= new Map()).set(event.targetId, event.duration);
          return;
        }
        if (event.kind === 'pull') {
          const center = impactCenters?.get(event.centerTargetId);
          if (!center) return;
          enemiesRef.current.forEach(enemy => {
            if (enemy.hp <= 0 || enemy.type === 'Boss' || String(enemy.id) === event.centerTargetId) return;
            const dx = center.x - enemy.x;
            const dy = center.y - enemy.y;
            const distance = Math.hypot(dx, dy);
            if (distance <= 1 || distance > event.radius + enemy.radius) return;
            const pullDistance = Math.min(event.distance, Math.max(0, distance - center.radius - enemy.radius - 4));
            enemy.x = Math.max(enemy.radius, Math.min(WORLD_WIDTH - enemy.radius, enemy.x + (dx / distance) * pullDistance));
            enemy.y = Math.max(enemy.radius, Math.min(WORLD_HEIGHT - enemy.radius, enemy.y + (dy / distance) * pullDistance));
          });
          return;
        }

        const target = enemiesRef.current.find(enemy => String(enemy.id) === event.targetId && enemy.hp > 0);
        if (!target) return;
        // A lethal burst still pulls from its impact point. Skipped hits have no center.
        (impactCenters ??= new Map()).set(event.targetId, { x: target.x, y: target.y, radius: target.radius });
        applySkillDamage(
          target,
          event.damage,
          event.element,
          createReactionContext('persistent-field', true, false),
          false,
          false,
          event.maxFinalDamage,
        );
        spawnTextRef.current(target.x, target.y - target.radius - 45, event.label, getElementColorHex(event.element), 10, true);
      });
      const partyEffectTick = tickPartyEffects(
        partyEffectsRef.current,
        frameSeconds,
        { [currentActiveChar.id]: playerRef.current, ignis: playerRef.current }
      );
      partyEffectsRef.current = partyEffectTick.state;
      if (partyEffectTick.healingTicks > 0) healFromSkill(0.02, partyEffectTick.healingTicks);
      partyEffectTick.events.forEach(event => {
        const sourceElement = currentParty.find(character => character.id === event.sourceCharacterId)?.element ?? 'Electro';
        enemiesRef.current.forEach(enemy => {
          if (enemy.hp <= 0 || Math.hypot(enemy.x - event.position.x, enemy.y - event.position.y) > event.radius + enemy.radius) return;
          applySkillDamage(enemy, event.damage, sourceElement, event.reactionContext, false, false);
          const fieldLabel = event.sourceCharacterId === 'ignis' ? 'MAGMA PULSE'
          : event.sourceCharacterId === 'lyra' ? 'FROST LOTUS'
            : event.sourceCharacterId === 'goliath' ? 'MONOLITH PULSE'
              : event.sourceCharacterId === 'raijin' ? 'RAIJU LIGHTNING'
                : event.sourceCharacterId === 'zephyr' ? 'GALE TYPHOON'
                  : event.sourceCharacterId === 'kaelen' ? 'ABYSSAL BROADSIDE'
                    : 'STORM FIELD';
          spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 30, fieldLabel, getElementColorHex(sourceElement), 9, false);
        });
        if (event.sourceCharacterId === 'goliath') {
          const addedHp = newShieldHp(300);
          replacePersonalShield('Geo', loopStateRef.current.shieldWeight + addedHp);
          spawnTextRef.current(playerRef.current.x, playerRef.current.y - 48, `AEGIS +${addedHp}`, '#fbbf24', 10, true);
        }
      });

      // Clear Screen
      ctx.clearRect(0, 0, currentDimensions.width, currentDimensions.height);

      const cameraFrame = cameraDirectorRef.current.update(delta, {
        playerX: playerRef.current.x,
        playerY: playerRef.current.y,
        viewportWidth: currentDimensions.width,
        viewportHeight: currentDimensions.height,
        worldWidth: WORLD_WIDTH,
        worldHeight: WORLD_HEIGHT,
        motionIntensity: motionIntensityRef.current,
      });
      cameraFrameRef.current = cameraFrame;
      const camX = cameraFrame.left;
      const camY = cameraFrame.top;

      ctx.save();

      // Apply screenshake
      if (shakeRef.current.intensity > 0.5) {
        const shakeMod = isMobile ? 0.5 : 1.0;
        ctx.translate(shakeRef.current.x * shakeMod, shakeRef.current.y * shakeMod);
        shakeRef.current.intensity *= 0.8;
        shakeRef.current.x = (Math.random() - 0.5) * shakeRef.current.intensity;
        shakeRef.current.y = (Math.random() - 0.5) * shakeRef.current.intensity;
      }

      // Canvas rendering and pointer projection share this same cinematic frame.
      ctx.translate(currentDimensions.width / 2, currentDimensions.height / 2);
      ctx.scale(cameraFrame.zoom, cameraFrame.zoom);
      ctx.translate(-cameraFrame.centerX, -cameraFrame.centerY);

      arenaFloorRef.current.draw(ctx, arenaLocationRef.current, WORLD_WIDTH, WORLD_HEIGHT);

      // Draw bounding arena wall in world coordinates
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(5, 5, WORLD_WIDTH - 10, WORLD_HEIGHT - 10);

      // Draw Sunny Weather Lens Flare in background (adjusted to viewport coordinates)
      if (weatherRef.current === 'Sunny') {
        const sunGrad = ctx.createRadialGradient(camX + currentDimensions.width * 0.85, 50, 10, camX + currentDimensions.width * 0.85, 50, 200);
        sunGrad.addColorStop(0, 'rgba(251, 191, 36, 0.08)');
        sunGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.02)');
        sunGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(
          cameraFrame.left,
          cameraFrame.top,
          currentDimensions.width / cameraFrame.zoom,
          currentDimensions.height / cameraFrame.zoom,
        );
      }

      partyEffectsRef.current.effects.forEach(effect => {
        ctx.save();
        if (effect.kind === 'reaction-field') {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.08)';
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.7)';
          ctx.setLineDash([10, 8]);
        } else if (effect.kind === 'whirlpool') {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.10)';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
          ctx.setLineDash([4, 7]);
        } else if (effect.kind === 'electric-field') {
          ctx.fillStyle = 'rgba(168, 85, 247, 0.10)';
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.8)';
          ctx.setLineDash([3, 5]);
        } else {
          ctx.fillStyle = 'rgba(216, 180, 254, 0.05)';
          ctx.strokeStyle = 'rgba(216, 180, 254, 0.45)';
          ctx.setLineDash([8, 10]);
        }
        ctx.lineWidth = effect.kind === 'whirlpool' ? 3 : 2;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, effect.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      drawSpecialUltimateFollowupVfx(
        ctx,
        specialUltimateEffectsRef.current,
        enemiesRef.current,
        now,
        feedbackQuality === 'low' || motionIntensityRef.current === 0,
      );

      // --- PLAYER MOVEMENT CONTROL ---
      let dx = 0;
      let dy = 0;
      if (keyboardState.current['w'] || keyboardState.current['arrowup']) dy -= 1;
      if (keyboardState.current['s'] || keyboardState.current['arrowdown']) dy += 1;
      if (keyboardState.current['a'] || keyboardState.current['arrowleft']) dx -= 1;
      if (keyboardState.current['d'] || keyboardState.current['arrowright']) dx += 1;

      // Mobile joystick inputs overrides keyboard WASD
      const joystickActive = mobileJoystickState.current.active && Math.hypot(mobileJoystickState.current.x, mobileJoystickState.current.y) > 0.05;
      if (joystickActive) {
        dx = mobileJoystickState.current.x;
        dy = mobileJoystickState.current.y;
      }

      // Normalize speed
      const isMoving = dx !== 0 || dy !== 0;
      const isShiftHeld = keyboardState.current['shift'];
      const activeWeather = weatherRef.current;
      
      let runningSpeed = loopStateRef.current.dungeonMode && loopStateRef.current.dungeonBuffs.includes('Zephyr Pace') ? 2.5 * 1.15 : 2.5;
      
      if (isMoving && isShiftHeld && staminaRef.current > 0) {
        const sprintRate = loopStateRef.current.dungeonMode && loopStateRef.current.dungeonBuffs.includes('Zephyr Pace') ? 3.8 * 1.15 : 3.8;
        runningSpeed = sprintRate;
        const baseDrain = (15 / 60) * elapsedFrames;
        const drainRate = activeWeather === 'Snow' ? baseDrain * 2.5 : baseDrain;
        staminaRef.current = Math.max(0, staminaRef.current - drainRate);
      } else {
        const baseRegen = (25 / 60) * elapsedFrames;
        staminaRef.current = Math.min(100, staminaRef.current + baseRegen);
      }

      // Sync React state stamina periodically to avoid performance bottlenecks
      if (Math.random() < 0.1) {
        setStamina(Math.round(staminaRef.current));
      }

      if (isMoving) {
        const mag = Math.hypot(dx, dy);
        const has2Anemo = loopStateRef.current.activeResonances.some(r => r.key === 'anemo');
        const resonanceSpeedMultiplier = has2Anemo ? 1.15 : 1.0;
        const glideFraction = elapsedFrames > 0 ? dodge.glideFrames / elapsedFrames : 0;
        let finalPlayerSpeed = (runningSpeed + (8.2 - runningSpeed) * glideFraction)
          * getWeatherMoveSpeedMultiplier(activeWeather);
        
        const standsOnIcePatch = bossProjectilesRef.current.some(
          proj => proj.type === 'ice_patch' && Math.hypot(playerRef.current.x - proj.x, playerRef.current.y - proj.y) < proj.radius
        );
        if (standsOnIcePatch) {
          finalPlayerSpeed *= 0.5;
        }
        const currentSpeed = finalPlayerSpeed * speedModifier * resonanceSpeedMultiplier;
        playerRef.current.x = Math.max(25, Math.min(WORLD_WIDTH - 25, playerRef.current.x + (dx / mag) * currentSpeed * elapsedFrames));
        playerRef.current.y = Math.max(25, Math.min(WORLD_HEIGHT - 25, playerRef.current.y + (dy / mag) * currentSpeed * elapsedFrames));

        // Save last directional vectors
        playerRef.current.lastDirX = dx / mag;
        playerRef.current.lastDirY = dy / mag;

        // Add continuous trail walk particles depending on active element
        if (Math.random() < 0.25) {
          particlesRef.current.push(new CombatParticle(playerRef.current.x, playerRef.current.y, getElementColorHex(currentActiveChar.element), 2.5));
        }
      }

      // Draw stamina wheel next to player if not full (100)
      if (staminaRef.current < 100) {
        const stamPercent = staminaRef.current / 100;
        ctx.save();
        ctx.beginPath();
        // Draw background track
        ctx.arc(playerRef.current.x + playerRef.current.radius + 10, playerRef.current.y, 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.4)';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        // Draw active bar
        ctx.beginPath();
        ctx.arc(playerRef.current.x + playerRef.current.radius + 10, playerRef.current.y, 8, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * stamPercent));
        ctx.strokeStyle = activeWeather === 'Snow' ? '#38bdf8' : '#fbbf24'; // Cold cyan in snow, warm gold normally
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      setCombatParty(pList => tickCombatPartyTimers(pList, elapsedFrames));

      // --- UPDATE & DRAW BOSS PROJECTILES/HAZARDS ---
      const activeProjectiles: any[] = [];
      const projectileOwner = (ownerId?: string) => ownerId == null
        ? null
        : enemiesRef.current.find(enemy => enemy.id === ownerId) ?? null;
      bossProjectilesRef.current.forEach(proj => {
        const previousTimer = proj.timer;
        proj.timer -= elapsedFrames;
        proj.timer = remainingCombatTime(proj.timer);

        if (proj.vx !== undefined && proj.vy !== undefined) {
          proj.x += proj.vx * speedModifier * elapsedFrames;
          proj.y += proj.vy * speedModifier * elapsedFrames;
        }

        let isExpired = proj.timer <= 0;

        // Collision check with player
        const distToPlayer = Math.hypot(playerRef.current.x - proj.x, playerRef.current.y - proj.y);

        if (proj.type === 'fireball' || proj.type === 'ice_shard' || proj.type === 'lightning_orb') {
          if (distToPlayer < playerRef.current.radius + proj.radius) {
            handlePlayerHit(projectileOwner(proj.ownerId), proj.damage);
            isExpired = true;

            // Spawn hit particles
            for (let i = 0; i < 8; i++) {
              particlesRef.current.push(new CombatParticle(proj.x, proj.y, proj.color, 2));
            }
          }
          // Out of bounds check
          if (proj.x < 0 || proj.x > 2000 || proj.y < 0 || proj.y > 2000) {
            isExpired = true;
          }
        } 
        else if (
          proj.type === 'ice_patch'
          || proj.type === 'fire_patch'
          || proj.type === 'campaign_boss_patch'
        ) {
          // Continuous damage check
          if (distToPlayer < proj.radius) {
            const hits = countCombatTicks(previousTimer, proj.timer, 25);
            for (let tick = 0; tick < hits; tick++) {
              handlePlayerHit(projectileOwner(proj.ownerId), proj.damage);
            }
          }
        }
        else if (
          proj.type === 'meteor_warning'
          || proj.type === 'lightning_strike_warning'
          || proj.type === 'archetype_artillery_warning'
          || proj.type === 'archetype_mimic_warning'
          || proj.type === 'campaign_boss_warning'
        ) {
          if (isExpired) {
            // Detonate / strike!
            const insideOuter = distToPlayer < proj.radius;
            const outsideInner = proj.innerRadius === undefined || distToPlayer > proj.innerRadius;
            if (insideOuter && outsideInner) {
              const dodged = handlePlayerHit(projectileOwner(proj.ownerId), proj.damage) === 'dodged';
              if (!dodged && (proj.type === 'meteor_warning' || proj.knockback)) {
                // Knockback player away from center of explosion
                const angle = Math.atan2(playerRef.current.y - proj.y, playerRef.current.x - proj.x);
                const knockback = proj.knockback ?? 75;
                playerRef.current.x = Math.max(25, Math.min(WORLD_WIDTH - 25, playerRef.current.x + Math.cos(angle) * knockback));
                playerRef.current.y = Math.max(25, Math.min(WORLD_HEIGHT - 25, playerRef.current.y + Math.sin(angle) * knockback));
              }
            }
            if (proj.source === 'weather_meteor') {
              enemiesRef.current.forEach(enemy => {
                if (enemy.hp <= 0) return;
                if (Math.hypot(enemy.x - proj.x, enemy.y - proj.y) < proj.radius + enemy.radius) {
                  subtractEnemyHp(enemy, 600, 'weather');
                  spawnTextRef.current(enemy.x, enemy.y - 12, '600 METEOR', '#fb923c', 11, true);
                }
              });
            }
            // Spawn explosion particles
            const particleColor = proj.color ?? (proj.type === 'meteor_warning' ? '#dc2626' : '#a855f7');
            const isRestrainedWarning = proj.type.startsWith('archetype_')
              || proj.type === 'campaign_boss_warning';
            const particleCount = isMobile ? 8 : isRestrainedWarning ? 12 : 20;
            for (let i = 0; i < particleCount; i++) {
              const part = new CombatParticle(proj.x, proj.y, particleColor, proj.type === 'meteor_warning' ? 4.5 : 3);
              part.vx *= 2.2;
              part.vy *= 2.2;
              particlesRef.current.push(part);
            }
            if (proj.type === 'meteor_warning') {
              spawnTextRef.current(proj.x, proj.y, '💥 METEOR! 💥', '#f97316', 12, true);
            } else if (proj.type === 'archetype_artillery_warning') {
              spawnTextRef.current(proj.x, proj.y, 'ARTILLERY IMPACT', '#fb923c', 11, true);
            } else if (proj.type === 'archetype_mimic_warning') {
              spawnTextRef.current(proj.x, proj.y, `MIMIC · ${proj.skillName ?? 'SKILL'}`, particleColor, 11, true);
            } else if (proj.type === 'campaign_boss_warning') {
              spawnTextRef.current(
                proj.x,
                proj.y,
                proj.impactLabel ?? 'BOSS IMPACT',
                particleColor,
                11,
                true,
              );
            } else {
              spawnTextRef.current(proj.x, proj.y, '⚡ BOLT! ⚡', '#a855f7', 11, true);
            }
          }
        }

        // Draw projectile/hazard on canvas
        ctx.save();
        if (proj.type === 'fireball') {
          ctx.shadowBlur = 12;
          ctx.shadowColor = proj.color;
          ctx.fillStyle = proj.color;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
        } 
        else if (proj.type === 'ice_shard') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = proj.color;
          ctx.fillStyle = proj.color;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        else if (proj.type === 'lightning_orb') {
          ctx.shadowBlur = 15;
          ctx.shadowColor = proj.color;
          ctx.fillStyle = proj.color;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        else if (proj.type === 'fire_patch') {
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        else if (proj.type === 'ice_patch') {
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        else if (proj.type === 'campaign_boss_patch') {
          const patchProgress = Math.max(0, proj.timer / Math.max(1, proj.maxTimer ?? proj.timer));
          ctx.globalAlpha = 0.18 + patchProgress * 0.18;
          ctx.fillStyle = proj.color;
          ctx.strokeStyle = proj.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        else if (
          proj.type === 'meteor_warning'
          || proj.type === 'lightning_strike_warning'
          || proj.type === 'archetype_artillery_warning'
          || proj.type === 'archetype_mimic_warning'
          || proj.type === 'campaign_boss_warning'
        ) {
          drawCombatTelegraph(
            ctx,
            proj,
            getCountdownTelegraphProgress(proj.timer, proj.maxTimer),
            getWarningCounterCue(proj.type, 'player-hit'),
            cameraFrame,
            isMobile,
          );
        }
        ctx.restore();

        if (!isExpired) {
          activeProjectiles.push(proj);
        }
      });
      bossProjectilesRef.current = activeProjectiles;

      // --- DRAW CRYSTAL PICKUP SHARDS ---
      for (let i = shardsRef.current.length - 1; i >= 0; i--) {
        const shard = shardsRef.current[i];
        shard.draw(ctx);

        // Check magnet collision with player
        const collDist = Math.hypot(playerRef.current.x - shard.x, playerRef.current.y - shard.y);
        if (collDist < playerRef.current.radius + shard.radius) {
          // Apply Bulwark Guard rogue-like buff (+40% shield strength) & Geo element resonance (+15%)
          const portraitShieldMultiplier = currentActiveChar.id === 'goliath'
            && isPortraitTierActive(currentActiveChar.portraitLevel ?? 0, 2)
            ? 1.2
            : 1;
          const baseShield = newShieldHp(
            (loopStateRef.current.dungeonMode && loopStateRef.current.dungeonBuffs.includes('Bulwark Guard') ? 840 : 600)
            * portraitShieldMultiplier
          );
          replacePersonalShield(shard.element, baseShield);
          
          spawnFloatingDamageText(
            playerRef.current.x,
            playerRef.current.y - 30,
            `💎 SHIELD: ${shard.element.toUpperCase()} CORE! (${baseShield} HP)`,
            getElementColorHex(shard.element),
            11
          );

          // Crescent Pike infusion needle trigger
          setCombatParty(pList => pList.map((c, idx) => {
            const effect = resolveWeaponEffect(c.equippedWeaponName);
            if (idx === currentPartyIndex && effect?.id === 'crescent-pike') {
              spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 45, '💉 INFUSION NEEDLE ACTIVE!', '#a78bfa', 11, true);
              return { ...c, crescentPikeTimer: (effect.aoeProcDurationSeconds || 0) * 60 };
            }
            return c;
          }));

          shardsRef.current.splice(i, 1);
        }
      }

      // --- ENEMIES AI AND DRAW STEP ---
      enemiesRef.current.forEach(enemy => {
        if (enemy.hp <= 0) return;

        const statusTick = tickCombatStatuses((enemy.statusEffects ??= []), frameSeconds);
        enemy.statusEffects = statusTick.statuses;
        enemy.veyraVulnerabilityTimer = Math.max(0, (enemy.veyraVulnerabilityTimer ?? 0) - frameSeconds);
        enemy.lyraCryoVulnerabilityTimer = Math.max(0, (enemy.lyraCryoVulnerabilityTimer ?? 0) - frameSeconds);
        enemy.zephyrResistanceTimer = Math.max(0, (enemy.zephyrResistanceTimer ?? 0) - frameSeconds);
        statusTick.events.forEach(event => {
          const sourceElement = currentParty.find(character => character.id === event.sourceCharacterId)?.element ?? 'Pyro';
          applySkillDamage(enemy, event.damage, sourceElement, event.reactionContext, false, false);
        });
        if (enemy.hp <= 0) return;

        // This pulse starts now, after the elapsed interval was charged to existing statuses.
        const rootDuration = stormRoots?.get(String(enemy.id));
        if (rootDuration) {
          const rootStatus: CombatStatusEffect = {
            id: 'special-ultimate:living-storm-root',
            type: 'root',
            sourceCharacterId: 'special-ultimate',
            sourceAbility: 'worldstorm-genesis',
            duration: rootDuration,
            remainingDuration: rootDuration,
            strength: 1,
            stackBehavior: 'refresh',
            visualKind: 'rooted',
          };
          enemy.statusEffects = applyCombatStatus(enemy.statusEffects, rootStatus, getEnemyTargetClass(enemy)).statuses;
          spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 42, 'ROOTED', '#86efac', 11, true);
        }

        // Freeze pauses the attack clocks too; projectiles already in flight tick independently.
        const frozen = enemy.isFrozen > 0;
        const targetStunned = isTargetStunned(enemy.statusEffects);
        const targetRooted = isTargetRooted(enemy.statusEffects);
        const statusMovementMultiplier = getStatusMovementMultiplier(enemy.statusEffects);
        partyEffectsRef.current.effects.forEach(effect => {
          if (effect.kind !== 'whirlpool' || enemy.type === 'Boss') return;
          const dx = effect.x - enemy.x;
          const dy = effect.y - enemy.y;
          const distance = Math.hypot(dx, dy);
          if (distance <= 34 || distance > effect.radius) return;
          const pullDistance = Math.min(distance - 34, 3.2 * elapsedFrames);
          enemy.x += (dx / distance) * pullDistance;
          enemy.y += (dy / distance) * pullDistance;
        });

        let archetypeMoveDirection: -1 | 0 | 1 = 1;
        let usesGenericTelegraph = true;
        let suppressGenericMovement = false;
        let stalkerStrikeImpact = false;
        const distanceToPlayer = Math.hypot(playerRef.current.x - enemy.x, playerRef.current.y - enemy.y);
        const archetypeId = enemy.type !== 'Boss' ? enemy.archetypeId as EnemyArchetypeId | undefined : undefined;
        const archetypeState: EnemyArchetypeRuntimeState | undefined = archetypeId ? enemy.archetypeState : undefined;

        if (enemy.archetypeBuffFrames > 0) {
          enemy.archetypeBuffFrames = Math.max(0, enemy.archetypeBuffFrames - elapsedFrames);
        }

        if (!frozen && archetypeId && archetypeState) {
          archetypeMoveDirection = getArchetypeMoveDirection(archetypeId, distanceToPlayer);
          if (!targetStunned && archetypeState.abilityCooldownFrames > 0) {
            archetypeState.abilityCooldownFrames = Math.max(
              0,
              archetypeState.abilityCooldownFrames - elapsedFrames
            );
          }

          if (archetypeId === 'channeler' && !targetStunned && archetypeState.abilityCooldownFrames <= 0) {
            const action = chooseChannelerSupportAction(
              enemy.id,
              enemiesRef.current.filter(candidate => !candidate.archetypeState?.escaped)
            );
            if (action) {
              const target = enemiesRef.current.find(candidate => candidate.id === action.targetId);
              if (target) {
                if (action.kind === 'revive') {
                  target.hp = Math.min(target.maxHp, action.amount);
                  target.archetypeState && (target.archetypeState.escaped = false);
                  spawnTextRef.current(target.x, target.y - target.radius - 30, 'REVIVED', '#86efac', 12, true);
                } else if (action.kind === 'heal') {
                  target.hp = Math.min(target.maxHp, target.hp + action.amount);
                  spawnTextRef.current(target.x, target.y - target.radius - 30, `+${action.amount} HP`, '#86efac', 11, true);
                } else {
                  target.archetypeBuffFrames = action.amount;
                  spawnTextRef.current(target.x, target.y - target.radius - 30, 'EMPOWERED', '#86efac', 11, true);
                }
                spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 28, action.kind.toUpperCase(), '#4ade80', 11, true);
              }
            }
            archetypeState.abilityCooldownFrames = enemy.type === 'Elite' ? 210 : 270;
          }

          if (archetypeId === 'artillery') {
            usesGenericTelegraph = false;
            if (!targetStunned && archetypeState.abilityCooldownFrames <= 0) {
              bossProjectilesRef.current.push({
                id: `artillery_${enemy.id}_${Date.now()}`,
                type: 'archetype_artillery_warning',
                ownerId: enemy.id,
                x: playerRef.current.x,
                y: playerRef.current.y,
                radius: enemy.type === 'Elite' ? 52 : 44,
                damage: enemy.type === 'Elite' ? 260 : 170,
                color: '#f97316',
                timer: enemy.type === 'Elite' ? 48 : 58,
                maxTimer: enemy.type === 'Elite' ? 48 : 58
              });
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 28, 'ARTILLERY LOCK', '#fdba74', 10, true);
              archetypeState.abilityCooldownFrames = enemy.type === 'Elite' ? 150 : 180;
            }
          }

          if (archetypeId === 'siphon') {
            usesGenericTelegraph = false;
            if ((archetypeState.beamFrames ?? 0) > 0) {
              suppressGenericMovement = true;
              if (distanceToPlayer > 360) {
                restoreSiphonedEnergy(enemy);
              } else {
                const drainTimer = tickSiphonDrainTimer(
                  archetypeState.beamFrames ?? SIPHON_DRAIN_INTERVAL_FRAMES,
                  elapsedFrames
                );
                archetypeState.beamFrames = drainTimer.remainingFrames;
                if (drainTimer.shouldDrain) {
                  const activeCharacter = loopStateRef.current.activeChar;
                  if (activeCharacter) {
                    const transfer = getSiphonEnergyTransfer(activeCharacter.ultimateEnergy);
                    if (transfer.stolenEnergy > 0) {
                      archetypeState.stolenEnergy = Math.round(
                        ((archetypeState.stolenEnergy ?? 0) + transfer.stolenEnergy) * 100
                      ) / 100;
                      const debits = archetypeState.stolenEnergyByHero ??= {};
                      const previousDebit = debits[activeCharacter.id] ?? 0;
                      debits[activeCharacter.id] = Math.round((previousDebit + transfer.stolenEnergy) * 100) / 100;
                      updateEnergy(c => c.id === activeCharacter.id ? transfer.remainingEnergy : c.ultimateEnergy);
                      spawnTextRef.current(
                        playerRef.current.x,
                        playerRef.current.y - 42,
                        `-${transfer.stolenEnergy} ULT (5%)`,
                        '#d8b4fe',
                        10
                      );
                    }
                  }
                }
              }
            } else if (!targetStunned && archetypeState.abilityCooldownFrames <= 0 && distanceToPlayer <= 340) {
              archetypeState.beamFrames = SIPHON_DRAIN_INTERVAL_FRAMES;
              archetypeState.stolenEnergy = 0;
              archetypeState.stolenEnergyByHero = undefined;
              archetypeState.abilityCooldownFrames = SIPHON_DRAIN_INTERVAL_FRAMES;
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 30, 'ULTIMATE SIPHON', '#d8b4fe', 12, true);
            }
          }

          if (archetypeId === 'mimic') {
            usesGenericTelegraph = false;
            const copiedSkill = lastPlayerSkillRef.current;
            if (!targetStunned && copiedSkill && archetypeState.abilityCooldownFrames <= 0) {
              bossProjectilesRef.current.push({
                id: `mimic_${enemy.id}_${Date.now()}`,
                type: 'archetype_mimic_warning',
                ownerId: enemy.id,
                skillName: copiedSkill.name,
                x: playerRef.current.x,
                y: playerRef.current.y,
                radius: enemy.type === 'Elite' ? 58 : 48,
                damage: Math.round(copiedSkill.damage * (enemy.type === 'Elite' ? 1.25 : 0.9)),
                color: getElementColorHex(copiedSkill.element),
                timer: enemy.type === 'Elite' ? 50 : 62,
                maxTimer: enemy.type === 'Elite' ? 50 : 62
              });
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 30, `MIMIC · ${copiedSkill.name}`, '#f8fafc', 11, true);
              archetypeState.abilityCooldownFrames = enemy.type === 'Elite' ? 225 : 285;
            }
          }

          if (archetypeId === 'summoner' && !targetStunned && archetypeState.abilityCooldownFrames <= 0) {
            const activeMinions = enemiesRef.current.filter(candidate =>
              candidate.hp > 0 && candidate.summonerOwnerId === enemy.id
            ).length;
            if (activeMinions < (enemy.type === 'Elite' ? 3 : 2)) {
              const minionHp = Math.max(120, Math.round(enemy.maxHp * 0.12));
              enemiesRef.current.push({
                id: `summoned_${enemy.id}_${Date.now()}_${activeMinions}`,
                name: 'Abyss Wisp',
                type: 'Normal' as const,
                color: '#7c3aed',
                x: enemy.x + (Math.random() - 0.5) * 80,
                y: enemy.y + (Math.random() - 0.5) * 80,
                radius: 13,
                hp: minionHp,
                maxHp: minionHp,
                speed: 1.8,
                activeElements: [] as ElementType[],
                telegraphTimer: 0,
                isFrozen: 0,
                burningTicks: 0,
                isSummonedMinion: true,
                summonerOwnerId: enemy.id,
                statusEffects: [] as CombatStatusEffect[]
              });
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 28, 'ABYSS WISP SUMMONED', '#c4b5fd', 10, true);
            }
            archetypeState.abilityCooldownFrames = enemy.type === 'Elite' ? 255 : 315;
          }

          if (archetypeId === 'stalker') {
            usesGenericTelegraph = false;
            suppressGenericMovement = true;
            if ((archetypeState.vanishFrames ?? 0) > 0 && !targetRooted) {
              archetypeState.vanishFrames = Math.max(0, (archetypeState.vanishFrames ?? 0) - elapsedFrames);
              if ((archetypeState.vanishFrames ?? 0) <= 0) {
                const ambush = getStalkerAmbushPosition(playerRef.current, enemy.type === 'Elite' ? 78 : 92);
                enemy.x = Math.max(35, Math.min(WORLD_WIDTH - 35, ambush.x));
                enemy.y = Math.max(35, Math.min(WORLD_HEIGHT - 35, ambush.y));
                archetypeState.strikeFrames = enemy.type === 'Elite' ? 18 : 24;
                enemy.stalkerTelegraphDuration = archetypeState.strikeFrames;
                spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 26, 'BACK ATTACK', '#fca5a5', 10, true);
              }
            } else if ((archetypeState.strikeFrames ?? 0) > 0) {
              archetypeState.strikeFrames = Math.max(0, (archetypeState.strikeFrames ?? 0) - elapsedFrames);
              if ((archetypeState.strikeFrames ?? 0) <= 0) {
                stalkerStrikeImpact = true;
                if (Math.hypot(playerRef.current.x - enemy.x, playerRef.current.y - enemy.y) < 105) {
                  handlePlayerHit(enemy, enemy.type === 'Elite' ? 290 : 190);
                }
                archetypeState.abilityCooldownFrames = enemy.type === 'Elite' ? 225 : 285;
              }
            } else if (!targetStunned && !targetRooted && archetypeState.abilityCooldownFrames <= 0) {
              archetypeState.vanishFrames = enemy.type === 'Elite' ? 36 : 48;
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 25, 'STALKER VANISHED', '#94a3b8', 10);
            } else {
              suppressGenericMovement = false;
            }
          }

          if (archetypeId === 'relic-carrier') {
            usesGenericTelegraph = false;
            if (!archetypeState.escaped && !targetRooted && isRelicCarrierAtExit(enemy.x, enemy.y)) {
              archetypeState.escaped = true;
              enemy.hp = 0;
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 26, 'RELIC CARRIER ESCAPED', '#fde68a', 12, true);
            }
          }
        }

        if (enemy.hp <= 0) return;

        // --- REAL BOSS MECHANICS AI STEP ---
        if (!frozen && enemy.type === 'Boss') {
          enemy.phase = getBossPhase(enemy.hp / enemy.maxHp);

          // Attack logic
          if (enemy.attackCooldown === undefined) {
            enemy.attackCooldown = 0;
          }
          if (enemy.attackCooldown > 0) {
            enemy.attackCooldown -= elapsedFrames;
          }

          const targetX = playerRef.current.x;
          const targetY = playerRef.current.y;
          const angle = Math.atan2(targetY - enemy.y, targetX - enemy.x);

          if (enemy.campaignMechanicId) {
            const mechanicStep = stepCampaignBossMechanic(
              enemy.campaignMechanicState ?? createCampaignBossMechanicState(),
              {
                mechanicId: enemy.campaignMechanicId,
                phase: enemy.phase as 1 | 2 | 3,
                combatSpeed: elapsedFrames,
                bossX: enemy.x,
                bossY: enemy.y,
                targetX,
                targetY,
                random: Math.random,
              },
            );
            enemy.campaignMechanicState = mechanicStep.state;
            applyCampaignBossActions(enemy, mechanicStep.actions);
          }
          else if (enemy.bossType === 'fire_dragon') {
            // FIRE DRAGON MECHANICS
            // Phase 1+: Fireballs every 110 frames
            if (enemy.attackCooldown <= 0) {
              enemy.attackCooldown = 110;
              const speed = 4.5;
              bossProjectilesRef.current.push({
                id: 'fireball_' + Date.now(),
                type: 'fireball',
                ownerId: enemy.id,
                x: enemy.x,
                y: enemy.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                radius: 12,
                damage: 260,
                element: 'Pyro',
                color: '#f97316',
                timer: 400
              });
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 20, '🔥 Fireball!', '#f97316', 10);
            }

            // Phase 2+: Arena burns - spawn random fire patches
            if (enemy.phase >= 2) {
              if (enemy.firePatchTimer === undefined) enemy.firePatchTimer = 0;
              enemy.firePatchTimer += elapsedFrames;
              if (enemy.firePatchTimer > 180) {
                enemy.firePatchTimer = 0;
                for (let k = 0; k < 3; k++) {
                  const px = targetX + (Math.random() - 0.5) * 350;
                  const py = targetY + (Math.random() - 0.5) * 350;
                  bossProjectilesRef.current.push({
                    id: 'fire_patch_' + Date.now() + '_' + k,
                    type: 'fire_patch',
                    ownerId: enemy.id,
                    x: px,
                    y: py,
                    radius: 45,
                    damage: 50,
                    element: 'Pyro',
                    color: '#ef4444',
                    timer: 300 // 5 seconds
                  });
                }
                spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 25, '🔥 Arena Burns!', '#ef4444', 11);
              }
            }

            // Phase 3: Meteor attack - falling meteors
            if (enemy.phase === 3) {
              if (enemy.meteorTimer === undefined) enemy.meteorTimer = 0;
              enemy.meteorTimer += elapsedFrames;
              if (enemy.meteorTimer > 90) {
                enemy.meteorTimer = 0;
                bossProjectilesRef.current.push({
                  id: 'meteor_' + Date.now(),
                  type: 'meteor_warning',
                  ownerId: enemy.id,
                  x: targetX,
                  y: targetY,
                  radius: 70,
                  damage: 600,
                  element: 'Pyro',
                  color: '#dc2626',
                  timer: 60, // 1s warning
                  maxTimer: 60
                });
                spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 30, '💥 Meteors Falling!', '#dc2626', 12, true);
              }
            }
          } 
          else if (enemy.bossType === 'ice_golem') {
            // ICE GOLEM MECHANICS
            // Phase 1+: Ice shards spread every 130 frames
            if (enemy.attackCooldown <= 0) {
              enemy.attackCooldown = 130;
              const speed = 4.0;
              const angles = [angle - 0.25, angle, angle + 0.25];
              angles.forEach((ang, idx) => {
                bossProjectilesRef.current.push({
                  id: 'ice_shard_' + Date.now() + '_' + idx,
                  type: 'ice_shard',
                  ownerId: enemy.id,
                  x: enemy.x,
                  y: enemy.y,
                  vx: Math.cos(ang) * speed,
                  vy: Math.sin(ang) * speed,
                  radius: 10,
                  damage: 220,
                  element: 'Cryo',
                  color: '#38bdf8',
                  timer: 400
                });
              });
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 20, '❄️ Ice Shards!', '#38bdf8', 10);
            }

            // Phase 2+: Blizzard - spawn cold ice patches
            if (enemy.phase >= 2) {
              if (enemy.icePatchTimer === undefined) enemy.icePatchTimer = 0;
              enemy.icePatchTimer += elapsedFrames;
              if (enemy.icePatchTimer > 200) {
                enemy.icePatchTimer = 0;
                for (let k = 0; k < 2; k++) {
                  const px = targetX + (Math.random() - 0.5) * 300;
                  const py = targetY + (Math.random() - 0.5) * 300;
                  bossProjectilesRef.current.push({
                    id: 'ice_patch_' + Date.now() + '_' + k,
                    type: 'ice_patch',
                    ownerId: enemy.id,
                    x: px,
                    y: py,
                    radius: 50,
                    damage: 40,
                    element: 'Cryo',
                    color: '#bae6fd',
                    timer: 360 // 6 seconds
                  });
                }
                spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 25, '❄️ Blizzard slow fields!', '#bae6fd', 11);
              }
            }

            // Phase 3: Frozen Tomb field
            if (enemy.phase === 3) {
              const playerDist = Math.hypot(targetX - enemy.x, targetY - enemy.y);
              if (playerDist < 250) {
                const exposure = advanceFieldExposure(enemy.frozenFieldRemainder ?? 0, elapsedFrames);
                enemy.frozenFieldRemainder = exposure.remainder;
                for (let check = 0; check < exposure.checks; check++) {
                  if (Math.random() < 0.05 && handlePlayerHit(enemy, 100) !== 'dodged') {
                    spawnTextRef.current(targetX, targetY - 20, '❄️ FROZEN FIELD -100', '#0284c7', 10);
                  }
                }
              }

              ctx.save();
              ctx.globalAlpha = 0.08;
              ctx.fillStyle = '#0284c7';
              ctx.strokeStyle = 'rgba(2, 132, 199, 0.4)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(enemy.x, enemy.y, 250, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
          }
          else if (enemy.bossType === 'thunderbird') {
            // TEMPEST THUNDERBIRD MECHANICS
            // Phase 1+: Rapid lightning warnings/strikes every 90 frames
            if (enemy.attackCooldown <= 0) {
              enemy.attackCooldown = 90;
              bossProjectilesRef.current.push({
                id: 'lightning_' + Date.now(),
                type: 'lightning_strike_warning',
                ownerId: enemy.id,
                x: targetX,
                y: targetY,
                radius: 40,
                damage: 280,
                element: 'Electro',
                color: '#a855f7',
                timer: 45, // 0.75s warning
                maxTimer: 45
              });
              spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 20, '⚡ Lightning strike targeting!', '#a855f7', 10);
            }

            // Phase 2+: Lightning walls
            if (enemy.phase >= 2) {
              if (enemy.lightningWallTimer === undefined) enemy.lightningWallTimer = 0;
              enemy.lightningWallTimer += elapsedFrames;
              if (enemy.lightningWallTimer > 210) {
                enemy.lightningWallTimer = 0;
                const offsets = [
                  { dx: -120, dy: 60 },
                  { dx: 120, dy: 60 },
                  { dx: 0, dy: -120 }
                ];
                offsets.forEach((off, idx) => {
                  bossProjectilesRef.current.push({
                    id: 'lightning_wall_' + Date.now() + '_' + idx,
                    type: 'lightning_strike_warning',
                    ownerId: enemy.id,
                    x: targetX + off.dx,
                    y: targetY + off.dy,
                    radius: 35,
                    damage: 250,
                    element: 'Electro',
                    color: '#a855f7',
                    timer: 40,
                    maxTimer: 40
                  });
                });
                spawnTextRef.current(enemy.x, enemy.y - enemy.radius - 25, '⚡ Lightning Wall!', '#a855f7', 11);
              }
            }

            // Phase 3: Continuous thunderstorm strikes
            if (enemy.phase === 3) {
              if (enemy.thunderstormTimer === undefined) enemy.thunderstormTimer = 0;
              enemy.thunderstormTimer += elapsedFrames;
              if (enemy.thunderstormTimer > 45) {
                enemy.thunderstormTimer = 0;
                bossProjectilesRef.current.push({
                  id: 'thunderstorm_' + Date.now(),
                  type: 'lightning_strike_warning',
                  ownerId: enemy.id,
                  x: targetX + (Math.random() - 0.5) * 60,
                  y: targetY + (Math.random() - 0.5) * 60,
                  radius: 30,
                  damage: 320,
                  element: 'Electro',
                  color: '#a855f7',
                  timer: 35,
                  maxTimer: 35
                });
              }
            }
          }
        }

        // Apply Superconduct DEF Shred timer checks
        if (enemy.defShredTimer && enemy.defShredTimer > 0) {
          enemy.defShredTimer -= elapsedFrames;
          // Draw a dotted purple ring around shred-debuffed enemies
          ctx.save();
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.radius + 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (archetypeId === 'stalker' && archetypeState) {
          const strikeProgress = getStalkerTelegraphProgress(
            archetypeState.strikeFrames ?? 0,
            enemy.stalkerTelegraphDuration ?? (enemy.type === 'Elite' ? 18 : 24),
            stalkerStrikeImpact,
          );
          if (strikeProgress !== null) {
            stalkerTelegraphShape.x = enemy.x;
            stalkerTelegraphShape.y = enemy.y;
            stalkerTelegraphShape.cueOffsetY = Math.max(enemy.radius, stalkerTelegraphShape.radius) + 20 / cameraFrame.zoom;
            drawCombatTelegraph(
              ctx,
              stalkerTelegraphShape,
              strikeProgress,
              getWarningCounterCue('stalker_strike', 'player-hit'),
              cameraFrame,
              isMobile,
            );
          }
        }

        if (frozen) {
          enemy.isFrozen = remainingCombatTime(enemy.isFrozen - elapsedFrames);
          // Draw frozen visual overlay iceblock cube
          ctx.save();
          ctx.fillStyle = 'rgba(186, 230, 253, 0.4)';
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 2;
          ctx.fillRect(enemy.x - enemy.radius - 4, enemy.y - enemy.radius - 4, enemy.radius * 2 + 8, enemy.radius * 2 + 8);
          ctx.strokeRect(enemy.x - enemy.radius - 4, enemy.y - enemy.radius - 4, enemy.radius * 2 + 8, enemy.radius * 2 + 8);
          ctx.restore();
          
          // Render frozen enemy icon details
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
          ctx.fillStyle = '#bae6fd';
          ctx.fill();
          return; // Skip AI chase movement while frozen
        }

        // Apply burning continuous tick damage checks
        if (enemy.burningTicks > 0) {
          const previousBurningTicks = enemy.burningTicks;
          enemy.burningTicks = remainingCombatTime(previousBurningTicks - elapsedFrames);
          const burnTicks = countCombatTicks(previousBurningTicks, enemy.burningTicks, 20);
          for (let tick = 0; tick < burnTicks && enemy.hp > 0; tick++) {
            const burnTickDamage = enemy.burningTickDamage || 20;
            subtractEnemyHp(enemy, burnTickDamage);
            registerComboHit(enemy.x, enemy.y);
            textsRef.current.push(new FloatingDamageText(enemy.x + (Math.random() - 0.5) * 15, enemy.y - enemy.radius, `${burnTickDamage} 🔥`, '#f43f5e', 11));
          }
        }

        if (enemy.hp <= 0) return;

        // AI Chasing logic
        const angleToPlayer = Math.atan2(playerRef.current.y - enemy.y, playerRef.current.x - enemy.x);
        enemy.facingX = Math.cos(angleToPlayer);
        enemy.facingY = Math.sin(angleToPlayer);
        // Apply a global 0.6x speed slowdown to make overall wave enemies slower as requested
        const globalWaveEnemySlowerMultiplier = 0.6;
        const weatherEnemySpeed = getWeatherEnemySpeedMultiplier(weatherRef.current);
        const archetypeBuffSpeed = enemy.archetypeBuffFrames > 0 ? 1.15 : 1;
        if (!targetStunned && !suppressGenericMovement && archetypeMoveDirection !== 0) {
          const movementStep = enemy.speed
            * weatherEnemySpeed
            * speedModifier
            * globalWaveEnemySlowerMultiplier
            * statusMovementMultiplier
            * archetypeBuffSpeed
            * elapsedFrames
            * archetypeMoveDirection;
          enemy.x = Math.max(20, Math.min(WORLD_WIDTH - 20, enemy.x + Math.cos(angleToPlayer) * movementStep));
          enemy.y = Math.max(20, Math.min(WORLD_HEIGHT - 20, enemy.y + Math.sin(angleToPlayer) * movementStep));
        }

        // Increase Telegraph Attack counter metrics
        const previousTelegraphTimer = enemy.telegraphTimer;
        if (!targetStunned && usesGenericTelegraph) enemy.telegraphTimer += elapsedFrames;
        if (enemy.telegraphTimer > 120) {
          enemy.telegraphTimer = 0; // reset
        }

        // --- RENDER DANGER RED TELEGRAPH THREATS (smaller enemy ranges) ---
        if (!targetStunned && usesGenericTelegraph && enemy.telegraphTimer > 60) {
          const telegraphProgress = getGenericTelegraphProgress(
            enemy.telegraphTimer,
            usesGenericTelegraph && !targetStunned,
            previousTelegraphTimer,
          );
          if (telegraphProgress !== null) {
            genericTelegraphShape.x = enemy.x;
            genericTelegraphShape.y = enemy.y;
            genericTelegraphShape.cueOffsetY = Math.max(enemy.radius, genericTelegraphShape.radius) + 20 / cameraFrame.zoom;
            drawCombatTelegraph(
              ctx,
              genericTelegraphShape,
              telegraphProgress,
              getWarningCounterCue('generic_enemy', 'player-hit'),
              cameraFrame,
              isMobile,
            );
          }

          // Telegraph detonates/swipes exactly at 115 frames — tighter detonation radius
          if (previousTelegraphTimer < 115 && enemy.telegraphTimer >= 115) {
            const dmgDist = Math.hypot(playerRef.current.x - enemy.x, playerRef.current.y - enemy.y);
            if (dmgDist < 60) {
              handlePlayerHit(enemy);
            }
          }
        }

        // Check simple physical collision with active player frame
        const physDist = Math.hypot(playerRef.current.x - enemy.x, playerRef.current.y - enemy.y);
        if (!targetStunned && physDist < playerRef.current.radius + enemy.radius) {
          // Continuous micro collision damage ticks
          if (Math.random() < 1 - Math.pow(0.95, elapsedFrames)) {
            handlePlayerHit(enemy, 35);
          }
        }

        if (enemy.archetypeId === 'siphon' && (enemy.archetypeState?.beamFrames ?? 0) > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(216,180,254,0.62)';
          ctx.lineWidth = enemy.type === 'Elite' ? 3 : 2;
          ctx.setLineDash([8, 7]);
          ctx.beginPath();
          ctx.moveTo(enemy.x, enemy.y);
          ctx.lineTo(playerRef.current.x, playerRef.current.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // Draw Enemy circle sprite representation
        ctx.save();
        if (enemy.type !== 'Boss' && enemy.archetypeId && enemy.archetypeState) {
          drawEnemyArchetypeEnemy(ctx, enemy, now, isMobile);
        } else if (enemy.type === 'Boss') {
          drawBossModel(ctx, enemy, now, isMobile);
        } else {
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
          ctx.fillStyle = enemy.color;
          ctx.shadowBlur = 10;
          ctx.shadowColor = enemy.color;
          ctx.fill();
        }

        const enemyStatuses = (enemy.statusEffects ?? []) as CombatStatusEffect[];
        if (enemyStatuses.some(status => status.type === 'burn')) {
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.radius + 5, Math.PI * 0.1, Math.PI * 1.55);
          ctx.stroke();
        }
        if (enemyStatuses.some(status => status.type === 'slow')) {
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.radius + 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (enemyStatuses.some(status => status.type === 'stun')) {
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 13px "Space Grotesk", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('STUN', enemy.x, enemy.y - enemy.radius - 27);
        }
        if (enemyStatuses.some(status => status.type === 'damage-down')) {
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(enemy.x - 8, enemy.y + enemy.radius + 8);
          ctx.lineTo(enemy.x, enemy.y + enemy.radius + 15);
          ctx.lineTo(enemy.x + 8, enemy.y + enemy.radius + 8);
          ctx.stroke();
        }

        drawEnemyDamageVisualState(
          ctx,
          enemy,
          enemy.x,
          enemy.y,
          enemy.radius,
          getEnemyDamageVisualState(enemy.hp, enemy.maxHp),
          now,
        );

        // Draw HP bar above enemy
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 15, enemy.radius * 2, 4);
        ctx.fillStyle = '#22c55e';
        const hpPct = enemy.hp / enemy.maxHp;
        ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 15, (enemy.radius * 2) * hpPct, 4);

        // Draw Element applied badges icons labels
        if (enemy.activeElements.length > 0) {
          enemy.activeElements.forEach((el: ElementType, idx: number) => {
            ctx.fillStyle = getElementColorHex(el);
            ctx.fillRect(enemy.x - 15 + idx * 8, enemy.y - enemy.radius - 23, 7, 7);
          });
        }
        ctx.restore();
      });

      if (attackAnticipationRef.current?.remainingMs) {
        const anticipation = attackAnticipationRef.current;
        const angle = Math.atan2(anticipation.y, anticipation.x);
        ctx.save();
        ctx.strokeStyle = anticipation.color;
        ctx.globalAlpha = Math.max(0.25, anticipation.remainingMs / 45);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(playerRef.current.x, playerRef.current.y, 43, angle - 0.72, angle + 0.72);
        ctx.stroke();
        ctx.restore();
      }
      if (skillAnticipationRef.current?.remainingMs) {
        const anticipation = skillAnticipationRef.current;
        ctx.save();
        ctx.strokeStyle = anticipation.color;
        ctx.globalAlpha = Math.max(0.2, anticipation.remainingMs / 70);
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(playerRef.current.x, playerRef.current.y, 58 - anticipation.remainingMs * 0.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // --- DRAW PLAYER CORE SHIELD AND MODEL ---
      ctx.save();
      ctx.translate(visualRecoilRef.current.x, visualRecoilRef.current.y);
      ctx.globalAlpha = motionIntensityRef.current > 0 ? getCriticalHealthBlinkAlpha(currentActiveChar.currentHp, currentActiveChar.maxHp, now) : 1;
      drawArtifactResonanceAura(
        ctx,
        artifactProgressByCharacterRef.current[currentActiveChar.id] || [],
        playerRef.current.x,
        playerRef.current.y,
        playerRef.current.radius,
        now,
        feedbackQuality,
      );
      drawPlayerCore(ctx, playerRef.current, currentActiveChar.element, getElementColorHex(currentActiveChar.element), isMobile);

      // If Crystallize shield is loaded
      if (currentShieldActive && currentShieldWeight > 0) {
        ctx.beginPath();
        ctx.arc(playerRef.current.x, playerRef.current.y, playerRef.current.radius + 10, 0, Math.PI * 2);
        ctx.strokeStyle = getElementColorHex(currentShieldActive);
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      if (partyEffectsRef.current.shield && partyEffectsRef.current.shield.currentHp > 0) {
        ctx.beginPath();
        ctx.arc(playerRef.current.x, playerRef.current.y, playerRef.current.radius + 16, 0, Math.PI * 2);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // If active Shield Parry stance is toggled on screen
      if (currentIsParrying) {
        ctx.beginPath();
        ctx.arc(playerRef.current.x, playerRef.current.y, playerRef.current.radius + 12, 0, Math.PI * 2);
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
      }
      ctx.restore();

      const echo = activeAetherEchoRef.current;
      if (echo) {
        const echoPos = getAetherEchoPosition();
        ctx.save();
        ctx.globalAlpha = 0.66;
        ctx.beginPath();
        ctx.arc(echoPos.x, echoPos.y, playerRef.current.radius + 10, 0, Math.PI * 2);
        ctx.strokeStyle = echo.auraColor;
        ctx.lineWidth = echo.rarity === 'Legendary' ? 3 : 2;
        if (!isMobile) {
          ctx.shadowBlur = echo.rarity === 'Legendary' ? 24 : 14;
          ctx.shadowColor = echo.auraColor;
        }
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(echoPos.x, echoPos.y, playerRef.current.radius * 0.74, 0, Math.PI * 2);
        ctx.fillStyle = getElementColorHex(echo.element);
        ctx.fill();
        ctx.strokeStyle = echo.auraColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(echoPos.x, echoPos.y);
        ctx.lineTo(echoPos.x + playerRef.current.lastDirX * 20, echoPos.y + playerRef.current.lastDirY * 20);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = echo.auraColor;
        ctx.font = 'bold 10px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ECHO', echoPos.x, echoPos.y - playerRef.current.radius - 16);
        ctx.restore();
      }

      // Draw Lightning Warning Circle (World Coordinates)
      const weatherWarning = lightningWarningRef.current;
      const weatherImpact = lightningStrikeVisualRef.current;
      const weatherTelegraph = weatherWarning ?? (weatherImpact?.duration === 6 ? weatherImpact : null);
      if (weatherTelegraph) {
        weatherTelegraphShape.x = weatherTelegraph.x;
        weatherTelegraphShape.y = weatherTelegraph.y;
        drawCombatTelegraph(
          ctx,
          weatherTelegraphShape,
          weatherWarning ? getCountdownTelegraphProgress(weatherWarning.timer, 50) : 1,
          getWarningCounterCue('weather_lightning', 'player-hit'),
          cameraFrame,
          isMobile,
        );
      }

      // Draw Lightning Bolt Strike Visual (World Coordinates)
      if (lightningStrikeVisualRef.current !== null) {
        const strike = lightningStrikeVisualRef.current;
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.shadowColor = '#c084fc';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        let curX = strike.x;
        let curY = 0;
        ctx.moveTo(curX, curY);
        const segments = 6;
        const segHeight = strike.y / segments;
        for (let s = 1; s <= segments; s++) {
          curY = s * segHeight;
          if (s < segments) {
            curX = strike.x + (Math.random() - 0.5) * 25;
          } else {
            curX = strike.x;
          }
          ctx.lineTo(curX, curY);
        }
        ctx.stroke();
        ctx.restore();
      }

      // --- DRAW TEXTS AND EFFECTS PARTICLES (World Space) ---
      elementalChoreographyRef.current.step(delta);
      if (motionIntensityRef.current > 0) {
        elementalChoreographyRef.current.draw(ctx, isMobile || motionIntensityRef.current < 30);
      }
      particlesRef.current.forEach((p) => {
        p.update();
        p.draw(ctx);
      });
      particlesRef.current = particlesRef.current.filter(p => p.life < p.maxLife);
      const maxAllowedParticles = isMobile ? 40 : 100;
      if (particlesRef.current.length > maxAllowedParticles) {
        particlesRef.current = particlesRef.current.slice(-maxAllowedParticles);
      }

      textsRef.current.forEach((t) => {
        t.update();
        t.draw(ctx);
      });
      textsRef.current = textsRef.current.filter(t => t.life < t.maxLife);

      // Unconditional context restore to reverse the save/translations at the start of the rendering block
      ctx.restore();

      damageFeedbackRef.current.updateAndDraw(
        ctx,
        delta,
        camX,
        camY,
        currentDimensions.width,
        currentDimensions.height,
        cameraFrame.zoom,
      );

      // --- DRAW FOREGROUND SCREEN SPACE OVERLAYS ---
      if (weatherRef.current === 'Rain' || weatherRef.current === 'Thunderstorm') {
        ctx.save();
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.18)';
        ctx.lineWidth = 1;
        for (let r = 0; r < 20; r++) {
          const rx = (Math.random() * dimensions.width);
          const ry = (Math.random() * dimensions.height);
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 8, ry + 15);
          ctx.stroke();
        }
        ctx.restore();
      } else if (weatherRef.current === 'Snow') {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        for (let sn = 0; sn < 15; sn++) {
          const sx = (Math.random() * dimensions.width);
          const sy = (Math.random() * dimensions.height);
          const srad = 1.5 + Math.random() * 2;
          ctx.beginPath();
          ctx.arc(sx, sy, srad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (weatherRef.current === 'Aurora') {
        ctx.save();
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        for (let a = 0; a < 4; a++) {
          ctx.beginPath();
          const y = 45 + a * 24 + Math.sin(Date.now() / 700 + a) * 8;
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(dimensions.width * 0.25, y - 18, dimensions.width * 0.7, y + 22, dimensions.width, y - 8);
          ctx.stroke();
        }
        ctx.restore();
      } else if (weatherRef.current === 'Blossom Wind') {
        ctx.save();
        ctx.fillStyle = 'rgba(249, 168, 212, 0.45)';
        for (let p = 0; p < 12; p++) {
          ctx.beginPath();
          ctx.arc(Math.random() * dimensions.width, Math.random() * dimensions.height, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (weatherRef.current === 'Meteor Shower') {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.28)';
        ctx.lineWidth = 2;
        for (let m = 0; m < 7; m++) {
          const mx = Math.random() * dimensions.width;
          const my = Math.random() * dimensions.height * 0.55;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx - 30, my + 42);
          ctx.stroke();
        }
        ctx.restore();
      }

      // --- DRAW MINI-MAP OVERLAY (Separate canvas, Top-Right) ---
      const miniCanvas = minimapCanvasRef.current;
      if (miniCanvas) {
        const miniCtx = miniCanvas.getContext('2d');
        if (miniCtx) {
          const mapSize = 90; // compact size to fit layout perfectly
          const mapRadius = mapSize / 2;
          const centerX = mapRadius;
          const centerY = mapRadius;
          const mapX = 0;
          const mapY = 0;

          miniCtx.clearRect(0, 0, mapSize, mapSize);

          miniCtx.save();
          // Draw circular clip path
          miniCtx.beginPath();
          miniCtx.arc(centerX, centerY, mapRadius, 0, Math.PI * 2);
          miniCtx.clip();

          // Semi-transparent dark slate background
          miniCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          miniCtx.fillRect(mapX, mapY, mapSize, mapSize);

          // Grid lines (500px spacing in world space)
          miniCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          miniCtx.lineWidth = 1;
          for (let g = 500; g < 2000; g += 500) {
            const gx = mapX + (g / 2000) * mapSize;
            miniCtx.beginPath();
            miniCtx.moveTo(gx, mapY);
            miniCtx.lineTo(gx, mapY + mapSize);
            miniCtx.stroke();

            const gy = mapY + (g / 2000) * mapSize;
            miniCtx.beginPath();
            miniCtx.moveTo(mapX, gy);
            miniCtx.lineTo(mapX + mapSize, gy);
            miniCtx.stroke();
          }

          // Draw active enemies
          enemiesRef.current.forEach(enemy => {
            if (enemy.hp > 0) {
              const ex = enemy.x;
              const ey = enemy.y;
              const enemyMapX = mapX + (ex / 2000) * mapSize;
              const enemyMapY = mapY + (ey / 2000) * mapSize;
              
              if (enemy.type === 'Boss') {
                miniCtx.fillStyle = '#f97316'; // Orange for boss
                miniCtx.beginPath();
                miniCtx.arc(enemyMapX, enemyMapY, 4, 0, Math.PI * 2);
                miniCtx.fill();
                
                miniCtx.strokeStyle = 'rgba(249, 115, 22, 0.5)';
                miniCtx.lineWidth = 1;
                miniCtx.beginPath();
                miniCtx.arc(enemyMapX, enemyMapY, 6.5, 0, Math.PI * 2);
                miniCtx.stroke();
              } else {
                miniCtx.fillStyle = enemy.archetypeId ? enemy.color : '#ef4444';
                miniCtx.beginPath();
                miniCtx.arc(enemyMapX, enemyMapY, 2.2, 0, Math.PI * 2);
                miniCtx.fill();
              }
            }
          });

          // Draw player dot
          const px = playerRef.current.x;
          const py = playerRef.current.y;
          const playerMapX = mapX + (px / 2000) * mapSize;
          const playerMapY = mapY + (py / 2000) * mapSize;
          
          miniCtx.fillStyle = '#10b981'; // Green for player
          miniCtx.beginPath();
          miniCtx.arc(playerMapX, playerMapY, 3, 0, Math.PI * 2);
          miniCtx.fill();

          // Subtle pulse around player
          miniCtx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
          miniCtx.lineWidth = 1;
          miniCtx.beginPath();
          miniCtx.arc(playerMapX, playerMapY, 4.5 + Math.sin(Date.now() / 150) * 1.2, 0, Math.PI * 2);
          miniCtx.stroke();

          miniCtx.restore(); // Restore clipping region

          // Mini-map border
          miniCtx.save();
          miniCtx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
          miniCtx.lineWidth = 1.5;
          miniCtx.beginPath();
          miniCtx.arc(centerX, centerY, mapRadius, 0, Math.PI * 2);
          miniCtx.stroke();
          
          // Compass label
          miniCtx.fillStyle = 'rgba(255, 255, 255, 0.6)';
          miniCtx.font = 'bold 7px monospace';
          miniCtx.textBaseline = 'middle';
          miniCtx.textAlign = 'center';
          miniCtx.fillText('N', centerX, mapY + 7);
          miniCtx.restore();
        }
      }

      // Resolve impacts on the last protected frame before expiring the window.
      perfectDodgeWindowRef.current = dodge.remaining;
      if (currentIsDashing && !dodge.gliding) setIsDashing(false);
      hitStopRenderPendingRef.current = false;
    };
  });

  useEffect(() => {
    const nextDelta = createCombatFrameClock(performance.now());
    const updateGameLoop = () => {
      const now = performance.now();
      const delta = nextDelta(now, loopStateRef.current.fpsLimit);
      if (delta > 0) combatFrameRef.current(now, delta);
      animationId = requestAnimationFrame(updateGameLoop);
    };
    let animationId = requestAnimationFrame(updateGameLoop);
    return () => {
      cancelAnimationFrame(animationId);
      combatActionQueueRef.current = clearCombatActionQueue();
      hitStopRemainingMsRef.current = 0;
      pendingImpactSoundRef.current = null;
      clearDamageTextTimers();
      damageTextBucketsRef.current.clear();
      damageTextGenerationRef.current.clear();
      damageFeedbackRef.current.clear();
      elementalChoreographyRef.current.clear();
      arenaFloorRef.current.clear();
      cameraDirectorRef.current.reset();
      HapticManager.stop();
      AetheriaAudioEngine.setBossFightActive(false);
    };
  }, []);

  const clearHeldInputs = () => {
    keyboardState.current = {};
    mobileJoystickState.current = { active: false, x: 0, y: 0 };
    releaseParry(true);
  };

  const pauseBattle = () => {
    const state = loopStateRef.current;
    clearHeldInputs();
    if (!state.battleStarted || state.isPaused || state.storyVictory || state.dungeonVictory || state.isGameOver) return;
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    countdownIntervalRef.current = null;
    setCountdownValue(null);
    pausedAtRef.current ??= Date.now();
    castTimeline.pause();
    AetheriaAudioEngine.pauseSpecialUltimateTheme();
    state.isPaused = true;
    setIsPaused(true);
  };

  const resumeBattle = () => {
    if (document.hidden || (isMobile && window.innerWidth < window.innerHeight)) return;
    setIsPaused(false);
    setPendingAction(null);
    startCountdown(() => {
      const now = Date.now();
      const pauseDuration = pausedAtRef.current === null ? 0 : Math.max(0, now - pausedAtRef.current);
      if (battleStartTimeRef.current !== null) battleStartTimeRef.current += pauseDuration;
      else battleStartTimeRef.current = now;
      const deadline = specialUltimateCooldownReadyAtRef.current;
      if (deadline && deadline > (pausedAtRef.current ?? now)) {
        specialUltimateCooldownReadyAtRef.current = deadline + pauseDuration;
        setSpecialUltimateCooldownReadyAt(deadline + pauseDuration);
        setSpecialUltimateNow(now);
      }
      pausedAtRef.current = null;
      castTimeline.resume();
      AetheriaAudioEngine.resumeSpecialUltimateTheme();
    });
  };

  const togglePause = () => {
    AetheriaAudioEngine.playClick();
    if (pendingAction) setPendingAction(null);
    else if (isPaused) resumeBattle();
    else pauseBattle();
  };

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) pauseBattle(); };
    const onResize = () => { if (isMobile && window.innerWidth < window.innerHeight) pauseBattle(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', pauseBattle);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', pauseBattle);
      window.removeEventListener('resize', onResize);
    };
  }, [isMobile]);

  useCombatKeyboardInput({
    loopStateRef,
    keyboardState,
    onTogglePause: togglePause,
    onBasicAttack: triggerBasicAttack,
    onUltimate: triggerUltimate,
    onSpecialUltimate: triggerSpecialUltimate,
    onElementalSkill: triggerElementalSkill,
    onDodge: triggerDodgeDash,
    onParry: triggerParryBlock,
    onStopParry: () => releaseParry(),
    onSwapPartyIndex: swapPartyIndex
  });

  // Handle combat damage logic hitting player target
  const triggerFaultlineReprisal = () => {
    const goliath = loopStateRef.current.combatParty.find(c => c.id === 'goliath' && c.currentHp > 0);
    if (!goliath || !isPortraitTierActive(goliath.portraitLevel ?? 0, 3)) return;
    const { x, y } = playerRef.current;
    const context = createReactionContext('persistent-field', true, false);
    enemiesRef.current.forEach(target => {
      if (target.hp <= 0 || Math.hypot(target.x - x, target.y - y) > 150 + target.radius) return;
      applySkillDamage(target, goliath.def * 1.6, 'Geo', context);
      spawnTextRef.current(target.x, target.y - target.radius - 45, 'FAULTLINE REPRISAL', '#fbbf24', 11, true);
    });
  };

  const handlePlayerHit = (enemy: any, amount: number = 200) => {
    const state = loopStateRef.current;
    const { activePartyIndex: currentPartyIndex, isParrying: currentIsParrying, shieldWeight: currentShieldWeight } = state;
    const currentActiveChar = state.combatParty[currentPartyIndex];
    if (state.isGameOver || !currentActiveChar || currentActiveChar.currentHp <= 0) return;

    if (perfectDodgeWindowRef.current > 0) {
      triggerPerfectDodge();
      return 'dodged';
    }

    let adjustedAmount = Math.round(amount * getWeatherIncomingDamageMultiplier(weatherRef.current));
    if (enemy) {
      adjustedAmount = Math.round(adjustedAmount * getStatusOutgoingDamageMultiplier(enemy.statusEffects ?? []));
      adjustedAmount = Math.round(
        adjustedAmount * getReactionFieldModifiers(partyEffectsRef.current, enemy.x, enemy.y).enemyDamageMultiplier
      );
      if (enemy.archetypeBuffFrames > 0) {
        adjustedAmount = Math.round(adjustedAmount * 1.15);
      }
    }

    // If parry is active precisely
    if (currentIsParrying) {
      releaseParry(true);
      HapticManager.trigger('PARRY');
      onIncrementStat('successfulParries');
      if (enemy?.archetypeId === 'bulwark' && enemy.archetypeState) {
        enemy.archetypeState.shieldHp = 0;
        spawnFloatingDamageText(enemy.x, enemy.y - enemy.radius - 42, 'BULWARK SHIELD SHATTERED', '#dbeafe', 12, true);
      }
      
      const px = playerRef.current.x;
      const py = playerRef.current.y;
      cameraDirectorRef.current.triggerParry(enemy?.x ?? px, enemy?.y ?? py);
      
      // Detonate counter-strike damage reflected back on enemy
      const reflect = 750;
      if (enemy?.hp > 0) {
        applySkillDamage(enemy, reflect, currentActiveChar.element, createReactionContext('environment', true, false), false, true);
        spawnFloatingDamageText(px, py - 40, '🛡️ PERFECT PARRY COUNTER! 🛡️', '#06b6d4', 15, true);
      } else {
        spawnFloatingDamageText(px, py - 40, '🛡️ PERFECT PARRY! 🛡️', '#06b6d4', 15, true);
      }
      for (let i = 0; i < 20; i++) {
        particlesRef.current.push(new CombatParticle(px, py, '#06b6d4', 3.5));
      }
      return;
    }

    const sharedShieldHit = consumePartyShield(partyEffectsRef.current, adjustedAmount);
    if (sharedShieldHit.absorbedDamage > 0) {
      if (currentActiveChar.id === 'goliath') {
        dispatchPortraitEvent({
          kind: 'goliath-shield-absorbed', characterId: 'goliath', portraitLevel: currentActiveChar.portraitLevel ?? 0,
          amount: sharedShieldHit.absorbedDamage, defense: currentActiveChar.def
        });
      }
      partyEffectsRef.current = sharedShieldHit.state;
      setPartyEffectRevision(revision => revision + 1);
      if (!sharedShieldHit.state.shield) triggerFaultlineReprisal();
      spawnFloatingDamageText(
        playerRef.current.x,
        playerRef.current.y - 42,
        `CANOPY ABSORBED ${sharedShieldHit.absorbedDamage}`,
        '#4ade80',
        11,
        false
      );
      adjustedAmount = sharedShieldHit.remainingDamage;
      if (adjustedAmount <= 0) return;
    }

    // Shared shield, then personal shield, then the active hero's HP.
    if (currentShieldWeight > 0) {
      const absorbed = Math.min(currentShieldWeight, adjustedAmount);
      if (currentActiveChar.id === 'goliath') {
        dispatchPortraitEvent({
          kind: 'goliath-shield-absorbed', characterId: 'goliath', portraitLevel: currentActiveChar.portraitLevel ?? 0,
          amount: absorbed, defense: currentActiveChar.def
        });
      }
      const remaining = currentShieldWeight - absorbed;
      adjustedAmount -= absorbed;
      if (remaining === 0) {
        replacePersonalShield(null, 0);
        triggerFaultlineReprisal();
        spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 30, '🚨 CRYSTAL SHIELD BROKEN!', '#ef4444', 11, true);
      } else {
        loopStateRef.current.shieldWeight = remaining;
        setShieldWeight(remaining);
        spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 25, `Shield absorbed ${absorbed}!`, '#38bdf8', 10);
      }
    }
    if (adjustedAmount <= 0) return;

    // Shield-break reprisals can heal the wearer through Vampiric Grace.
    const hpAfterHit = Math.max(0, state.combatParty[currentPartyIndex].currentHp - adjustedAmount);
    const revived = hpAfterHit === 0 && state.dungeonMode
      && state.dungeonBuffs.includes('Aetheric Revival') && !hasRevivedRef.current;
    const currentHp = revived ? Math.round(currentActiveChar.maxHp * 0.5) : hpAfterHit;
    updateLiveParty(c => c.id === currentActiveChar.id ? { ...c, currentHp } : c);

    if (revived) {
      hasRevivedRef.current = true;
      spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 30, '💖 REVIVED! +50% HP', '#fb7185', 14, true);
      AetheriaAudioEngine.playUltimate();
      return;
    }
    spawnFloatingDamageText(playerRef.current.x, playerRef.current.y, `-${adjustedAmount}`, '#f43f5e', 14, true);
    if (currentHp > 0) return;

    characterDeathsRef.current++;
    const firstAliveIdx = state.combatParty.findIndex(c => c.currentHp > 0);
    if (firstAliveIdx === -1) {
      state.isGameOver = true;
      resetCombatPolishState(false);
      updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
      setIsGameOver(true);
      setWaveAetherEcho(null);
      setActiveEchoNotification(null);
      AetheriaAudioEngine.playGameOver();
      return;
    }

    resetComboState();
    perfectDodgeDamageBuffRef.current = 0;
    const swapped = state.combatParty[firstAliveIdx];
    state.activePartyIndex = firstAliveIdx;
    state.activeChar = swapped;
    setActivePartyIndex(firstAliveIdx);
    spawnFloatingDamageText(playerRef.current.x, playerRef.current.y - 45, `FALLBACK: ${swapped.name}!`, getElementColorHex(swapped.element), 14);
  };

  // Sound Engine synchronization values
  const audioMuted = React.useSyncExternalStore(AetheriaAudioEngine.subscribe, () => AetheriaAudioEngine.getMuteState());
  const musicPlaying = React.useSyncExternalStore(AetheriaAudioEngine.subscribe, () => AetheriaAudioEngine.getMusicState());

  useEffect(() => {
    if (showSpecialUltimateButton && musicPlaying) AetheriaAudioEngine.prepareSpecialUltimateTheme();
  }, [showSpecialUltimateButton, musicPlaying]);

  const toggleArenaMute = () => {
    AetheriaAudioEngine.setMute(!audioMuted);
    AetheriaAudioEngine.playClick();
  };

  const toggleArenaMusic = () => {
    AetheriaAudioEngine.toggleMusic();
    AetheriaAudioEngine.playClick();
  };

  // Handlers for mouse aiming and click strikes on the canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPaused || isGameOver || countdownValue !== null) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = dimensions.width / rect.width;
    const scaleY = dimensions.height / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;

    const worldPoint = screenToWorld({ x: clickX, y: clickY }, cameraFrameRef.current);
    const worldClickX = worldPoint.x;
    const worldClickY = worldPoint.y;

    const dx = worldClickX - playerRef.current.x;
    const dy = worldClickY - playerRef.current.y;
    const mag = Math.hypot(dx, dy);
    
    if (mag > 5) {
      playerRef.current.lastDirX = dx / mag;
      playerRef.current.lastDirY = dy / mag;
    }

    triggerBasicAttack();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPaused || isGameOver || countdownValue !== null) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = dimensions.width / rect.width;
    const scaleY = dimensions.height / rect.height;
    const mouseX = (e.clientX - rect.left) * scaleX;
    const mouseY = (e.clientY - rect.top) * scaleY;

    const worldPoint = screenToWorld({ x: mouseX, y: mouseY }, cameraFrameRef.current);
    const worldMouseX = worldPoint.x;
    const worldMouseY = worldPoint.y;

    const dx = worldMouseX - playerRef.current.x;
    const dy = worldMouseY - playerRef.current.y;
    const mag = Math.hypot(dx, dy);
    
    if (mag > 5) {
      playerRef.current.lastDirX = dx / mag;
      playerRef.current.lastDirY = dy / mag;
    }
  };

  const handleRestartCombat = () => {
    AetheriaAudioEngine.playClick();
    scoreRef.current = 0;
    setGameScore(0);
    setCurrentWave(1);
    setIsGameOver(false);
    setIsPaused(false);
    setWaveClearMessage(null);
    setBossHp(null);
    setBattleStarted(false);
    AetheriaAudioEngine.setBossFightActive(false);
    setStoryVictory(false);
    setStoryStarsEarned(0);
    setStoryElapsedSecs(0);
    battleStartTimeRef.current = null;
    pausedAtRef.current = null;
    clearHeldInputs();
    setPendingAction(null);
    setDungeonVictory(false);
    setSpecialUltimateCooldownReadyAt(0);
    specialUltimateCooldownReadyAtRef.current = 0;
    staminaRef.current = 100;
    setStamina(100);
    setShieldWeight(0);
    setShieldActive(null);
    parryCdRef.current = dodgeCdRef.current = basicAttackCooldownRef.current = 0;
    setParryCd(0);
    setDodgeCd(0);
    setTimeDisordered(0);
    setShowDesktopControls(false);
    enemiesRef.current = [];
    textsRef.current = [];
    characterDeathsRef.current = 0;
    setDroppedArtifacts([]);
    waveReceipt.current = emptyWaveReceipt();
    setWaveDrops([]);
    setActiveEchoNotification(null);
    setWaveAetherEcho(null);
    resetCombatPolishState(true);
    updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
    
    // A retry is a fresh entry, not a heal for defeated heroes carried into a Ruins room.
    const initial = startingPartyRef.current.map(c => ({ ...c }));
    setCombatParty(initial);
    setActivePartyIndex(resolveActivePartyIndex(initial));
  };

  useEffect(() => {
    if (!dungeonMode || !onDungeonAttemptChange) return;
    if (isGameOver) onDungeonAttemptChange('defeat', combatParty);
    else if (dungeonVictory) onDungeonAttemptChange('victory', combatParty);
    else if (!battleStarted) onDungeonAttemptChange('ready', combatParty);
  }, [dungeonMode, battleStarted, isGameOver, dungeonVictory, combatParty, onDungeonAttemptChange]);

  const bossHpPct = bossHp !== null ? bossHp / bossMaxHp : null;
  const bossPhase = getBossPhase(bossHpPct ?? 1);
  const showArrival = battleStarted && countdownValue === null && !!bossHp;
  useEffect(() => {
    if (!bossArrival || !showArrival || isPaused) return;
    const timer = window.setTimeout(() => setBossArrival(null), 2150);
    return () => window.clearTimeout(timer);
  }, [showArrival, bossArrival, isPaused]);
  const bossHpPanelClass = bossHpPct !== null && bossHpPct <= 0.10
    ? 'border-red-400 shadow-[0_0_28px_rgba(239,68,68,0.4)]'
    : bossHpPct !== null && bossHpPct <= 0.25
      ? 'border-red-500/70 shadow-[0_0_32px_rgba(220,38,38,0.45)]'
      : bossHpPct !== null && bossHpPct <= 0.50
        ? 'border-orange-400/60 shadow-[0_0_30px_rgba(251,146,60,0.38)]'
        : bossHpPct !== null && bossHpPct <= 0.75
          ? 'border-amber-400/45 shadow-[0_0_26px_rgba(251,191,36,0.32)]'
          : 'border-white/15 shadow-[0_0_25px_rgba(239,68,68,0.25)]';
  const bossHpFillClass = bossHpPct !== null && bossHpPct <= 0.10
    ? 'bg-gradient-to-r from-red-700 via-rose-500 to-rose-200'
    : bossHpPct !== null && bossHpPct <= 0.25
      ? 'bg-gradient-to-r from-red-700 via-red-500 to-orange-400'
      : bossHpPct !== null && bossHpPct <= 0.50
        ? 'bg-gradient-to-r from-orange-600 via-red-500 to-amber-400'
        : bossHpPct !== null && bossHpPct <= 0.75
          ? 'bg-gradient-to-r from-amber-600 via-red-500 to-yellow-300'
          : 'bg-gradient-to-r from-red-600 to-amber-500';
  const rareWeatherOverlayClass =
    currentWeather === 'Eclipse' ? 'bg-[radial-gradient(circle_at_50%_35%,rgba(88,28,135,0.22),rgba(2,6,23,0.42)_65%,rgba(0,0,0,0.34))]' :
    currentWeather === 'Aurora' ? 'bg-[linear-gradient(115deg,rgba(34,211,238,0.12),rgba(34,197,94,0.10),rgba(168,85,247,0.12))] animate-pulse' :
    currentWeather === 'Meteor Shower' ? 'bg-[linear-gradient(160deg,rgba(251,146,60,0.10),transparent_45%,rgba(15,23,42,0.18))]' :
    currentWeather === 'Blossom Wind' ? 'bg-[linear-gradient(115deg,rgba(249,168,212,0.12),rgba(45,212,191,0.08),transparent)]' :
    currentWeather === 'Blood Moon' ? 'bg-[radial-gradient(circle_at_50%_20%,rgba(220,38,38,0.24),rgba(69,10,10,0.34)_62%,rgba(0,0,0,0.22))] animate-pulse' :
    '';

  const canPlay = battleStarted && !isPaused && !isGameOver && !storyVictory && !dungeonVictory
    && !isUltCutsceneActive && countdownValue === null && !waveClearMessage;
  // The touch controls unmount during transitions; a held pointer may never send pointerup.
  useLayoutEffect(() => {
    if (!canPlay && isMobile) {
      mobileJoystickState.current = { active: false, x: 0, y: 0 };
      if (parryHeldRef.current) releaseParry(true);
    }
  }, [canPlay, isMobile]);
  const hasLivingParty = combatParty.some(member => member.currentHp > 0);
  const specialFollowup = getSpecialUltimateFollowupReadout(specialUltimateEffectsRef.current);
  const activeSkillCooldown = activeChar?.id === 'raijin' && isPortraitTierActive(activeChar.portraitLevel ?? 0, 3)
    && portraitCombatRef.current.raijinSkillRecastAvailable && portraitCombatRef.current.raijinSkillRecastWindow > 0
      ? 0 : activeChar?.skillCooldownRemaining ?? 0;
  const venueArt = useMemo(() => {
    if (!storyMode) return null;
    const background = getStoryScene(storyStageId, 'before', storyChoiceSelections).backgroundId;
    return background ? getStoryArtwork(background) : null;
  }, [storyMode, storyStageId, storyChoiceSelections]);
  const energyPercent = (member: CombatCharacter) =>
    member.ultimateEnergy >= member.ultimateMaxEnergy ? 100 : Math.min(99, Math.floor(100 * member.ultimateEnergy / member.ultimateMaxEnergy));
  const burstCharge = activeChar ? energyPercent(activeChar) : 0;
  const battlefield = arenaLocationRef.current;
  const encounter = useMemo(() => storyMode ? getStageSpec(storyStageId, storyChoiceSelections).name : battlefield.name,
    [storyMode, storyStageId, storyChoiceSelections, battlefield]);

  useGameOverlay(true);

  // Mobile browsers suppress click while a second finger holds the joystick.
  // Match the ability controls: dispatch once on press, or via a keyboard/AT click.
  const battlePress = (activate: () => void) => isMobile ? {
    onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0 || event.currentTarget.disabled) return;
      event.preventDefault();
      activate();
    },
    onClick(event: React.MouseEvent<HTMLButtonElement>) {
      if (!event.detail) activate();
    },
  } : { onClick: activate };

  const renderSpecialUltimateButton = (placement: 'desktop-story' | 'desktop-default' | 'mobile') => {
    if (!canPlay || !showSpecialUltimateButton || !availableSpecialUltimate) return null;
    return (
      <button type="button"
        {...battlePress(triggerSpecialUltimate)}
        aria-label={`Special Ultimate: ${availableSpecialUltimate.combo.name}`}
        title={availableSpecialUltimate.combo.name}
        className={`battle-special rgb-special-button ${placement === 'mobile' ? 'special-ultimate-mobile-button' : ''}`}
        style={placement === 'mobile' ? mobileControlStyles.specialUltimate : undefined}
      >
        <Sparkles aria-hidden="true" />
        <span>Special {placement === 'mobile' ? 'Ultimate' : '[Z]'}</span>
        <small>{availableSpecialUltimate.combo.name}</small>
      </button>
    );
  };

  return createPortal(
    <div
      id="combat-arena-container"
      className="battle-stage"
      data-touch={isMobile}
      data-started={battleStarted}
      data-motion={motionIntensity > 0}
      style={{ '--battle-accent': activeChar ? getElementColorHex(activeChar.element) : battlefield.accent } as React.CSSProperties}
    >
      <div className="battle-header" inert={isPaused || isGameOver || storyVictory || dungeonVictory}>
        <div className="battle-header__scene">
          <h3>
            <span>{sessionPresentation.eyebrow}</span>
            <strong>{sessionPresentation.progressLabel}</strong>
          </h3>
          <div className="battle-conditions">
            <span className="battle-weather" data-weather={currentWeather} data-rarity={weatherRarity}>
              {currentWeather === 'Sunny' && <Sun />}
              {currentWeather === 'Rain' && <CloudRain />}
              {currentWeather === 'Thunderstorm' && <CloudLightning />}
              {currentWeather === 'Snow' && <Snowflake />}
              {!isNormalWeather(currentWeather) && <Sparkles />}
              {currentWeather}
            </span>
            {activeAetherEcho && <span style={{ color: activeAetherEcho.auraColor }}>
              <Sparkles /> Echo {activeAetherEcho.rarity} x{activeAetherEcho.damageMultiplier}
            </span>}
            {!storyMode && !dungeonMode && <span className="battle-points">{gameScore} pts</span>}
            {specialFollowup && <span className="battle-followup" data-kind={specialFollowup.kind} aria-label={`${specialFollowup.title}, ${specialFollowup.seconds} seconds remaining`}>
              <Sparkles /> <span>{specialFollowup.title}</span> <b>{specialFollowup.seconds}s</b>
            </span>}
          </div>
        </div>
        <div className="battle-bonuses">
          {activeResonances.map(res => <span key={res.key} title={res.desc}><Sparkles />{res.name}</span>)}
          {dungeonMode && dungeonBuffs.map((buff, index) => <span key={index}>{buff}</span>)}
        </div>
        <div className="battle-record" data-testid="combat-record-badge">
          <Trophy /><span>{sessionPresentation.recordLabel}</span><strong>{sessionPresentation.recordValue}</strong>
        </div>
        <div className="battle-tools">
          <button type="button" {...battlePress(toggleArenaMute)} title={audioMuted ? 'Unmute effects' : 'Mute effects'}
            aria-label="Sound effects" aria-pressed={!audioMuted}>
            {audioMuted ? <VolumeX /> : <Volume2 />}
          </button>
          <button type="button" {...battlePress(toggleArenaMusic)} title="Toggle background music" aria-label="Toggle background music"
            aria-pressed={musicPlaying}>
            <Music />
          </button>
          {battleStarted && (
            <button type="button" className="battle-pause-trigger" {...battlePress(togglePause)} aria-label="Pause"
              title="Pause" disabled={isGameOver || storyVictory || dungeonVictory}>
              <Pause /><span>Pause</span>
            </button>
          )}
          {!battleStarted && onExitToWiki && (
            <button type="button" onClick={() => { AetheriaAudioEngine.playClick(); onExitToWiki(); }} aria-label="Exit" title="Exit">
              <X />
            </button>
          )}
        </div>
      </div>
      <div ref={containerRef} className="battle-field">
        {isActiveCharacterCritical && battleStarted && !isGameOver && (
          <div
            data-testid="critical-health-overlay"
            className="critical-health-vignette absolute inset-0 z-[28] pointer-events-none select-none"
            aria-hidden="true"
          />
        )}
        {rareWeatherOverlayClass && (
          <div className={`absolute inset-0 pointer-events-none z-10 mix-blend-screen ${rareWeatherOverlayClass}`} />
        )}
        {perfectDodgeFlash && (
          <div className="absolute inset-0 pointer-events-none z-[45] bg-blue-100/22 mix-blend-screen perfect-dodge-flash" />
        )}
        {weatherAnnouncement && (
          <div className="absolute top-[18%] left-1/2 -translate-x-1/2 z-[35] pointer-events-none select-none text-center px-4 w-full max-w-[92vw]">
            <div
              className="battle-weather-strip weather-announcement-pop"
              style={{ '--weather-ink': weatherAnnouncement.color } as React.CSSProperties}
            >
              {currentWeather === 'Sunny' ? <Sun /> : currentWeather === 'Snow' ? <Snowflake /> : currentWeather === 'Thunderstorm' ? <CloudLightning /> : <Sparkles />}
              <div>
              <span
                className="battle-weather-strip__title"
                style={{ color: weatherAnnouncement.color }}
              >
                {weatherAnnouncement.title}
              </span>
              <span className="battle-weather-strip__detail">
                {weatherAnnouncement.subtitle}
              </span>
              </div>
            </div>
          </div>
        )}
        {comboCount >= 2 && (
          <div className="battle-combo absolute z-30 pointer-events-none select-none">
            <div
              className={`battle-combo__counter ${isMobile ? 'px-2.5 py-1' : 'px-3 py-1.5'} text-center ${
                comboPulse ? 'combo-pulse-badge' : ''
              }`}
              style={{
                '--combo-ink': comboPulse?.color || '#78ddea',
              } as React.CSSProperties}
            >
              <div className={`${isMobile ? 'text-[15px]' : 'text-xl'} font-black font-display tracking-wider text-white leading-none`}>
                {comboCount}
              </div>
              <div className={`${isMobile ? 'text-[8px]' : 'text-[9px]'} font-black uppercase tracking-[0.24em] text-cyan-200`}>
                Combo
              </div>
            </div>
          </div>
        )}
        
        {/* Weather Sunny Ray beam visual overlay */}
        {currentWeather === 'Sunny' && (
          <div className="absolute inset-0 pointer-events-none sunny-beams-overlay z-10" />
        )}
        
        {/* DOM Damage Floating Numbers Overlay */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden select-none z-30">
          <AnimatePresence>
            {domDamageTexts.map(t => (
              <FloatingDamageTextDOM key={`${t.id}-${damageTextGenerationRef.current.get(t.id) ?? 0}`} t={t} />
            ))}
          </AnimatePresence>
        </div>

        {/* Celestial Screen Flash Sparkle (DOM reference with inline style changes to bypass React state) */}
        <div id="celestial-flash-overlay" className="absolute inset-0 bg-yellow-400/0 mix-blend-color-dodge pointer-events-none z-40 transition-all duration-150 ease-out" />

        {/* STORY MODE STAGE CLEAR OVERLAY */}
        {storyVictory && (
          (() => {
            const payout = storyPayout ?? getStoryPayout(saveState?.storyProgress, storyStageId, isHardMode, storyChoiceSelections);
            const improvedTime = getImprovedClearTime(storyBestClearSecs, storyElapsedSecs);
            const displayedBestTime = improvedTime ?? storyBestClearSecs ?? storyElapsedSecs;

            return (
              <StoryRewards
                title={encounter}
                progressLabel={sessionPresentation.deploymentLabel}
                payout={payout}
                starsEarned={storyStarsEarned}
                deathsCount={characterDeathsRef.current}
                durationSecs={storyElapsedSecs}
                bestTimeSecs={displayedBestTime}
                isNewRecord={improvedTime !== undefined}
                onProceed={() => {
                  if (onStoryBattleEnd) {
                    onStoryBattleEnd(true, {
                      stars: storyStarsEarned,
                      hp: {},
                      ult: {},
                      duration: storyElapsedSecs,
                      deaths: characterDeathsRef.current
                    });
                  }
                }}
              />
            );
          })()
        )}

        {/* ROGUE DUNGEON ROOM CLEAR OVERLAY */}
        {dungeonVictory && (
          <div className="battle-room-clear absolute inset-0 bg-slate-950/90 flex items-center justify-center z-55 p-3" role="dialog" aria-modal="true" aria-label="Room cleared">
            <div className="battle-result-panel battle-result-panel--ruins p-8 max-w-sm w-full text-center space-y-6">
              <div className="battle-result__crest w-16 h-16 flex items-center justify-center mx-auto">
                <Trophy className="w-8 h-8 text-emerald-400" />
              </div>
              <h3 className="text-2xl font-black text-emerald-400 font-display tracking-widest uppercase">
                Room {dungeonRoomIdx + 1} cleared
              </h3>
              <p className="text-slate-400 text-xs font-mono uppercase">
                {dungeonRoomType === 'boss' ? 'The final guardian has fallen. View your run results.' : 'HP and Burst energy carry into the next room.'}
              </p>
              
              <button
                onClick={() => {
                  AetheriaAudioEngine.playClick();
                  if (onDungeonBattleEnd) {
                    const finalPartyHp: Record<string, number> = {};
                    const finalPartyUlt: Record<string, number> = {};
                    combatParty.forEach(c => {
                      finalPartyHp[c.id] = c.currentHp;
                      finalPartyUlt[c.id] = c.ultimateEnergy;
                    });
                    onDungeonBattleEnd(true, finalPartyHp, finalPartyUlt);
                  }
                }}
                className="battle-result-action w-full min-h-11 p-3 font-black text-xs uppercase cursor-pointer transition-colors"
              >
                Return to Ruins
              </button>
            </div>
          </div>
        )}

        {waveClearMessage && !isPaused && countdownValue === null && (
          <div className="battle-wave-clear" role="status">
            <div className="battle-wave-clear__summary">
              <h2><Trophy aria-hidden="true" /> Wave {currentWave} secured</h2>
              <p>{waveClearMessage}</p>
              {waveDrops.map(({ artifact, source }) => (
                <div key={artifact.id} className="battle-wave-clear__drop" data-rarity={artifact.rarity}>
                  {source === 'Relic' && <small>Relic</small>}
                  <ArtifactSlotIcon slot={artifact.slot} />
                  <span>{artifact.name}</span>
                  <strong>{artifact.rarity}<Star fill="currentColor" aria-label="stars" /></strong>
                </div>
              ))}
              <small>Next: {(currentWave + 1) % (isArtifactGrindMode ? 10 : 5) === 0 ? 'Boss wave' : 'Wave'} {currentWave + 1}</small>
            </div>
          </div>
        )}

        {activeEchoNotification && activeAetherEcho && canPlay && (
          <div role="status" className="battle-echo" style={{ color: activeAetherEcho.auraColor }}>
            <Sparkles aria-hidden="true" /> {activeEchoNotification}
          </div>
        )}

        <div className="battle-vitals">
          {bossHp !== null && bossHp > 0 && battleStarted && (
              <div className="battle-boss" data-phase={bossPhase}
                style={{ '--boss-ink': bossArrival?.color, '--boss-light': bossArrival?.secondaryColor } as React.CSSProperties}>
                {bossArrival && showArrival && (
                  <div className="boss-arrival" key={bossArrival.id} data-motion={motionIntensity > 0}
                    style={{ animationPlayState: isPaused ? 'paused' : 'running' }}>
                    <ElementSigil element={bossArrival.element} className="size-4 shrink-0" />
                    <strong>{bossArrival.skillName}</strong>
                  </div>
                )}
              <div className={`bg-black/85 border p-3 rounded-lg flex flex-col gap-1.5 backdrop-blur-md ${bossHpPanelClass}`}>
                <div className="flex justify-between items-center text-[10px]">
                  <span className="font-extrabold text-red-400 tracking-wider uppercase font-display flex items-center gap-1.5">
                    <b className="battle-boss__phase" aria-label={`Phase ${bossPhase}`}>{['I', 'II', 'III'][bossPhase - 1]}</b>
                    {bossName || 'Boss'}
                  </span>
                  <span className="font-black text-slate-200 font-mono text-[11px]">{Math.ceil(bossHp)} / {bossMaxHp} HP</span>
                </div>
                <div className="battle-boss__meter bg-slate-950 rounded-sm h-3 overflow-hidden border border-white/10 p-[1px]"
                  role="meter" aria-label={`${bossName || 'Boss'} health`} aria-valuenow={Math.ceil(bossHp)} aria-valuemax={bossMaxHp}>
                  <div
                    className={`${bossHpFillClass} h-full shadow-[0_0_10px_rgba(239,68,68,0.6)] transition-all duration-100`}
                    style={{ width: `${Math.max(0, (bossHp / bossMaxHp) * 100)}%` }}
                  />
                  <i style={{ left: '25%' }} /><i style={{ left: '50%' }} />
                </div>
              </div>
            </div>
          )}
          <div className="battle-shields">
            {canPlay && partyEffectsRef.current.shield && partyEffectsRef.current.shield.currentHp > 0 && (
              <div className="battle-shield" title="Protective Canopy">
                <ShieldAlert aria-hidden="true" />
                <span>Protective Canopy</span>
                <b>{Math.ceil(partyEffectsRef.current.shield.currentHp)} / {Math.ceil(partyEffectsRef.current.shield.maxHp)}</b>
              </div>
            )}
            {canPlay && shieldWeight > 0 && shieldActive && (
              <div className="battle-shield" style={{ color: getElementColorHex(shieldActive) }}>
                <ElementSigil element={shieldActive} />
                <span>{shieldActive} shield</span>
                <b>{Math.ceil(shieldWeight)} HP</b>
              </div>
            )}
          </div>
        </div>

        {/* Keyboard controllers help tip sheet */}
        {!isMobile && canPlay && (
          <>
          <button
            type="button"
            aria-label="Combat Controls"
            aria-expanded={showDesktopControls}
            aria-controls="combat-controls-panel"
            onClick={() => setShowDesktopControls(current => !current)}
            className="absolute top-4 left-4 z-20 hidden items-center gap-1 rounded-md border border-white/10 bg-black/80 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-amber-400 backdrop-blur-md pointer-events-auto md:flex"
          >
            <HelpCircle className="h-3 w-3" />
            Combat Controls
          </button>
          {showDesktopControls && (
          <div id="combat-controls-panel" className="absolute top-14 left-4 bg-black/80 border border-white/10 p-3 rounded-lg text-[9.5px] text-slate-300 space-y-1.5 backdrop-blur-md z-20 pointer-events-none hidden md:block">
          <div className="font-black text-amber-400 uppercase tracking-widest border-b border-white/10 pb-1 font-display">DIAGNOSTICS MATRIX</div>
          <div className="flex items-center gap-2 justify-between">
            <span>Movement Vector:</span>
            <span className="bg-white/10 px-1 py-0.2 rounded font-black text-slate-100 font-mono">WASD</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Mouse Target:</span>
            <span className="bg-cyan-500/10 px-1 py-0.2 rounded border border-cyan-500/30 font-black text-cyan-300 font-mono">Aim Coordinate</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Attack Slash:</span>
            <span className="bg-white/10 px-1.5 py-0.2 rounded font-black text-slate-100 font-mono text-[8px]">Left-Click or J/F</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Dodge Dash:</span>
            <span className="bg-white/10 px-1 py-0.2 rounded font-black text-emerald-400 font-mono">SPACE</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Shield Parry:</span>
            <span className="bg-white/10 px-1 py-0.2 rounded font-black text-cyan-400 font-mono">C</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Elemental Skill:</span>
            <span className="bg-white/10 px-1 py-0.2 rounded font-black text-indigo-400 font-mono">E</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Celestial Burst:</span>
            <span className="bg-white/10 px-1 py-0.2 rounded font-black text-amber-400 font-mono">Q</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Special Ultimate:</span>
            <span className="bg-white/10 px-1 py-0.2 rounded font-black text-fuchsia-300 font-mono">Z</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            <span>Switch Hero:</span>
            <span className="bg-white/10 px-1 py-0.2 rounded font-black text-slate-200 font-mono">1-4</span>
          </div>
        </div>
          )}
          </>
        )}

        {(!battleStarted || isPaused) && (
          <div className="battle-briefing" data-paused={isPaused} style={venueArt ? {
            backgroundImage: `linear-gradient(90deg, rgba(3,7,16,.72), rgba(3,7,16,.42)), url("${venueArt.src}")`,
            backgroundPosition: isMobile ? venueArt.mobilePosition : venueArt.desktopPosition
          } : undefined}>
            <section className="battle-briefing__body" id={isPaused ? 'arena_pause_overlay' : 'arena_deploy_overlay'}
              aria-labelledby="battle-state-title">
              <div className="battle-roster">
                <div className="battle-label">
                  {isPaused ? <Pause /> : <Swords />}
                  {isPaused ? sessionPresentation.pauseLabel : sessionPresentation.deploymentLabel}
                </div>
                <h3 id="battle-state-title">{isPaused ? t('paused', language) : 'READY TO DEPLOY'}</h3>
                {(storyMode || dungeonMode) && <p className="battle-location">{encounter}</p>}
                {isPaused && !storyMode && !dungeonMode && <p className="battle-location">{t('score', language)}: {gameScore}</p>}
                <ul>
                  {combatParty.map((member, index) => {
                    const hp = Math.max(0, Math.ceil(member.currentHp));
                    const color = getElementColorHex(member.element);
                    return (
                      <li key={member.id} aria-current={index === activePartyIndex} data-down={hp <= 0}>
                        <PortraitEffectFrame characterId={member.id} element={member.element} unlockedPortraits={characterPortraits}
                          className="battle-icon">
                          <ElementSigil element={member.element} className="size-5" />
                        </PortraitEffectFrame>
                        <div>
                          <strong style={{ color }}>{member.name.split(' ')[0]}</strong>
                          <span>{hp > 0 ? `Lv. ${member.level}` : 'Down'}</span>
                          <div className="battle-meter"><span className="bg-emerald-400" style={{ width: `${hp * 100 / member.maxHp}%` }} /></div>
                          <div className="battle-health">{hp} HP <b><Sparkles />{energyPercent(member)}%</b></div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {!hasLivingParty && <p role="alert">Select a hero in Party Setup before entering combat.</p>}
                <div className="battle-perks">
                  {activeResonances.map(res => <span key={res.key} title={res.desc}><Sparkles />{res.name}</span>)}
                  {dungeonMode && dungeonBuffs.map((buff, index) => <span key={index}>{buff}</span>)}
                </div>
              </div>
              <div className="battle-orders">
                {!battleStarted && (
                  <>
                    {!storyMode && !dungeonMode && (
                      <div className="battle-select" role="group" aria-label="Battle mode">
                        <button type="button" aria-pressed={!isArtifactGrindMode} onClick={() => {
                          setIsArtifactGrindMode(false);
                          AetheriaAudioEngine.playClick();
                        }}>
                          <Swords />Endless Arena
                        </button>
                        <button type="button" aria-pressed={isArtifactGrindMode} onClick={() => {
                          setIsArtifactGrindMode(true);
                          AetheriaAudioEngine.playClick();
                        }}>
                          <Layers />Artifact Grind
                        </button>
                      </div>
                    )}
                    <p aria-live="polite">
                      {storyMode ? 'Defeat all enemies. Clear time starts after the countdown.'
                        : dungeonMode ? 'Clear the room. Surviving heroes carry their HP into the next room.'
                        : isArtifactGrindMode ? 'One artifact per wave cleared. A boss arrives every 10 waves.'
                        : 'Earn Gems, Mora and Hero’s Wit. Face a boss every 5 waves.'}
                    </p>
                    <button type="button" className="battle-primary" disabled={!hasLivingParty} onClick={() => {
                      AetheriaAudioEngine.playClick();
                      setBattleStarted(true);
                      startCountdown(() => {
                        battleStartTimeRef.current = Date.now();
                      });
                    }}>
                      <Play /> START BATTLE
                    </button>
                    {onExitToWiki && <button type="button" onClick={() => { AetheriaAudioEngine.playClick(); onExitToWiki(); }}>
                      {storyMode ? <BookOpen /> : <Home />}{storyMode ? t('exit_to_story', language) : t('exit_to_home', language)}
                    </button>}
                  </>
                )}
                {isPaused && !pendingAction && (
                  <>
                    <button type="button" className="battle-primary" onClick={togglePause} autoFocus>
                      <Play /> {t('resume', language)}
                    </button>
                    <button type="button" onClick={() => {
                      AetheriaAudioEngine.playClick();
                      setPendingAction('restart');
                    }}>
                      <RefreshCcw />{storyMode ? 'RETRY STAGE' : dungeonMode ? 'RETRY ROOM' : t('restart_wave_1', language)}
                    </button>
                    {onExitToWiki && <button type="button" onClick={() => {
                      AetheriaAudioEngine.playClick();
                      setPendingAction('wiki');
                    }}>
                      {storyMode ? <BookOpen /> : <Home />}{storyMode ? t('exit_to_story', language) : t('exit_to_home', language)}
                    </button>}
                    <button type="button" className="battle-danger" onClick={() => {
                      AetheriaAudioEngine.playClick();
                      setPendingAction('end_run');
                    }}>
                      <X /> {t('end_run', language)}
                    </button>
                  </>
                )}
                {pendingAction && (
                  <div className="battle-confirm" role="alertdialog" aria-labelledby="battle-confirm-title" aria-describedby="battle-confirm-detail">
                    <h4 id="battle-confirm-title">{t('misclick_notice', language)}</h4>
                    <p id="battle-confirm-detail">
                        {pendingAction === 'restart' && (
                          storyMode
                            ? 'Restart this stage from the beginning.'
                            : dungeonMode
                              ? 'Restart this room from the beginning.'
                              : t('notice_restart_run', language)
                        )}
                        {pendingAction === 'end_run' && t('notice_end_run', language)}
                        {pendingAction === 'home' && t('notice_home', language)}
                        {pendingAction === 'wiki' && (storyMode ? t('notice_exit_to_story', language) : t('notice_exit_to_home', language))}
                    </p>
                    <div>
                      <button
                        onClick={() => {
                          AetheriaAudioEngine.playClick();
                          const act = pendingAction;
                          setPendingAction(null);
                          if (act === 'restart') {
                            setIsPaused(false);
                            handleRestartCombat();
                          } else if (act === 'end_run') {
                            castTimeline.clear();
                            setActiveUltCutscene(null);
                            setSpecialUltPresentation(null);
                            setIsUltCutsceneActive(false);
                            AetheriaAudioEngine.stopSpecialUltimateTheme();
                            setIsPaused(false);
                            resetCombatPolishState(true);
                            updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
                            setCombatParty(pList => pList.map(c => ({
                              ...c,
                              currentHp: 0
                            })));
                            setWaveAetherEcho(null);
                            setActiveEchoNotification(null);
                            setIsGameOver(true);
                            AetheriaAudioEngine.playGameOver();
                          } else if (act === 'home') {
                            setIsPaused(false);
                            updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
                            onBackToMenu?.();
                          } else if (act === 'wiki') {
                            setIsPaused(false);
                            updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
                            onExitToWiki?.();
                          }
                        }}
                        className="battle-danger"
                      >
                        {t('confirm', language)}
                      </button>
                      <button type="button" autoFocus onClick={() => {
                        AetheriaAudioEngine.playClick();
                        setPendingAction(null);
                      }}>{t('cancel', language)}</button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* HARD GAME OVER FATAL SCREEN OVERLAY */}
        {isGameOver && (
          <div className="battle-defeat" role="dialog" aria-modal="true" aria-labelledby="battle-end-title">
            <section>
              <div className="battle-end__summary">
                <small>{sessionPresentation.eyebrow}</small>
                <h3 id="battle-end-title">{t('game_over', language)}</h3>
                <p>{sessionPresentation.progressLabel}</p>
                {storyMode ? <strong>{encounter}</strong>
                  : !dungeonMode && <strong>{t('score', language)}: {gameScore.toLocaleString()}</strong>}
              </div>
              {droppedArtifacts.length > 0 && (
                <details className="battle-end__loot" open={!isMobile}>
                  <summary>Artifacts collected ({droppedArtifacts.length})</summary>
                  <ul tabIndex={0} aria-label="Artifacts collected">
                    {droppedArtifacts.map(art => (
                      <li key={art.id} data-rarity={art.rarity}>
                        <ArtifactSlotIcon slot={art.slot} />
                        <span>{art.name}</span>
                        <b>{art.rarity}<Star fill="currentColor" aria-label="stars" /></b>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="battle-end__actions">
                {!dungeonMode && (
                  <button type="button" autoFocus onClick={handleRestartCombat}>
                    <RefreshCcw /> {storyMode ? 'Retry stage' : t('restart_wave_1', language)}
                  </button>
                )}
                {storyMode ? (
                  <button type="button" onClick={() => {
                    AetheriaAudioEngine.playClick();
                    onStoryBattleEnd?.(false, { stars: 0, hp: {}, ult: {}, duration: 0, deaths: 0 });
                  }}>
                    <BookOpen />{t('exit_to_story', language)}
                  </button>
                ) : dungeonMode ? (
                  <button type="button" autoFocus onClick={() => {
                    AetheriaAudioEngine.playClick();
                    onDungeonBattleEnd?.(false, {}, {});
                  }}>
                    <Home />Exit Ruins
                  </button>
                ) : (onExitToWiki || onBackToMenu) && (
                  <button type="button" onClick={() => {
                    AetheriaAudioEngine.playClick();
                    updatePartyEffects(clearPartyEffects(partyEffectsRef.current));
                    (onExitToWiki ?? onBackToMenu)?.();
                  }}>
                    <Home />{t('exit_to_home', language)}
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* Countdown display timer overlay */}
        <AnimatePresence>
          {countdownValue !== null && (
          <div className="battle-countdown absolute inset-0 flex items-center justify-center z-50 pointer-events-none select-none">
              <motion.div
                key={countdownValue}
                initial={{ opacity: 0, scale: motionIntensity > 0 ? 0.92 : 1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.8 }}
                className="battle-countdown__seal"
              >
                <span>{countdownValue}</span>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {isUltCutsceneActive && !isPaused && countdownValue === null && (
          specialUltPresentation
            ? <ResonanceCutIn scene={specialUltPresentation} moving={motionIntensity > 0} />
            : activeUltCutscene && <BurstCutIn hero={activeUltCutscene} moving={motionIntensity > 0} />
        )}

        {bossHp !== null && bossHp > 0 && bossPhase > 1 && canPlay && (
          <div aria-hidden="true" className="battle-phase-edge" data-phase={bossPhase} />
        )}

        {/* Game Canvas */}
        <canvas 
          ref={canvasRef} 
          width={dimensions.width} 
          height={dimensions.height}
          className="absolute inset-0 w-full h-full touch-none cursor-crosshair block bg-[#02050c]"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
        />

        {/* Fixed Mini-Map HUD Overlay */}
        <canvas 
          ref={minimapCanvasRef} 
          width={90} 
          height={90}
          className="battle-minimap" aria-label="Minimap" hidden={!battleStarted}
        />

      </div>
      {!isMobile && battleStarted && (
        <div className="battle-console" data-story={storyMode} inert={!canPlay}>
          <div data-testid="desktop-party-strip" className="battle-party grid grid-cols-2 sm:grid-cols-4">
            {combatParty.map((c, i) => {
              const hp = Math.max(0, Math.ceil(c.currentHp * 100 / c.maxHp));
              const charge = energyPercent(c);
              const charTemplate = PLAYABLE_CHARACTERS.find(p => p.id === c.id);
              const sets = (artifactProgressByCharacter[c.id] ?? []).filter(progress => progress.tier >= 2);
              return (
                <button key={c.id} id={`arena_char_swap_${i}`} type="button" onClick={() => swapPartyIndex(i)}
                  disabled={c.currentHp <= 0} aria-pressed={activePartyIndex === i}
                  title={`${i + 1} · ${c.name} · Lv. ${c.level} · ${Math.ceil(c.currentHp)}/${c.maxHp} HP`}
                  aria-label={`${c.name}, level ${c.level}, HP ${hp}%, Burst ${charge}%`}
                  data-ready={charge === 100 && c.currentHp > 0}
                  className={`battle-hero ${activePartyIndex === i ? 'border-indigo-500' : ''} ${isCriticalPlayerHealth(c.currentHp, c.maxHp) ? 'critical-health-character' : ''}`}>
                  <div className="battle-hero__name">
                    <PortraitEffectFrame characterId={c.id} element={c.element} unlockedPortraits={characterPortraits}
                      className="grid shrink-0 place-items-center rounded border border-white/15 bg-black/50 size-6">
                      <ElementSigil element={c.element} />
                    </PortraitEffectFrame>
                    <b>{c.name.split(' ')[0]}</b><kbd>{i + 1}</kbd>
                  </div>
                  <div className="battle-hero__extras">
                    <span>Lv.{c.level}</span>
                    <span className="battle-stars" aria-label={`${charTemplate?.rarity} stars`}>
                      {Array.from({ length: charTemplate?.rarity ?? 4 }, (_, index) => <Star key={index} />)}
                    </span>
                    {sets.slice(0, 2).map(progress => <span key={progress.set}><ArtifactSetEmblem progress={progress} compact /></span>)}
                    <CharacterRoleBadge role={c.role ?? charTemplate?.role ?? 'sub-dps'} compact />
                  </div>
                  <div className="battle-meter"><span className={hp > 50 ? 'bg-emerald-400' : hp > 20 ? 'bg-amber-400' : 'bg-rose-500'} style={{ width: `${hp}%` }}/></div>
                  <div className="battle-hero__values">
                    <span>{hp > 0 ? `HP ${hp}%` : 'Down'}</span>
                    {c.skillCooldownRemaining > 0 && <span className="battle-hero__cd">{Math.ceil(c.skillCooldownRemaining)}s</span>}
                    <strong><Sparkles/>{charge}%</strong>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="battle-actions" data-testid="story-combat-action-rows">
            <div className="battle-actions__base">
              <button type="button" onClick={() => triggerBasicAttack()} title="Strike (left click, J or F)">
                <Sword /><span>Strike <kbd>J</kbd></span>
              </button>
              <button type="button" aria-label="Parry" title="Parry [C]" className="battle-parry"
                aria-pressed={isParrying} aria-disabled={parryCd > 0}
                onPointerDown={event => {
                  if (event.button !== 0 || parryCd > 0) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  triggerParryBlock();
                }}
                onPointerUp={() => releaseParry()}
                onPointerCancel={() => releaseParry(true)}
                onLostPointerCapture={() => releaseParry()}
                onClick={event => { if (event.detail === 0) triggerParryBlock(false); }}>
                <ShieldAlert /><span>{isParrying ? 'Guard' : parryCd > 0 ? `${parryCd.toFixed(1)}s` : <>Parry <kbd>C</kbd></>}</span>
              </button>
              <button type="button" aria-label="Dash" title="Dash [Space] · 20 stamina" className="battle-dash"
                disabled={dodgeCd > 0} onClick={() => triggerDodgeDash()}>
                <RefreshCw /><span>{dodgeCd > 0 ? `${dodgeCd.toFixed(1)}s` : stamina < 20 ? 'Low stamina' : <>Dash <kbd>Spc</kbd></>}</span>
              </button>
              <button type="button" aria-label="Skill" title="Skill [E]" className="battle-skill"
                disabled={activeSkillCooldown > 0} onClick={() => triggerElementalSkill()}>
                <Zap /><span>{activeSkillCooldown > 0 ? `${activeSkillCooldown.toFixed(1)}s` : <>Skill <kbd>E</kbd></>}</span>
              </button>
            </div>
            <div className="battle-actions__burst" data-testid="story-burst-special-row">
              <button type="button" onClick={() => triggerUltimate()} className="battle-burst"
                aria-label={`Burst [Q] ${burstCharge}%`} title="Burst [Q]" data-ready={burstCharge === 100}>
                <Sparkles /><span>Burst <kbd>Q</kbd> {burstCharge < 100 && <b>{burstCharge}%</b>}</span>
                <i aria-hidden="true" style={{ width: `${burstCharge}%` }}/>
              </button>
              {storyMode ? renderSpecialUltimateButton('desktop-story') : null}
            </div>
            {!storyMode ? renderSpecialUltimateButton('desktop-default') : null}
          </div>
        </div>
      )}

      {isMobile && canPlay && (
        <>
          <div className="battle-party-mobile fixed left-4" data-testid="touch-party-strip">
            {combatParty.map((c, i) => {
              const hp = Math.max(0, Math.ceil(c.currentHp * 100 / c.maxHp));
              const charge = energyPercent(c);
              const activeArtifactSet = (artifactProgressByCharacter[c.id] || []).find(progress => progress.tier >= 2);
              return (
                <button type="button" key={c.id} {...battlePress(() => swapPartyIndex(i))} disabled={c.currentHp <= 0 || activePartyIndex === i}
                  aria-label={`${c.name}, Lv. ${c.level}, HP ${hp}%, Burst ${charge}%`} aria-pressed={activePartyIndex === i}
                  data-ready={charge === 100 && c.currentHp > 0}
                  className={isCriticalPlayerHealth(c.currentHp, c.maxHp) ? 'critical-health-character' : ''}>
                  <PortraitEffectFrame characterId={c.id} element={c.element} unlockedPortraits={characterPortraits}
                    className="grid shrink-0 place-items-center size-5 rounded">
                    <ElementSigil element={c.element} />
                  </PortraitEffectFrame>
                  <div className="battle-party-mobile__stats">
                    <div><b>{c.name.split(' ')[0]}</b><strong>{hp === 0 ? 'Down' : `${charge}%`}</strong></div>
                    <div className="battle-meter"><span className={hp > 50 ? 'bg-emerald-400' : hp > 20 ? 'bg-amber-400' : 'bg-rose-500'} style={{ width: `${hp}%` }}/></div>
                    <div className="battle-meter"><span className="bg-amber-300" style={{ width: `${charge}%` }}/></div>
                  </div>
                  {activeArtifactSet && <ArtifactSetEmblem progress={activeArtifactSet} compact className="absolute -bottom-1 left-0 scale-75" />}
                </button>
              );
            })}
          </div>

          <MobileJoystick 
            placementStyle={mobileControlStyles.joystick}
            onMove={(x, y, active) => {
              mobileJoystickState.current = { active, x, y };
            }}
          />
          {renderSpecialUltimateButton('mobile')}
          <MobileControls 
            onAttack={() => {
              if (isPaused || isGameOver || countdownValue !== null) return;
              triggerBasicAttack();
            }}
            onSkill={() => {
              if (isPaused || isGameOver || countdownValue !== null) return;
              triggerElementalSkill();
            }}
            onUltimate={() => {
              if (isPaused || isGameOver || countdownValue !== null) return;
              triggerUltimate();
            }}
            onDodge={() => {
              if (isPaused || isGameOver || countdownValue !== null) return;
              triggerDodgeDash();
            }}
            onParry={() => {
              if (isPaused || isGameOver || countdownValue !== null) return;
              triggerParryBlock();
            }}
            onParryEnd={cancelled => releaseParry(cancelled)}
            isParrying={isParrying}
            skillCooldown={activeSkillCooldown}
            dodgeCooldown={dodgeCd}
            parryCooldown={parryCd}
            ultimateEnergy={activeChar?.ultimateEnergy || 0}
            ultimateMaxEnergy={activeChar?.ultimateMaxEnergy || 100}
            activeElement={activeChar?.element || 'Anemo'}
            layoutStyles={mobileControlStyles}
          />
        </>
      )}
    </div>,
    document.body
  );
}
