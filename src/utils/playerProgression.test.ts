import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advancePlayerExperience, getPlayerLevelRewards } from './playerProgression';

test('player XP overflows across levels with the established rewards', () => {
  assert.deepEqual(advancePlayerExperience({ playerLevel: 1, playerExp: 90, playerExpMax: 100 }, 220),
    { playerLevel: 3, playerExp: 10, playerExpMax: 300, gems: 1000, mora: 12500 });
  assert.deepEqual(getPlayerLevelRewards(3, 3), { gems: 0, mora: 0 });
});

test('level 80 rewards the final level only once and discards excess XP', () => {
  const cap = advancePlayerExperience({ playerLevel: 79, playerExp: 7899, playerExpMax: 7900 }, 99999);
  assert.deepEqual(cap, { playerLevel: 80, playerExp: 0, playerExpMax: 8000, gems: 16000, mora: 200000 });
  assert.deepEqual(advancePlayerExperience(cap, 99999), { ...cap, gems: 0, mora: 0 });
});
