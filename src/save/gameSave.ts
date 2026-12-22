import { INITIAL_50_QUESTS } from '../data/quests';
import { checkQuestProgress, restoreQuestProgress } from '../utils/questProgress';
import { createDefaultStoryProgress, normalizeStoryProgress } from '../data/story/progress';
import type { SaveState } from '../types';
import { normalizeUniqueEquippedWeapons } from '../utils/equipmentRules';
import { normalizeArtifactEquipment } from '../utils/artifactEquipment';
import { normalizeUiTheme } from '../utils/uiThemes';
import { normalizeTeamBuilds } from '../utils/teamBuilds';
import { normalizeRogueRun } from '../utils/rogueRun';
import { normalizeMaterialStacks } from '../utils/materialInventory';
import { PLAYABLE_CHARACTERS } from '../data/characters';

export const INITIAL_SAVE_STATE: SaveState = {
  savedTeamBuilds: [],
  mora: 30000,
  aetherGems: 1600,
  playerLevel: 1,
  playerExp: 0,
  playerExpMax: 100,
  specialUltimateUnlockNotified: false,
  disableGameplayCutscenes: false,
  inventoryWeapons: [
    { id: 'start_w_1', name: 'Dull Blade (Sword)', rarity: 3, weaponType: 'Sword', baseAtk: 18, statBonus: 'ATK +3%', level: 1 },
    { id: 'start_w_2', name: 'Iron Point (Claymore)', rarity: 3, weaponType: 'Claymore', baseAtk: 24, statBonus: 'Physical DMG +4%', level: 1 },
    { id: 'start_w_3', name: 'Hunter Bow (Bow)', rarity: 3, weaponType: 'Bow', baseAtk: 15, statBonus: 'Crit Rate +2%', level: 1 },
    { id: 'start_w_4', name: 'Apprentice Scroll (Catalyst)', rarity: 3, weaponType: 'Catalyst', baseAtk: 16, statBonus: 'Energy Recharge +3%', level: 1 },
    { id: 'start_w_5', name: 'Beginner Pole (Polearm)', rarity: 3, weaponType: 'Polearm', baseAtk: 20, statBonus: 'Physical DMG +2%', level: 1 },
  ],
  inventoryItems: [
    { id: 'wit_exp', name: "Hero's Wit (Character XP Boost)", count: 35, type: 'char_xp', rarity: 3, desc: 'Earned by clearing waves in Combat Arena, defeating enemies, and completing quests. Used to level up characters from Lv.1 to Lv.50.' },
    { id: 'ore_exp', name: 'Myconid Spore Catalyst', count: 20, type: 'ascension', rarity: 4, desc: 'Drops from clearing rooms in Rogue Ruins — higher rooms grant more. Required to advance characters from Lv.50 to Lv.80.' },
  ],
  characterLevels: {
    marina: 1,
  },
  characterPortraits: {
    marina: 0,
  },
  characterHp: {
    marina: 975,
  },
  characterEquippedWeapon: {
    marina: 'start_w_3',
  },
  inventoryArtifacts: [],
  characterEquippedArtifacts: {},
  partyIds: ['marina'],
  unlockedCharacterIds: ['marina'],
  activeQuests: INITIAL_50_QUESTS,
  completedQuestIds: [],
  loginRewardClaimedDays: [],
  unlockedDamageSkins: ['Default'],
  activeDamageSkin: 'Default',
  activeUiTheme: 'Blue',
  lastShopRefreshHour: 0,
  purchasedShopItemIds: [],
  unlockedDaysCount: 1,
  nextRewardUnlockTime: 0,
  lastLoginDateStr: '',
  gachaPity5Star: 0,
  gachaPity4Star: 0,
  bannerPity5Star: {
    char_banner_1: 0,
    char_banner_2: 0,
    weapon_banner_1: 0,
    weapon_banner_2: 0,
  },
  bannerPity4Star: {
    char_banner_1: 0,
    char_banner_2: 0,
    weapon_banner_1: 0,
    weapon_banner_2: 0,
  },
  bannerGuaranteed5Star: {
    char_banner_1: false,
    char_banner_2: false,
    weapon_banner_1: false,
    weapon_banner_2: false,
  },
  stats: {
    totalPulls: 0,
    totalEnemiesDefeated: 0,
    totalBossesDefeated: 0,
    perfectDodges: 0,
    successfulParries: 0,
    reactionsTriggered: 0,
    highScoreWave: 0,
    highScorePoints: 0,
    playTime: 0,
    totalMoraEarned: 30000,
    totalGemsEarned: 1600,
    highScoreRogueRoom: 0,
    longestLoginStreak: 1,
    currentLoginStreak: 1,
  },
  storyProgress: createDefaultStoryProgress(),
};

export const createInitialSaveState = (): SaveState =>
  JSON.parse(JSON.stringify(INITIAL_SAVE_STATE)) as SaveState;

// A zero on one banner is a real reset, not evidence of a pre-banner save.
const legacyCharacterPity = (pity = 0) => ({ char_banner_1: pity, char_banner_2: pity });

export const normalizeLoadedSaveState = (parsed: Partial<SaveState>): SaveState => {
  const defaultState = createInitialSaveState();
  const merged: SaveState = {
    ...defaultState,
    ...parsed,
    savedTeamBuilds: normalizeTeamBuilds(parsed.savedTeamBuilds),
    bannerPity5Star: { ...defaultState.bannerPity5Star, ...(parsed.bannerPity5Star ?? legacyCharacterPity(parsed.gachaPity5Star)) },
    bannerPity4Star: { ...defaultState.bannerPity4Star, ...(parsed.bannerPity4Star ?? legacyCharacterPity(parsed.gachaPity4Star)) },
    bannerGuaranteed5Star: { ...defaultState.bannerGuaranteed5Star, ...(parsed.bannerGuaranteed5Star || {}) },
    stats: { ...defaultState.stats, ...(parsed.stats || {}) },
    characterLevels: { ...defaultState.characterLevels, ...(parsed.characterLevels || {}) },
    characterPortraits: { ...defaultState.characterPortraits, ...(parsed.characterPortraits || {}) },
    characterHp: { ...defaultState.characterHp, ...(parsed.characterHp || {}) },
    characterEquippedWeapon: parsed.characterEquippedWeapon ?? defaultState.characterEquippedWeapon,
    inventoryItems: [...(parsed.inventoryItems ?? [])],
    inventoryArtifacts: parsed.inventoryArtifacts || [],
    characterEquippedArtifacts: parsed.characterEquippedArtifacts || {},
    storyProgress: normalizeStoryProgress(parsed.storyProgress),
  };

  // Shops address stacks by ID, upgrades by type. Repair either legacy key
  // without reissuing the starter supplies when a stack is absent.
  merged.inventoryItems = normalizeMaterialStacks(merged.inventoryItems, defaultState.inventoryItems);

  merged.completedQuestIds ??= [];
  merged.activeQuests = restoreQuestProgress(merged, parsed);
  merged.activeQuests = checkQuestProgress(merged, 'mora_hoard', merged.mora).activeQuests;

  merged.loginRewardClaimedDays = merged.loginRewardClaimedDays || [];
  const validSkins = ['Default', 'Ice', 'Void', 'Celestial'];
  const savedSkins = Array.isArray(merged.unlockedDamageSkins) ? merged.unlockedDamageSkins : ['Default'];
  merged.unlockedDamageSkins = Array.from(new Set(['Default', ...savedSkins.filter(skin => validSkins.includes(skin))]));
  if (!merged.activeDamageSkin || !merged.unlockedDamageSkins.includes(merged.activeDamageSkin)) {
    merged.activeDamageSkin = 'Default';
  }

  const loadedPartyIds = Array.isArray(parsed.partyIds) ? parsed.partyIds : defaultState.partyIds;
  merged.partyIds = [...new Set(loadedPartyIds)]
    .filter(characterId => merged.unlockedCharacterIds.includes(characterId))
    .slice(0, 4);
  if (merged.partyIds.length === 0) {
    merged.partyIds = defaultState.partyIds.filter(characterId => merged.unlockedCharacterIds.includes(characterId));
  }

  // Legacy equipment maps may predate compatibility checks. Preserve the
  // owned weapons and saved presets, but do not equip an invalid reference.
  if (Array.isArray(parsed.inventoryWeapons)) {
    merged.characterEquippedWeapon = Object.fromEntries(Object.entries(merged.characterEquippedWeapon).filter(([id, weaponId]) => {
      const hero = PLAYABLE_CHARACTERS.find(c => c.id === id);
      return hero && merged.unlockedCharacterIds.includes(id)
        && merged.inventoryWeapons.some(w => w.id === weaponId && w.weaponType === hero.weaponType);
    }));
  }
  merged.characterEquippedWeapon = normalizeUniqueEquippedWeapons(merged.characterEquippedWeapon || {});
  const normalizedArtifacts = normalizeArtifactEquipment(
    merged.inventoryArtifacts || [],
    Object.fromEntries(Object.entries(merged.characterEquippedArtifacts || {}).filter(([id]) =>
      merged.unlockedCharacterIds.includes(id) && PLAYABLE_CHARACTERS.some(hero => hero.id === id))),
  );
  merged.inventoryArtifacts = normalizedArtifacts.inventoryArtifacts;
  merged.characterEquippedArtifacts = normalizedArtifacts.characterEquippedArtifacts;
  merged.activeUiTheme = normalizeUiTheme(merged.activeUiTheme, merged.playerLevel || 1);
  merged.lastShopRefreshHour ??= 0;
  merged.purchasedShopItemIds ||= [];
  merged.unlockedDaysCount ??= 1;
  merged.nextRewardUnlockTime ??= 0;
  merged.lastLoginDateStr ??= '';
  merged.stats.longestLoginStreak ??= 1;
  merged.stats.currentLoginStreak ??= 1;
  if (merged.rogueRun !== undefined) merged.rogueRun = normalizeRogueRun(merged, merged.rogueRun);
  return merged;
};

export const formatPlayTime = (seconds: number = 0) => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m ${secs}s`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
};
