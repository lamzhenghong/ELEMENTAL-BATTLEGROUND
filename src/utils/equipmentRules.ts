import type { PlayableCharacter, SaveState, WeaponType } from '../types';

export type EquippedWeaponMap = Record<string, string>;

const starterWeapons: Record<WeaponType, string> = {
  Sword: 'start_w_1', Claymore: 'start_w_2', Bow: 'start_w_3', Catalyst: 'start_w_4', Polearm: 'start_w_5',
};

export function equipAvailableStarter(
  state: Pick<SaveState, 'characterEquippedWeapon' | 'inventoryWeapons'>,
  hero: Pick<PlayableCharacter, 'id' | 'weaponType'> | undefined,
): EquippedWeaponMap {
  const equipped = state.characterEquippedWeapon;
  if (!hero || equipped[hero.id]) return equipped;
  const id = starterWeapons[hero.weaponType];
  if (Object.values(equipped).includes(id)
    || !state.inventoryWeapons.some(w => w.id === id && w.weaponType === hero.weaponType)) return equipped;
  return { ...equipped, [hero.id]: id };
}

export function normalizeUniqueEquippedWeapons(equippedWeapons: EquippedWeaponMap): EquippedWeaponMap {
  const seenWeaponIds = new Set<string>();
  const normalized: EquippedWeaponMap = {};

  for (const [characterId, weaponId] of Object.entries(equippedWeapons || {})) {
    if (!weaponId || seenWeaponIds.has(weaponId)) continue;
    seenWeaponIds.add(weaponId);
    normalized[characterId] = weaponId;
  }

  return normalized;
}

export function assignUniqueWeaponOwner(
  equippedWeapons: EquippedWeaponMap,
  characterId: string,
  weaponId: string
): EquippedWeaponMap {
  const next: EquippedWeaponMap = {};

  for (const [ownerId, equippedWeaponId] of Object.entries(equippedWeapons || {})) {
    if (ownerId === characterId || equippedWeaponId === weaponId) continue;
    next[ownerId] = equippedWeaponId;
  }

  if (weaponId) {
    next[characterId] = weaponId;
  }

  return normalizeUniqueEquippedWeapons(next);
}
