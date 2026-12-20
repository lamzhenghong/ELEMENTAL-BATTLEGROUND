import assert from 'node:assert/strict';
import test from 'node:test';
import type { SaveState } from '../types';
import { createInitialSaveState, normalizeLoadedSaveState } from './gameSave';

const reload = (save: SaveState): SaveState => normalizeLoadedSaveState(JSON.parse(JSON.stringify(save)));
const find = (save: SaveState, id: string) => save.activeQuests.find(q => q.id === id)!;

test('partial progress and unclaimed rewards survive both sides of the old length cutoff', () => {
  for (const count of [30, 29]) {
    const save = createInitialSaveState();
    const claimed = save.activeQuests.filter(q => q.id.startsWith('normal_') && q.type !== 'level_weapon_high')
      .slice(0, save.activeQuests.length - count);
    save.completedQuestIds = claimed.map(q => q.id);
    save.activeQuests = save.activeQuests.filter(q => !claimed.includes(q));
    find(save, 'daily_1').currentValue = 1;
    Object.assign(find(save, 'weekly_1'), { currentValue: 15, completed: true });
    const restored = reload(save);
    assert.equal(restored.activeQuests.length, count);
    assert.equal(find(restored, 'daily_1').currentValue, 1);
    assert.equal(find(restored, 'weekly_1').completed, true);
    assert.deepEqual(reload(restored).activeQuests, restored.activeQuests);
  }
});

test('active repeatable quests take precedence over past cycles, without refilling a partial group', () => {
  const save = createInitialSaveState();
  save.completedQuestIds = save.activeQuests.map(q => q.id);
  save.activeQuests = save.activeQuests.filter(q => q.group === 'daily' && q.id !== 'daily_2');
  find(save, 'daily_1').currentValue = 1;
  const restored = reload(save);
  assert.equal(find(restored, 'daily_1')?.currentValue, 1);
  assert.equal(find(restored, 'daily_2'), undefined);
  assert.equal(restored.activeQuests.filter(q => q.group === 'daily').length, 4);
  assert.equal(restored.activeQuests.filter(q => q.group === 'weekly').length, 10);
  assert.equal(restored.activeQuests.some(q => q.group === 'normal'), false);
  assert.deepEqual(restored.completedQuestIds, save.completedQuestIds);
});

test('weekly rollover does not immediately re-complete the forge quest from last cycle on reload', () => {
  const save = createInitialSaveState();
  save.inventoryWeapons[0].level = 50;
  save.completedQuestIds = save.activeQuests.filter(q => q.group === 'weekly').map(q => q.id);
  save.activeQuests = save.activeQuests.filter(q => q.group !== 'weekly');
  const restored = reload(reload(save));
  assert.equal(find(restored, 'weekly_8').currentValue, 0);
  assert.equal(find(restored, 'weekly_8').completed, false);
});

test('missing legacy story records do not erase an unclaimed reward on a second load', () => {
  const save = createInitialSaveState();
  delete save.storyProgress;
  Object.assign(find(save, 'story_q_1'), { currentValue: 1, completed: true });
  find(save, 'story_q_2').currentValue = 6;
  const restored = reload(reload(save));
  assert.equal(find(restored, 'story_q_1').completed, true);
  assert.equal(find(restored, 'story_q_2').currentValue, 6);
  assert.equal(restored.inventoryWeapons.length, save.inventoryWeapons.length);
});

test('an empty legacy list recovers unclaimed templates without restoring spent rewards', () => {
  const save = createInitialSaveState();
  save.activeQuests = [];
  save.completedQuestIds = ['story_q_1', 'daily_1'];
  const restored = reload(save);
  assert.equal(find(restored, 'story_q_1'), undefined);
  assert.equal(find(restored, 'daily_1'), undefined);
  assert.ok(find(restored, 'story_q_2'));
  assert.ok(find(restored, 'daily_2'));
});

test('a stale or missing active list never reopens claimed campaign items or grants them on load', () => {
  const save = createInitialSaveState();
  save.completedQuestIds = ['story_q_1', 'story_q_2', 'daily_1'];
  find(save, 'story_q_2').completed = true;
  for (const activeQuests of [save.activeQuests, undefined]) {
    const restored = normalizeLoadedSaveState({ ...save, activeQuests });
    assert.equal(find(restored, 'story_q_1'), undefined);
    assert.equal(find(restored, 'story_q_2'), undefined);
    assert.deepEqual(restored.inventoryWeapons, save.inventoryWeapons);
    assert.deepEqual(restored.unlockedCharacterIds, save.unlockedCharacterIds);
    assert.equal(restored.mora, save.mora);
    assert.equal(restored.aetherGems, save.aetherGems);
  }
});

test('legacy single-weapon levels migrate to attainable thresholds, not to counts of weapons', () => {
  const save = createInitialSaveState();
  save.inventoryWeapons[0].level = 50;
  save.inventoryWeapons[1].level = 49;
  for (const [id, targetValue] of [['normal_17', 60], ['normal_18', 80], ['normal_34', 70]] as const) {
    Object.assign(find(save, id), { targetValue, currentValue: 50, completed: false });
  }
  const restored = reload(save);
  assert.equal(find(restored, 'normal_17').completed, true);
  assert.equal(find(restored, 'normal_18').completed, true);
  assert.equal(find(restored, 'normal_34').currentValue, 1);
  assert.equal(find(restored, 'normal_34').completed, false);
  assert.equal(restored.aetherGems, save.aetherGems);
  assert.deepEqual(reload(restored).activeQuests, restored.activeQuests);
});

test('legacy inflated story totals are reconciled against saved campaign progress without granting items', () => {
  const save = createInitialSaveState();
  save.storyProgress!.completedStages = ['1-1', '1-2', '1-3'];
  save.storyProgress!.starRatings = { '1-1': 3, '1-2': 3, '1-3': 3, 'char-ignis-1': 3 };
  Object.assign(find(save, 'story_q_2'), { currentValue: 18, completed: true });
  const restored = reload(save);
  assert.equal(find(restored, 'story_q_2').currentValue, 9);
  assert.equal(find(restored, 'story_q_2').completed, false);
  assert.deepEqual(restored.unlockedCharacterIds, save.unlockedCharacterIds);
});
