import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const arenaPath = path.resolve(process.cwd(), 'src/components/CombatArena.tsx');
const arenaSource = fs.readFileSync(arenaPath, 'utf8');

test('enemy deaths never spawn shield cores in shared combat modes', () => {
  const deathHookStart = arenaSource.indexOf('const subtractEnemyHp =');
  const deathHookEnd = arenaSource.indexOf('const applySkillDamage =', deathHookStart);
  assert.ok(deathHookStart >= 0 && deathHookEnd > deathHookStart);
  const enemyDeathRewards = arenaSource.slice(deathHookStart, deathHookEnd);
  assert.match(enemyDeathRewards, /onIncrementStat\('enemiesDefeated'\)/);
  assert.match(enemyDeathRewards, /awardCombatRewards/);
  assert.doesNotMatch(enemyDeathRewards, /new CrystalShard\s*\(/);
  assert.doesNotMatch(enemyDeathRewards, /shield shards? on enemy death/i);
});

test('Geo Crystallize remains the only combat shard source', () => {
  const shardSpawns = arenaSource.match(/new CrystalShard\s*\(/g) ?? [];

  assert.equal(shardSpawns.length, 1);
  assert.match(arenaSource, /Geo \+ any Element = Crystallize drops/);
});
