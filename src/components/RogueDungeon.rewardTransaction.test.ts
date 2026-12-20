import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LOCAL_GAME_SAVE_KEY as SAVE } from '../cloud/cloudLocalStorage';
import { createProgressStorage, readDeviceSave } from '../save/browserStorage';
import { createInitialSaveState } from '../save/gameSave';
import { createRogueAttempt, settleRogueRoom, startRogueRun } from '../utils/rogueRun';

test('an interrupted write cannot separate a room clear from its rewards, including on retry', () => {
  const save = startRogueRun(createInitialSaveState(), 1_750_000_000_000);
  const values = new Map([[SAVE, JSON.stringify(save)]]);
  let full = true;
  const disk: Storage = {
    get length() { return values.size; },
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (full) throw new Error('out of space');
      values.set(key, value);
    },
    removeItem: key => { values.delete(key); },
    key: index => [...values.keys()][index] ?? null,
    clear: () => values.clear(),
  };
  const issues: string[] = [];
  const writer = createProgressStorage(disk, issue => issues.push(issue));
  const stale = createProgressStorage(disk, issue => issues.push(issue));
  const read = () => {
    const result = readDeviceSave(disk);
    assert.equal(result.status, 'ready');
    return [result.save.rogueRun?.roomCompleted, result.save.aetherGems,
      result.save.inventoryItems.find(item => item.type === 'ascension')!.count];
  };
  const attempt = createRogueAttempt(save.rogueRun!);
  attempt.onEarnRewards(50, 400, 15);
  const paid = settleRogueRoom(save, attempt.finish(true, { marina: 15 }, {}, Date.now(), 0)!);
  assert.throws(() => writer.setItem(SAVE, JSON.stringify(paid)), /out of space/);
  assert.deepEqual(read(), [false, 1600, 20]);
  full = false;
  writer.retry();
  writer.retry();
  assert.deepEqual(read(), [true, 1650, 21]);
  assert.throws(() => stale.setItem(SAVE, JSON.stringify(save)), /changed/);
  assert.deepEqual(read(), [true, 1650, 21]);
  assert.deepEqual(issues, ['full', 'changed']);
});

test('Ruins receives the outcome and party before either result button is pressed', () => {
  const dungeon = readFileSync(new URL('./RogueDungeon.tsx', import.meta.url), 'utf8');
  const arena = readFileSync(new URL('./CombatArena.tsx', import.meta.url), 'utf8');
  assert.match(dungeon, /onEarnRewards=\{battle.onEarnRewards\}/);
  assert.match(dungeon, /onIncrementStat=\{battle.onIncrementStat\}/);
  assert.match(dungeon, /onUpdateRun\(prev => settleRogueRoom\(prev, result\)\)/);
  assert.doesNotMatch(dungeon, /\.(setItem|removeItem)\(/);
  assert.match(arena, /if \(isGameOver\) onDungeonAttemptChange\('defeat', combatParty\)/);
  assert.match(arena, /if \(dungeonVictory\) onDungeonAttemptChange\('victory', combatParty\)/);
  assert.match(arena, /if \(!battleStarted\) onDungeonAttemptChange\('ready', combatParty\)/);
  assert.match(dungeon, /if \(event === 'ready'\) battle.reset\(\)/);
  assert.match(dungeon, /if \(event === 'defeat'\) finishBattle\(false/);
  assert.match(dungeon, /else finishBattle\(true,[\s\S]*hero\.currentHp[\s\S]*hero\.ultimateEnergy/);
  assert.match(dungeon, /battle\.discard\(\);\s*onExitToWiki\(\)/);
  assert.match(dungeon, /disabled=\{!partyIds.length\}/);
});
