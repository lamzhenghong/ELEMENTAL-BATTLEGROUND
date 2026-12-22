export const FIVE_STAR_BASE_RATE = 0.005;
export const FOUR_STAR_BASE_RATE = 0.051;
export const FIVE_STAR_HARD_PITY = 90;
export const FOUR_STAR_HARD_PITY = 10;
export const DUPLICATE_HERO_REWARD = { mora: 2000, wit: 5 } as const;

export const getWishCost = (pullCount: 1 | 10) => pullCount === 10 ? 1440 : 160;

const DUPLICATE_WEAPON_MORA_REFUNDS: Record<3 | 4 | 5, number> = {
  3: 20_000,
  4: 50_000,
  5: 100_000
};

export const isFiveStarRoll = (roll: number, pityAfterIncrement: number) => {
  return roll < FIVE_STAR_BASE_RATE || pityAfterIncrement >= FIVE_STAR_HARD_PITY;
};

export const isFourStarRoll = (roll: number, pityAfterIncrement: number) => {
  return roll < FIVE_STAR_BASE_RATE + FOUR_STAR_BASE_RATE || pityAfterIncrement >= FOUR_STAR_HARD_PITY;
};

export const getDuplicateWeaponMoraRefund = (rarity: 3 | 4 | 5) => {
  return DUPLICATE_WEAPON_MORA_REFUNDS[rarity];
};

export function summarizeWishResults(results: readonly { rarity: 3 | 4 | 5; isCharacter: boolean; isNew: boolean }[]) {
  return results.reduce((total, item) => {
    if (item.isNew) {
      if (item.isCharacter) total.heroes++;
      else total.weapons++;
    } else if (item.isCharacter) {
      total.mora += DUPLICATE_HERO_REWARD.mora;
      total.wit += DUPLICATE_HERO_REWARD.wit;
    } else {
      total.mora += getDuplicateWeaponMoraRefund(item.rarity);
    }
    return total;
  }, { heroes: 0, weapons: 0, mora: 0, wit: 0 });
}
