import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSaveState, normalizeLoadedSaveState } from '../save/gameSave';
import type { SaveState } from '../types';
import { applyQuestClaims } from './questRewards';
import { checkQuestProgress, syncStoryQuests, syncWeaponQuests } from './questProgress';

const find = (save: SaveState, id: string) => save.activeQuests.find(q => q.id === id)!;
const ready = (save: SaveState, ...ids: string[]) => ids.map(id => {
  const quest = find(save, id);
  return Object.assign(quest, { completed: true, currentValue: quest.targetValue });
});

test('claim all matches individual grants, including both weapons, character initialization and Wit', () => {
  const save = createInitialSaveState();
  const quests = ready(save, 'daily_1', 'story_q_1', 'story_q_2', 'story_q_3', 'story_q_4');
  const before = structuredClone(save);
  const result = applyQuestClaims(save, quests);
  const batch = result.state;
  assert.deepEqual(save, before);
  assert.equal(batch.aetherGems - save.aetherGems, 7960);
  assert.equal(batch.mora - save.mora, 251000);
  assert.equal(batch.inventoryItems[0].count - save.inventoryItems[0].count, 3);
  assert.deepEqual(batch.unlockedCharacterIds, ['marina', 'ignis', 'aurelia']);
  assert.equal(batch.characterLevels.ignis, 1);
  assert.equal(batch.characterPortraits?.aurelia, 0);
  assert.ok(batch.characterHp.ignis > 0 && batch.characterEquippedWeapon.ignis);
  assert.deepEqual(batch.inventoryWeapons.slice(-2).map(w => w.weaponType), ['Claymore', 'Polearm']);
  assert.equal(new Set(batch.inventoryWeapons.map(w => w.id)).size, batch.inventoryWeapons.length);
  assert.equal(find(batch, 'weekly_9').completed, true);
  assert.equal(find(batch, 'normal_22').completed, true);
  assert.deepEqual(batch.completedQuestIds, quests.map(q => q.id));
  const individual = quests.reduce((s, q) => applyQuestClaims(s, [find(s, q.id)]).state, save);
  assert.deepEqual(batch, individual);
  const restored = normalizeLoadedSaveState(batch);
  assert.deepEqual(applyQuestClaims(restored, quests).state, restored);
});

test('duplicate character compensation is granted and revealed once, even with duplicate requests', () => {
  const save = createInitialSaveState();
  save.unlockedCharacterIds.push('ignis');
  const [quest] = ready(save, 'story_q_2');
  const { state, rewards } = applyQuestClaims(save, [quest, quest]);
  assert.equal(state.characterPortraits?.ignis, 1);
  assert.equal(state.mora - save.mora, 52000);
  assert.equal(state.inventoryItems[0].count - save.inventoryItems[0].count, 5);
  assert.deepEqual(state.completedQuestIds, ['story_q_2']);
  assert.deepEqual(Object.fromEntries(rewards.map(r => [r.kind, r.quantity])), {
    gems: 1600, mora: 52000, material: 5, progression: 1,
  });
});

test('only a depleted repeatable group rolls over; a repeated ID can earn a new reward', () => {
  const save = createInitialSaveState();
  save.activeQuests = save.activeQuests.filter(q => ['daily_1', 'weekly_1', 'story_q_1'].includes(q.id));
  save.completedQuestIds = ['daily_1'];
  const quests = ready(save, 'daily_1', 'story_q_1');
  const { state } = applyQuestClaims(save, quests);
  assert.equal(state.activeQuests.filter(q => q.group === 'daily').length, 5);
  assert.equal(state.activeQuests.filter(q => q.group === 'weekly').length, 1);
  assert.equal(state.activeQuests.some(q => q.group === 'normal'), false);
  assert.equal(find(state, 'daily_1').completed, false);
  assert.deepEqual(state.completedQuestIds, ['daily_1', 'daily_1', 'story_q_1']);
  assert.deepEqual(applyQuestClaims(state, quests).state, state);
});

test('campaign progress counts best stars and completed chapters once and ignores character acts', () => {
  let save = createInitialSaveState();
  const progress = save.storyProgress!;
  progress.starRatings['char-ignis-1'] = 3;
  for (let stage = 1; stage <= 7; stage++) {
    const id = stage <= 5 ? '1-' + stage : '2-' + (stage - 5);
    progress.completedStages.push(id);
    progress.starRatings[id] = 3;
    save = syncStoryQuests(syncStoryQuests(save));
    assert.equal(find(save, 'story_q_2').completed, stage >= 5);
    assert.equal(find(save, 'story_q_1').completed, stage >= 5);
    assert.equal(find(save, 'story_q_4').currentValue, stage >= 5 ? 1 : 0);
  }
  progress.completedStages.push('2-3', '2-4', '2-5', '3-1', '3-2', '3-3', '3-4', '3-5');
  save = syncStoryQuests(save);
  assert.equal(find(save, 'story_q_4').completed, true);
  assert.equal(find(save, 'story_q_3').completed, true);
  save = checkQuestProgress(save, 'kill_enemy', 1);
  assert.equal(find(checkQuestProgress(save, 'kill_enemy', 1), 'daily_1').completed, true);
});

test('weapon thresholds match the level cap and the final objective needs three distinct weapons', () => {
  let save = createInitialSaveState();
  for (const level of [39, 40, 49, 50]) {
    save.inventoryWeapons[0].level = level;
    save = syncWeaponQuests(save);
    assert.equal(find(save, 'normal_17').completed, level >= 40);
    assert.equal(find(save, 'normal_18').completed, level === 50);
  }
  save.inventoryWeapons[1].level = 50;
  save.inventoryWeapons.push({ ...save.inventoryWeapons[0] });
  save = syncWeaponQuests(save);
  assert.equal(find(save, 'normal_34').currentValue, 2);
  assert.equal(find(save, 'normal_34').completed, false);
  save.inventoryWeapons[2].level = 50;
  save = syncWeaponQuests(save);
  assert.equal(find(save, 'normal_34').targetValue, 3);
  assert.equal(find(save, 'normal_34').completed, true);
});

test('a new weekly objective tracks the weapon being upgraded, not an old maxed weapon', () => {
  const save = createInitialSaveState();
  save.inventoryWeapons[0].level = 50;
  save.inventoryWeapons[1].level = 14;
  const partial = syncWeaponQuests(save, 14);
  assert.equal(find(partial, 'weekly_8').currentValue, 14);
  partial.inventoryWeapons[1].level++;
  assert.equal(find(syncWeaponQuests(partial, 15), 'weekly_8').completed, true);
});

test('roster and forge objectives describe the thresholds used by progression', () => {
  const save = createInitialSaveState();
  for (const quest of save.activeQuests) {
    if (quest.type === 'own_chars') {
      assert.doesNotMatch(quest.desc, /\blevel\b|\ball\s+\d+/i);
      assert.equal(checkQuestProgress(save, 'own_chars', quest.targetValue)
        .activeQuests.find(q => q.id === quest.id)?.completed, true);
    } else if (quest.type === 'level_weapon_high') {
      assert.ok(quest.targetValue <= 50);
      if (quest.id === 'normal_34') assert.match(quest.desc, /3 different weapons to level 50/i);
    } else continue;
    assert.ok(quest.desc.match(/\d+/g)?.includes(String(quest.targetValue)), quest.id);
  }
});
