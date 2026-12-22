import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSaveState, normalizeLoadedSaveState } from '../save/gameSave';
import { creditMaterial } from './materialInventory';

test('legacy stack normalization is idempotent and preserves the total owned quantity', () => {
  const save = createInitialSaveState();
  save.inventoryItems.push({ ...save.inventoryItems[0], id: 'old-wit', count: 8 }, { ...save.inventoryItems[1], id: 'old-catalyst', count: 11 });
  const normalized = normalizeLoadedSaveState(save);
  assert.equal(normalized.inventoryItems.length, 2);
  assert.equal(normalized.inventoryItems.find(i => i.id === 'wit_exp')?.count, 43);
  assert.equal(normalized.inventoryItems.find(i => i.id === 'ore_exp')?.count, 31);
  assert.deepEqual(normalizeLoadedSaveState(normalized).inventoryItems, normalized.inventoryItems);
  assert.equal(save.inventoryItems.length, 4);
});

test('credit targets only a single canonical stack, including an unnormalized legacy inventory', () => {
  const items = createInitialSaveState().inventoryItems;
  items.unshift({ ...items[0], id: 'old-wit', count: 2 });
  const next = creditMaterial(items, 'char_xp', 3);
  assert.equal(next.find(i => i.id === 'wit_exp')?.count, 38);
  assert.equal(next.find(i => i.id === 'old-wit')?.count, 2);
  assert.equal(creditMaterial(next, 'char_xp', -100), next);
  assert.equal(creditMaterial(next, 'char_xp', Number.NaN), next);
});
