import type { ElementType } from '../types';
import { isLimitedCharacterId, type LimitedCharacterId } from '../utils/limitedBanners';

export const heroIllustrations = {
  aurelia: new URL('../../assets/aurelia_banner.jpg', import.meta.url).href,
  kaelen: new URL('../../assets/kaelen_banner.jpg', import.meta.url).href,
  maelis: new URL('../../assets/maelis_banner.jpg', import.meta.url).href,
  veyra: new URL('../../assets/veyra_banner.jpg', import.meta.url).href,
} satisfies Record<LimitedCharacterId, string>;

const elementIllustrations = {
  Pyro: new URL('../../assets/pyro_bg.jpg', import.meta.url).href,
  Hydro: new URL('../../assets/hydro_bg.jpg', import.meta.url).href,
  Cryo: new URL('../../assets/cryo_bg.jpg', import.meta.url).href,
  Electro: new URL('../../assets/electro_bg.jpg', import.meta.url).href,
  Anemo: new URL('../../assets/anemo_bg.jpg', import.meta.url).href,
  Geo: new URL('../../assets/geo_bg.jpg', import.meta.url).href,
  Dendro: new URL('../../assets/dendro_bg.jpg', import.meta.url).href,
} satisfies Record<ElementType, string>;

export function getCharacterBg(id: string, element: ElementType) {
  return isLimitedCharacterId(id) ? heroIllustrations[id] : elementIllustrations[element];
}
