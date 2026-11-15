// One-process species/boss sanity sweep (fast iteration; the tests are the gate).
//   npx tsx tools/battle/check.ts [names|sim|all] [n=20]
import type { SectorId } from '../../src/contracts/gameplay';
import { PART_IDS } from '../../src/art/battle/parts';
import { getGalaxy } from '../../src/systems/galaxy';
import { allSpecies, hasMove, hasSpecies, speciesPool, trait } from '../../src/systems/battle';
import { ROLES, rate, wildAtLevel } from './scenarios';

const mode = process.argv[2] ?? 'all';
const N = Number(process.argv[3] ?? 20);
const sp = allSpecies();
const parts = new Set(PART_IDS);
const problems: string[] = [];

const names = new Map<string, string>();
for (const s of sp) {
  const k = s.name.toLowerCase();
  if (names.has(k)) problems.push(`dup name ${s.name}: ${names.get(k)} / ${s.id}`);
  names.set(k, s.id);
  if (s.tier > 0 && s.name.length > 14) problems.push(`long name ${s.name}`);
  for (const p of s.sprite.parts ?? []) if (!parts.has(p)) problems.push(`${s.id} part ${p}`);
  for (const l of s.learnset) if (!hasMove(l.move)) problems.push(`${s.id} move ${l.move}`);
  for (const t of s.traits) if (!trait(t).desc) problems.push(`${s.id} trait ${t}`);
}

const worlds = getGalaxy().filter((w) => w.index !== 0 && !w.special);
const placed = new Set<string>();
let minPool = 999;
let minWorld = '';
for (const w of worlds) {
  const pool = speciesPool(w);
  pool.forEach((s) => placed.add(s.id));
  if (pool.length < minPool) [minPool, minWorld] = [pool.length, `${w.index} s${w.sector} ${w.biome}`];
}
const unplaced = sp.filter((s) => (s.origin === 'hushed' || s.origin === 'wildlife') && !placed.has(s.id)).map((s) => s.id);
const byTier = [0, 1, 2, 3, 4].map((t) => sp.filter((s) => s.tier === t).length);
console.log(`species ${sp.length} (by tier ${byTier.join('/')}), min pool ${minPool} @ ${minWorld}, unplaced ${unplaced.length}`);
if (unplaced.length) console.log('  unplaced:', unplaced.join(' '));
console.log(problems.length ? problems.join('\n') : 'no data problems');
console.log(hasSpecies('crawler_thermal_1') ? 'ok ids' : 'missing ids');

if (mode === 'names' || mode === 'all') {
  const row = sp.filter((s) => s.tier > 0).map((s) => `${s.index}:${s.name}`);
  for (let i = 0; i < row.length; i += 12) console.log(row.slice(i, i + 12).join(' '));
}
if (mode === 'sim' || mode === 'all') {
  for (const role of ROLES) {
    const w = ([0, 1, 2, 3, 4] as SectorId[]).map((s) => `${(rate(N, (x) => wildAtLevel(role, s, x)) * 100).toFixed(0)}%`);
    console.log(`${role.padEnd(9)} wild ${w.join(' ')}`);
  }
}
