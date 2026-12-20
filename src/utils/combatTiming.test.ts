import assert from 'node:assert/strict';
import test from 'node:test';
import type { CombatCharacter } from '../types';
import { activateVeyraDominion, addWhirlpool, createPartyEffectState, tickPartyEffects } from './combatPartyEffects';
import { tickCombatPartyTimers } from './combatPartyTimers';
import { tickCombatStatuses, type CombatStatusEffect } from './combatStatusEffects';
import {
  advanceDodgeWindow, advanceFieldExposure, countCombatTicks, createCombatFrameClock,
  DODGE_WINDOW_FRAMES, remainingCombatTime,
} from './combatTiming';
import { getElapsedCombatFrames } from './enemyArchetypeCombat';
import {
  activateBoilingPoint, activateLivingStormNetwork, createSpecialUltimateEffectState, tickSpecialUltimateEffects,
} from './specialUltimateEffects';

const rates = [30, 60, 90, 120, 144, 240];
const boss = { id: 'b', targetClass: 'boss' as const };

for (const hz of rates) {
  test(`150 ms glide, 12-frame protection and field frequency at ${hz} Hz`, () => {
    for (const speed of [0.5, 1, 2]) {
      const elapsed = 60 * speed / hz;
      let exposure = 0;
      let checks = 0;
      let window: number = DODGE_WINDOW_FRAMES;
      let glide = 0;
      let protectedSteps = 0;
      for (let i = 0; i < hz; i++) {
        const field = advanceFieldExposure(exposure, elapsed);
        checks += field.checks;
        exposure = field.remainder;
        if (window > 0) protectedSteps++;
        const step = advanceDodgeWindow(window, elapsed);
        glide += step.glideFrames;
        window = step.remaining;
      }
      assert.ok(Math.abs(glide - 9) < 1e-8);
      assert.equal(protectedSteps, Math.ceil(12 / elapsed));
      assert.equal(checks, 60 * speed);
    }
  });

  test(`frame cap and field ticks neither lose nor repeat time at ${hz} Hz`, () => {
    for (const limit of ['60', 'none'] as const) {
      const clock = createCombatFrameClock(0);
      let frames = 0;
      let updates = 0;
      let patch = 300;
      let ice = 360;
      let hits = 0;
      let iceHits = 0;
      for (let i = 1; i <= 60 * hz; i++) {
        const delta = clock(i * 1000 / hz, limit);
        if (!delta) continue;
        updates++;
        const step = getElapsedCombatFrames(delta);
        frames += step;
        const previous = patch;
        const previousIce = ice;
        patch = remainingCombatTime(previous - step);
        ice = remainingCombatTime(previousIce - step);
        hits += countCombatTicks(previous, patch, 25);
        iceHits += countCombatTicks(previousIce, ice, 25);
        if (i === 4 * hz) assert.ok(Math.abs(100 - frames * 15 / 60 - 40) < 1e-6);
      }
      assert.equal(updates, 60 * (limit === '60' ? Math.min(60, hz) : hz));
      assert.ok(Math.abs(frames - 3600) < 1e-6);
      assert.deepEqual([hits, iceHits], [12, 15]);
    }
  });

  test(`special effects keep the full 10/12 seconds at ${hz} Hz`, () => {
    let vapor = activateBoilingPoint(createSpecialUltimateEffectState(), [boss], 100);
    let storm = activateLivingStormNetwork(createSpecialUltimateEffectState(), [boss], 100);
    const pulses: number[] = [];
    for (let i = 1; i <= 12 * hz; i++) {
      vapor = tickSpecialUltimateEffects(vapor, 1 / hz).state;
      const tick = tickSpecialUltimateEffects(storm, 1 / hz);
      storm = tick.state;
      for (const event of tick.events) if (event.kind === 'damage') pulses.push(i / hz);
      assert.equal(Boolean(vapor.boilingPoint), i < 10 * hz, `pressure at frame ${i}`);
      assert.equal(Boolean(storm.livingStorm), i < 12 * hz, `network at frame ${i}`);
    }
    assert.deepEqual(pulses, [3, 6, 9, 12]);
  });

  test(`fields, final burn tick and skill timers expire on schedule at ${hz} Hz`, () => {
    const position = { x: 0, y: 0 };
    let state = activateVeyraDominion(createPartyEffectState(), { ...position, snapshotAtk: 200 });
    state = addWhirlpool(state, position, { duration: 2, snapshotAtk: 100, endDamageMultiplier: 1.5 });
    let party = [{ skillCooldownRemaining: 2, portraitUltimateTimer: 2, sacrificialCooldown: 120 }] as CombatCharacter[];
    let burns: CombatStatusEffect[] = [{
      id: 'burn', type: 'burn', sourceCharacterId: 'aurelia', sourceAbility: 'skill', duration: 6,
      remainingDuration: 6, strength: 0.35, stackBehavior: 'refresh', visualKind: 'burn', tickInterval: 1, snapshotAtk: 100,
    }];
    const hits: Array<[number, number]> = [];
    const dots: number[] = [];
    for (let i = 1; i <= 10 * hz; i++) {
      const fields = tickPartyEffects(state, 1 / hz);
      state = fields.state;
      for (const event of fields.events) hits.push([i / hz, event.damage]);
      const status = tickCombatStatuses(burns, 1 / hz);
      burns = status.statuses;
      for (const event of status.events) dots.push(i / hz);
      party = tickCombatPartyTimers(party, 60 / hz);
      if (i === 2 * hz) assert.deepEqual(party[0], { skillCooldownRemaining: 0, portraitUltimateTimer: 0, sacrificialCooldown: 0 });
      if (i === 6 * hz) assert.equal(burns.length, 0);
    }
    assert.deepEqual(hits, [[2, 200], [2, 150], [4, 200], [6, 200], [8, 200], [10, 200]]);
    assert.deepEqual(dots, [1, 2, 3, 4, 5, 6]);
    assert.equal(state.effects.length, 0);
  });
}

test('field ticks include skipped boundaries but never re-hit the same one', () => {
  assert.equal(countCombatTicks(75.1, 24.9, 25), 3);
  assert.equal(countCombatTicks(25, 24.5, 25), 0);
  assert.equal(countCombatTicks(0.1, -2, 25), 1);
  assert.equal(countCombatTicks(0, -2, 25), 0);
});

test('changing the frame cap does not replay elapsed time or a background gap', () => {
  const clock = createCombatFrameClock(0);
  assert.equal(clock(8, '60'), 0);
  assert.equal(clock(14, 'none'), 14);
  assert.equal(clock(20, '60'), 0);
  assert.equal(clock(32, '60'), 18);
  assert.equal(getElapsedCombatFrames(clock(2000, '60')), 3);
  assert.equal(clock(2005, '60'), 0);
  assert.equal(clock(2020, '60'), 20);
});
