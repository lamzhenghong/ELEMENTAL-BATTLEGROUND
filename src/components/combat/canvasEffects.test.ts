import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatParticle, FloatingDamageText, advanceCanvasEffects } from './canvasEffects';

test('canvas effects move the same distance at 30, 60 and 120 Hz', () => {
  for (const hz of [30, 60, 120]) {
    const particle = new CombatParticle(0, 0, '#fff');
    particle.vx = 2; particle.vy = -1;
    const text = new FloatingDamageText(0, 0, '42', '#fff');
    for (let i = 0; i < hz / 2; i++) { particle.update(60 / hz); text.update(60 / hz); }
    assert.equal(particle.x, 60);
    assert.equal(particle.y, -30);
    assert.ok(Math.abs(text.y + 36) < 1e-8);
    assert.equal(particle.life, 30);
    assert.equal(text.life, 30);
  }
});

test('draw budget is bounded before painting and expiry compacts the original list', () => {
  const painted: number[] = [];
  const effects = Array.from({ length: 100 }, (_, id) => ({ id, life: id === 99 ? 2 : 0, maxLife: 3,
    update(frames: number) { this.life += frames; }, draw() { painted.push(id); } }));
  const original = effects;
  advanceCanvasEffects(effects, {} as CanvasRenderingContext2D, 1, 40);
  assert.equal(effects, original);
  assert.equal(effects.length, 39);
  assert.deepEqual(painted, Array.from({ length: 39 }, (_, i) => i + 60));
  advanceCanvasEffects(effects, {} as CanvasRenderingContext2D, 2, 40);
  assert.equal(effects.length, 0);
});
