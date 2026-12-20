import type { SaveState } from '../types';

export const getShopHour = (now = Date.now()) => Math.floor(now / 3600000);

export function startShopRefresh(
  activeScreen: string,
  localSaveReady: boolean,
  lastShopRefreshHour: number | undefined,
  onRefresh: (hour: number) => void,
) {
  if (!localSaveReady || activeScreen === 'menu') return;
  const checkRefresh = () => {
    const hour = getShopHour();
    if (lastShopRefreshHour !== undefined && lastShopRefreshHour >= hour) return;
    lastShopRefreshHour = hour;
    onRefresh(hour);
  };
  checkRefresh();
  const interval = setInterval(checkRefresh, 1000);
  return () => clearInterval(interval);
}

export function refreshShopForHour(save: SaveState, hour: number): SaveState {
  if (save.lastShopRefreshHour !== undefined && save.lastShopRefreshHour >= hour) return save;
  return { ...save, lastShopRefreshHour: hour, purchasedShopItemIds: [] };
}

// A slot ID is reused every hour. Roll forward in the purchase itself if the timer is late.
export function getShopForOffer(save: SaveState, offerHour: number, currentHour: number): SaveState | null {
  if (offerHour !== currentHour) return null;
  const stock = refreshShopForHour(save, currentHour);
  return stock.lastShopRefreshHour === offerHour ? stock : null;
}
