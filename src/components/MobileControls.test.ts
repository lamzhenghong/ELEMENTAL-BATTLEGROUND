import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MobileControls from './MobileControls';
import { MOBILE_CONTROL_IDS } from '../utils/mobileControlLayout';

test('dash availability and stamina ring reflect the actual 20 stamina cost', () => {
  const noop = () => {};
  const render = (stamina: number, dodgeCooldown = 0) => renderToStaticMarkup(createElement(MobileControls, {
    onAttack: noop, onSkill: noop, onUltimate: noop, onDodge: noop, onParry: noop,
    isParrying: false, skillCooldown: 0, dodgeCooldown, parryCooldown: 0,
    ultimateEnergy: 0, ultimateMaxEnergy: 100, activeElement: 'Pyro', stamina,
    layoutStyles: Object.fromEntries(MOBILE_CONTROL_IDS.map(id => [id, {}])) as Parameters<typeof MobileControls>[0]['layoutStyles'],
  }));
  const low = render(19);
  assert.match(low, /aria-label="Dash"[^>]*disabled=""/);
  assert.match(low, /mobile-dash-charge" data-low="true" style="--charge:19%"/);
  assert.doesNotMatch(render(20), /aria-label="Dash"[^>]*disabled=""/);
  assert.match(render(100, 1), /aria-label="Dash"[^>]*disabled=""/);
});

test('skill recharge uses the actual cooldown progress and retains elemental color', () => {
  const noop = () => {};
  const render = (skillCooldown: number, skillRecharge: number) => renderToStaticMarkup(createElement(MobileControls, {
    onAttack: noop, onSkill: noop, onUltimate: noop, onDodge: noop, onParry: noop,
    isParrying: false, skillCooldown, skillRecharge, dodgeCooldown: 0, parryCooldown: 0,
    ultimateEnergy: 0, ultimateMaxEnergy: 100, activeElement: 'Pyro', stamina: 100,
    layoutStyles: Object.fromEntries(MOBILE_CONTROL_IDS.map(id => [id, {}])) as Parameters<typeof MobileControls>[0]['layoutStyles'],
  }));
  assert.match(render(3, 40), /data-control="skill" data-cooling="true" data-ready="false"[^>]*disabled=""/);
  assert.match(render(3, 40), /mobile-skill-charge[^>]*--charge:40%/);
  assert.match(render(0, 100), /data-control="skill" data-cooling="false" data-ready="true"/);
});
