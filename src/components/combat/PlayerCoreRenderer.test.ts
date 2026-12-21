import assert from 'node:assert/strict';
import test from 'node:test';
import { drawPlayerCore } from './PlayerCoreRenderer';
import { ELEMENT_VISUALS } from '../../utils/elementVisualLanguage';
import type { ElementType } from '../../types';

test('core drawing retains the combat radius and restores drawing state for every element', () => {
  for (const element of Object.keys(ELEMENT_VISUALS) as ElementType[]) {
    const arcs: number[] = [];
    let depth = 0;
    const ctx = new Proxy({ globalAlpha: 1 }, {
      get(target, key) {
        if (key === 'save') return () => depth++;
        if (key === 'restore') return () => depth--;
        if (key === 'arc') return (_x: number, _y: number, radius: number) => arcs.push(radius);
        if (key === 'globalAlpha') return target.globalAlpha;
        return () => {};
      },
    }) as unknown as CanvasRenderingContext2D;
    const player = { x: 100, y: 100, radius: 25, lastDirX: 1, lastDirY: 0 };
    drawPlayerCore(ctx, player, element, ELEMENT_VISUALS[element].color, true);
    assert.equal(depth, 0);
    assert.deepEqual(arcs, [25, 22, 19]);
    assert.equal(player.radius, 25);
  }
});
