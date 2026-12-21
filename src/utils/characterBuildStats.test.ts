import assert from 'node:assert/strict';
import type { Artifact, PlayableCharacter, Weapon } from '../types';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import {
  calculateCharacterBuildStats,
  getUpgradedWeaponStats, nextWeaponLevel
} from './characterBuildStats';

const character: PlayableCharacter = {
  id: 'fixture',
  role: 'dps',
  name: 'Fixture Hero',
  title: 'Build Test',
  rarity: 4,
  element: 'Pyro',
  weaponType: 'Sword',
  personality: '',
  backstory: '',
  avatarPlaceholder: '',
  themeColor: '',
  baseStats: {
    hp: 1000,
    atk: 100,
    def: 50,
    critRate: 0.05,
    critDmg: 0.5
  },
  skills: {
    basic: { name: '', desc: '', cooldown: 0, damageMultiplier: 1, element: 'Pyro' },
    skill: { name: '', desc: '', cooldown: 5, damageMultiplier: 1, element: 'Pyro' },
    ultimate: { name: '', desc: '', cooldown: 0, damageMultiplier: 1, element: 'Pyro' }
  },
  relations: []
};

const baseBuild = calculateCharacterBuildStats({
  character,
  level: 10,
  equippedArtifacts: [],
  portraitLevel: 0
});

assert.equal(baseBuild.charMultiplier, 1.5);
assert.equal(baseBuild.finalHp, 1710);
assert.equal(baseBuild.finalDef, 111);
assert.equal(baseBuild.finalAtk, 217);
assert.deepEqual(baseBuild.roleStats, { atk: 250, hp: 1710, def: 111 });
assert.equal(baseBuild.finalCritRate, 5);
assert.equal(baseBuild.finalCritDmg, 50);
assert.equal(baseBuild.finalCooldownReduction, 0);

const weapon: Weapon = {
  id: 'weapon-fixture',
  name: 'Fixture Sword',
  rarity: 5,
  weaponType: 'Sword',
  baseAtk: 100,
  statBonus: 'Crit Rate +10%',
  level: 10
};

assert.equal(getUpgradedWeaponStats(weapon).calcBaseAtk, 125);
const starter = { ...weapon, level: 1, baseAtk: 18 };
assert.equal(getUpgradedWeaponStats(starter).calcBaseAtk, 21);
assert.equal(getUpgradedWeaponStats(nextWeaponLevel(starter)).calcBaseAtk, 25);
assert.equal(starter.level, 1);
assert.equal(nextWeaponLevel({ ...starter, level: 50 }).baseAtk, 18);
assert.equal(getUpgradedWeaponStats(weapon).calcStatBonus, 'Crit Rate +12.4%');

const celestialArtifacts: Artifact[] = [
  { id: 'helmet', name: '', slot: 'helmet', set: 'Celestial', rarity: 5 },
  { id: 'hands', name: '', slot: 'hands', set: 'Celestial', rarity: 5 },
  { id: 'leg', name: '', slot: 'leg', set: 'Celestial', rarity: 5 },
  { id: 'shoe', name: '', slot: 'shoe', set: 'Celestial', rarity: 5 }
];

const equippedBuild = calculateCharacterBuildStats({
  character,
  level: 10,
  equippedWeapon: weapon,
  equippedArtifacts: celestialArtifacts,
  portraitLevel: 0
});

assert.equal(equippedBuild.setCounts.Celestial, 4);
assert.equal(equippedBuild.finalWeaponBaseAtk, 375);
assert.equal(equippedBuild.finalHp, 2394);
assert.equal(equippedBuild.finalAtk, 815);
assert.ok(Math.abs(equippedBuild.finalCritRate - 64.4) < 0.000001);
assert.equal(equippedBuild.finalCritDmg, 149);

const aurelia = PLAYABLE_CHARACTERS.find(candidate => candidate.id === 'aurelia');
assert.ok(aurelia);
const aureliaBase = calculateCharacterBuildStats({
  character: aurelia,
  level: 1,
  equippedArtifacts: [],
  portraitLevel: 0
});
const aureliaPortrait = calculateCharacterBuildStats({
  character: aurelia,
  level: 1,
  equippedArtifacts: [],
  portraitLevel: 1
});
assert.equal(aureliaPortrait.portraitBuffs.atk, 0);
assert.equal(aureliaPortrait.finalAtk, aureliaBase.finalAtk);

const aureliaPortraitThree = calculateCharacterBuildStats({
  character: aurelia,
  level: 1,
  equippedArtifacts: [],
  portraitLevel: 3
});
assert.equal(aureliaPortraitThree.portraitBuffs.atk, 0);
assert.equal(aureliaPortraitThree.portraitBuffs.critRate, 0.10);
assert.equal(aureliaPortraitThree.finalAtk, aureliaBase.finalAtk);
assert.equal(
  aureliaPortraitThree.finalCritRate,
  aureliaBase.finalCritRate + 10
);

const zephyr = PLAYABLE_CHARACTERS.find(candidate => candidate.id === 'zephyr');
assert.ok(zephyr);
const zephyrPortraitFour = calculateCharacterBuildStats({
  character: zephyr,
  level: 1,
  equippedArtifacts: [],
  portraitLevel: 4
});
assert.equal(zephyrPortraitFour.finalEnergyRecharge, 0.18);
assert.equal(zephyrPortraitFour.finalElementalMastery, 80);
assert.equal(zephyrPortraitFour.finalElementalDamageBonus, 0);

const veyra = PLAYABLE_CHARACTERS.find(candidate => candidate.id === 'veyra');
assert.ok(veyra);
const veyraPortraitFour = calculateCharacterBuildStats({
  character: veyra,
  level: 1,
  equippedArtifacts: [],
  portraitLevel: 4
});
assert.equal(veyraPortraitFour.finalElementalDamageBonus, 0.18);

console.log('character build stat rules ok');
