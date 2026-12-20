import type { SaveState, StoryProgress } from '../types';
import type { StoryChoiceSelections } from '../data/story';
import { getStageSpec } from '../data/storyStages';
import { mergeUnlockedStoryMemories } from '../data/story/memories';
import { normalizeStoryProgress } from '../data/story/progress';
import { getCampaignResume } from './campaignResume';
import { getImprovedClearTime } from './combatSessionPresentation';
import { checkQuestProgress, syncStoryQuests } from './questProgress';

type CampaignProgress = Pick<StoryProgress, 'completedStages' | 'hardModeCompletedStages'>;

export function campaignBlocker(progress: CampaignProgress, stageId: string, hard: boolean, developer: boolean): string | null {
  const match = /^([1-9]|10)-([1-5])$/.exec(stageId);
  if (!match) return 'Unknown campaign stage.';
  if (developer) return null;
  const chapter = Number(match[1]);
  const stage = Number(match[2]);
  if (hard && ![1, 2, 3, 4, 5].every(n => progress.completedStages.includes(`${chapter}-${n}`))) {
    return `Complete Chapter ${chapter} on Normal first.`;
  }
  const previous = stage > 1 ? `${chapter}-${stage - 1}` : chapter > 1 ? `${chapter - 1}-5` : null;
  const completed = hard ? progress.hardModeCompletedStages : progress.completedStages;
  return previous && !completed.includes(previous)
    ? `Clear ${hard ? 'Hard ' : ''}Stage ${previous} first.` : null;
}

// Older saves have a single undifferentiated record. Keep its key intact.
export const storyRecordKey = (stageId: string, hard: boolean) => hard ? 'hard:' + stageId : stageId;

function characterAct(stageId: string) {
  const match = /^char-(.+)-([123])$/.exec(stageId);
  return match ? { hero: match[1], act: Number(match[2]) } : null;
}

export function getStoryPayout(progress: StoryProgress | undefined, stageId: string, hard: boolean, choices: StoryChoiceSelections) {
  const character = characterAct(stageId);
  const firstClear = character
    ? (progress?.completedCharacterStoryActs[character.hero] ?? 0) < character.act
    : !(hard ? progress?.hardModeCompletedStages : progress?.completedStages)?.includes(stageId);
  const reward = getStageSpec(stageId, choices).firstClearRewards;
  const multiplier = !firstClear ? 0 : hard && !character ? 2 : 1;
  const campaignFirst = firstClear && !character && !hard;
  return {
    firstClear,
    gems: firstClear && (!hard || character) ? reward.gems : 0,
    mora: multiplier * reward.mora,
    wit: character ? 0 : multiplier * reward.charXp,
    materials: campaignFirst ? reward.ascensionMaterialCount ?? 0 : 0,
    lore: campaignFirst ? reward.specialItem : undefined,
  };
}

export function settleStoryVictory(
  save: SaveState,
  stageId: string,
  hard: boolean,
  choices: StoryChoiceSelections,
  result: { duration: number; stars: number },
): SaveState {
  const progress = normalizeStoryProgress(save.storyProgress);
  progress.storyChoices = { ...progress.storyChoices, ...choices };
  const key = storyRecordKey(stageId, hard);
  const payout = getStoryPayout(progress, stageId, hard, choices);
  const improved = getImprovedClearTime(progress.fastestClearTimes[key], Math.max(1, result.duration));
  if (improved !== undefined) progress.fastestClearTimes[key] = improved;
  progress.starRatings[key] = Math.max(progress.starRatings[key] ?? 0, result.stars);

  if (payout.firstClear) {
    const character = characterAct(stageId);
    if (character) {
      progress.completedCharacterStoryActs[character.hero] = character.act;
    } else if (hard) {
      progress.hardModeCompletedStages.push(stageId);
    } else {
      progress.completedStages.push(stageId);
      const next = getCampaignResume(progress.completedStages);
      progress.currentStage = next.stageId;
      progress.currentChapter = next.chapter;
      if (stageId.endsWith('-5')) {
        const key = `chapter-${stageId.split('-')[0]}-clear`;
        if (!progress.unlockedLoreEntries.includes(key)) progress.unlockedLoreEntries.push(key);
      }
    }
    if (!hard) {
      progress.unlockedLoreEntries = mergeUnlockedStoryMemories(progress.unlockedLoreEntries, stageId);
    }
  }

  const updated: SaveState = {
    ...save,
    storyProgress: normalizeStoryProgress(progress),
    aetherGems: save.aetherGems + payout.gems,
    mora: save.mora + payout.mora,
    inventoryItems: save.inventoryItems.map(item => {
      const count = item.type === 'char_xp' ? payout.wit : item.type === 'ascension' ? payout.materials : 0;
      return count ? { ...item, count: item.count + count } : item;
    }),
    stats: {
      ...save.stats,
      totalGemsEarned: (save.stats.totalGemsEarned ?? 0) + payout.gems,
      totalMoraEarned: (save.stats.totalMoraEarned ?? 0) + payout.mora,
    },
  };
  return syncStoryQuests(checkQuestProgress(updated, 'mora_hoard', updated.mora));
}
