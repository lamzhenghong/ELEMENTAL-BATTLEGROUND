import type { CSSProperties } from 'react';
import { PLAYABLE_CHARACTERS } from '../../data/characters';
import { getCharacterBg } from '../../data/heroArtwork';
import type { CombatCharacter, PlayableCharacter } from '../../types';
import { ELEMENT_VISUALS } from '../../utils/elementVisualLanguage';
import type { SpecialUltimateCombo } from '../../utils/specialUltimates';
import { BOILING_POINT_DURATION, LIVING_STORM_DURATION } from '../../utils/specialUltimateEffects';
import ElementSigil from '../ElementSigil';

export type SpecialPresentation = {
  combo: SpecialUltimateCombo;
  phase: 'dialogue' | 'name' | 'impact';
  dialogueIndex: number;
};

type Hero = Pick<PlayableCharacter, 'id' | 'element' | 'name'>;

function Illustration({ hero, left = false }: { hero: Hero; left?: boolean }) {
  return (
    <div className="cut-in__art" data-side={left ? 'left' : 'right'} aria-hidden="true">
      <img src={getCharacterBg(hero.id, hero.element)} alt="" draggable={false} />
    </div>
  );
}

function palette(primary: Hero, secondary = primary) {
  return {
    '--tone': ELEMENT_VISUALS[primary.element].pale,
    '--partner': ELEMENT_VISUALS[secondary.element].pale,
  } as CSSProperties;
}

export function BurstCutIn({ hero, moving }: { hero: CombatCharacter; moving: boolean }) {
  return (
    <div className="cut-in" data-scene="burst" data-moving={moving} style={palette(hero)}>
      <Illustration hero={hero} />
      <div className="cut-in__copy">
        <div className="cut-in__label"><ElementSigil element={hero.element} /> {hero.element} Burst</div>
        <h1>{hero.skills.ultimate.name}</h1>
        <p>{hero.name}</p>
      </div>
    </div>
  );
}

export function ResonanceCutIn({ scene, moving }: { scene: SpecialPresentation; moving: boolean }) {
  const { combo, phase, dialogueIndex } = scene;
  const line = combo.dialogue[dialogueIndex] ?? combo.dialogue[0];
  const [first, second] = combo.requiredCharacterIds.map(id => PLAYABLE_CHARACTERS.find(c => c.id === id));
  if (!first || !second) return null;
  const speaker = line.characterId === second.id ? second : first;
  const isDialogue = phase === 'dialogue';
  const impact = phase === 'impact';
  const followup = combo.followup === 'boiling-point'
    ? `Vapor Pressure · ${BOILING_POINT_DURATION}s`
    : `Living Storm Network · ${LIVING_STORM_DURATION}s`;

  return (
    <div className="cut-in" data-scene={phase} data-moving={moving} data-speaker={speaker.id === first.id ? 'right' : 'left'}
      style={palette(isDialogue ? speaker : first, second)}>
      <Illustration hero={first} />
      <Illustration hero={second} left />
      <div className="cut-in__copy" key={phase + dialogueIndex}>
        {isDialogue ? (
          <>
            <div className="cut-in__label"><ElementSigil element={speaker.element} /> {line.speaker}</div>
            <blockquote>&ldquo;{line.line}&rdquo;</blockquote>
          </>
        ) : (
          <>
            <div className="cut-in__label">
              <ElementSigil element={first.element} />
              {impact ? 'Full arena impact' : 'Special Ultimate'}
              <ElementSigil element={second.element} />
            </div>
            <h1>{impact ? combo.impactText : combo.name}</h1>
            <p>{impact ? `${combo.damageMultiplier * 100}% ATK · ${followup}` : `${first.name} + ${second.name}`}</p>
          </>
        )}
      </div>
    </div>
  );
}
