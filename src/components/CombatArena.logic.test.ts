import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import type { CombatCharacter, ElementType } from '../types';
import type { CombatActionQueue } from '../utils/combatActionQueue';
import type { CombatPartyEffectState } from '../utils/combatPartyEffects';
import type { CombatStatusEffect } from '../utils/combatStatusEffects';
import type { PortraitCombatState } from '../utils/fiveStarPortraits';
import type { SpecialUltimateEffectState } from '../utils/specialUltimateEffects';
import { WEAPONS_DATABASE } from '../data/weapons';
import { createReactionContext, type ReactionTriggerContext } from '../utils/reactionSources';

// Mount the real hooks and frame loop without a browser, assets or a production test API.
// Stop at the last damage handler, before the HUD and pointer presentation code.
const source = readFileSync(new URL('./CombatArena.tsx', import.meta.url), 'utf8');
const file = ts.createSourceFile('CombatArena.tsx', source, ts.ScriptTarget.ES2022, true);
const arena = file.statements.find(ts.isFunctionDeclaration);
const lastHandler = arena?.body?.statements.find(statement => ts.isVariableStatement(statement)
  && statement.declarationList.declarations.some(d => d.name.getText(file) === 'handlePlayerHit'));
assert.ok(lastHandler);
const logic = source.slice(0, lastHandler.end) + `
  canvasRef.current = canvas;
  expose({ setBattleStarted, setCombatParty, setIsArtifactGrindMode, setCurrentWave, setIsPaused,
    combatParty, activePartyIndex, combatActionQueueRef, enemiesRef, playerRef, bossProjectilesRef,
    applySkillDamage, staminaRef, handlePlayerHit, isPaused, isParrying, keyboardState, countdownValue,
    setStoryVictory, setDungeonVictory, setCountdownValue, isGameOver, setIsGameOver,
    partyEffectsRef, portraitCombatRef, shieldWeight, weatherRef, characterDeathsRef,
    waveClearMessage, waveDrops,
    specialUltimateEffectsRef, storyVictory, dungeonVictory, sessionContext,
    triggerPerfectDodge, resetCombatPolishState, perfectDodgeFlash, perfectDodgeCooldownRef });
  return null;
}`;
const js = ts.transpileModule(logic, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
} }).outputText;

interface ArenaState {
  triggerPerfectDodge: () => boolean;
  resetCombatPolishState: (weather?: boolean) => void;
  perfectDodgeFlash: boolean;
  perfectDodgeCooldownRef: { current: number };
  handlePlayerHit: (enemy: object | null, amount?: number) => void;
  characterDeathsRef: { current: number };
  partyEffectsRef: { current: CombatPartyEffectState };
  portraitCombatRef: { current: PortraitCombatState };
  specialUltimateEffectsRef: { current: SpecialUltimateEffectState };
  storyVictory: boolean;
  dungeonVictory: boolean;
  sessionContext: { mode: string; isHardMode?: boolean; wave?: number };
  shieldWeight: number;
  waveClearMessage: string | null;
  waveDrops: { artifact: object; source: string }[];
  weatherRef: { current: string };
  isPaused: boolean;
  isParrying: boolean;
  keyboardState: { current: Record<string, boolean> };
  countdownValue: number | null;
  setStoryVictory: (value: boolean) => void;
  setDungeonVictory: (value: boolean) => void;
  setCountdownValue: (value: number) => void;
  isGameOver: boolean;
  setIsGameOver: (value: boolean) => void;
  setBattleStarted: (started: boolean) => void;
  setCombatParty: (party: CombatCharacter[]) => void;
  setIsArtifactGrindMode: (enabled: boolean) => void;
  setCurrentWave: (wave: number) => void;
  setIsPaused: (paused: boolean) => void;
  combatParty: CombatCharacter[];
  activePartyIndex: number;
  combatActionQueueRef: { current: CombatActionQueue };
  staminaRef: { current: number };
  applySkillDamage: (enemy: object, damage: number, element: ElementType, reaction: ReactionTriggerContext) => void;
  enemiesRef: { current: Array<{ hp: number; type?: string }> };
  playerRef: { current: { x: number; y: number } };
  bossProjectilesRef: { current: object[] };
}

const noop = () => {};
const silent = new Proxy({}, { get: () => noop });
const requireLocal = createRequire(import.meta.url);
const load = (id: string) => {
  if (id === '../utils/audio') return { AetheriaAudioEngine: silent, SPECIAL_ULTIMATE_THEME_DURATION_MS: 10000 };
  if (id === '../utils/haptics') return { HapticManager: silent };
  if (id === '../utils/aetherEcho') return { rollAetherEcho: () => null };
  if (id === '../data/artifacts') return { generateRandomArtifact: (wave: number) => ({ wave, rarity: 3 }) };
  if (id === '../data/characters') return { PLAYABLE_CHARACTERS: [] };
  if (id === './combat/ArenaFloor') return { ArenaFloor: class { draw = noop; clear = noop } };
  if (id === './combat/ElementalChoreography') return { ElementalChoreography: class {
    clear = noop; entrance = noop; handoff = noop; reaction = noop; step = noop; draw = noop;
  } };
  return requireLocal(id);
};

const hero = (id: string, hp = 1000, energy = 0) => ({
  id, currentHp: hp, maxHp: 1000, atk: 100, element: 'Pyro', ultimateEnergy: energy,
  ultimateMaxEnergy: 100, skillCooldownRemaining: 0, skills: { ultimate: { damageMultiplier: 2 } },
}) as CombatCharacter;

function mount(t: test.TestContext, party: CombatCharacter[] | string[], options: Record<string, unknown> = {}, strict = false) {
  const window = Object.assign(new EventTarget(), { innerWidth: 800, innerHeight: 400, HTMLIFrameElement: class {} });
  const document = Object.assign(new EventTarget(), { nodeType: 9, defaultView: window, getElementById: noop, hidden: false });
  const host = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', ownerDocument: document, addEventListener: noop };
  const ctx = new Proxy({ createRadialGradient: () => silent, createLinearGradient: () => silent }, {
    get: (obj, key) => Reflect.get(obj, key) ?? noop,
  });
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: window, configurable: true });
  const root = createRoot(host as unknown as HTMLElement);
  t.after(async () => {
    root.unmount();
    // React's queued scheduler callbacks still consult window after unmount.
    await new Promise<void>(resolve => setImmediate(resolve));
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  let now = 0;
  let frame: () => void;
  let state: ArenaState;
  const timers = new Set<{ fn: () => void; delay: number }>();
  const intervals = new Set<() => void>();
  const bindings = {
    exports: {} as { default: React.ComponentType },
    require: (id: string) => typeof party[0] === 'string' && id === '../data/characters' ? requireLocal(id) : load(id),
    document, performance: { now: () => now },
    canvas: { getContext: () => ctx }, expose: (next: ArenaState) => { state = next; },
    requestAnimationFrame: (next: () => void) => { frame = next; }, cancelAnimationFrame: noop,
    setTimeout: (fn: () => void, delay: number) => {
      const timer = { fn, delay };
      timers.add(timer);
      return timer;
    },
    clearTimeout: (timer: { fn: () => void; delay: number }) => timers.delete(timer),
    setInterval: (fn: () => void) => { intervals.add(fn); return fn; },
    clearInterval: (fn: () => void) => intervals.delete(fn),
  };
  compileFunction(js, Object.keys(bindings))(...Object.values(bindings));
  const props = {
    partyIds: party.map(c => typeof c === 'string' ? c : c.id), onEarnRewards: noop, onIncrementStat: noop,
    playerLevel: 40, devCheatsEnabled: false, screenShakeEnabled: false, disableGameplayCutscenes: true,
    ...options,
  };
  const render = (changes = {}) => flushSync(() => {
    Object.assign(props, changes);
    const arena = React.createElement(bindings.exports.default, props);
    root.render(strict ? React.createElement(React.StrictMode, null, arena) : arena);
  });
  render();
  flushSync(() => {
    if (typeof party[0] !== 'string') state.setCombatParty(party as CombatCharacter[]);
    state.setBattleStarted(true);
  });
  state!.enemiesRef.current = [];
  return {
    get state() { return state; }, render,
    step(ms: number) { now += ms; flushSync(() => frame()); },
    key(key: string, repeat = false) { flushSync(() => window.dispatchEvent(Object.assign(new Event('keydown'), { key, repeat }))); },
    keyUp(key: string) { flushSync(() => window.dispatchEvent(Object.assign(new Event('keyup'), { key }))); },
    hide() {
      document.hidden = true;
      flushSync(() => document.dispatchEvent(new Event('visibilitychange')));
    },
    show() {
      document.hidden = false;
      flushSync(() => document.dispatchEvent(new Event('visibilitychange')));
    },
    second() { flushSync(() => [...intervals].forEach(fn => fn())); },
    pending(delay: number) { return [...timers].filter(timer => timer.delay === delay).length; },
    fire(delay: number) {
      const timer = [...timers].find(entry => entry.delay === delay);
      assert.ok(timer, `expected a ${delay} ms timer`);
      timers.delete(timer);
      flushSync(timer.fn);
    },
  };
}

const trainingTarget = (id = 'dummy', x = 1100) => ({
  ...target(1000000), id, x, speed: 0, telegraphTimer: 0, isFrozen: 0, statusEffects: [] as CombatStatusEffect[],
});

function battle(t: test.TestContext, ids: string[], options = {}, roll = 0.99) {
  t.mock.method(Math, 'random', () => roll);
  const game = mount(t, ids, { fpsLimit: 'none', ...options });
  const enemy = trainingTarget();
  game.state.enemiesRef.current = [enemy];
  game.state.weatherRef.current = 'Snow';
  const frames = (count: number, hz = 60) => {
    for (let i = 0; i < count; i++) game.step(1000 / hz);
  };
  const setParty = (update: (c: CombatCharacter, i: number) => CombatCharacter) =>
    flushSync(() => game.state.setCombatParty(game.state.combatParty.map(update)));
  return {
    game, enemy, frames, setParty,
    active: () => game.state.combatParty[game.state.activePartyIndex],
    charge: () => setParty(c => ({ ...c, ultimateEnergy: c.ultimateMaxEnergy })),
    skill: () => { game.key('e'); frames(5); },
  };
}

for (const [id, weapon] of [['aurelia', 'Sacrificial Sword'], ['veyra', 'Sacrificial Bow']]) {
  for (const proc of [true, false]) {
    test(`${weapon} resets this cast only on proc and cannot reset the next during lockout: ${proc}`, t => {
      const { game, enemy, skill, frames, active } = battle(t, [id], {
        inventoryWeapons: [{ ...WEAPONS_DATABASE.find(w => w.name === weapon), id: 'w', level: 1 }],
        characterEquippedWeapon: { [id]: 'w' },
      }, proc ? 0.1 : 0.99);
      game.state.enemiesRef.current.push(trainingTarget('second', 900));
      skill();
      assert.ok(enemy.hp < enemy.maxHp);
      assert.equal((active().sacrificialCooldown ?? 0) > 1700, proc);
      if (proc) assert.equal(active().skillCooldownRemaining, 0);
      else assert.ok(active().skillCooldownRemaining > 0);
      frames(30);
      const hp = enemy.hp;
      skill();
      assert.equal(enemy.hp < hp, proc);
      assert.ok(active().skillCooldownRemaining > 0);
    });
  }
}

test('a missed skill spends its own cooldown but not the Sacrificial passive', t => {
  const { active, enemy, skill } = battle(t, ['aurelia'], {
    inventoryWeapons: [{ ...WEAPONS_DATABASE.find(w => w.name === 'Sacrificial Sword'), id: 'w', level: 1 }],
    characterEquippedWeapon: { aurelia: 'w' },
  }, 0.1);
  enemy.x = 1800;
  skill();
  assert.equal(enemy.hp, enemy.maxHp);
  assert.ok(active().skillCooldownRemaining > 0);
  assert.equal(active().sacrificialCooldown, 0);
});

for (const [id, ratio] of [['chloe', 0.05], ['marina', 0.06]] as const) {
  test(`${id} heals the active member once per cast, not per enemy`, t => {
    const { game, enemy, setParty, skill, active } = battle(t, [id, 'flora']);
    game.state.enemiesRef.current.push(trainingTarget('second', 900));
    setParty(c => ({ ...c, currentHp: 100 }));
    skill();
    assert.equal(active().currentHp, 100 + Math.round(active().maxHp * ratio));
    assert.equal(game.state.combatParty[1].currentHp, 100);
    assert.deepEqual(enemy.activeElements, ['Hydro']);
  });
}

test('Flora heals living party members over three ticks across a switch without overheal or revival', t => {
  const { game, frames, setParty, skill } = battle(t, ['flora', 'chloe', 'brock']);
  setParty((c, i) => ({ ...c, currentHp: [100, c.maxHp - 1, 0][i] }));
  const [flora, chloe] = game.state.combatParty;
  const hp = () => game.state.combatParty.map(c => c.currentHp);
  skill();
  game.key('2');
  frames(45);
  assert.deepEqual(hp(), [100, chloe.maxHp - 1, 0]);
  frames(30);
  const tick = Math.round(flora.maxHp * 0.02);
  assert.deepEqual(hp(), [100 + tick, chloe.maxHp, 0]);
  frames(180);
  assert.deepEqual(hp(), [100 + 3 * tick, chloe.maxHp, 0]);
});

for (const [id, ratio] of [['ignis', 0.10], ['brock', 0.06]] as const) {
  test(`${id} grants a real shield; only an intact magma shield pulses`, t => {
    const { game, enemy, skill, frames, active } = battle(t, [id]);
    skill();
    const { maxHp, atk } = active();
    const shield = Math.round(maxHp * ratio);
    assert.equal(game.state.shieldWeight, shield);
    flushSync(() => game.state.handlePlayerHit(null, 10));
    assert.equal(game.state.shieldWeight, shield - 10);
    const hp = enemy.hp;
    enemy.activeElements = ['Hydro'];
    frames(100);
    assert.equal(enemy.hp, hp);
    frames(35);
    const damage = id === 'ignis' ? Math.round(atk * 0.2) : 0;
    assert.equal(enemy.hp, hp - damage);
    assert.deepEqual(enemy.activeElements, ['Hydro']);
    flushSync(() => game.state.handlePlayerHit(null, shield - 10));
    assert.equal(game.state.shieldWeight, 0);
    assert.equal(active().currentHp, maxHp);
    frames(140);
    assert.equal(enemy.hp, hp - damage);
  });
}

test('Verdant binds for two seconds, amplifying only reactions on bound enemies', t => {
  const { game, enemy, skill, frames } = battle(t, ['verdant']);
  const boss = { ...trainingTarget('boss', 900), type: 'Boss' };
  game.state.enemiesRef.current.push(boss);
  skill();
  const root = enemy.statusEffects.find(s => s.type === 'root');
  assert.equal(root?.duration, 2);
  assert.ok(!boss.statusEffects.some(s => s.type === 'root'));
  const hit = (victim: typeof enemy, react: boolean) => {
    victim.activeElements = react ? ['Hydro'] : [];
    const hp = victim.hp;
    flushSync(() => game.state.applySkillDamage(victim, 100, 'Pyro', createReactionContext('elemental-skill', true)));
    return hp - victim.hp;
  };
  assert.equal(hit(enemy, false), 100);
  assert.equal(hit(enemy, true), 220);
  assert.equal(hit(boss, true), 200);
  game.state.enemiesRef.current = [enemy];
  enemy.speed = 1;
  const boundAt = enemy.x;
  frames(50);
  assert.equal(enemy.x, boundAt);
  frames(95);
  assert.ok(enemy.x < boundAt);
  assert.equal(hit(enemy, true), 200);
});

for (const [id, tier, cast] of [['raijin', 0, 'q'], ['zephyr', 0, 'q'], ['goliath', 5, 'q'], ['lyra', 3, 'e']] as const) {
  test(`Veyra Q preserves ${id}'s field and its first pulse`, t => {
    const { game, enemy, charge, skill, frames } = battle(t, [id, 'veyra'], { characterPortraits: { [id]: tier } });
    charge();
    if (cast === 'e') skill();
    else game.key('q');
    const field = game.state.partyEffectsRef.current.effects.find(f => f.sourceCharacterId === id);
    assert.ok(field && field.kind === 'electric-field');
    game.key('2');
    game.key('q');
    assert.ok(game.state.partyEffectsRef.current.effects.some(f => f.id === field.id));
    const hp = enemy.hp;
    frames(75);
    assert.ok(enemy.hp < hp);
    const effects = () => game.state.partyEffectsRef.current.effects;
    const oldVeyra = effects().filter(f => f.sourceCharacterId === 'veyra');
    assert.equal(oldVeyra.length, 2);
    charge();
    game.key('q');
    assert.equal(effects().filter(f => f.sourceCharacterId === 'veyra').length, 2);
    assert.ok(effects().every(f => !oldVeyra.some(old => old.id === f.id)));
    assert.ok(effects().some(f => f.id === field.id));
  });
}

for (const [tier, expected] of [[0, 160], [5, 150]]) {
  test(`Maelis P${tier} reduces owned projectiles and patches, not unrelated hazards`, t => {
    const { game, active, enemy, charge, frames } = battle(t, ['maelis'], { characterPortraits: { maelis: tier } });
    charge();
    game.key('q');
    const hp = active().currentHp;
    flushSync(() => game.state.handlePlayerHit(enemy, 200));
    assert.equal(hp - active().currentHp, expected);
    const shot = { x: 1000, y: 1000, radius: 12, damage: 200, timer: 1, color: '#ffffff' };
    for (const type of ['fireball', 'ice_shard', 'lightning_orb', 'campaign_boss_patch']) {
      const before = active().currentHp;
      game.state.bossProjectilesRef.current = [{ ...shot, type, ownerId: enemy.id }];
      frames(8);
      assert.equal(game.state.bossProjectilesRef.current.length, 0);
      assert.equal(before - active().currentHp, expected, type);
    }
    const before = active().currentHp;
    game.state.bossProjectilesRef.current = [{ ...shot, type: 'fireball' }];
    frames(8);
    assert.equal(before - active().currentHp, 200);
  });
}

for (const [tier, shield] of [[2, 'personal'], [3, 'personal'], [3, 'shared']] as const) {
  test(`Goliath P${tier} ${shield} shield reprisal checks distance from the player, not the attacker`, t => {
    const { game, enemy, active, skill } = battle(t, ['goliath', 'maelis'], { characterPortraits: { goliath: tier } });
    const nearby = trainingTarget('near', 920);
    const distant = trainingTarget('distant', 1800);
    game.state.enemiesRef.current = [enemy, nearby, distant];
    if (shield === 'shared') game.key('2');
    skill();
    if (shield === 'shared') game.key('1');
    const amount = game.state.partyEffectsRef.current.shield?.currentHp ?? game.state.shieldWeight;
    assert.ok(amount > 0);
    const before = [enemy.hp, nearby.hp, distant.hp];
    flushSync(() => game.state.handlePlayerHit(distant, amount - 1));
    assert.deepEqual([enemy.hp, nearby.hp, distant.hp], before);
    flushSync(() => game.state.handlePlayerHit(shield === 'shared' ? distant : null, 1));
    const damage = tier === 3 ? Math.round(active().def * 1.6) : 0;
    assert.deepEqual([before[0] - enemy.hp, before[1] - nearby.hp, before[2] - distant.hp], [damage, damage, 0]);
  });
}

for (const [id, partner, element, bonus] of [
  ['kaelen', 'aurelia', 'Pyro', 1], ['aurelia', 'kaelen', 'Pyro', 1.18],
  ['veyra', 'maelis', 'Electro', 1.18], ['maelis', 'veyra', 'Electro', 1],
] as const) {
  test(`${id} paired opener keeps the level gate, both gauges, 500% ATK and matching P4 only`, t => {
    const { game, enemy, charge, active, setParty } = battle(t, [id, partner, 'lyra'], {
      characterPortraits: { [id]: 4, [partner]: 4 }, playerLevel: 39,
    });
    charge();
    game.key('z');
    assert.equal(enemy.hp, enemy.maxHp);
    game.render({ playerLevel: 40 });
    setParty((c, i) => i === 1 ? { ...c, ultimateEnergy: c.ultimateMaxEnergy - 1 } : c);
    game.key('z');
    assert.equal(enemy.hp, enemy.maxHp);
    charge();
    game.key('z');
    assert.equal(enemy.maxHp - enemy.hp, Math.round(active().atk * 5 * bonus));
    assert.deepEqual(enemy.activeElements, [element]);
    const [a, b, other] = game.state.combatParty;
    assert.deepEqual([a.ultimateEnergy, b.ultimateEnergy, other.ultimateEnergy], [0, 0, other.ultimateMaxEnergy]);
    charge();
    game.key('z');
    assert.equal(active().ultimateEnergy, active().ultimateMaxEnergy);
  });
}

for (const switched of [false, true]) {
  test(`Charted Eternal Vapor triggers Kaelen P6 once per target even after switching: ${switched}`, t => {
    const { game, enemy, frames, skill, active, charge } = battle(t, ['kaelen', 'aurelia'], { characterPortraits: { kaelen: 6 } });
    const kaelen = active();
    skill();
    assert.equal(enemy.maxHp - enemy.hp, Math.round(kaelen.atk * kaelen.skills.skill.damageMultiplier * 1.15));
    frames(36);
    const uncharted = trainingTarget('uncharted', 1300);
    uncharted.activeElements = ['Hydro'];
    game.state.enemiesRef.current.push(uncharted);
    charge();
    if (switched) game.key('2');
    const hp = enemy.hp;
    game.key('z');
    const portrait = () => game.state.portraitCombatRef.current;
    assert.equal(portrait().kaelenCharted[enemy.id], 6);
    assert.deepEqual(portrait().kaelenCannonCooldowns, { dummy: 1.3 });
    assert.equal(hp - enemy.hp - (uncharted.maxHp - uncharted.hp), Math.round(kaelen.atk * 1.1));
    enemy.activeElements = ['Hydro'];
    const before = enemy.hp;
    flushSync(() => game.state.applySkillDamage(enemy, 100, 'Pyro', createReactionContext('elemental-skill', true)));
    assert.equal(before - enemy.hp, 200);
    frames(100);
    enemy.activeElements = ['Hydro'];
    const afterLockout = enemy.hp;
    flushSync(() => game.state.applySkillDamage(enemy, 100, 'Pyro', createReactionContext('elemental-skill', true)));
    assert.equal(afterLockout - enemy.hp, 200 + Math.round(kaelen.atk * 1.1));
    assert.equal(portrait().kaelenCharted[enemy.id], 6);
  });
}

const fireballHit = (damage: number) => ({
  type: 'fireball', x: 1000, y: 1000, vx: 0, vy: 0, radius: 10, damage, timer: 60, maxTimer: 60,
});

for (const strict of [false, true]) {
  test(`Aetheric Revival spends one life, not a death, with queued timers (StrictMode=${strict})`, t => {
    const game = mount(t, [{ ...hero('aurelia', 90), skillCooldownRemaining: 1 }, hero('kaelen')], {
      dungeonMode: true, dungeonRoomType: 'battle', dungeonBuffs: ['Aetheric Revival'], fpsLimit: 'none',
    }, strict);
    game.state.enemiesRef.current = [trainingTarget()];
    game.state.weatherRef.current = 'Snow';
    const hit = (damage: number) => {
      game.state.bossProjectilesRef.current = [fireballHit(damage)];
      game.step(1000 / 60);
    };
    hit(90);
    assert.equal(game.state.combatParty[0].currentHp, 500);
    assert.equal(game.state.characterDeathsRef.current, 0);
    assert.equal(game.state.activePartyIndex, 0);
    assert.equal(game.state.isGameOver, false);
    game.render({ characterEquippedWeapon: {} });
    hit(500);
    assert.equal(game.state.combatParty[0].currentHp, 0);
    assert.equal(game.state.characterDeathsRef.current, 1);
    assert.equal(game.state.activePartyIndex, 1);
    hit(1000);
    assert.equal(game.state.isGameOver, true);
    assert.equal(game.state.characterDeathsRef.current, 2);
  });
}

test('one fatal volley can use Revival then kill the revived hero without granting the fallback a second life', t => {
  t.mock.method(Math, 'random', () => 0.99);
  const game = mount(t, ['aurelia', 'kaelen'], {
    dungeonMode: true, dungeonRoomType: 'battle', dungeonBuffs: ['Aetheric Revival'],
    dungeonPartyHp: { aurelia: 1, kaelen: 90 }, fpsLimit: 'none',
  }, true);
  game.state.enemiesRef.current = [trainingTarget()];
  game.state.weatherRef.current = 'Snow';
  const half = Math.round(game.state.combatParty[0].maxHp / 2);
  game.state.bossProjectilesRef.current = [1, half, 35].map(fireballHit);
  game.step(1000 / 60);
  game.render({ characterEquippedWeapon: {} });
  assert.deepEqual(game.state.combatParty.map(c => c.currentHp), [0, 55]);
  assert.equal(game.state.activePartyIndex, 1);
  assert.equal(game.state.characterDeathsRef.current, 1);
  game.state.bossProjectilesRef.current = [55, 10].map(fireballHit);
  game.step(1000 / 60);
  assert.equal(game.state.isGameOver, true);
  assert.equal(game.state.characterDeathsRef.current, 2);
});

test('same-frame projectiles hit the living fallback and count each defeated hero only once', t => {
  const { game, frames, setParty } = battle(t, ['aurelia', 'lyra', 'kaelen'], withWeapon('kaelen', 'Widsith'));
  setParty((c, i) => ({ ...c, currentHp: [40, 0, 100][i] }));
  game.state.bossProjectilesRef.current = [40, 35].map(fireballHit);
  frames(1);
  assert.deepEqual(game.state.combatParty.map(c => c.currentHp), [0, 0, 65]);
  assert.equal(game.state.activePartyIndex, 2);
  assert.equal(game.state.combatParty[2].widsithBuffTimer, 600);
  assert.equal(game.state.characterDeathsRef.current, 1);
  game.state.bossProjectilesRef.current = [65, 50, 50].map(fireballHit);
  frames(1);
  assert.equal(game.state.isGameOver, true);
  assert.equal(game.state.characterDeathsRef.current, 2);
});

for (const survives of [false, true]) {
  test(`simultaneous story finish requires a living hero after the last meteor: survives=${survives}`, t => {
    const clears: number[] = [];
    const { game, enemy, frames, setParty } = battle(t, ['aurelia', 'kaelen'], {
      storyMode: true, storyStageId: '1-5',
      onStoryVictory: ({ stars }: { stars: number }) => clears.push(stars),
    });
    setParty((c, i) => ({ ...c, currentHp: i === 0 ? 40 : 60 }));
    enemy.x = 1050;
    enemy.hp = 100;
    game.state.bossProjectilesRef.current = [fireballHit(40), {
      type: 'meteor_warning', source: 'weather_meteor', x: 1000, y: 1000, radius: 80,
      timer: 1, maxTimer: 60, damage: survives ? 59 : 60,
    }];
    frames(10);
    assert.equal(enemy.hp, 0);
    assert.deepEqual(clears, survives ? [2] : []);
    assert.equal(game.state.storyVictory, survives);
    assert.equal(game.state.isGameOver, !survives);
    assert.equal(game.state.characterDeathsRef.current, survives ? 1 : 2);
    assert.deepEqual(game.state.combatParty.map(c => c.currentHp), [0, survives ? 1 : 0]);
  });
}

test('personal shield overflow reaches HP and only absorbed damage becomes Mountain Force', t => {
  const { game, enemy, active, skill } = battle(t, ['goliath'], { characterPortraits: { goliath: 3 } });
  skill();
  const shield = game.state.shieldWeight;
  assert.ok(shield > 0);
  const hp = active().currentHp;
  const before = enemy.hp;
  flushSync(() => game.state.handlePlayerHit(enemy, shield + 125));
  assert.equal(game.state.shieldWeight, 0);
  assert.equal(active().currentHp, hp - 125);
  assert.equal(game.state.portraitCombatRef.current.goliathMountainForceRatio, shield / active().def);
  assert.equal(before - enemy.hp, Math.round(active().def * 1.6));
});

test('shield overflow passes through shared and personal layers before a fatal hit uses Revival', t => {
  const { game, active, skill, frames, setParty } = battle(t, ['maelis', 'brock'], {
    dungeonMode: true, dungeonRoomType: 'battle', dungeonBuffs: ['Aetheric Revival'],
  });
  skill();
  game.key('2');
  frames(15);
  skill();
  const shared = game.state.partyEffectsRef.current.shield?.currentHp ?? 0;
  const personal = game.state.shieldWeight;
  assert.ok(shared > 0 && personal > 0);
  setParty((c, i) => i === 1 ? { ...c, currentHp: 70 } : c);
  flushSync(() => {
    game.state.handlePlayerHit(null, shared + personal - 1);
    game.state.handlePlayerHit(null, 71);
    game.state.handlePlayerHit(null, 12);
  });
  assert.equal(game.state.partyEffectsRef.current.shield, null);
  assert.equal(game.state.shieldWeight, 0);
  assert.equal(active().currentHp, Math.round(active().maxHp / 2) - 12);
  assert.equal(game.state.characterDeathsRef.current, 0);
});

test('same-frame healing from a skill resolves before a projectile checks lethal damage', t => {
  const { game, active, frames, setParty } = battle(t, ['chloe']);
  setParty(c => ({ ...c, currentHp: 1 }));
  game.key('e');
  frames(4);
  assert.equal(active().currentHp, 1);
  game.state.bossProjectilesRef.current = [fireballHit(Math.round(active().maxHp * 0.05))];
  frames(1);
  assert.ok(active().skillCooldownRemaining > 0);
  assert.equal(active().currentHp, 1);
  assert.equal(game.state.isGameOver, false);
  assert.equal(game.state.characterDeathsRef.current, 0);
});

test('same-frame healing from shield reprisal counts before overflow reaches HP', t => {
  const { game, enemy, active, skill, setParty } = battle(t, ['goliath'], {
    dungeonMode: true, dungeonRoomType: 'battle', dungeonBuffs: ['Vampiric Grace'],
    characterPortraits: { goliath: 3 },
  });
  skill();
  setParty(c => ({ ...c, currentHp: 1 }));
  const before = enemy.hp;
  flushSync(() => game.state.handlePlayerHit(enemy, game.state.shieldWeight + 10));
  const heal = Math.round((before - enemy.hp) * 0.03);
  assert.ok(heal > 10);
  assert.equal(active().currentHp, 1 + heal - 10);
  assert.equal(game.state.isGameOver, false);
  assert.equal(game.state.characterDeathsRef.current, 0);
});

test('an absorbed shield breaks only once when two hits land in one frame', t => {
  const { game, enemy, active, skill } = battle(t, ['goliath'], { characterPortraits: { goliath: 3 } });
  skill();
  const [shield, hp, enemyHp] = [game.state.shieldWeight, active().currentHp, enemy.hp];
  flushSync(() => {
    game.state.handlePlayerHit(enemy, shield);
    game.state.handlePlayerHit(enemy, 10);
  });
  assert.equal(enemyHp - enemy.hp, Math.round(active().def * 1.6));
  assert.equal(active().currentHp, hp - 10);
});

test('replacing a magma shield with a stronger Geo shield cancels the old pulse', t => {
  const { game, enemy, skill, frames } = battle(t, ['ignis', 'goliath']);
  skill();
  const magma = game.state.shieldWeight;
  frames(15);
  game.key('2');
  enemy.activeElements = [];
  skill();
  assert.ok(game.state.shieldWeight > magma);
  const hp = enemy.hp;
  frames(140);
  assert.equal(enemy.hp, hp);
});

for (const hz of [30, 60, 90, 120, 144, 240]) {
  test(`Flora and Ignis tick at combat time across hero swaps and pause at ${hz} Hz`, t => {
    const { game, enemy, setParty, frames } = battle(t, ['flora', 'ignis']);
    setParty(c => ({ ...c, currentHp: 100 }));
    const [flora, ignis] = game.state.combatParty;
    enemy.x = 1600;
    game.key('e');
    frames(hz / 2, hz);
    game.key('2');
    enemy.x = 1100;
    game.key('e');
    frames(hz / 2, hz);
    const hp = enemy.hp;
    flushSync(() => game.state.setIsPaused(true));
    frames(2 * hz, hz);
    assert.equal(enemy.hp, hp);
    assert.deepEqual(game.state.combatParty.map(c => c.currentHp), [100, 100]);
    flushSync(() => game.state.setIsPaused(false));
    game.key('1');
    frames(hz, hz);
    assert.equal(enemy.hp, hp);
    frames(2 * hz, hz);
    assert.deepEqual(game.state.combatParty.map(c => c.currentHp),
      [flora, ignis].map(c => 100 + 3 * Math.round(c.maxHp * 0.02)));
    assert.equal(hp - enemy.hp, Math.round(ignis.atk * 0.2));
  });
}

test('a fireball spawned by a boss inside Maelis P5 keeps the 25% reduction through impact', t => {
  const { game, enemy, active, frames, charge } = battle(t, ['maelis'], { characterPortraits: { maelis: 5 } });
  Object.assign(enemy, { type: 'Boss', bossType: 'fire_dragon', phase: 1, attackCooldown: 0 });
  charge();
  game.key('q');
  const hp = active().currentHp;
  frames(8);
  assert.ok(game.state.bossProjectilesRef.current.some(p => 'ownerId' in p && p.ownerId === enemy.id));
  frames(25);
  assert.equal(hp - active().currentHp, 195);
});

test('a quick parry lasts long enough for a hit, then expires or consumes once', t => {
  let parries = 0;
  const game = mount(t, [hero('aurelia')], { onIncrementStat: (key: string) => { if (key === 'successfulParries') parries++; } });
  game.key('c');
  game.keyUp('c');
  game.step(40);
  assert.equal(game.state.isParrying, true);
  flushSync(() => { game.state.handlePlayerHit(null, 10); game.state.handlePlayerHit(null, 10); });
  assert.equal(parries, 1);
  assert.equal(game.state.isParrying, false);
  for (let i = 0; i < 70; i++) game.step(20);
  game.key('c');
  game.keyUp('c');
  for (let i = 0; i < 17; i++) game.step(20);
  assert.equal(game.state.isParrying, false);
});

test('repeat pause cannot resume and pausing clears held movement', t => {
  const game = mount(t, [hero('aurelia')]);
  game.key('w');
  game.key('p');
  game.key('p', true);
  assert.equal(game.state.isPaused, true);
  assert.equal(!!game.state.keyboardState.current.w, false);
  game.key('p');
  assert.equal(game.state.isPaused, false);
  assert.equal(game.state.countdownValue, 3);
});

test('perfect dodge presentation replaces old timers and is cleaned on battle reset', t => {
  const game = mount(t, [hero('aurelia')]);
  flushSync(() => game.state.triggerPerfectDodge());
  assert.equal(game.state.perfectDodgeFlash, true);
  assert.equal(game.pending(180), 1);
  game.state.perfectDodgeCooldownRef.current = 0;
  flushSync(() => game.state.triggerPerfectDodge());
  assert.equal(game.pending(180), 1);
  flushSync(() => game.state.resetCombatPolishState(true));
  assert.equal(game.pending(180), 0);
  assert.equal(game.state.perfectDodgeFlash, false);
});

test('a hidden battle pauses and clears inputs, including mid-countdown', t => {
  const game = mount(t, [hero('aurelia')]);
  game.key('d');
  flushSync(() => game.state.setCountdownValue(2));
  game.hide();
  assert.equal(game.state.isPaused, true);
  assert.equal(!!game.state.keyboardState.current.d, false);
  assert.equal(game.state.countdownValue, null);
});

test('pause is not available before deployment or over a victory screen', t => {
  const game = mount(t, [hero('aurelia')]);
  flushSync(() => game.state.setBattleStarted(false));
  game.key('Escape');
  assert.equal(game.state.isPaused, false);
  flushSync(() => { game.state.setBattleStarted(true); game.state.setStoryVictory(true); });
  game.key('p');
  assert.equal(game.state.isPaused, false);
});

test('a dead keyboard target neither takes control nor cancels the active attack', t => {
  const game = mount(t, [hero('aurelia'), hero('kaelen', 0, 100)]);
  game.key('j');
  game.key('2');
  game.key('q');
  assert.equal(game.state.activePartyIndex, 0);
  assert.equal(game.state.combatActionQueueRef.current.actions[0]?.characterId, 'aurelia');
  assert.equal(game.state.combatParty[1].ultimateEnergy, 100);
});

test('capped 144 Hz sprint drains exactly four seconds of stamina', t => {
  const game = mount(t, [hero('aurelia')], { fpsLimit: '60' });
  game.key('d');
  game.key('shift');
  for (let i = 0; i < 144 * 4; i++) game.step(1000 / 144);
  assert.ok(Math.abs(game.state.staminaRef.current - 40) < 1e-6);
});

test('uncapped 120 Hz fire patch deals twelve hits in five seconds', t => {
  const game = mount(t, [hero('aurelia', 2000)], { fpsLimit: 'none' });
  game.state.bossProjectilesRef.current = [
    { type: 'fire_patch', timer: 300, damage: 50, radius: 45, x: 1000, y: 1000 },
  ];
  for (let i = 0; i < 120 * 5; i++) game.step(1000 / 120);
  assert.equal(game.state.combatParty[0].currentHp, 1400);
});

const target = (hp: number) => ({
  id: 'target', name: 'target', type: 'Normal', hp, maxHp: hp, radius: 23, x: 1050, y: 1000,
  activeElements: [] as ElementType[], statusEffects: [],
});

test('Hydro after Anemo enables Eternal Vapor with its normal Sunny multiplier', t => {
  const game = mount(t, [hero('aurelia', 1000, 100), hero('kaelen', 1000, 100)]);
  const enemy = target(5000);
  game.state.enemiesRef.current = [enemy];
  const skill = createReactionContext('elemental-skill', true);
  flushSync(() => game.state.applySkillDamage(enemy, 100, 'Anemo', skill));
  flushSync(() => game.state.applySkillDamage(enemy, 100, 'Hydro', skill));
  game.key('z');
  assert.equal(enemy.hp, 5000 - 200 - 1100);
  assert.deepEqual(enemy.activeElements, []);
});

for (const [command, delay] of [['q', 750], ['z', 6800]] as const) {
  test(`a backgrounded ${command} keeps the remaining impact delay until combat resumes`, t => {
    const paid: number[] = [];
    const game = mount(t, [hero('aurelia', 1000, 100), hero('kaelen', 1000, 100)], {
      disableGameplayCutscenes: false, onEarnRewards: () => paid.push(1),
    });
    game.state.enemiesRef.current = [target(1)];
    game.key(command);
    assert.equal(game.pending(delay), 1);
    game.step(200);
    game.hide();
    assert.equal(game.state.isPaused, true);
    assert.equal(game.pending(delay), 0, 'no damage timer while hidden');
    game.step(30000);
    game.show();
    game.key('Escape');
    assert.equal(game.state.countdownValue, 3);
    game.second();
    game.second();
    assert.equal(game.pending(delay - 200), 0, 'no damage during countdown');
    game.second();
    game.fire(delay - 200);
    assert.deepEqual(paid, [1]);
    assert.equal(game.pending(delay - 200), 0);
  });

  test(`delayed ${command} impact awards a kill once to the current callback`, t => {
    const paid: string[] = [];
    const game = mount(t, [hero('aurelia', 1000, 100), hero('kaelen', 1000, 100)], {
      disableGameplayCutscenes: false, onEarnRewards: () => paid.push('previous'),
    });
    game.state.enemiesRef.current = [target(1)];
    game.key(command);
    game.render({ onEarnRewards: () => paid.push('current') });
    game.fire(delay);
    assert.deepEqual(paid, ['current']);
  });
}

test('a meteor cannot hurt or displace a perfect dodge, and the reward is paid once', t => {
  const game = mount(t, [hero('aurelia')]);
  game.state.playerRef.current.x = 960;
  game.state.bossProjectilesRef.current = [1, 12, 14].map(timer => ({
    type: 'meteor_warning', x: 1000, y: 1000, radius: 70, damage: 100, timer, maxTimer: 60,
  }));
  game.key(' ');
  for (let i = 0; i < 12; i++) game.step(1000 / 60);
  assert.equal(game.state.combatParty[0].currentHp, 1000);
  assert.equal(game.state.combatParty[0].ultimateEnergy, 10);
  assert.equal(game.state.playerRef.current.x, 1045);
  game.step(1000 / 30);
  assert.equal(game.state.combatParty[0].currentHp, 900);
});

test('simultaneous defeats record real points, with no future wave credited during the break', t => {
  const awards: number[] = [];
  const records: number[][] = [];
  const game = mount(t, [hero('aurelia')], {
    onUpdateWaveRecord: (_mode: string, wave: number, score: number) => records.push([wave, score]),
    onEarnRewards: (gems: number) => awards.push(gems),
  });
  const foes = Array.from({ length: 4 }, (_, i) => ({ ...trainingTarget(String(i)), hp: 1 }));
  game.state.enemiesRef.current = foes;
  const hit = createReactionContext('elemental-skill', true);
  flushSync(() => {
    for (const enemy of foes) game.state.applySkillDamage(enemy, 300, 'Pyro', hit);
  });
  for (let i = 0; i < 8; i++) game.step(20);
  assert.deepEqual(awards, [50, 50, 50, 50, 55]);
  assert.deepEqual(records.at(-1), [1, 400]);
  assert.equal(game.pending(2200), 1);
  game.fire(2200);
  assert.deepEqual(records.at(-1), [2, 400]);
});

for (const [roll, gems, mora, drops] of [
  [0.12, 225, 1100, 1],
  [0.50, 105, 13100, 1],
  [0.91, 105, 1100, 2],
] as const) {
  test(`wave receipt includes the actual carrier payout (roll ${roll}) once and resets for wave two`, t => {
    t.mock.method(Math, 'random', () => roll);
    const awarded: object[] = [];
    const paid = [0, 0, 0, 0];
    const game = mount(t, [hero('aurelia')], {
      onEarnRewards: (g: number, m: number, xp: number) => { paid[0] += g; paid[1] += m; paid[2] += xp; },
      onAddItems: (_key: string, count: number) => { paid[3] += count; },
      onAwardArtifact: (item: object) => awarded.push(item),
    });
    flushSync(() => game.state.setIsArtifactGrindMode(true));
    const carrier = { ...target(1), archetypeId: 'relic-carrier' };
    game.state.enemiesRef.current = [carrier];
    flushSync(() => game.state.applySkillDamage(carrier, 300, 'Pyro', createReactionContext('elemental-skill', true)));
    for (let n = 0; n < 5; n++) game.step(20);
    assert.deepEqual(paid, [gems, mora, 60, roll < 0.3 ? 2 : 1]);
    assert.equal(awarded.length, drops);
    assert.equal(game.state.waveClearMessage, `+${gems} Gems · +${mora} Mora · +60 XP · +${paid[3]} Hero's Wit`);
    assert.deepEqual(game.state.waveDrops.map(item => item.source), drops === 2 ? ['Relic', 'Grind'] : ['Grind']);
    assert.deepEqual(game.state.waveDrops.map(item => item.artifact), awarded);
    game.fire(2200);
    assert.equal(game.state.waveClearMessage, null);
    assert.equal(game.state.waveDrops.length, 0);
    game.state.enemiesRef.current = [{ hp: 0 }];
    game.step(20);
    game.step(20);
    assert.equal(game.state.waveClearMessage, "+70 Gems · +900 Mora · +60 XP · +1 Hero's Wit");
    assert.equal(game.state.waveDrops.length, 1);
    assert.equal(awarded.length, drops + 1);
  });
}

test('a burning boss pays the same one-time rewards as a direct kill', t => {
  const rewards: number[][] = [];
  const stats: string[] = [];
  const books: number[] = [];
  const { game, frames } = battle(t, ['marina'], {
    onEarnRewards: (...reward: number[]) => rewards.push(reward),
    onAddItems: (_type: string, amount: number) => books.push(amount),
    onIncrementStat: (stat: string) => stats.push(stat),
  });
  const boss = { ...trainingTarget(), name: 'Calamity Pyro Dragon', type: 'Boss', hp: 20, maxHp: 20, burningTicks: 2, burningTickDamage: 25 };
  game.state.enemiesRef.current = [boss, trainingTarget('survivor', 1450)];
  frames(10);
  assert.equal(boss.hp, 0);
  assert.deepEqual(rewards, [[500, 25000, 150]]);
  assert.deepEqual(books, [8]);
  assert.deepEqual(stats.filter(key => ['enemiesDefeated', 'bossesBeaten'].includes(key)), ['enemiesDefeated', 'bossesBeaten']);
});

test('Bloom splash pays once per spawn even after revival; dead hits do not cause extra reactions', t => {
  const awards: number[] = [];
  const stats: string[] = [];
  const { game, enemy } = battle(t, ['marina'], {
    onEarnRewards: (gems: number) => awards.push(gems),
    onIncrementStat: (stat: string) => stats.push(stat),
  });
  enemy.activeElements.push('Dendro');
  const splash = { ...trainingTarget('secondary', 1110), hp: 1 };
  game.state.enemiesRef.current.push(splash);
  const skill = createReactionContext('elemental-skill', true);
  flushSync(() => game.state.applySkillDamage(enemy, 100, 'Hydro', skill));
  assert.equal(splash.hp, 0);
  assert.deepEqual(awards, [50]);
  splash.activeElements.push('Dendro');
  flushSync(() => game.state.applySkillDamage(splash, 100, 'Hydro', skill));
  assert.equal(stats.filter(key => key === 'reactions').length, 1);
  splash.hp = 1;
  flushSync(() => game.state.applySkillDamage(splash, 100, 'Hydro', skill));
  assert.equal(splash.hp, 0);
  assert.deepEqual(awards, [50]);
  assert.equal(stats.filter(key => key === 'enemiesDefeated').length, 1);
});

for (const grind of [false, true]) {
  test(`wave transitions use current mode and reward callbacks, grind=${grind}`, t => {
    const records: number[] = [];
    const drops: number[] = [];
    const payments: number[] = [];
    const game = mount(t, [hero('aurelia')]);
    game.render({
      onEarnRewards: (gems: number) => payments.push(gems),
      onUpdateWaveRecord: (_mode: string, wave: number) => records.push(wave),
      onAwardArtifact: (item: { wave: number }) => drops.push(item.wave),
    });
    flushSync(() => { game.state.setIsArtifactGrindMode(grind); game.state.setCurrentWave(4); });
    for (let wave = 5; wave <= 10; wave++) {
      game.state.enemiesRef.current = [{ hp: 0 }];
      game.step(20);
      game.step(20);
      assert.equal(game.pending(2200), 1);
      game.fire(2200);
      assert.equal(game.state.enemiesRef.current.some(e => e.type === 'Boss'), wave % (grind ? 10 : 5) === 0);
    }
    assert.deepEqual(records, [5, 6, 7, 8, 9, 10]);
    assert.deepEqual(payments, [100, 115, 130, 145, 160, 175]);
    assert.deepEqual(drops, grind ? [4, 5, 6, 7, 8, 9] : []);
  });
}

test('a pending wave cannot unpause a battle or overwrite a replacement room', t => {
  const game = mount(t, [hero('aurelia')]);
  game.state.enemiesRef.current = [{ hp: 0 }];
  game.step(20);
  flushSync(() => game.state.setIsPaused(true));
  assert.equal(game.pending(2200), 0);
  flushSync(() => game.state.setIsPaused(false));
  assert.equal(game.pending(2200), 1);
  game.render({ dungeonMode: true, dungeonRoomType: 'battle', dungeonRoomIdx: 3 });
  assert.equal(game.pending(2200), 0);
});

for (const [first, second] of [['aurelia', 'kaelen'], ['maelis', 'veyra']]) {
  test(`${first} + ${second} preserve the unlock gate, pair cost and cutscene lock`, t => {
    const game = mount(t, [hero(first, 1000, 100), hero(second, 1000, 100), hero('lyra', 1000, 100)],
      { playerLevel: 39, disableGameplayCutscenes: false });
    game.state.enemiesRef.current = [trainingTarget()];
    game.key('z');
    assert.equal(game.pending(6800), 0);
    game.render({ playerLevel: 40 });
    game.key('z');
    assert.deepEqual(game.state.combatParty.map(c => c.ultimateEnergy), [0, 0, 100]);
    game.key('3');
    assert.equal(game.state.activePartyIndex, 0);
    assert.equal(game.pending(6800), 1);
    game.render({ dungeonMode: true, dungeonRoomType: 'battle' });
    assert.equal(game.pending(6800), 0);
  });
}

for (const mode of ['arena', 'grind', 'rogue']) for (const command of ['q', 'z']) {
  test(`wave boundary: ${mode} ${command} cannot spend energy on the last burn kill`, t => {
    const { game, enemy, charge, skill, frames } = battle(t, ['aurelia', 'kaelen'], {
      dungeonMode: mode === 'rogue', dungeonRoomType: 'battle',
    });
    if (mode === 'grind') flushSync(() => game.state.setIsArtifactGrindMode(true));
    charge();
    enemy.hp = enemy.maxHp = 880;
    skill();
    assert.ok(enemy.hp > 0);
    for (let i = 0; i < 100 && enemy.hp > 0; i++) frames(1);
    assert.equal(enemy.hp, 0);
    game.key(command);
    game.render({ characterEquippedWeapon: {} });
    frames(10);
    const gauges = () => game.state.combatParty.map(c => c.ultimateEnergy);
    assert.deepEqual(gauges(), [80, 80]);
    if (mode === 'rogue') {
      assert.equal(game.state.dungeonVictory, true);
    } else {
      game.fire(2200);
      assert.deepEqual(gauges(), [80, 80]);
      game.key(command);
      assert.deepEqual(gauges(), command === 'q' ? [0, 80] : [0, 0]);
    }
  });
}

for (const hz of [30, 60, 90, 120, 144, 240]) {
  test(`Seven-Anchor Dominion pulls for 75 combat frames, not redraws, at ${hz} Hz`, t => {
    const { game, frames, active } = battle(t, ['kaelen', 'aurelia']);
    game.render({ storyMode: true, storyStageId: '7-5', isHardMode: hz > 100 });
    const boss = game.state.enemiesRef.current.find(e => e.type === 'Boss');
    assert.ok(boss);
    const player = game.state.playerRef.current;
    const startX = player.x;
    Object.assign(boss, { x: startX + 750, y: player.y, hp: Math.floor(boss.hp * 0.23) });
    const hp = active().currentHp;
    frames(hz, hz);
    assert.ok(Math.abs(player.x - startX - 108) < 1e-6, `pulled ${player.x - startX}`);
    assert.equal(active().currentHp, hp);
    frames(Math.ceil(hz / 2), hz);
    assert.ok(Math.abs(player.x - startX - 135) < 1e-6, `total pull ${player.x - startX}`);
  });
}

for (const kind of ['boss', 'artillery']) {
  test(`Deep Freeze blocks new ${kind} attacks until thaw but not airborne projectiles`, t => {
    const { game, frames, active } = battle(t, ['kaelen', 'lyra']);
    if (kind === 'boss') {
      game.render({ storyMode: true, storyStageId: '2-5', isHardMode: true });
    } else {
      const gun = { ...trainingTarget('gun', 1120), archetypeId: 'artillery', archetypeState: { abilityCooldownFrames: 75 } };
      game.state.enemiesRef.current = [gun];
    }
    game.state.weatherRef.current = 'Sunny';
    const foe = game.state.enemiesRef.current[0] as ReturnType<typeof trainingTarget>;
    game.key('e');
    frames(24);
    game.key('2');
    game.key('e');
    frames(24);
    assert.ok(foe.isFrozen > 150);
    assert.equal(game.state.bossProjectilesRef.current.length, 0);
    const hp = active().currentHp;
    game.state.bossProjectilesRef.current.push({
      type: 'fireball', x: 1000, y: 1000, vx: 0, vy: 0, damage: 10, radius: 10, timer: 60, maxTimer: 60,
    });
    frames(1);
    assert.equal(active().currentHp, hp - 10);
    for (let i = 0; i < 210 && foe.isFrozen > 1; i++) {
      frames(1);
      assert.equal(game.state.bossProjectilesRef.current.length, 0, `new attack with ${foe.isFrozen} frames left`);
    }
    for (let i = 0; i < 130 && !game.state.bossProjectilesRef.current.length; i++) frames(1);
    assert.equal(foe.isFrozen, 0);
    assert.ok(game.state.bossProjectilesRef.current.length > 0);
  });
}

const graceRoom = {
  dungeonMode: true, dungeonRoomType: 'battle', dungeonBuffs: ['Vampiric Grace'],
  dungeonPartyHp: { aurelia: 100, kaelen: 100 },
};

test('Vampiric Grace heals the current hero from each burn tick after a swap', t => {
  const { game, enemy, active, frames, skill } = battle(t, ['aurelia', 'kaelen'], graceRoom);
  skill();
  const direct = enemy.maxHp - enemy.hp;
  assert.equal(active().currentHp, 100 + Math.round(direct * 0.03));
  game.key('2');
  frames(380);
  const tick = (enemy.maxHp - enemy.hp - direct) / 6;
  assert.ok(tick > 0);
  assert.equal(active().currentHp, 100 + 6 * Math.round(tick * 0.03));
  assert.equal(game.state.combatParty[0].currentHp, 100 + Math.round(direct * 0.03));
});

test('Vampiric Grace includes field and Bloom splash, not weather or overkill', t => {
  const { game, enemy, active, frames } = battle(t, ['kaelen'], graceRoom);
  const other = trainingTarget('splash', 1160);
  game.state.enemiesRef.current = [enemy, other];
  const hit = (amount: number, source: ReactionTriggerContext['source']) =>
    flushSync(() => game.state.applySkillDamage(enemy, amount, 'Hydro', createReactionContext(source, true)));
  hit(200, 'persistent-field');
  assert.equal(active().currentHp, 106);
  enemy.activeElements = ['Dendro'];
  const before = enemy.hp;
  hit(1000, 'elemental-skill');
  const bloom = before - enemy.hp;
  const splash = other.maxHp - other.hp;
  assert.ok(bloom > 0 && splash > 0);
  const healedHp = 106 + Math.round(bloom * 0.03) + Math.round(splash * 0.03);
  assert.equal(active().currentHp, healedHp);
  game.state.bossProjectilesRef.current.push({
    type: 'meteor_warning', source: 'weather_meteor', timer: 1, maxTimer: 60,
    x: other.x, y: other.y, radius: 40, damage: 500,
  });
  frames(8);
  assert.equal(other.maxHp - other.hp, splash + 600);
  assert.equal(active().currentHp, healedHp);
  enemy.hp = 1;
  hit(1000, 'normal-attack');
  assert.equal(active().currentHp, healedHp);
});

const withWeapon = (id: string, name: string) => ({
  characterEquippedWeapon: { [id]: 'w' },
  inventoryWeapons: [{ ...WEAPONS_DATABASE.find(w => w.name === name), id: 'w', level: 1 }],
});

for (const entry of ['start', 'manual', 'fallback']) {
  test(`Widsith on ${entry} entry, not on refresh or during lockout`, t => {
    const ids = entry === 'start' ? ['kaelen', 'aurelia'] : ['aurelia', 'kaelen'];
    const { game, enemy, active, frames } = battle(t, ids, withWeapon('kaelen', 'Widsith'), entry === 'start' ? 0.2 : 0.99);
    if (entry === 'manual') game.key('2');
    if (entry === 'fallback') flushSync(() => game.state.handlePlayerHit(null, active().maxHp * 2));
    assert.equal(active().id, 'kaelen');
    assert.equal(active().widsithBuffTimer, 600);
    assert.equal(active().widsithCooldown, 1800);
    const hit = () => {
      const before = enemy.hp;
      flushSync(() => game.state.applySkillDamage(enemy, 100, 'Hydro', createReactionContext('elemental-skill', true)));
      return before - enemy.hp;
    };
    assert.equal(hit(), entry === 'start' ? 130 : 124);
    frames(12);
    const cooldown = active().widsithCooldown;
    game.render({ characterEquippedWeapon: { kaelen: 'w' } });
    if (entry !== 'fallback') {
      game.key(entry === 'start' ? '2' : '1');
      game.key(entry === 'start' ? '1' : '2');
    }
    assert.equal(active().widsithCooldown, cooldown);
    assert.ok(cooldown! < 1800);
  });
}

test('Widsith expires after 10s and needs another entry after 30s, not a reward refresh', t => {
  const { game, enemy, frames, active } = battle(t, ['kaelen', 'aurelia'], withWeapon('kaelen', 'Widsith'));
  enemy.x = 1550;
  frames(300, 30);
  assert.equal(active().widsithBuffTimer, 0);
  assert.ok(Math.abs(active().widsithCooldown! - 1200) < 1e-6);
  game.key('2');
  game.key('1');
  assert.equal(active().widsithBuffTimer, 0);
  frames(600, 30);
  game.render({ characterEquippedWeapon: { kaelen: 'w' } });
  assert.equal(active().widsithCooldown, 0);
  assert.equal(active().widsithBuffTimer, 0);
  game.key('2');
  game.key('1');
  assert.equal(active().widsithBuffTimer, 600);
});

test('Crescent Pike multiplies the actual normal hit after a shard and expires after five seconds', t => {
  const { game, active, frames } = battle(t, ['flora', 'tessa'], withWeapon('flora', 'Crescent Pike'));
  const attack = () => {
    const foe = trainingTarget('normal', 1040);
    game.state.enemiesRef.current = [foe];
    game.key('j');
    frames(5);
    game.keyUp('j');
    return foe.maxHp - foe.hp;
  };
  const normal = attack();
  assert.ok(normal > 0);
  frames(40);
  game.key('2');
  const crystal = trainingTarget('crystal', 1000);
  crystal.activeElements = ['Hydro'];
  game.state.enemiesRef.current = [crystal];
  flushSync(() => game.state.applySkillDamage(crystal, 50, 'Geo', createReactionContext('elemental-skill', true)));
  game.key('1');
  frames(10);
  assert.ok(active().crescentPikeTimer! > 0);
  const boosted = attack();
  assert.ok(Math.abs(boosted - normal * 1.2) <= 1, `${normal} became ${boosted}`);
  frames(300);
  assert.equal(active().crescentPikeTimer, 0);
  assert.equal(attack(), normal);
});

for (const id of ['goliath', 'ignis', 'brock']) {
  test(`Enduring Rock scales ${id}'s new shield once, including portrait strength`, t => {
    const { game, active, skill } = battle(t, [...new Set([id, 'goliath', 'tessa'])], { characterPortraits: { goliath: 2 } });
    skill();
    const base = id === 'goliath' ? active().def * 4 * 1.2 : active().maxHp * (id === 'ignis' ? 0.1 : 0.06);
    assert.equal(game.state.shieldWeight, Math.round(base * 1.15));
  });
}

test('Enduring Rock grants damage while a shared shield protects the incoming hero, until it breaks', t => {
  const { game, skill } = battle(t, ['maelis', 'goliath', 'tessa']);
  skill();
  game.key('3');
  const hit = () => {
    const foe = trainingTarget();
    flushSync(() => game.state.applySkillDamage(foe, 100, 'Geo', createReactionContext('normal-attack', true)));
    return foe.maxHp - foe.hp;
  };
  assert.equal(game.state.shieldWeight, 0);
  assert.equal(hit(), 115);
  assert.equal(game.state.partyEffectsRef.current.shield?.currentHp, 1150);
  flushSync(() => game.state.handlePlayerHit(null, 1150));
  assert.equal(hit(), 100);
});

for (const [tier, cap] of [[0, 3000], [3, 4000]]) {
  test(`Enduring Rock boosts only new Heartwood grants up to the Maelis P${tier} cap`, t => {
    const { game, enemy, skill, setParty } = battle(t, ['maelis', 'tessa', 'goliath'], { characterPortraits: { maelis: tier } });
    enemy.x = 1550;
    for (let count = 1; count <= 4; count++) {
      setParty(c => ({ ...c, skillCooldownRemaining: 0 }));
      skill();
      assert.equal(game.state.partyEffectsRef.current.shield?.currentHp, Math.min(cap, count * 1150));
    }
  });
}

const siphon = (id: string, frames: number) => ({
  ...trainingTarget(id, 1300), archetypeId: 'siphon',
  archetypeState: { beamFrames: frames, abilityCooldownFrames: 300, stolenEnergy: 0 },
});

test('Siphon drains the skill gain credited on the same frame, even on a killing blow', t => {
  const { game, enemy, active, skill } = battle(t, ['aurelia']);
  const beam = siphon('beam', 5);
  enemy.hp = 1;
  game.state.enemiesRef.current = [enemy, beam];
  skill();
  game.render({ characterEquippedWeapon: {} });
  assert.equal(enemy.hp, 0);
  assert.ok(active().skillCooldownRemaining > 0);
  assert.equal(active().ultimateEnergy, 61.75);
  assert.equal(beam.archetypeState.stolenEnergy, 3.25);
  flushSync(() => game.state.applySkillDamage(beam, 100, 'Pyro', createReactionContext('normal-attack', true)));
  assert.equal(active().ultimateEnergy, 65);
});

test('Siphon simultaneous beams debit sequentially and cannot mint energy on break', t => {
  const { game, frames, active } = battle(t, ['aurelia']);
  const beams = [siphon('a', 1), siphon('b', 1)];
  game.state.enemiesRef.current = beams;
  frames(1);
  assert.equal(active().ultimateEnergy, 36.1);
  assert.deepEqual(beams.map(e => e.archetypeState.stolenEnergy), [2, 1.9]);
  flushSync(() => beams.forEach(e => game.state.applySkillDamage(e, 100, 'Pyro', createReactionContext('normal-attack', true))));
  assert.equal(active().ultimateEnergy, 40);
});

test('Siphon refunds the drained hero after a full-gauge replacement breaks the beam', t => {
  const { game, frames, charge, skill } = battle(t, ['aurelia', 'kaelen']);
  const beam = siphon('a', 1);
  game.state.enemiesRef.current = [beam];
  charge();
  frames(1);
  const gauges = () => game.state.combatParty.map(c => c.ultimateEnergy);
  assert.deepEqual(gauges(), [76, 80]);
  game.key('2');
  game.render({ characterEquippedWeapon: {} });
  skill();
  assert.equal(beam.archetypeState.beamFrames, 0);
  assert.deepEqual(gauges(), [80, 80]);
  game.key('z');
  assert.deepEqual(gauges(), [0, 0]);
});

test('Siphon returns stolen energy even when a nearby Bloom splash kills the channeler', t => {
  const { game, enemy, frames, charge } = battle(t, ['aurelia', 'kaelen']);
  const beam = siphon('a', 1);
  beam.hp = 10;
  enemy.x = 1250;
  enemy.activeElements = ['Dendro'];
  game.state.enemiesRef.current = [enemy, beam];
  charge();
  frames(1);
  assert.equal(beam.archetypeState.stolenEnergy, 4);
  game.key('2');
  flushSync(() => game.state.applySkillDamage(enemy, 100, 'Hydro', createReactionContext('elemental-skill', true)));
  assert.equal(beam.hp, 0);
  assert.deepEqual(game.state.combatParty.map(c => c.ultimateEnergy), [80, 80]);
  assert.equal(beam.archetypeState.stolenEnergy, 0);
});

test('Siphon returns each hero their own contribution when a long beam loses range', t => {
  const { game, frames } = battle(t, ['aurelia', 'kaelen']);
  const beam = siphon('a', 1);
  game.state.enemiesRef.current = [beam];
  frames(1);
  game.key('2');
  frames(300);
  const gauges = () => game.state.combatParty.map(c => c.ultimateEnergy);
  assert.deepEqual(gauges(), [38, 38]);
  beam.x = 1500;
  frames(1);
  assert.deepEqual(gauges(), [40, 40]);
  assert.equal(beam.archetypeState.stolenEnergy, 0);
});

const specialModes = ['endless-arena', 'artifact-grind', 'campaign', 'hard-campaign', 'character-story', 'rogue-ruins'] as const;
type SpecialMode = typeof specialModes[number];
const vaporPair = ['kaelen', 'aurelia'] as const;
const stormPair = ['maelis', 'veyra'] as const;
type SpecialPair = typeof vaporPair | typeof stormPair;

function pairedBattle(t: test.TestContext, mode: SpecialMode, pair: SpecialPair, tier: number, cinematic = false) {
  // Cooldown is measured by Date.now; follow-ups advance only on simulated combat frames.
  let wallMs = 100000;
  t.mock.method(Date, 'now', () => wallMs);
  const campaign = mode === 'campaign' || mode === 'hard-campaign';
  const story = mode === 'character-story';
  const arena = battle(t, [...pair], {
    characterPortraits: { [pair[0]]: tier, [pair[1]]: tier },
    storyMode: campaign || story, storyIsCharacterStory: story, isHardMode: mode === 'hard-campaign',
    storyStageId: story ? `char-${pair[0]}-3` : campaign ? '1-5' : '',
    storyAct: story ? 3 : undefined, storyCharacterName: story ? pair[0] : undefined,
    dungeonMode: mode === 'rogue-ruins', dungeonRoomType: mode === 'rogue-ruins' ? 'boss' : undefined,
    dungeonRoomIdx: 9, disableGameplayCutscenes: !cinematic,
  });
  const { game } = arena;
  // Re-enter after the harness's dummy setup so the selected mode actually spawns its enemies.
  flushSync(() => {
    game.state.setBattleStarted(false);
    game.state.setIsArtifactGrindMode(mode === 'artifact-grind');
  });
  flushSync(() => game.state.setBattleStarted(true));
  assert.equal(game.state.sessionContext.mode, campaign ? 'story-campaign' : mode);
  if (campaign) assert.equal(game.state.sessionContext.isHardMode, mode === 'hard-campaign');
  assert.ok(game.state.enemiesRef.current.length > 0);
  if (story || campaign || mode === 'rogue-ruins') assert.ok(game.state.enemiesRef.current.some(e => e.type === 'Boss'));
  game.state.weatherRef.current = 'Snow';
  const effects = () => game.state.specialUltimateEffectsRef.current;
  const hit = (enemy: ReturnType<typeof trainingTarget>, amount: number, source: ReactionTriggerContext['source'] = 'normal-attack') => {
    const before = enemy.hp;
    flushSync(() => game.state.applySkillDamage(enemy, amount, arena.active().element, createReactionContext(source, true)));
    return before - enemy.hp;
  };
  return { ...arena, effects, hit, elapseWall: (ms: number) => { wallMs += ms; } };
}

for (const mode of specialModes) for (const tier of [0, 6]) for (const pair of [vaporPair, stormPair]) {
  test(`paired rotation: ${mode} ${pair.join('+')} P${tier}, native spawn, lock and reverse cast`, t => {
    const { game, frames, active, charge, effects, elapseWall } = pairedBattle(t, mode, pair, tier);
    const foes = game.state.enemiesRef.current;
    const initial = foes.map(e => e.hp);
    charge();
    const firstDamage = active().atk * 5;
    game.key('z');
    assert.deepEqual(foes.map(e => e.hp), initial.map(hp => Math.max(0, hp - firstDamage)));
    assert.deepEqual(game.state.combatParty.map(c => c.ultimateEnergy), [0, 0]);
    const survivors = foes.filter(e => e.hp > 0).length;
    if (pair === vaporPair) assert.equal(Object.keys(effects().boilingPoint!.targets).length, survivors);
    else assert.equal(effects().livingStorm!.linkedTargetIds.length, Math.min(5, survivors));

    const next = trainingTarget('second-cast', 1650);
    game.state.enemiesRef.current.push(next);
    game.key('2');
    assert.equal(active().id, pair[1]);
    charge();
    elapseWall(59999);
    game.key('z');
    assert.equal(next.hp, next.maxHp);
    assert.ok(game.state.combatParty.every(c => c.ultimateEnergy === c.ultimateMaxEnergy));
    elapseWall(1);
    game.key('z');
    assert.equal(next.maxHp - next.hp, Math.round(active().atk * 5 * (tier === 6 ? 1.18 : 1)));
    assert.deepEqual(game.state.combatParty.map(c => c.ultimateEnergy), [0, 0]);
    if (pair === vaporPair) assert.equal(effects().boilingPoint!.targets[next.id].stacks, 0);
    else assert.equal(effects().livingStorm!.snapshotAtk, active().atk);

    // Finish the encounter with a fresh effect active. Only endless modes should advance.
    game.state.enemiesRef.current.forEach(e => { e.hp = 0; });
    frames(8);
    assert.deepEqual(effects(), { boilingPoint: null, livingStorm: null });
    if (mode === 'endless-arena' || mode === 'artifact-grind') {
      game.fire(2200);
      assert.equal(game.state.sessionContext.wave, 2);
      assert.ok(game.state.enemiesRef.current.some(e => e.hp > 0));
      game.key('1');
      charge();
      game.key('z');
      assert.equal(effects().livingStorm ?? effects().boilingPoint, null);
      elapseWall(60000);
      game.key('z');
      assert.equal(active().ultimateEnergy, 0);
      assert.ok(effects().livingStorm ?? effects().boilingPoint);
    } else {
      assert.equal(game.pending(2200), 0);
      assert.equal(game.state.storyVictory, mode !== 'rogue-ruins');
      assert.equal(game.state.dungeonVictory, mode === 'rogue-ruins');
    }
  });
}

// A distant, unlinked target's telegraph advances only on simulation ticks, not during hit-stop.
function combatClock(game: ReturnType<typeof mount>) {
  const clock = trainingTarget('clock', 1850);
  game.state.enemiesRef.current.push(clock);
  return (milliseconds: number) => {
    assert.equal(milliseconds % 50, 0);
    let spent = 0;
    for (let i = 0; spent < milliseconds && i < milliseconds / 50 + 20; i++) {
      const previous = clock.telegraphTimer;
      game.step(50);
      if (previous !== clock.telegraphTimer) spent += 50;
    }
    assert.equal(spent, milliseconds, 'battle clock stalled');
  };
}

for (const mode of specialModes) for (const tier of [0, 6]) {
  test(`Vapor Pressure: ${mode} P${tier}, survivor marks, burst, pull and late boss refresh`, t => {
    const { game, effects, active, charge, hit } = pairedBattle(t, mode, vaporPair, tier);
    const normal = trainingTarget('normal', 1450);
    const elite = { ...trainingTarget('elite', 1600), type: 'Elite' };
    const boss = { ...trainingTarget('boss', 1250), type: 'Boss' };
    const far = trainingTarget('far', 350);
    const weak = { ...trainingTarget('weak'), hp: 1 };
    const dead = { ...trainingTarget('dead'), hp: 0 };
    const living = [normal, elite, boss, far];
    game.state.enemiesRef.current = [dead, ...living, weak];
    charge();
    const atk = active().atk;
    game.key('z');
    for (const e of living) assert.equal(e.maxHp - e.hp, atk * 5);
    assert.equal(weak.hp, 0);
    assert.equal(dead.hp, 0);
    const pressure = () => effects().boilingPoint!;
    assert.deepEqual(Object.keys(pressure().targets), living.map(e => e.id));
    assert.equal(pressure().remainingDuration, 10);
    const advance = combatClock(game);
    game.key('2');
    assert.equal(active().id, 'aurelia');
    for (const source of ['reaction', 'environment', 'damage-over-time', 'persistent-field'] as const) hit(normal, 50, source);
    assert.equal(pressure().targets.normal.stacks, 0);
    for (const source of ['normal-attack', 'elemental-skill', 'elemental-burst', 'normal-attack'] as const) hit(normal, 100, source);
    assert.equal(pressure().targets.normal.stacks, 4);
    assert.equal(pressure().targets.elite.stacks, 0);
    hit(normal, 100);
    assert.equal(pressure().targets.normal.stacks, 0);
    const hp = normal.hp;
    // Isolate the pull from the impact displacement of the five direct hits.
    normal.x = 1450;
    elite.x = 1600;
    boss.x = 1250;
    far.x = 350;
    advance(50);
    assert.equal(hp - normal.hp, Math.round(atk * 1.5));
    assert.deepEqual([elite.x, boss.x, far.x], [1530, 1250, 350]);
    assert.equal(pressure().targets.normal.stacks, 0);

    advance(6950);
    const detonate = () => {
      for (let i = 0; i < 5; i++) hit(boss, 100);
      assert.equal(pressure().targets.boss.vulnerabilityRemaining, 4);
      assert.equal(pressure().targets.boss.stacks, 0);
    };
    detonate();
    advance(2000);
    assert.equal(pressure().targets.boss.vulnerabilityRemaining, 2);
    detonate();
    advance(1000);
    assert.equal(pressure().remainingDuration, 0);
    assert.equal(hit(boss, 100, 'environment'), 110);
    hit(boss, 100);
    assert.equal(pressure().targets.boss.stacks, 0);
    advance(2950);
    assert.equal(hit(boss, 100, 'environment'), 110);
    advance(50);
    assert.equal(effects().boilingPoint, null);
    assert.equal(hit(boss, 100, 'environment'), 100);
  });
}

for (const mode of specialModes) for (const tier of [0, 6]) {
  test(`Living Storm: ${mode} P${tier}, priority, throttled echoes, cap, roots and four strikes`, t => {
    const { game, active, effects, charge, hit } = pairedBattle(t, mode, stormPair, tier);
    const a = trainingTarget('a', 1200);
    const b = trainingTarget('b', 1300);
    const c = trainingTarget('c', 1400);
    const other = trainingTarget('unlinked', 1500);
    const elite = { ...trainingTarget('elite', 1650), type: 'Elite', defShredTimer: 0 };
    const boss = { ...trainingTarget('boss', 1750), type: 'Boss' };
    const weak = { ...trainingTarget('weak'), type: 'Boss', hp: 1 };
    const dead = { ...trainingTarget('dead'), type: 'Elite', hp: 0 };
    const living = [a, b, c, other, elite, boss];
    game.state.enemiesRef.current = [weak, dead, ...living];
    charge();
    const atk = active().atk;
    game.key('z');
    for (const e of living) assert.equal(e.maxHp - e.hp, atk * 5);
    assert.equal(weak.hp, 0);
    assert.equal(dead.hp, 0);
    const storm = () => effects().livingStorm!;
    assert.deepEqual(storm().linkedTargetIds, ['boss', 'elite', 'a', 'b', 'c']);
    assert.equal(storm().remainingDuration, 12);
    const advance = combatClock(game);
    game.key('2');
    assert.equal(active().id, 'veyra');
    for (const source of ['reaction', 'environment', 'damage-over-time', 'persistent-field'] as const) hit(a, 50, source);
    hit(other, 100);
    assert.equal(storm().echoCooldown, 0);
    boss.activeElements = ['Hydro'];
    const damage = hit(a, 500);
    assert.equal(damage, tier === 6 ? 590 : 500);
    assert.equal(storm().echoCooldown, 0.25);
    hit(b, 1000);
    const before = living.map(e => e.hp);
    advance(200);
    const echo = Math.round(damage * 0.2);
    assert.deepEqual(living.map((e, i) => before[i] - e.hp), [0, echo, echo, 0, echo, echo]);
    assert.deepEqual(boss.activeElements, ['Hydro']);
    const bossHp = boss.hp;
    hit(c, 200);
    advance(50);
    assert.equal(boss.hp, bossHp);
    assert.equal(storm().echoCooldown, 0);
    elite.defShredTimer = 30;
    hit(b, 10000);
    const capped = living.map(e => e.hp);
    advance(50);
    assert.deepEqual(living.map((e, i) => capped[i] - e.hp), [atk, 0, atk, 0, atk, atk]);
    elite.defShredTimer = 0;
    advance(2650);
    const root = (e: typeof a) => e.statusEffects.find(s => s.type === 'root');
    assert.ok(living.every(e => !root(e)));
    const pulseHp = boss.hp;
    const linkedHp = a.hp;
    a.speed = elite.speed = 1;
    const positions = [a.x, elite.x];
    advance(50);
    assert.equal(root(a)?.duration, 1.2);
    assert.equal(root(elite)?.duration, 0.7);
    assert.ok(!root(boss) && !root(other));
    assert.deepEqual([a.x, elite.x], positions);
    const strike = Math.round(atk * 0.75);
    assert.equal(pulseHp - boss.hp, strike);
    advance(700);
    assert.ok(!root(elite) && root(a));
    assert.ok(elite.x < positions[1]);
    assert.equal(a.x, positions[0]);
    advance(500);
    assert.ok(!root(a) && a.x < positions[0]);
    a.speed = elite.speed = 0;
    advance(1800);
    assert.equal(pulseHp - boss.hp, strike * 2);
    advance(3000);
    assert.equal(pulseHp - boss.hp, strike * 3);
    advance(3000);
    assert.equal(pulseHp - boss.hp, strike * 4);
    assert.equal(effects().livingStorm, null);
    assert.equal(a.hp, linkedHp, 'no recursive echo from boss strikes');
    assert.deepEqual(boss.activeElements, ['Hydro']);
    hit(b, 10000);
    advance(1500);
    assert.equal(pulseHp - boss.hp, strike * 4);
    assert.ok(living.every(e => !root(e)));
  });
}

for (const tier of [0, 6]) {
  test(`Vapor inputs P${tier}: cinematic Charted opener, Searing Brand and four normals`, t => {
    const { game, charge, frames, effects, skill, active } = pairedBattle(t, 'hard-campaign', vaporPair, tier, true);
    const marked = trainingTarget('marked');
    game.state.enemiesRef.current = [marked];
    const kaelenAtk = active().atk;
    skill();
    const plain = trainingTarget('plain', 1650);
    plain.activeElements = ['Hydro'];
    game.state.enemiesRef.current.push(plain);
    charge();
    game.key('2');
    const before = marked.hp;
    game.key('z');
    game.key('1');
    assert.equal(active().id, 'aurelia');
    game.fire(2200);
    game.fire(4800);
    assert.equal(marked.hp, before);
    assert.equal(effects().boilingPoint, null);
    game.fire(6800);
    assert.equal(before - marked.hp - (plain.maxHp - plain.hp), tier ? Math.round(kaelenAtk * 1.1) : 0);
    const stacks = () => effects().boilingPoint!.targets.marked.stacks;
    assert.equal(stacks(), 0);
    game.fire(10000);
    frames(8);
    skill();
    frames(20);
    assert.equal(stacks(), 1);
    for (const expected of [2, 3, 4, 0]) {
      marked.x = 1045;
      game.key('j');
      frames(24);
      assert.equal(stacks(), expected);
    }
    assert.equal(Boolean(game.state.portraitCombatRef.current.aureliaRuptureCooldowns.marked), tier === 6);
    assert.equal(effects().boilingPoint!.targets.plain.stacks, 0);
  });

  test(`Storm inputs P${tier}: field reactions, Dominion and prism bolts cannot recursively echo`, t => {
    const { game, charge, frames, effects } = pairedBattle(t, 'rogue-ruins', stormPair, tier);
    const near = trainingTarget('near');
    const far = trainingTarget('far', 1850);
    const targets = [near, trainingTarget('left', 690), trainingTarget('right', 1300)];
    for (const e of targets) e.activeElements.push('Dendro');
    game.state.enemiesRef.current = [...targets, far];
    charge();
    game.key('q');
    charge();
    game.key('z');
    assert.equal(game.state.portraitCombatRef.current.maelisReactionBuffDuration, tier ? 5 : 0);
    assert.equal(effects().livingStorm!.echoCooldown, 0);
    game.key('2');
    charge();
    game.key('q');
    frames(26);
    const echoes: number[] = [];
    const attacks: number[] = [];
    for (let i = 0; i < 3; i++) {
      near.x = 1045;
      const hp = near.hp;
      const farHp = far.hp;
      game.key('j');
      frames(22);
      attacks.push(hp - near.hp);
      echoes.push(farHp - far.hp);
    }
    assert.ok(echoes[0] > 0);
    assert.deepEqual(echoes, Array(3).fill(Math.round(attacks[0] * 0.2)));
    assert.equal(attacks[2] > attacks[0], tier === 6);
  });
}

test('Vapor regression: a lethal fifth-stack burst still pulls nearby survivors', t => {
  const { game, active, charge, hit, frames } = pairedBattle(t, 'endless-arena', vaporPair, 0);
  const center = { ...trainingTarget('center', 1450), hp: active().atk * 5 + 501 };
  const normal = trainingTarget('normal', 1300);
  const elite = { ...trainingTarget('elite', 1600), type: 'Elite' };
  game.state.enemiesRef.current = [center, normal, elite];
  charge();
  game.key('z');
  for (let i = 0; i < 5; i++) hit(center, 100);
  assert.equal(center.hp, 1, 'the queued burst, not the triggering hit, must kill this target');
  center.x = 1450;
  normal.x = 1300;
  elite.x = 1600;
  frames(1);
  assert.equal(center.hp, 0);
  assert.deepEqual([normal.x, elite.x], [1370, 1530]);
});

test('Storm regression: movement stops for the full 1.2s and 0.7s at 60 Hz', t => {
  const { game, effects, charge, frames } = pairedBattle(t, 'artifact-grind', stormPair, 6);
  const normal = { ...trainingTarget('normal', 1450), speed: 1 };
  const elite = { ...trainingTarget('elite', 1750), type: 'Elite', speed: 1 };
  game.state.enemiesRef.current = [normal, elite];
  charge();
  game.key('z');
  const held = [0, 0];
  const remaining = () => effects().livingStorm!.remainingDuration;
  for (let i = 0; i < 280 && remaining() > 7.5; i++) {
    const time = remaining();
    const positions = [normal.x, elite.x];
    frames(1);
    if (remaining() === time) continue; // Exclude hit-stop, including that of the opener.
    if (normal.x === positions[0]) held[0]++;
    if (elite.x === positions[1]) held[1]++;
  }
  assert.ok(remaining() <= 7.5);
  assert.deepEqual(held, [72, 42]);
});
