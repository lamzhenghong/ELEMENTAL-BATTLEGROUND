import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSaveState, normalizeLoadedSaveState } from '../save/gameSave';
import { campaignBlocker, getStoryPayout, settleStoryVictory, storyRecordKey } from './storySettlement';

const victory = { duration: 41, stars: 3 };
const itemCount = (s: ReturnType<typeof createInitialSaveState>, type: string) =>
  s.inventoryItems.find(item => item.type === type)?.count ?? 0;

test('normal and hard story payouts, time and stars remain independent through reloads', () => {
  const base = createInitialSaveState();
  const normal = settleStoryVictory(base, '1-1', false, {}, victory);
  assert.equal(normal.aetherGems - base.aetherGems, 50);
  assert.equal(normal.mora - base.mora, 2000);
  assert.equal(itemCount(normal, 'char_xp') - itemCount(base, 'char_xp'), 2);
  assert.equal(normal.stats.totalGemsEarned - base.stats.totalGemsEarned, 50);
  assert.equal(normal.stats.totalMoraEarned - base.stats.totalMoraEarned, 2000);
  assert.deepEqual(base.storyProgress?.completedStages, []);
  const replay = settleStoryVictory(normal, '1-1', false, {}, { duration: 66, stars: 2 });
  assert.deepEqual(replay, normal);
  const hard = settleStoryVictory(replay, '1-1', true, {}, { duration: 104, stars: 2 });
  assert.equal(hard.aetherGems, replay.aetherGems);
  assert.equal(hard.mora - replay.mora, 4000);
  assert.equal(itemCount(hard, 'char_xp') - itemCount(replay, 'char_xp'), 4);
  const loaded = normalizeLoadedSaveState(JSON.parse(JSON.stringify(hard)));
  const improved = settleStoryVictory(loaded, '1-1', true, {}, { duration: 32, stars: 2 });
  assert.deepEqual(improved.storyProgress?.fastestClearTimes, { '1-1': 41, [storyRecordKey('1-1', true)]: 32 });
  assert.equal(improved.storyProgress?.starRatings['1-1'], 3);
  assert.equal(improved.storyProgress?.starRatings[storyRecordKey('1-1', true)], 2);
  assert.equal(improved.mora, loaded.mora);
  assert.deepEqual(improved.inventoryItems, loaded.inventoryItems);
  assert.equal(getStoryPayout(improved.storyProgress, '1-1', true, {}).firstClear, false);
  assert.equal(getStoryPayout(improved.storyProgress, '1-1', false, {}).gems, 0);
});

test('campaign boss lore and materials are distinct; replays and Hard do not duplicate them', () => {
  const save = createInitialSaveState();
  const payout = getStoryPayout(save.storyProgress, '1-5', false, {});
  assert.equal(payout.lore, 'Ruins Obsidian Core');
  assert.equal(payout.materials, 3);
  const next = settleStoryVictory(save, '1-5', false, {}, victory);
  assert.ok(next.storyProgress?.unlockedLoreEntries.includes('chapter-1-clear'));
  assert.equal(itemCount(next, 'ascension') - itemCount(save, 'ascension'), payout.materials);
  assert.equal(getStoryPayout(next.storyProgress, '1-5', true, {}).materials, 0);
  assert.equal(getStoryPayout(next.storyProgress, '1-5', false, {}).lore, undefined);
});

test('a character act pays currency once, unlocks its memory and never adds levels or materials', () => {
  const save = createInitialSaveState();
  const first = settleStoryVictory(save, 'char-aurelia-1', false, {}, victory);
  assert.equal(first.storyProgress?.completedCharacterStoryActs.aurelia, 1);
  assert.ok(first.storyProgress!.unlockedLoreEntries.length > 0);
  assert.ok(first.mora > save.mora && first.aetherGems > save.aetherGems);
  assert.equal(first.stats.totalMoraEarned - save.stats.totalMoraEarned, first.mora - save.mora);
  assert.equal(first.stats.totalGemsEarned - save.stats.totalGemsEarned, first.aetherGems - save.aetherGems);
  assert.deepEqual(first.inventoryItems, save.inventoryItems);
  assert.deepEqual(first.characterPortraits, save.characterPortraits);
  assert.deepEqual(first.characterLevels, save.characterLevels);
  assert.deepEqual(settleStoryVictory(first, 'char-aurelia-1', false, {}, victory), first);
  const replay = settleStoryVictory(first, 'char-aurelia-1', false, {}, { ...victory, duration: 1 });
  assert.equal(replay.storyProgress?.fastestClearTimes['char-aurelia-1'], 1);
  assert.equal(replay.storyProgress?.completedCharacterStoryActs.aurelia, 1);
  assert.equal(replay.mora, first.mora);
  assert.equal(replay.aetherGems, first.aetherGems);
  const second = settleStoryVictory(first, 'char-marina-1', false, {}, victory);
  assert.equal(second.mora - first.mora, 10000);
  assert.equal(second.aetherGems - first.aetherGems, 150);
});

test('hard chapter gates require both the normal chapter and the prior hard stage', () => {
  const progress = createInitialSaveState().storyProgress!;
  progress.completedStages = [1,2,3,4,5].map(n => '1-' + n);
  assert.equal(campaignBlocker(progress, '1-1', true, false), null);
  assert.equal(campaignBlocker(progress, '2-1', false, false), null);
  assert.match(campaignBlocker(progress, '2-1', true, false)!, /Normal/);
  assert.equal(campaignBlocker(progress, '2-1', true, true), null);
  progress.completedStages.push(...[1,2,3,4,5].map(n => '2-' + n));
  assert.match(campaignBlocker(progress, '2-1', true, false)!, /Hard.*1-5/);
  progress.hardModeCompletedStages.push('1-5');
  assert.equal(campaignBlocker(progress, '2-1', true, false), null);
  assert.match(campaignBlocker(progress, '2-2', true, false)!, /2-1/);
  assert.ok(campaignBlocker(progress, '77-3', true, true));
});

test('a chosen memory route persists on the first clear and replay never selects a default instead', () => {
  const choice = { 'aurelia-act-2-route': 'obey-command' };
  const stage = 'char-aurelia-2';
  const first = settleStoryVictory(createInitialSaveState(), stage, false, choice, victory);
  const reloaded = normalizeLoadedSaveState(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(reloaded.storyProgress?.storyChoices, choice);
  assert.deepEqual(settleStoryVictory(reloaded, stage, false, {}, victory), reloaded);
});

test('a subsecond clear still produces a positive, reloadable best time', () => {
  const result = settleStoryVictory(createInitialSaveState(), '1-1', false, {}, { ...victory, duration: 0 });
  assert.equal(result.storyProgress?.fastestClearTimes['1-1'], 1);
});
