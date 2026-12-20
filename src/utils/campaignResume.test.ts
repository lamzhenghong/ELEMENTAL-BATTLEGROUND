import assert from 'node:assert/strict';
import test from 'node:test';
import { getStageSpec, STORY_CHAPTERS } from '../data/storyStages';
import { getCampaignResume } from './campaignResume';

const stages = STORY_CHAPTERS.flatMap(chapter =>
  Array.from({ length: 5 }, (_, i) => `${chapter.id}-${i + 1}`));

test('every point on the campaign route resumes at the correct authored encounter', () => {
  stages.forEach((stageId, index) => {
    const cleared = stages.slice(0, index);
    const next = getCampaignResume(cleared);
    assert.equal(next.stageId, stageId);
    assert.equal(next.chapter, getStageSpec(stageId).chapter);
    assert.equal(next.complete, false);
    assert.equal(next.stages.length, 5);
    assert.equal(next.stages.filter(s => s.cleared).length, index % 5);
  });
});

test('a replay, hard rating or out-of-order stage does not skip the campaign frontier', () => {
  const cleared = ['1-2', '1-1', '1-4', '1-1', 'hard-1-3', 'story-extra', '10-5'];
  assert.equal(getCampaignResume(cleared).stageId, '1-3');
  assert.equal(getCampaignResume().stageId, '1-1');
});

test('the last boss leaves a complete route, never a nonexistent next stage', () => {
  const last = getCampaignResume(stages);
  assert.equal(last.complete, true);
  assert.equal(last.stageId, '10-5');
  assert.ok(last.stages.every(s => s.cleared));
});
