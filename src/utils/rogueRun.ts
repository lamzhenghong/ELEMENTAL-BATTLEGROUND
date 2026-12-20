import { PLAYABLE_CHARACTERS } from '../data/characters';
import type { Artifact, RogueRun, SaveState } from '../types';
import { calculateCharacterBuildStats } from './characterBuildStats';
import { applyRoleStatModifiers } from './characterRoles';
import { getImprovedClearTime } from './combatSessionPresentation';
import { checkQuestProgress } from './questProgress';

export const ROGUE_MAP = [
  'battle', 'battle', 'elite', 'rest', 'battle', 'battle', 'battle', 'elite', 'rest', 'boss',
] as const;

export const DUNGEON_BUFFS = [
  { name: 'Aetheric Edge', desc: '⚔️ Attack Power increased by +25% inside battles.' },
  { name: 'Bulwark Guard', desc: '🛡️ Crystal Shield capacity increased by +40%.' },
  { name: 'Recharge Matrix', desc: '⚡ Ultimate Energy Charge Rate increased by +50%.' },
  { name: 'Crystalline Focus', desc: '🎯 Critical Strike Rate increased by +15%.' },
  { name: 'Vampiric Grace', desc: '🧛 Life Steal: Heals active character for 3% of all damage dealt.' },
  { name: 'Zephyr Pace', desc: '💨 Movement Speed +15% & Dodge Dash cooldown reduced by -30%.' },
  { name: 'Aetheric Revival', desc: '💖 Extra Life: Automatically revives the active character with 50% HP once per battle upon taking fatal damage.' },
];

const buffNames = DUNGEON_BUFFS.map(buff => buff.name);
const needsBuff = (idx: number) => (idx + 1) % 5 === 0;

// Keep saved offers in their original order; repair duplicates without re-rolling.
function availableBuffs(active: string[], offers: string[]) {
  const ordered = new Set([...(Array.isArray(offers) ? offers : []), ...buffNames]);
  return [...ordered].filter(name => buffNames.includes(name) && !active.includes(name)).slice(0, 3);
}

export function shuffleBlessings() {
  const offers = [...buffNames];
  for (let i = offers.length - 1; i > 0; i--) {
    const swap = Math.floor(Math.random() * (i + 1));
    [offers[i], offers[swap]] = [offers[swap], offers[i]];
  }
  return offers;
}

export function rogueParty(save: SaveState, ids: unknown = save.partyIds): string[] {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids)].filter(id => save.unlockedCharacterIds.includes(id)
    && PLAYABLE_CHARACTERS.some(hero => hero.id === id)).slice(0, 4);
}

export function rogueMaxHp(save: SaveState, id: string): number {
  const character = PLAYABLE_CHARACTERS.find(hero => hero.id === id);
  if (!character) return 0;
  const build = calculateCharacterBuildStats({
    character,
    level: save.characterLevels[id] || 1,
    equippedWeapon: save.inventoryWeapons.find(w => w.id === save.characterEquippedWeapon[id]),
    equippedArtifacts: Object.values(save.characterEquippedArtifacts?.[id] ?? {})
      .map(uid => save.inventoryArtifacts?.find(item => item.id === uid))
      .filter((item): item is Artifact => !!item),
    portraitLevel: save.characterPortraits?.[id] ?? 0,
  });
  return applyRoleStatModifiers({
    hp: build.finalHp, atk: build.finalAtk, def: build.finalDef,
  }, character.role).hp;
}

const partyValues = (ids: string[], value: (id: string) => number) =>
  Object.fromEntries(ids.map(id => [id, value(id)]));

const clamp = (value: number, max: number, fallback = 0) =>
  Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback;

export const roguePartyHp = (save: SaveState, run: RogueRun) =>
  partyValues(run.runPartyIds, id => clamp(run.partyHp?.[id], rogueMaxHp(save, id)));

function validStart(value: number, now: number) {
  return Number.isFinite(value) && value >= 1_000_000_000_000 && value <= now;
}

export function normalizeRogueRun(save: SaveState, source: RogueRun | null, now = Date.now()): RogueRun | null {
  if (!source || !Array.isArray(source.runPartyIds)) return null;
  const { currentRoomIdx: idx, runStartedAt, completedRunDurationSecs: duration } = source;
  if (!Number.isInteger(idx) || !ROGUE_MAP[idx]) return null;
  const ids = rogueParty(save, source.runPartyIds);
  if (!ids.length || ids.length !== source.runPartyIds.length) return null;
  const partyHp = roguePartyHp(save, source);
  const boss = ROGUE_MAP[idx] === 'boss';
  const victory = boss && (source.runFinished === 'victory' || source.roomCompleted === true);
  const defeat = source.runFinished === 'defeat' || !ids.some(id => partyHp[id] > 0);
  const roomCompleted = source.roomCompleted === true || victory;
  const activeBuffs = Array.isArray(source.activeBuffs)
    ? [...new Set(source.activeBuffs.filter(name => buffNames.includes(name)))] : [];
  const offers = availableBuffs(activeBuffs, source.offeredBuffs);
  const roomBuffChosen = !needsBuff(idx) || source.roomBuffChosen === true || roomCompleted || !offers.length;
  return {
    currentRoomIdx: idx,
    runPartyIds: ids,
    partyHp: defeat ? partyValues(ids, () => 0) : partyHp,
    partyUlt: partyValues(ids, id => clamp(source.partyUlt?.[id], 80, 40)),
    activeBuffs,
    offeredBuffs: roomBuffChosen ? [] : offers,
    roomBuffChosen,
    roomCompleted,
    runFinished: defeat ? 'defeat' : victory ? 'victory' : null,
    runStartedAt: validStart(runStartedAt, now) ? runStartedAt : 0,
    completedRunDurationSecs: victory && duration && Number.isFinite(duration) && duration > 0 ? duration : null,
    completedRunIsNewRecord: victory && source.completedRunIsNewRecord === true,
  };
}

// A transition must consume the exact checkpoint it was rendered from. Advancing,
// abandoning, reloading or starting another run invalidates every old callback.
export function replaceRogueRun(save: SaveState, expected: SaveState['rogueRun'], next: RogueRun | null): SaveState {
  if (save.rogueRun !== expected || expected === next) return save;
  const depth = next ? next.currentRoomIdx + 1 : 0;
  return {
    ...save, rogueRun: next,
    stats: depth > (save.stats.highScoreRogueRoom ?? 0) ? { ...save.stats, highScoreRogueRoom: depth } : save.stats,
  };
}

export function importLegacyRogueRun(save: SaveState, raw: string): SaveState {
  if (save.rogueRun !== undefined) return save;
  let legacy;
  try { legacy = JSON.parse(raw); }
  catch { return { ...save, rogueRun: null }; }
  const run = legacy?.runActive === true ? normalizeRogueRun(save, legacy) : null;
  return replaceRogueRun(save, undefined, run);
}

export function startRogueRun(save: SaveState, now: number): SaveState {
  const ids = rogueParty(save);
  if (!ids.length || save.rogueRun) return save;
  return replaceRogueRun(save, save.rogueRun, {
    currentRoomIdx: 0, runPartyIds: ids, runStartedAt: now,
    partyHp: partyValues(ids, id => rogueMaxHp(save, id)), partyUlt: partyValues(ids, () => 40),
    activeBuffs: [], offeredBuffs: [], roomBuffChosen: true, roomCompleted: false,
    runFinished: null, completedRunDurationSecs: null, completedRunIsNewRecord: false,
  });
}

export function advanceRogueRoom(run: RogueRun, offers: string[]): RogueRun {
  const idx = run.currentRoomIdx + 1;
  if (run.runFinished || !run.roomCompleted || !ROGUE_MAP[idx]) return run;
  const offeredBuffs = needsBuff(idx) ? availableBuffs(run.activeBuffs, offers) : [];
  return {
    ...run, currentRoomIdx: idx, roomCompleted: false,
    roomBuffChosen: !offeredBuffs.length, offeredBuffs,
  };
}

export function chooseRogueBuff(run: RogueRun, name: string): RogueRun {
  if (run.runFinished || run.roomBuffChosen || !needsBuff(run.currentRoomIdx)
    || !buffNames.includes(name) || run.activeBuffs.includes(name) || !run.offeredBuffs.includes(name)) return run;
  return { ...run, roomBuffChosen: true, offeredBuffs: [], activeBuffs: [...run.activeBuffs, name] };
}

export function restRogueRoom(save: SaveState, run: RogueRun, choice: 'heal' | 'ult'): RogueRun {
  if (run.runFinished || run.roomCompleted || ROGUE_MAP[run.currentRoomIdx] !== 'rest') return run;
  return {
    ...run, roomCompleted: true,
    partyHp: choice === 'heal' ? partyValues(run.runPartyIds, id => rogueMaxHp(save, id)) : run.partyHp,
    partyUlt: choice === 'ult' ? partyValues(run.runPartyIds, () => 80) : run.partyUlt,
  };
}

const emptyEarnings = () => ({
  gems: 0, mora: 0, exp: 0, enemiesDefeated: 0, bossesBeaten: 0,
  perfectDodges: 0, successfulParries: 0, reactions: 0,
});

// Nothing here is serialized. A retry or interrupted fight starts with an empty ledger.
export function createRogueAttempt(run: RogueRun, entryHp = run.partyHp) {
  let earnings = emptyEarnings();
  let closed = false;
  return {
    run,
    entryHp,
    discard() {
      closed = true;
    },
    reset() {
      if (!closed) earnings = emptyEarnings();
    },
    onEarnRewards(gems: number, mora: number, exp: number) {
      if (closed) return;
      earnings.gems += gems;
      earnings.mora += mora;
      earnings.exp += exp;
    },
    onIncrementStat(key: string) {
      if (closed) return;
      if (key === 'bossesBeaten') earnings.bossesBeaten = 1;
      if (key === 'enemiesDefeated' || key === 'perfectDodges' || key === 'successfulParries' || key === 'reactions') {
        earnings[key]++;
      }
    },
    finish(victory: boolean, hp: Record<string, number>, ult: Record<string, number>, now: number, roll: number) {
      if (closed) return null;
      closed = true;
      return { run, victory, hp: { ...hp }, ult: { ...ult }, now, roll, earnings };
    },
  };
}

type RoomResult = NonNullable<ReturnType<ReturnType<typeof createRogueAttempt>['finish']>>;

// Commit the cleared checkpoint and every economic effect in one main-save update.
// Time and drop roll come from the attempt, never from inside a React updater.
export function settleRogueRoom(save: SaveState, result: RoomResult): SaveState {
  const { run, victory, hp, ult, now, roll, earnings } = result;
  const room = ROGUE_MAP[run.currentRoomIdx];
  if (save.rogueRun !== run || run.roomCompleted || run.runFinished || !run.roomBuffChosen || room === 'rest') {
    return save;
  }
  const partyHp = roguePartyHp(save, { ...run, partyHp: hp });
  if (!victory || !run.runPartyIds.some(id => partyHp[id] > 0)) {
    return { ...save, rogueRun: { ...run, runFinished: 'defeat', partyHp: partyValues(run.runPartyIds, () => 0) } };
  }

  const boss = room === 'boss';
  const depth = run.currentRoomIdx + 1;
  const [base, range] = boss ? [8, 5] : depth >= 7 ? [4, 3] : depth >= 4 ? [2, 3] : [1, 2];
  const catalysts = base + Math.floor(roll * range);
  const duration = boss && validStart(run.runStartedAt, now)
    ? Math.max(1, Math.floor((now - run.runStartedAt) / 1000)) : null;
  const record = duration === null ? undefined : getImprovedClearTime(save.stats.fastestRogueClearSecs, duration);
  const completed: RogueRun = {
    ...run, partyHp, roomCompleted: true,
    partyUlt: partyValues(run.runPartyIds, id => clamp(ult[id], 80, run.partyUlt[id])),
    runFinished: boss ? 'victory' : null,
    completedRunDurationSecs: duration, completedRunIsNewRecord: record !== undefined,
  };

  // The boss kill is already in the combat ledger. The separate run bonus is currency and XP only.
  let gems = earnings.gems + (boss ? 500 : 0);
  let mora = earnings.mora + (boss ? 20000 : 0);
  let playerExp = (save.playerExp ?? 0) + earnings.exp + (boss ? 150 : 0);
  let playerLevel = save.playerLevel ?? 1;
  let playerExpMax = save.playerExpMax ?? 100;
  while (playerExp >= playerExpMax && playerLevel < 80) {
    playerExp -= playerExpMax;
    playerLevel++;
    playerExpMax = playerLevel * 100;
    gems += playerLevel * 200;
    mora += playerLevel * 2500;
  }
  if (playerLevel >= 80) playerExp = 0;
  const stats = save.stats;
  let updated: SaveState = {
    ...save, rogueRun: completed, playerLevel, playerExp, playerExpMax,
    aetherGems: save.aetherGems + gems, mora: save.mora + mora,
    inventoryItems: save.inventoryItems.map(item => item.type === 'ascension'
      ? { ...item, count: item.count + catalysts } : item),
    stats: {
      ...stats,
      fastestRogueClearSecs: record ?? stats.fastestRogueClearSecs,
      totalGemsEarned: (stats.totalGemsEarned ?? 0) + gems,
      totalMoraEarned: (stats.totalMoraEarned ?? 0) + mora,
      totalEnemiesDefeated: stats.totalEnemiesDefeated + earnings.enemiesDefeated,
      totalBossesDefeated: stats.totalBossesDefeated + earnings.bossesBeaten,
      perfectDodges: stats.perfectDodges + earnings.perfectDodges,
      successfulParries: stats.successfulParries + earnings.successfulParries,
      reactionsTriggered: stats.reactionsTriggered + earnings.reactions,
    },
  };
  const parries = earnings.perfectDodges + earnings.successfulParries;
  if (earnings.enemiesDefeated) updated = checkQuestProgress(updated, 'kill_enemy', earnings.enemiesDefeated);
  if (earnings.bossesBeaten) updated = checkQuestProgress(updated, 'kill_boss', earnings.bossesBeaten);
  if (earnings.reactions) updated = checkQuestProgress(updated, 'reaction', earnings.reactions);
  if (parries) updated = checkQuestProgress(updated, 'parry', parries);
  return checkQuestProgress(updated, 'mora_hoard', updated.mora);
}
