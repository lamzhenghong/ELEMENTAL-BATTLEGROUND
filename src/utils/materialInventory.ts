import type { InventoryItem } from '../types';

export type ProgressionMaterial = 'char_xp' | 'ascension';
export const MATERIAL_IDS: Record<ProgressionMaterial, string> = { char_xp: 'wit_exp', ascension: 'ore_exp' };

export function creditMaterial(items: InventoryItem[], type: ProgressionMaterial, amount: number): InventoryItem[] {
  if (!Number.isSafeInteger(amount) || amount === 0) return items;
  const index = items.findIndex(item => item.type === type && item.id === MATERIAL_IDS[type]);
  const target = index >= 0 ? index : items.findIndex(item => item.type === type);
  if (target < 0) return items;
  const count = items[target].count + amount;
  if (!Number.isSafeInteger(count) || count < 0) return items;
  const next = [...items];
  next[target] = { ...items[target], count };
  return next;
}

// Legacy saves can contain both the old and canonical material IDs. Retain
// every unit already earned, without multiplying future grants or starter stock.
export function normalizeMaterialStacks(items: InventoryItem[], templates: InventoryItem[]): InventoryItem[] {
  const next = [...items];
  for (const template of templates) {
    const matches = next.filter(item => item.id === template.id || item.type === template.type);
    const count = matches.reduce((sum, item) => Math.min(Number.MAX_SAFE_INTEGER, sum + (Number.isSafeInteger(item.count) && item.count >= 0 ? item.count : 0)), 0);
    const first = next.findIndex(item => item.id === template.id || item.type === template.type);
    for (let i = next.length - 1; i >= 0; i--) {
      if (next[i].id === template.id || next[i].type === template.type) next.splice(i, 1);
    }
    next.splice(first < 0 ? next.length : first, 0, { ...template, count });
  }
  return next;
}
