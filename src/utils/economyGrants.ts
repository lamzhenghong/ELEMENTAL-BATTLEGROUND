import type { SaveState } from '../types';

// Count the actual wallet change, including any duplicate compensation.
// Call only for accepted direct grants, never on load or for a spend.
export function recordGrantEarnings(before: SaveState, granted: SaveState): SaveState {
  return {
    ...granted,
    stats: {
      ...granted.stats,
      totalGemsEarned: (before.stats.totalGemsEarned ?? 0) + Math.max(0, granted.aetherGems - before.aetherGems),
      totalMoraEarned: (before.stats.totalMoraEarned ?? 0) + Math.max(0, granted.mora - before.mora),
    },
  };
}
