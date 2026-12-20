import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSaveState, normalizeLoadedSaveState } from '../save/gameSave';
import type { SaveState } from '../types';
import {
  advanceRogueRoom, chooseRogueBuff, createRogueAttempt, importLegacyRogueRun,
  replaceRogueRun, restRogueRoom, rogueMaxHp, settleRogueRoom, startRogueRun,
} from './rogueRun';

const start = 1_750_000_000_000;
const fresh = () => startRogueRun(createInitialSaveState(), start);
const reload = (save: SaveState) => normalizeLoadedSaveState(JSON.parse(JSON.stringify(save)));
const spores = (save: SaveState) => save.inventoryItems.find(item => item.type === 'ascension')!.count;
const progress = (save: SaveState, type: string) => save.activeQuests.find(q => q.type === type)!.currentValue;

test('retry, reload, abandonment and stale callbacks cannot bank partial rooms', () => {
  const save = fresh();
  const run = save.rogueRun!;
  const attempt = createRogueAttempt(run);
  attempt.onEarnRewards(50, 400, 15);
  attempt.onIncrementStat('enemiesDefeated');
  assert.deepEqual(reload(save).rogueRun, run);
  assert.equal(reload(save).aetherGems, 1600);
  attempt.reset();
  attempt.onEarnRewards(50, 400, 15);
  attempt.onIncrementStat('enemiesDefeated');
  const result = attempt.finish(true, { marina: 38 }, { marina: 11 }, start + 1500, 0)!;
  attempt.onEarnRewards(999, 999, 999);
  assert.equal(attempt.finish(true, {}, {}, start, 0), null);
  const abandoned = replaceRogueRun(save, run, null);
  assert.equal(reload(abandoned).rogueRun, null);
  assert.equal(settleRogueRoom(abandoned, result), abandoned);
  const restarted = startRogueRun(abandoned, start);
  assert.equal(settleRogueRoom(restarted, result), restarted);
  const paid = settleRogueRoom(save, result);
  assert.equal(paid.aetherGems, 1650);
  assert.equal(paid.mora, 30400);
  assert.equal(paid.playerExp, 15);
  assert.equal(paid.stats.totalEnemiesDefeated, 1);
  assert.equal(progress(paid, 'kill_enemy'), 1);
  assert.equal(spores(paid), 21);
  assert.deepEqual(settleRogueRoom(save, result), paid, 'pure on React updater replay');
  assert.equal(settleRogueRoom(paid, result), paid);
  const loaded = reload(paid);
  assert.equal(loaded.rogueRun!.roomCompleted, true);
  assert.equal(loaded.rogueRun!.partyHp.marina, 38);
  assert.equal(loaded.rogueRun!.partyUlt.marina, 11);
  assert.equal(settleRogueRoom(loaded, result), loaded);
  const next = replaceRogueRun(loaded, loaded.rogueRun, advanceRogueRoom(loaded.rogueRun!, []));
  assert.equal(next.stats.highScoreRogueRoom, 2);
  assert.equal(settleRogueRoom(next, result), next);
  const left = reload(replaceRogueRun(next, next.rogueRun, null));
  assert.equal(left.aetherGems, 1650);
  assert.equal(spores(left), 21);
});

test('Home closes a pending attempt; a fresh attempt can win and reload before Proceed', () => {
  const save = fresh();
  const left = createRogueAttempt(save.rogueRun!);
  left.onEarnRewards(100, 800, 30);
  left.discard();
  assert.equal(left.finish(true, { marina: 11 }, {}, start, 0), null);
  const resumed = reload(save);
  const fight = createRogueAttempt(resumed.rogueRun!);
  fight.onEarnRewards(50, 400, 15);
  const result = fight.finish(true, { marina: 21 }, { marina: 63 }, start + 1000, 0)!;
  const paid = reload(settleRogueRoom(resumed, result));
  assert.equal(paid.aetherGems, 1650);
  assert.equal(paid.rogueRun!.partyHp.marina, 21);
  assert.equal(paid.rogueRun!.partyUlt.marina, 63);
  assert.equal(fight.finish(true, { marina: 21 }, { marina: 63 }, start + 5000, 0.9), null);
  const replay = createRogueAttempt(paid.rogueRun!);
  assert.equal(settleRogueRoom(paid, replay.finish(true, { marina: 2 }, {}, start, 0)!), paid);
});

test('a wipe is terminal before Exit Ruins; no combat cash, items, XP or quest progress survive', () => {
  const save = fresh();
  const attempt = createRogueAttempt(save.rogueRun!);
  attempt.onEarnRewards(50, 400, 15);
  attempt.onIncrementStat('enemiesDefeated');
  const result = attempt.finish(false, {}, {}, start + 1000, 0)!;
  const lost = reload(settleRogueRoom(save, result));
  assert.equal(lost.rogueRun!.runFinished, 'defeat');
  assert.equal(lost.rogueRun!.partyHp.marina, 0);
  assert.equal(lost.aetherGems, 1600);
  assert.equal(lost.mora, 30000);
  assert.equal(lost.playerExp, 0);
  assert.equal(spores(lost), 20);
  assert.equal(progress(lost, 'kill_enemy'), 0);
  assert.equal(attempt.finish(true, { marina: 3 }, {}, start, 0), null);
  assert.equal(startRogueRun(lost, start), lost);
});

test('empty or invalid rosters cannot start or strand a save; locked valid parties survive re-equipping', () => {
  for (const partyIds of [[], ['ignis'], ['missing']]) {
    const save = { ...createInitialSaveState(), partyIds };
    assert.equal(startRogueRun(save, start), save);
    const broken = { ...fresh().rogueRun!, runPartyIds: partyIds };
    assert.equal(reload({ ...save, rogueRun: broken }).rogueRun, null);
  }
  const save = fresh();
  const changed = reload({ ...save, unlockedCharacterIds: ['marina', 'ignis'], partyIds: ['ignis'] });
  assert.deepEqual(changed.rogueRun!.runPartyIds, ['marina']);
  assert.deepEqual(changed.partyIds, ['ignis']);
  const wiped = reload({ ...save, rogueRun: { ...save.rogueRun!, partyHp: { marina: 0 } } });
  assert.equal(wiped.rogueRun?.runFinished, 'defeat');
});

test('legacy import is one-way, preserves clears and clamps overheal without paying again', () => {
  const legacy = JSON.stringify({ ...fresh().rogueRun, runActive: true, currentRoomIdx: 2,
    roomCompleted: true, partyHp: { marina: 1401 }, partyUlt: { marina: 27 } });
  const save = importLegacyRogueRun(createInitialSaveState(), legacy);
  assert.equal(save.rogueRun!.roomCompleted, true);
  assert.equal(save.rogueRun!.partyHp.marina, 1289);
  assert.equal(save.rogueRun!.partyUlt.marina, 27);
  assert.equal(save.stats.highScoreRogueRoom, 3);
  assert.equal(spores(save), 20);
  const ended = reload(replaceRogueRun(save, save.rogueRun, null));
  assert.equal(importLegacyRogueRun(ended, legacy), ended);
  assert.equal(importLegacyRogueRun(createInitialSaveState(), '{').rogueRun, null);
  assert.equal(importLegacyRogueRun(createInitialSaveState(), '{"runActive":true,"runPartyIds":[]}').rogueRun, null);
});

test('legacy results cannot pay again and an interrupted blessing choice stays playable', () => {
  const legacy = { ...fresh().rogueRun!, runActive: true, currentRoomIdx: 9 };
  for (const runFinished of ['defeat', 'victory'] as const) {
    const raw = JSON.stringify({ ...legacy, runFinished, roomCompleted: runFinished === 'victory' });
    const saved = reload(importLegacyRogueRun(createInitialSaveState(), raw));
    assert.equal(saved.rogueRun!.runFinished, runFinished);
    const attempt = createRogueAttempt(saved.rogueRun!);
    attempt.onEarnRewards(500, 25000, 150);
    attempt.onIncrementStat('bossesBeaten');
    const duplicate = attempt.finish(true, { marina: 17 }, {}, start + 1000, 0)!;
    assert.equal(settleRogueRoom(saved, duplicate), saved);
    assert.equal(saved.aetherGems, 1600);
    assert.equal(saved.stats.totalBossesDefeated, 0);
    assert.equal(spores(saved), 20);
    const dismissed = reload(replaceRogueRun(saved, saved.rogueRun, null));
    assert.equal(importLegacyRogueRun(dismissed, raw).rogueRun, null);
  }
  const raw = JSON.stringify({ ...legacy, roomBuffChosen: false, offeredBuffs: ['obsolete'] });
  const pending = importLegacyRogueRun(createInitialSaveState(), raw).rogueRun!;
  assert.equal(pending.offeredBuffs.length, 3);
  assert.ok(!pending.offeredBuffs.includes('obsolete'));
  assert.equal(chooseRogueBuff(pending, pending.offeredBuffs[0]).roomBuffChosen, true);
});

test('start and rest use combat HP including role, gear, set and portrait, but ordinary rooms keep wounds', () => {
  const save = createInitialSaveState();
  save.unlockedCharacterIds.push('ignis');
  save.partyIds.push('ignis');
  assert.deepEqual(startRogueRun(save, start).rogueRun!.partyHp, { marina: 1289, ignis: 2295 });
  save.characterPortraits = { marina: 1 };
  save.inventoryWeapons.find(w => w.id === 'start_w_3')!.statBonus = 'HP +10%';
  save.inventoryArtifacts = [
    { id: 'hat', name: 'Hat', slot: 'helmet', set: 'Guardian', rarity: 5 },
    { id: 'gloves', name: 'Gloves', slot: 'hands', set: 'Guardian', rarity: 5 },
  ];
  save.characterEquippedArtifacts = { marina: { helmet: 'hat', hands: 'gloves' } };
  const full = Math.round(Math.round(1401 * (1 + 0.10 + 0.15 + 0.40 + 0.20)) * 0.92);
  assert.equal(rogueMaxHp(save, 'marina'), full);
  const armed = startRogueRun(save, start);
  assert.deepEqual(armed.rogueRun!.partyHp, { marina: full, ignis: 2295 });
  const attempt = createRogueAttempt(armed.rogueRun!);
  const result = attempt.finish(true, { marina: 0, ignis: 43 }, { marina: 0, ignis: 59 }, start, 0)!;
  const wounded = reload(settleRogueRoom(armed, result));
  assert.deepEqual(wounded.rogueRun!.partyHp, { marina: 0, ignis: 43 });
  for (const currentRoomIdx of [3, 8]) {
    const room = { ...wounded.rogueRun!, currentRoomIdx, roomCompleted: false };
    assert.deepEqual(restRogueRoom(wounded, room, 'heal').partyHp, { marina: full, ignis: 2295 });
    assert.deepEqual(restRogueRoom(wounded, room, 'ult').partyHp, { marina: 0, ignis: 43 });
  }
});

test('a blessing choice always adds a distinct power, even after loading old duplicate offers', () => {
  const save = fresh();
  const previous = { ...save.rogueRun!, currentRoomIdx: 8, roomCompleted: true, activeBuffs: ['Aetheric Edge'] };
  const stale = ['Aetheric Edge', 'Zephyr Pace', 'Zephyr Pace', 'invalid', 'Recharge Matrix'];
  const run = advanceRogueRoom(previous, stale);
  assert.equal(run.offeredBuffs.length, 3);
  assert.equal(new Set(run.offeredBuffs).size, 3);
  assert.deepEqual(run.offeredBuffs.slice(0, 2), ['Zephyr Pace', 'Recharge Matrix']);
  assert.ok(!run.offeredBuffs.includes('Aetheric Edge'));
  const old = { ...run, activeBuffs: ['Aetheric Edge', 'Aetheric Edge'], offeredBuffs: stale };
  assert.equal(chooseRogueBuff(old, 'Aetheric Edge'), old);
  assert.equal(chooseRogueBuff(old, 'invalid'), old);
  const restored = reload({ ...save, rogueRun: old }).rogueRun!;
  assert.deepEqual(restored.activeBuffs, ['Aetheric Edge']);
  assert.deepEqual(restored.offeredBuffs, run.offeredBuffs);
  assert.deepEqual(chooseRogueBuff(restored, 'Zephyr Pace').activeBuffs, ['Aetheric Edge', 'Zephyr Pace']);
});

test('ten rooms persist rests, buffs, exactly one boss credit, both payouts and fastest time', () => {
  let save = fresh();
  const offers = ['Crystalline Focus', 'Aetheric Edge', 'Zephyr Pace'];
  for (let idx = 0; idx < 10; idx++) {
    let run = save.rogueRun!;
    assert.equal(run.currentRoomIdx, idx);
    assert.equal(save.stats.highScoreRogueRoom, idx + 1);
    assert.equal(advanceRogueRoom(run, offers), run, 'cannot skip a room');
    if (idx === 4 || idx === 9) {
      if (idx === 4) assert.deepEqual(run.offeredBuffs, offers);
      else assert.deepEqual(run.offeredBuffs, ['Aetheric Edge', 'Zephyr Pace', 'Bulwark Guard']);
      assert.equal(chooseRogueBuff(run, 'not offered'), run);
      const selected = chooseRogueBuff(run, offers[idx === 4 ? 0 : 1]);
      assert.equal(chooseRogueBuff(selected, offers[2]), selected);
      save = reload(replaceRogueRun(save, run, selected));
      run = save.rogueRun!;
      assert.equal(run.roomBuffChosen, true);
    }
    if (idx === 3 || idx === 8) {
      const rested = restRogueRoom(save, run, idx === 3 ? 'heal' : 'ult');
      assert.equal(rested.partyHp.marina, idx === 3 ? 1289 : 25);
      assert.equal(rested.partyUlt.marina, idx === 3 ? 9 : 80);
      assert.equal(restRogueRoom(save, rested, 'heal'), rested);
      save = replaceRogueRun(save, run, rested);
    } else {
      const attempt = createRogueAttempt(run);
      attempt.onIncrementStat('enemiesDefeated');
      if (idx === 9) {
        attempt.onIncrementStat('bossesBeaten');
        attempt.onEarnRewards(500, 25000, 150);
      } else {
        attempt.onEarnRewards(50, 400, 15);
      }
      const result = attempt.finish(true, { marina: 25 }, { marina: 9 }, start + 93123, 0.999)!;
      save = settleRogueRoom(save, result);
      assert.equal(settleRogueRoom(save, result), save);
    }
    save = reload(save);
    const paid = save.rogueRun!;
    assert.equal(paid.roomCompleted, true);
    save = reload(replaceRogueRun(save, paid, advanceRogueRoom(paid, offers)));
  }
  assert.deepEqual(save.rogueRun!.activeBuffs, offers.slice(0, 2));
  assert.equal(save.rogueRun!.runFinished, 'victory');
  assert.equal(save.rogueRun!.completedRunDurationSecs, 93);
  assert.equal(save.rogueRun!.completedRunIsNewRecord, true);
  assert.equal(save.stats.fastestRogueClearSecs, 93);
  assert.equal(save.stats.totalEnemiesDefeated, 8);
  assert.equal(save.stats.totalBossesDefeated, 1);
  assert.equal(progress(save, 'kill_boss'), 1);
  assert.equal(spores(save), 20 + 3 * 2 + 2 * 4 + 2 * 6 + 12);
  assert.equal(save.playerLevel, 3);
  assert.equal(save.playerExp, 105);
  assert.equal(save.playerExpMax, 300);
  assert.equal(save.aetherGems, 1600 + 7 * 50 + 500 + 500 + 400 + 600);
  assert.equal(save.mora, 30000 + 7 * 400 + 25000 + 20000 + 5000 + 7500);
  assert.equal(save.stats.totalMoraEarned, save.mora);
  assert.equal(save.stats.totalGemsEarned, save.aetherGems);
});

test('defensive and reaction counters commit together; invalid timestamps cannot create a record', () => {
  for (const runStartedAt of [0, start, start + 1_000_000]) {
    const save = fresh();
    save.stats.fastestRogueClearSecs = 20;
    save.playerLevel = 80;
    save.rogueRun = { ...save.rogueRun!, currentRoomIdx: 9, runStartedAt };
    const attempt = createRogueAttempt(save.rogueRun);
    attempt.onIncrementStat('perfectDodges');
    attempt.onIncrementStat('successfulParries');
    attempt.onIncrementStat('reactions');
    const paid = settleRogueRoom(save, attempt.finish(true, { marina: 1 }, {}, start + 40000, 0)!);
    assert.equal(paid.stats.perfectDodges, 1);
    assert.equal(paid.stats.successfulParries, 1);
    assert.equal(paid.stats.reactionsTriggered, 1);
    assert.equal(progress(paid, 'reaction'), 1);
    assert.equal(paid.activeQuests.find(q => q.type === 'parry' && q.targetValue > 1)!.currentValue, 2);
    assert.equal(paid.playerExp, 0);
    assert.equal(paid.stats.fastestRogueClearSecs, 20);
    assert.equal(paid.rogueRun!.completedRunDurationSecs, runStartedAt === start ? 40 : null);
    assert.equal(paid.rogueRun!.completedRunIsNewRecord, false);
  }
});
