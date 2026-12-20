import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const inventorySource = readFileSync(join(testDir, 'components', 'InventoryManager.tsx'), 'utf8');
const appSource = readFileSync(join(testDir, 'App.tsx'), 'utf8');

assert.doesNotMatch(
  inventorySource,
  /Elemental Reaction Matrix Cheat Sheet|Reaction Cheat Sheet|ElementalReactionsModal/,
  'Forge tab should not render reaction cheat sheet UI',
);
assert.doesNotMatch(
  inventorySource,
  /Squadron Quest ledger|activeQuestTab|setActiveQuestTab/,
  'Forge tab should not render the embedded quest ledger',
);
assert.match(
  inventorySource,
  /menu-tab-rail [^"]*grid-cols-2 min-\[500px\]:grid-cols-4 lg:grid-cols-2/,
  'Forge tabs use two columns in narrow panels and a single row on landscape phones',
);
assert.doesNotMatch(inventorySource, /tabContainerRef|addEventListener\('wheel'/);

const partyStart = appSource.indexOf("{activeScreen === 'party'");
const partyEnd = appSource.indexOf("{activeScreen === 'story'", partyStart);
assert.notEqual(partyStart, -1, 'party setup block should exist');
assert.notEqual(partyEnd, -1, 'party setup block should have a stable end marker');

const partyBlock = appSource.slice(partyStart, partyEnd);
const filterStart = partyBlock.indexOf('id="party-filter-panel"');
const damageSkinIndex = partyBlock.indexOf('Equipped Damage Skin');
const searchIndex = partyBlock.indexOf("placeholder={t('search_placeholder', language)}");
const unequipIndex = partyBlock.indexOf('Unequip All Heroes From Party');

assert.notEqual(filterStart, -1, 'party setup filters should still render');
assert.notEqual(damageSkinIndex, -1, 'damage skin selector should still render');
assert.notEqual(searchIndex, -1, 'party setup search should still render');
assert.notEqual(unequipIndex, -1, 'unequip-all button should still render');
assert.ok(
  searchIndex > damageSkinIndex,
  'party setup search should be below the damage skin selector',
);
assert.ok(
  searchIndex < unequipIndex,
  'party setup search should be above the unequip-all button',
);
assert.ok(
  filterStart > partyBlock.indexOf('aria-controls="party-filter-panel"') && filterStart > searchIndex &&
    filterStart < partyBlock.indexOf('className="roster-grid"'),
  'party filters should open below the search tools and above the hero grid',
);

console.log('forge cleanup and party search layout ok');
