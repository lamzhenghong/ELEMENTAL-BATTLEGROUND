import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { createInitialSaveState, normalizeLoadedSaveState } from './save/gameSave';
import type { Artifact, SaveState } from './types';
import * as artifactFusion from './utils/artifactFusion';
import * as equipmentRules from './utils/equipmentRules';
import { getStandardFiveStarCharacters } from './utils/limitedBanners';
import { applyTeamBuild, captureTeamBuild, previewTeamBuild } from './utils/teamBuilds';
import { checkQuestProgress } from './utils/questProgress';
import { applyQuestClaims } from './utils/questRewards';
import { recordGrantEarnings } from './utils/economyGrants';
import { tryLevelUpCharacter } from './utils/characterProgression';
import { creditMaterial } from './utils/materialInventory';
import { DUPLICATE_HERO_REWARD } from './utils/gachaEconomy';
import { advancePlayerExperience } from './utils/playerProgression';
import { unlockNextPortraitTier } from './utils/portraitEffects';
import { PLAYABLE_CHARACTERS } from './data/characters';
import { getShopForOffer, getShopHour, refreshShopForHour } from './utils/shopRotation';

// Exercise the actual callbacks with a synchronous save queue, without booting the app.
function handlers(path: string, names: string[]) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.ES2022, true);
  const statements = file.statements.filter(ts.isFunctionDeclaration)
    .flatMap(fn => fn.body?.statements.filter(ts.isVariableStatement) ?? [])
    .filter(stmt => stmt.declarationList.declarations.some(d => names.includes(d.name.getText(file))));
  assert.equal(statements.length, names.length);
  const body = statements.map(stmt => stmt.getText(file)).join('\n') + '\nreturn { ' + names.join(', ') + ' };';
  const js = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return (deps: Record<string, unknown>) => compileFunction(js, Object.keys(deps))(...Object.values(deps));
}

const app = handlers('./App.tsx', [
  'handleModifyCurrencies', 'handleUnlockCharacter', 'handleLogPulls', 'handleClaimLoginReward', 'commitQuestRewards',
  'handleEquipWeapon', 'handleFuseArtifacts', 'handleDeleteArtifact',
]);
const shop = handlers('./components/GemsShop.tsx', ['handlePurchase']);
const noop = () => {};
function game(save = createInitialSaveState()) {
  const update = (fn: (prev: SaveState) => SaveState) => { save = fn(save); };
  const callbacks = app({
    ...equipmentRules, ...artifactFusion, getStandardFiveStarCharacters,
    showInGameAlert: noop, AetheriaAudioEngine: { playWaveClear: noop },
    triggerSaveUpdate: update, checkQuestProgress, applyQuestClaims, unlockNextPortraitTier, recordGrantEarnings, creditMaterial, DUPLICATE_HERO_REWARD, advancePlayerExperience,
    PLAYABLE_CHARACTERS, saveState: save, setPullHistory: noop, createRewardRevealEvent: noop,
    enqueueRewardReveal: noop, beginRewardTransaction: () => ({}),
  });
  const purchase = (id: string, materialId: string, materialCount: number) => {
    const hour = getShopHour();
    shop({
      currentHourBlock: hour, getShopHour, getShopForOffer, stock: refreshShopForHour(save, hour),
      saveState: save, onUpdateSaveState: update, pendingPurchasesRef: { current: new Map() },
      onShowAlert: noop, AetheriaAudioEngine: { playClick: noop },
    }).handlePurchase({ id, type: 'material', price: materialId === 'wit_exp' ? 250 : 150, name: 'Bundle', materialId, materialCount });
  };
  return { ...callbacks, purchase, update, state: () => save };
}

test('summoning another archer preserves the upgraded bow; manual equip and loadout transfers still work', () => {
  const save = createInitialSaveState();
  const bow = save.inventoryWeapons.find(w => w.id === 'start_w_3')!;
  Object.assign(bow, { level: 6, baseAtk: 25 });
  const build = captureTeamBuild(save, 'Marina', 'bow');
  save.savedTeamBuilds = [build];
  const g = game(save);
  g.handleUnlockCharacter('stella');
  const recruited = normalizeLoadedSaveState(g.state());
  assert.ok(recruited.unlockedCharacterIds.includes('stella'));
  assert.deepEqual(recruited.characterEquippedWeapon, { marina: bow.id });
  assert.equal(recruited.inventoryWeapons.find(w => w.id === bow.id)!.level, 6);
  g.handleEquipWeapon('stella', bow.id);
  const moved = normalizeLoadedSaveState(g.state());
  assert.deepEqual(moved.characterEquippedWeapon, { stella: bow.id });
  assert.deepEqual(moved.savedTeamBuilds, [build]);
  assert.deepEqual(applyTeamBuild(moved, build, true).characterEquippedWeapon, { marina: bow.id });
});

test('weapon assignment rejects wrong types, missing gear and locked heroes', () => {
  const save = createInitialSaveState();
  const g = game(save);
  for (const [hero, weapon] of [['marina', 'start_w_1'], ['marina', 'missing'], ['stella', 'start_w_3']]) {
    g.handleEquipWeapon(hero, weapon);
    assert.equal(g.state(), save);
  }
});

for (const [day, id] of [[1, 'verdant'], [7, 'zephyr']] as const) {
  test(`day ${day} recruits ${id} without moving Marina's bow`, () => {
    const save = createInitialSaveState();
    save.unlockedCharacterIds = PLAYABLE_CHARACTERS.filter(c => c.id !== id).map(c => c.id);
    save.unlockedDaysCount = day;
    save.loginRewardClaimedDays = Array.from({ length: day - 1 }, (_, i) => i + 1);
    const g = game(save);
    g.handleClaimLoginReward(day);
    const claimed = normalizeLoadedSaveState(g.state());
    assert.ok(claimed.unlockedCharacterIds.includes(id));
    assert.ok(claimed.loginRewardClaimedDays!.includes(day));
    assert.deepEqual(claimed.characterEquippedWeapon, { marina: 'start_w_3' });
  });
}

test('the Ignis quest leaves an assigned claymore alone and only equips an available starter', () => {
  for (const status of ['assigned', 'free', 'missing']) {
    const save = createInitialSaveState();
    save.unlockedCharacterIds.push('varek');
    if (status === 'assigned') save.characterEquippedWeapon.varek = 'start_w_2';
    if (status === 'missing') save.inventoryWeapons = save.inventoryWeapons.filter(w => w.id !== 'start_w_2');
    const quest = save.activeQuests.find(q => q.id === 'story_q_2')!;
    quest.completed = true;
    const paid = game(save).commitQuestRewards(save, [quest], {}, false);
    assert.ok(paid.unlockedCharacterIds.includes('ignis'));
    assert.equal(paid.characterEquippedWeapon.varek, status === 'assigned' ? 'start_w_2' : undefined);
    assert.equal(paid.characterEquippedWeapon.ignis, status === 'free' ? 'start_w_2' : undefined);
  }
});

function fusionFixture() {
  const save = createInitialSaveState();
  const helmets: Artifact[] = ['saved', 'a', 'b', 'selected'].map(id => ({
    id, slot: 'helmet', set: 'Vanguard', name: "Vanguard's Steel Visor", rarity: 3,
  }));
  save.inventoryArtifacts = helmets;
  const first = captureTeamBuild(save, 'No gear', 'first');
  save.characterEquippedArtifacts = { marina: { helmet: 'saved' } };
  const second = captureTeamBuild(save, 'Armored', 'second');
  save.characterEquippedArtifacts = {};
  save.savedTeamBuilds = [first, second];
  return { save, helmets, selected: helmets[3], upgraded: artifactFusion.createFusedArtifact(helmets[3], 'new') };
}

test('fusion skips unequipped saved gear before limiting materials, and both builds survive reload', () => {
  const { save, helmets, selected } = fusionFixture();
  const reservedIds = artifactFusion.getSavedBuildArtifactIds(save.savedTeamBuilds);
  const request = artifactFusion.createArtifactFusionRequest({
    artifact: selected, reservedIds, hasFuseHandler: true, fusedArtifactId: 'new',
    fusionArtifacts: artifactFusion.getEligibleFusionArtifacts(helmets, selected, reservedIds),
    mora: save.mora, aetherGems: save.aetherGems,
  });
  assert.ok(request);
  assert.deepEqual(request.consumeArtifactIds, ['selected', 'a', 'b']);
  const g = game(save);
  assert.ok(g.handleFuseArtifacts(request.consumeArtifactIds, request.upgradedArtifact, request.costMora, request.costGems).success);
  const fused = normalizeLoadedSaveState(JSON.parse(JSON.stringify(g.state())));
  assert.deepEqual(fused.inventoryArtifacts!.map(a => a.id), ['saved', 'new']);
  assert.equal(fused.mora, save.mora - 10000);
  assert.equal(fused.aetherGems, save.aetherGems - 1000);
  assert.deepEqual(fused.savedTeamBuilds, save.savedTeamBuilds);
  for (const build of fused.savedTeamBuilds!) assert.deepEqual(previewTeamBuild(fused, build).issues, []);
  const applied = applyTeamBuild(fused, fused.savedTeamBuilds![1], true);
  assert.equal(applied.characterEquippedArtifacts!.marina.helmet, 'saved');
});

test('Forge excludes gear from every saved team and only releases a piece after its last reference is gone', () => {
  const { save, helmets, selected } = fusionFixture();
  const [, second] = save.savedTeamBuilds!;
  save.characterEquippedArtifacts = { marina: { helmet: 'a' } };
  const third = captureTeamBuild(save, 'Spare', 'third');
  const reservedIds = artifactFusion.getSavedBuildArtifactIds([second, third, { ...second, id: 'copy' }]);
  const options = { reservedIds, mora: save.mora, aetherGems: save.aetherGems, hasFuseHandler: true };
  const blocked = artifactFusion.getArtifactFusionAvailability({ ...options, artifact: helmets[0], matchingArtifactCount: 3 });
  assert.equal(blocked.canFuse, false);
  assert.match(blocked.blockReason, /saved team/i);
  assert.deepEqual(artifactFusion.getEligibleFusionArtifacts(helmets, helmets[0], reservedIds), []);
  assert.deepEqual(artifactFusion.getEligibleFusionArtifacts(helmets, selected, reservedIds).map(a => a.id), ['selected', 'b']);
  assert.equal(artifactFusion.createArtifactFusionRequest({
    ...options, artifact: selected, fusionArtifacts: [selected, helmets[0], helmets[2]], fusedArtifactId: 'blocked',
  }), null);
  const remaining = artifactFusion.getSavedBuildArtifactIds([third]);
  assert.deepEqual(artifactFusion.getEligibleFusionArtifacts(helmets, selected, remaining).map(a => a.id), ['selected', 'saved', 'b']);
});

test('fusion rejects a saved piece as either the selected item or an extra without charging', () => {
  const { save, upgraded } = fusionFixture();
  const g = game(save);
  for (const ids of [['saved', 'a', 'b'], ['selected', 'a', 'saved']]) {
    assert.equal(g.handleFuseArtifacts(ids, upgraded, 10000, 1000).success, false);
    assert.equal(g.state(), save);
  }
});

test('fusion rechecks the latest saved builds inside the queued update', () => {
  const { save, upgraded } = fusionFixture();
  const g = game({ ...save, savedTeamBuilds: [] });
  g.update(() => save);
  g.handleFuseArtifacts(['selected', 'a', 'saved'], upgraded, 10000, 1000);
  assert.equal(g.state(), save);
});

test('salvage cannot remove locked, equipped or saved-team artifacts', () => {
  const { save, helmets } = fusionFixture();
  helmets[1].isLocked = true;
  save.characterEquippedArtifacts = { marina: { helmet: 'b' } };
  const g = game(save);
  for (const id of ['saved', 'a', 'b', 'missing']) {
    assert.equal(g.handleDeleteArtifact(id), false);
    assert.equal(g.state(), save);
  }
  assert.equal(g.handleDeleteArtifact('selected'), true);
  assert.deepEqual(g.state().inventoryArtifacts?.map(a => a.id), ['saved', 'a', 'b']);
  assert.deepEqual(g.state().savedTeamBuilds, save.savedTeamBuilds);
});

test('salvage rechecks a newly protected artifact in the save updater', () => {
  const { save } = fusionFixture();
  const g = game({ ...save, savedTeamBuilds: [] });
  g.update(() => save);
  g.handleDeleteArtifact('saved');
  assert.equal(g.state(), save);
});

test('a duplicate summon crosses a Mora threshold immediately, even at portrait cap', () => {
  const save = createInitialSaveState();
  save.mora = 48000;
  save.characterPortraits = { marina: 6 };
  const g = game(save);
  g.handleUnlockCharacter('marina');
  const after = g.state() as SaveState;
  assert.equal(after.mora, 50000);
  assert.equal(after.activeQuests.find(q => q.id === 'normal_22')!.completed, true);
  assert.equal(after.stats.totalMoraEarned, 32000);
  assert.equal(after.characterPortraits!.marina, 6);
  assert.equal(after.inventoryItems[0].count, 40);
  assert.deepEqual(normalizeLoadedSaveState(after).stats, after.stats);
});

test('sequential combat earnings carry XP and grant each level reward once', () => {
  const save = createInitialSaveState();
  save.playerExp = 90;
  const g = game(save);
  g.handleModifyCurrencies(5, 10, 15);
  g.handleModifyCurrencies(10, 20, 205);
  const after = g.state() as SaveState;
  assert.equal(after.playerLevel, 3);
  assert.equal(after.playerExp, 10);
  assert.equal(after.playerExpMax, 300);
  assert.equal(after.aetherGems, 2615);
  assert.equal(after.mora, 42530);
  assert.equal(after.stats.totalGemsEarned, after.aetherGems);
  assert.equal(after.stats.totalMoraEarned, after.mora);
});

test('only logged results count toward summon quests and lifetime pulls; spending is not a pull', () => {
  const save = createInitialSaveState();
  save.stats.totalPulls = 103;
  const g = game(save);
  const progress = () => (g.state() as SaveState).activeQuests.find(q => q.type === 'gacha_pull' && q.targetValue === 100)!;
  g.handleModifyCurrencies(-1440, 0);
  assert.equal(progress().currentValue, 0);
  const item = { name: 'Marina', rarity: 4 };
  g.handleLogPulls(Array(10).fill(item));
  g.handleModifyCurrencies(-160, 0);
  g.handleLogPulls([item]);
  g.handleModifyCurrencies(0, 20000);
  assert.equal(g.state().aetherGems, 0);
  assert.equal(g.state().stats.totalPulls, 114);
  assert.equal(progress().currentValue, 11);
  assert.equal(g.state().stats.totalMoraEarned, 50000);
});

test('login currency totals only include accepted claims and survive reload', () => {
  const save = createInitialSaveState();
  save.loginRewardClaimedDays = [1, 2];
  save.unlockedDaysCount = 6;
  save.stats.totalGemsEarned = 0;
  save.stats.totalMoraEarned = 0;
  const g = game(save);
  for (const day of [4, 3, 3, 4, 5, 5, 6, 6]) g.handleClaimLoginReward(day);
  const paid = normalizeLoadedSaveState(g.state());
  assert.deepEqual(paid.loginRewardClaimedDays, [1, 2, 3, 4, 5, 6]);
  assert.equal(paid.aetherGems, 9600);
  assert.equal(paid.mora, 100000);
  assert.equal(paid.stats.totalGemsEarned, 8000);
  assert.equal(paid.stats.totalMoraEarned, 70000);
});

test('quest totals include duplicate compensation and cannot be credited twice', () => {
  const save = createInitialSaveState();
  save.unlockedCharacterIds.push('ignis');
  const q = save.activeQuests.find(q => q.id === 'story_q_2')!;
  q.completed = true;
  const g = game(save);
  const paid = g.commitQuestRewards(save, [q, q], {}, true);
  assert.equal(paid.stats.totalGemsEarned, 1600 + 1600);
  assert.equal(paid.stats.totalMoraEarned, 30000 + 52000);
  assert.equal(g.commitQuestRewards(paid, [q], {}, false), paid);
});

test('a repaired stack is purchasable once; no charge or sold flag for an undeliverable item', () => {
  for (const id of ['wit_exp', 'ore_exp']) {
    const save = createInitialSaveState();
    save.inventoryItems = save.inventoryItems.filter(item => item.id !== id);
    const missing = game(save);
    missing.purchase('slot', id, 5);
    assert.equal(missing.state(), save);
    const g = game(normalizeLoadedSaveState(save));
    g.purchase('invalid', id, 0);
    g.purchase('slot', id, 5);
    g.purchase('slot', id, 5);
    const paid = normalizeLoadedSaveState(g.state());
    assert.equal(paid.aetherGems, id === 'wit_exp' ? 1350 : 1450);
    assert.deepEqual(paid.purchasedShopItemIds, ['slot']);
    assert.equal(paid.inventoryItems.find(item => item.id === id)!.count, 5);
  }
});

test('two purchased spore bundles restore level 50 progression without restoring starter supplies', () => {
  const save = normalizeLoadedSaveState({
    inventoryItems: [], characterLevels: { marina: 50 }, mora: 40000, aetherGems: 300,
  });
  const g = game(save);
  g.purchase('first', 'ore_exp', 5);
  assert.equal(tryLevelUpCharacter(g.state(), 'marina'), g.state());
  g.purchase('second', 'ore_exp', 5);
  const paid = normalizeLoadedSaveState(g.state());
  const leveled = normalizeLoadedSaveState(tryLevelUpCharacter(paid, 'marina'));
  assert.equal(leveled.characterLevels.marina, 51);
  assert.equal(leveled.mora, 0);
  assert.equal(leveled.aetherGems, 0);
  assert.deepEqual(leveled.inventoryItems.map(item => item.count), [0, 0]);
  assert.deepEqual(leveled.purchasedShopItemIds, ['first', 'second']);
});
