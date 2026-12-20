import { INITIAL_50_QUESTS, MAX_WEAPON_QUEST_LEVEL } from '../data/quests';
import type { Quest, SaveState } from '../types';

const templates = new Map(INITIAL_50_QUESTS.map(quest => [quest.id, quest]));

function progress(quest: Quest, value: number): Quest {
  return { ...quest, currentValue: value, completed: value >= quest.targetValue };
}

export function checkQuestProgress(state: SaveState, type: Quest['type'], amount: number): SaveState {
  const threshold = type === 'level_up' || type === 'mora_hoard' || type === 'own_chars';
  const activeQuests = state.activeQuests.map(quest => {
    if (quest.type !== type || quest.completed) return quest;
    const value = threshold ? Math.max(quest.currentValue, amount) : quest.currentValue + amount;
    return progress(quest, Math.min(quest.targetValue, value));
  });
  return { ...state, activeQuests };
}

export function syncWeaponQuests(state: SaveState, upgradedLevel?: number): SaveState {
  const highestLevel = Math.max(0, ...state.inventoryWeapons.map(w => w.level));
  const maxedWeapons = new Set(state.inventoryWeapons.filter(w => w.level >= MAX_WEAPON_QUEST_LEVEL).map(w => w.id));
  const activeQuests = state.activeQuests.map(quest => {
    if (quest.type !== 'level_weapon_high') return quest;
    if (quest.group === 'weekly') {
      if (upgradedLevel === undefined || quest.completed) return quest;
      return progress(quest, Math.max(quest.currentValue, upgradedLevel));
    }
    // Old saves stored a single weapon's level here, not a count.
    if (quest.id === 'normal_34') return progress(quest, maxedWeapons.size);
    return progress(quest, Math.max(quest.currentValue, highestLevel));
  });
  return { ...state, activeQuests };
}

export function syncStoryQuests(state: SaveState): SaveState {
  const story = state.storyProgress;
  if (!story) return state;
  const cleared = new Set(story.completedStages);
  let chapters = 0;
  while (chapters < 10 && [1, 2, 3, 4, 5].every(stage => cleared.has(`${chapters + 1}-${stage}`))) {
    chapters++;
  }
  // Character acts share the ratings map, but do not count toward campaign stars.
  const stars = Object.entries(story.starRatings).reduce((sum, [id, rating]) =>
    /^(?:[1-9]|10)-[1-5]$/.test(id) ? sum + rating : sum, 0);
  const activeQuests = state.activeQuests.map(quest => {
    switch (quest.type) {
      // Legacy saves can have quest counters but no corresponding campaign records.
      case 'story_clear_chapter': return cleared.size ? progress(quest, chapters) : quest;
      case 'story_earn_stars': return stars ? progress(quest, stars) : quest;
      case 'story_defeat_boss': return cleared.size ? progress(quest, cleared.has('3-5') ? 1 : 0) : quest;
      default: return quest;
    }
  });
  return { ...state, activeQuests };
}

export function replenishRecurringQuests(quests: Quest[]): Quest[] {
  const active = [...quests];
  for (const group of ['daily', 'weekly'] as const) {
    if (active.some(q => q.group === group)) continue;
    for (const quest of INITIAL_50_QUESTS) {
      if (quest.group === group) active.push({ ...quest, currentValue: 0, completed: false });
    }
  }
  return active;
}

export function restoreQuestProgress(state: SaveState, saved: Partial<SaveState>): Quest[] {
  const claimed = new Set(state.completedQuestIds);
  const active = new Map<string, Quest>();
  const rows = saved.activeQuests?.length ? saved.activeQuests : INITIAL_50_QUESTS.filter(q => !claimed.has(q.id));
  for (const row of rows) {
    const template = templates.get(row.id);
    // A recurring ID in history belongs to a past cycle when it is active again.
    if (template?.group === 'normal' && claimed.has(row.id)) continue;
    active.set(row.id, template
      ? { ...template, currentValue: row.currentValue ?? 0, completed: row.completed ?? false }
      : row);
  }
  const restored = syncWeaponQuests({ ...state, activeQuests: replenishRecurringQuests([...active.values()]) });
  return syncStoryQuests(restored).activeQuests;
}
