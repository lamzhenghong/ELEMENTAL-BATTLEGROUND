import { PLAYABLE_CHARACTERS } from '../data/characters';
import type { Quest, SaveState, Weapon } from '../types';
import { equipAvailableStarter } from './equipmentRules';
import { unlockNextPortraitTier } from './portraitEffects';
import { checkQuestProgress, replenishRecurringQuests } from './questProgress';
import type { RewardRevealEvent } from './rewardReveal';

function questWeapon(questId: string, name: string): Weapon {
  const types: Weapon['weaponType'][] = ['Claymore', 'Bow', 'Catalyst', 'Polearm'];
  return {
    id: 'quest_w_' + questId,
    name,
    weaponType: types.find(type => name.includes(type)) ?? 'Sword',
    rarity: 4,
    baseAtk: 42,
    statBonus: 'ATK +6%',
    level: 1,
  };
}

export function applyQuestClaims(state: SaveState, requested: readonly Quest[]) {
  const selected = new Set(requested.map(q => q.id));
  const rewards: Pick<RewardRevealEvent, 'kind' | 'quantity'>[] = [];
  const extras: string[] = [];
  // Resolve only the current ready rows, never payloads from a previous cycle or a stale click.
  const quests = state.activeQuests.filter(q =>
    q.completed && selected.delete(q.id)
    && (q.group === 'daily' || q.group === 'weekly' || !state.completedQuestIds.includes(q.id)));
  const questIds = quests.map(q => q.id);
  if (!questIds.length) return { state, questIds, rewards, summary: '' };

  const next: SaveState = {
    ...state,
    activeQuests: state.activeQuests.filter(q => !questIds.includes(q.id)),
    completedQuestIds: [...state.completedQuestIds, ...questIds],
    inventoryWeapons: [...state.inventoryWeapons],
    unlockedCharacterIds: [...state.unlockedCharacterIds],
    characterLevels: { ...state.characterLevels },
    characterHp: { ...state.characterHp },
    characterPortraits: { ...state.characterPortraits },
  };
  let wit = 0;
  for (const quest of quests) {
    next.aetherGems += quest.rewardTokens;
    next.mora += quest.rewardMora;
    if (['kill_enemy', 'kill_boss', 'parry', 'reaction'].includes(quest.type)) wit += 3;
    if (quest.rewardWeaponName) {
      next.inventoryWeapons.push(questWeapon(quest.id, quest.rewardWeaponName));
      rewards.push({ kind: 'weapon', quantity: 1 });
      extras.push(quest.rewardWeaponName);
    }

    const id = quest.rewardCharacterId;
    if (!id) continue;
    const hero = PLAYABLE_CHARACTERS.find(character => character.id === id)!;
    if (next.unlockedCharacterIds.includes(id)) {
      const tier = unlockNextPortraitTier(next.characterPortraits, id);
      if (tier > (next.characterPortraits![id] ?? 0)) {
        rewards.push({ kind: 'progression', quantity: 1 });
        extras.push(`${hero.name} P${tier}`);
      }
      next.characterPortraits![id] = tier;
      next.mora += 2000;
      wit += 5;
    } else {
      next.unlockedCharacterIds.push(id);
      next.characterLevels[id] = 1;
      next.characterPortraits![id] = 0;
      next.characterHp[id] = hero.baseStats.hp;
      next.characterEquippedWeapon = equipAvailableStarter(next, hero);
      rewards.push({ kind: 'character', quantity: 1 });
      extras.push(hero.name);
    }
  }

  const gems = next.aetherGems - state.aetherGems;
  const mora = next.mora - state.mora;
  rewards.unshift({ kind: 'gems', quantity: gems }, { kind: 'mora', quantity: mora });
  if (wit) {
    next.inventoryItems = state.inventoryItems.map(item =>
      item.type === 'char_xp' ? { ...item, count: item.count + wit } : item);
    rewards.push({ kind: 'material', quantity: wit });
    extras.unshift(`+${wit} Hero's Wit`);
  }
  const roster = checkQuestProgress(next, 'own_chars', next.unlockedCharacterIds.length);
  const updated = checkQuestProgress(roster, 'mora_hoard', roster.mora);
  updated.activeQuests = replenishRecurringQuests(updated.activeQuests);
  const summary = [`+${gems} Aether Gems`, `+${mora.toLocaleString()} Mora`, ...extras].join(', ');
  return { state: updated, questIds, rewards, summary };
}
