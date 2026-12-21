import test from 'node:test';
import assert from 'node:assert/strict';
import { WeatherAtmosphere, weatherMote } from './WeatherAtmosphere';
import type { CombatWeather } from '../../utils/combatPolish';

test('weather particles are stable, bounded and drift with elapsed seconds', () => {
  const a = weatherMote(2, 0, 800, 400, 27, 12);
  const b = weatherMote(2, .1, 800, 400, 27, 12);
  assert.deepEqual(a, weatherMote(2, 0, 800, 400, 27, 12));
  assert.ok(Math.abs(b.y - a.y - 2.7) < 1e-8);
  const wrapped = weatherMote(5, 5000, 568, 320, 380, -155);
  assert.ok(wrapped.x >= 0 && wrapped.x < 568 && wrapped.y >= 0 && wrapped.y < 320);
});

test('weather rendering uses one batched path on mobile, is deterministic and respects no motion', t => {
  t.mock.method(Math, 'random', () => { throw Error('weather rendering must not use gameplay RNG'); });
  const calls: string[] = [];
  const ctx = new Proxy({}, { get: (_, key) => () => calls.push(String(key)) }) as CanvasRenderingContext2D;
  const atmosphere = new WeatherAtmosphere();
  for (const weather of ['Rain', 'Thunderstorm', 'Snow', 'Aurora', 'Blossom Wind', 'Meteor Shower'] as CombatWeather[]) {
    calls.length = 0;
    atmosphere.draw(ctx, weather, 568, 320, 16, true, 70);
    assert.equal(calls.filter(c => c === 'save').length, 1);
    assert.equal(calls.filter(c => c === 'restore').length, 1);
    assert.ok(calls.filter(c => c === 'stroke' || c === 'fill').length <= 2);
    calls.length = 0;
    atmosphere.draw(ctx, weather, 568, 320, 16, true, 0);
    assert.deepEqual(calls, []);
  }
});
