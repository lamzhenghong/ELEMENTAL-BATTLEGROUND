import type { SaveState } from '../types';

export const PLAYER_LEVEL_CAP = 80;

export function getPlayerLevelRewards(previous: number, next: number) {
  let gems = 0;
  let mora = 0;
  for (let level = previous + 1; level <= next; level++) {
    gems += level * 200;
    mora += level * 2500;
  }
  return { gems, mora };
}

export function advancePlayerExperience(
  state: Pick<SaveState, 'playerLevel' | 'playerExp' | 'playerExpMax'>,
  gained: number,
) {
  let playerLevel = state.playerLevel ?? 1;
  let playerExp = (state.playerExp ?? 0) + gained;
  let playerExpMax = state.playerExpMax ?? 100;
  while (playerExp >= playerExpMax && playerLevel < PLAYER_LEVEL_CAP) {
    playerExp -= playerExpMax;
    playerLevel++;
    playerExpMax = playerLevel * 100;
  }
  if (playerLevel >= PLAYER_LEVEL_CAP) {
    playerLevel = PLAYER_LEVEL_CAP;
    playerExp = 0;
  }
  return { playerLevel, playerExp, playerExpMax, ...getPlayerLevelRewards(state.playerLevel ?? 1, playerLevel) };
}
