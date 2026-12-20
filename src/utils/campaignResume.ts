import { STORY_CHAPTERS } from '../data/storyStages';

const chapters = STORY_CHAPTERS.map(({ id, title }) => ({
  id,
  title,
  stages: Array.from({ length: 5 }, (_, i) => `${id}-${i + 1}`),
}));

// Older saves can point at the last replay instead of the first unfinished stage.
export function getCampaignResume(completedStages: readonly string[] = []) {
  const cleared = new Set(completedStages);
  const current = chapters.find(chapter => chapter.stages.some(id => !cleared.has(id)));
  const chapter = current ?? chapters[chapters.length - 1];
  return {
    chapter: chapter.id,
    title: chapter.title,
    stageId: chapter.stages.find(id => !cleared.has(id)) ?? chapter.stages[chapter.stages.length - 1],
    stages: chapter.stages.map(id => ({ id, cleared: cleared.has(id) })),
    complete: !current,
  };
}
