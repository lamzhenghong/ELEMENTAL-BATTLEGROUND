import assert from 'node:assert/strict';
import test from 'node:test';
import type { ElementType } from '../types';
import { resolveElementalHit } from './combatDamage';

for (const opener of ['Geo', 'Anemo'] as const) {
  test(`${opener} opener cannot lock a target out of subsequent reactions`, () => {
    let aura: ElementType[] = [];
    const hit = (element: ElementType) => {
      const result = resolveElementalHit(aura, element, 100);
      aura = result.nextElements;
      return result.outcome;
    };
    assert.equal(hit(opener), null);
    assert.equal(hit('Hydro'), null);
    assert.deepEqual(aura, ['Hydro']);
    assert.equal(hit('Pyro')?.finalDamage, 200);
    assert.deepEqual(aura, []);
    assert.equal(hit('Electro'), null);
    assert.equal(hit(opener)?.reactionId, opener === 'Geo' ? 'crystallize' : 'swirl-splash');
    assert.deepEqual(aura, []);
  });
}

test('same-element hits retain spread elements without duplicates', () => {
  const aura: ElementType[] = ['Cryo', 'Electro'];
  assert.deepEqual(resolveElementalHit(aura, 'Electro', 100), { nextElements: aura, outcome: null });
  const hit = resolveElementalHit(aura, 'Hydro', 100);
  assert.equal(hit.outcome?.reactionId, 'frozen');
  assert.deepEqual(hit.nextElements, []);
  assert.deepEqual(aura, ['Cryo', 'Electro']);
});
