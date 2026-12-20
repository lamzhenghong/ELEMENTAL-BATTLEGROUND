import assert from 'node:assert/strict';
import { getCombatActionMember, resolveActivePartyIndex } from './combatPartySelection';

const party = [
  { id: 'marina', currentHp: 1200 },
  { id: 'chloe', currentHp: 900 },
  { id: 'river', currentHp: 1000 },
];

const battle = {
  combatParty: [party[0], { ...party[1], currentHp: 0 }, party[2]],
  activePartyIndex: 0, battleStarted: true, countdownValue: null, isPaused: false, isGameOver: false,
  isUltCutsceneActive: false, storyVictory: false, dungeonVictory: false, waveClearMessage: null,
};
assert.equal(getCombatActionMember(battle), party[0]);
assert.equal(getCombatActionMember(battle, 2), party[2]);
for (const index of [-1, 1, 3]) {
  assert.equal(getCombatActionMember(battle, index), null, 'invalid swap target');
  assert.equal(getCombatActionMember({ ...battle, activePartyIndex: index }), null, 'invalid caster');
}
for (const blocked of [
  { battleStarted: false }, { countdownValue: 0 }, { isPaused: true }, { isGameOver: true },
  { isUltCutsceneActive: true }, { storyVictory: true }, { dungeonVictory: true }, { waveClearMessage: 'clear' },
]) {
  assert.equal(getCombatActionMember({ ...battle, ...blocked }), null);
  assert.equal(getCombatActionMember({ ...battle, ...blocked }, 2), null);
}

assert.equal(
  resolveActivePartyIndex(party, 'chloe'),
  1,
  'a combat-party refresh must preserve the player-selected active hero',
);

assert.equal(
  resolveActivePartyIndex([party[2], party[0], party[1]], 'chloe'),
  2,
  'selection follows the same character if the party order changes',
);

assert.equal(
  resolveActivePartyIndex([
    { id: 'marina', currentHp: 1200 },
    { id: 'chloe', currentHp: 0 },
    { id: 'river', currentHp: 1000 },
  ], 'chloe'),
  0,
  'a defeated active hero falls back to the first living party member',
);

assert.equal(
  resolveActivePartyIndex([
    { id: 'marina', currentHp: 0 },
    { id: 'chloe', currentHp: 0 },
  ], 'chloe'),
  0,
  'an entirely defeated party keeps a valid zero index',
);
