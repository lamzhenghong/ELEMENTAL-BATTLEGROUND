import type { PlayableCharacter } from '../../types';
import { heroIllustrations } from '../../data/heroArtwork';
import { isLimitedCharacterId } from '../../utils/limitedBanners';
import ElementSigil from '../ElementSigil';

// The four illustrated heroes have different focal points in their original banners.
const focus = { aurelia: '61% 19%', kaelen: '63% 19%', maelis: '68% 20%', veyra: '72% 26%' };

export default function HeroPortrait({ hero }: { hero: PlayableCharacter }) {
  return isLimitedCharacterId(hero.id)
    ? <span aria-hidden="true" className="hero-portrait" style={{ backgroundImage: `url("${heroIllustrations[hero.id]}")`, backgroundPosition: focus[hero.id] }} />
    : <span className="hero-portrait hero-portrait--sigil" aria-hidden="true">
        <ElementSigil element={hero.element} className="size-full" />
      </span>;
}
