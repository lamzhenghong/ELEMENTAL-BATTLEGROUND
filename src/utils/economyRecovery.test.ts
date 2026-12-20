import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSaveState, normalizeLoadedSaveState } from '../save/gameSave';
import type { SaveState } from '../types';
import { applyQuestClaims } from './questRewards';

const reload = (save: Partial<SaveState>) => normalizeLoadedSaveState(JSON.parse(JSON.stringify(save)));

test('zero limited pity never imports the last weapon or standard pull into either character banner', () => {
  for (const banner of ['weapon_banner_1', 'char_banner_2']) {
    const save = createInitialSaveState();
    save.bannerPity5Star![banner] = save.gachaPity5Star = 89;
    save.bannerPity4Star![banner] = save.gachaPity4Star = 9;
    save.bannerGuaranteed5Star!.char_banner_1 = true;
    const loaded = reload(reload(save));
    assert.deepEqual(loaded.bannerPity5Star, save.bannerPity5Star);
    assert.deepEqual(loaded.bannerPity4Star, save.bannerPity4Star);
    assert.deepEqual(loaded.bannerGuaranteed5Star, save.bannerGuaranteed5Star);
  }
});

test('legacy pity migrates independently per rarity, never over a saved map or a later reset', () => {
  const old = reload({ gachaPity5Star: 57, gachaPity4Star: 7 });
  assert.deepEqual(old.bannerPity5Star, { char_banner_1: 57, char_banner_2: 57, weapon_banner_1: 0, weapon_banner_2: 0 });
  assert.equal(old.bannerPity4Star!.char_banner_2, 7);
  old.bannerPity5Star!.char_banner_1 = 0;
  old.bannerPity4Star!.char_banner_1 = 0;
  const restored = reload(old);
  assert.deepEqual(restored.bannerPity5Star, old.bannerPity5Star);
  assert.deepEqual(restored.bannerPity4Star, old.bannerPity4Star);
  const partial = reload({ gachaPity5Star: 57, gachaPity4Star: 7, bannerPity5Star: { weapon_banner_1: 25 } });
  assert.equal(partial.bannerPity5Star!.weapon_banner_1, 25);
  assert.equal(partial.bannerPity5Star!.char_banner_1, 0);
  assert.equal(partial.bannerPity4Star!.char_banner_1, 7);
});

test('an upgraded starter bow transferred to another hero stays there, including after a second reload', () => {
  const save = createInitialSaveState();
  save.unlockedCharacterIds.push('stella');
  const bow = save.inventoryWeapons.find(w => w.id === 'start_w_3')!;
  bow.level = 6;
  bow.baseAtk += 10;
  save.characterEquippedWeapon = { stella: bow.id };
  const loaded = reload(reload(save));
  assert.deepEqual(loaded.characterEquippedWeapon, { stella: bow.id });
  assert.deepEqual(loaded.inventoryWeapons, save.inventoryWeapons);
  assert.deepEqual(reload({ characterEquippedWeapon: {} }).characterEquippedWeapon, {});
  assert.equal(reload({}).characterEquippedWeapon.marina, bow.id);
});

test('missing stacks are reconstructed empty, without resupplying depleted items or changing other inventory', () => {
  const save = createInitialSaveState();
  const [wit, spores] = save.inventoryItems;
  const extra = { ...wit, id: 'legacy', type: 'weapon_xp' as const, count: 17 };
  for (const missing of [wit, spores]) {
    const kept = missing === wit ? spores : wit;
    for (const count of [0, 42]) {
      const loaded = reload({ inventoryItems: [{ ...kept, count }, extra] });
      assert.deepEqual(loaded.inventoryItems.find(item => item.id === missing.id), { ...missing, count: 0 });
      assert.equal(loaded.inventoryItems.find(item => item.id === kept.id)?.count, count);
      assert.deepEqual(loaded.inventoryItems.find(item => item.id === extra.id), extra);
      assert.deepEqual(reload(loaded).inventoryItems, loaded.inventoryItems);
    }
  }
  assert.deepEqual(reload({ inventoryItems: [] }).inventoryItems.map(i => i.count), [0, 0]);
  assert.deepEqual(reload({ mora: 0 }).inventoryItems.map(i => i.count), [0, 0]);
  assert.deepEqual(createInitialSaveState().inventoryItems.map(i => i.count), [35, 20]);
});

test('a missed Mora threshold becomes claimable once, without paying or estimating earnings on load', () => {
  const save = createInitialSaveState();
  save.mora = 50000;
  save.aetherGems = 0;
  save.stats.totalGemsEarned = 0;
  save.stats.totalMoraEarned = 0;
  save.activeQuests.find(q => q.id === 'normal_22')!.currentValue = 48000;
  const loaded = reload(reload(save));
  const quest = loaded.activeQuests.find(q => q.id === 'normal_22')!;
  assert.equal(quest.completed, true);
  assert.equal(quest.currentValue, 50000);
  assert.equal(loaded.mora, 50000);
  assert.equal(loaded.aetherGems, 0);
  assert.deepEqual(loaded.stats, save.stats);
  const paid = reload(applyQuestClaims(loaded, [quest]).state);
  assert.equal(paid.aetherGems, 640);
  assert.equal(paid.mora, 52000);
  assert.equal(paid.activeQuests.some(q => q.id === quest.id), false);
  assert.equal(applyQuestClaims(paid, [quest]).state, paid);
  save.mora = 0;
  assert.equal(reload(save).activeQuests.find(q => q.id === quest.id)!.currentValue, 48000);
});
