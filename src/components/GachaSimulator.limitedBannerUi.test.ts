import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const testDir = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(testDir, 'GachaSimulator.tsx'), 'utf8');

assert.match(source, /Switch Featured Characters/);
assert.match(source, /\{devCheatsEnabled && \(\s*<button[\s\S]*Switch Featured Characters[\s\S]*<\/button>\s*\)\}/);
assert.match(source, /const nextFeaturedOffset = devFeaturedOffset \+ 1;/);
assert.match(source, /getLimitedCharacterBannerForTime\(Date\.now\(\), nextFeaturedOffset\)/);
assert.match(source, /<Gem [^>]*className="text-sky-300" \/>\s*<span [^>]*title="Gems">\{aetherGems\.toLocaleString\(\)\}<\/span>/, 'Show the actual gem balance beside the blue gem icon');

console.log('gacha limited banner ui ok');
