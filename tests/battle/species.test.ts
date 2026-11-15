// Mutated species, bosses and boarders.   npx tsx tests/battle/species.test.ts
// ≥250 species with unique names and stable Signal Index numbers, every recipe part exists, every hushed/wildlife
// species lives on ≥1 real world, sector tiers hold in real encounters, five Lighthouse Guardians + three Warden
// phases with scripted patterns, boarders by source. Balance of bosses: tests/battle/bosses.test.ts.
import { readFileSync } from 'node:fs';
import { BANNED_TERMS } from '../../src/contracts/battle';
import type { SectorId } from '../../src/contracts/gameplay';
import { PART_IDS } from '../../src/art/battle/parts';
import { getGalaxy } from '../../src/systems/galaxy';
import {
  ALIEN_BOARDERS, allMoves, BOSS_SCRIPTS, LIGHTHOUSE_BOSSES, LIGHTHOUSE_GUARDIAN_LEVEL, MUTANT_INDEX_START, MUTANT_SPECIES, MUTATION_LINES,
  SECTOR_TIERS, WARDEN_PHASES, WARDEN_PHASE_LINES, allSpecies, boardingSetup, encountersFor, hasMove, lighthouseGuardianFor,
  guardianFor, move, speciesPool, wardenSetup, species,
} from '../../src/systems/battle';
import { done, eq, ok, section } from './harness';

const all = allSpecies();
const parts = new Set(PART_IDS);

section('count, names, index');
ok(all.length >= 250, `at least 250 species (${all.length})`);
ok(MUTANT_SPECIES.length >= 234, `at least 234 mutants (${MUTANT_SPECIES.length})`);
const names = new Map<string, string>();
for (const s of all) {
  const k = s.name.toLowerCase();
  ok(!names.has(k), `unique name ${s.name} (${s.id} / ${names.get(k)})`);
  names.set(k, s.id);
  ok(/^[A-Z][A-Za-z' -]{2,15}$/.test(s.name), `${s.id} name "${s.name}" is a short proper name`);
  ok(!/([bcdfghjklmnpqrstvwxz])\1\1|[bcdfghjklmnpqrstvwxz]{6}/i.test(s.name), `${s.name} is pronounceable`);
  const low = `${s.name} ${s.lore}`.toLowerCase();
  for (const t of BANNED_TERMS) ok(!low.includes(t.toLowerCase()) || t.length < 4, `${s.id} avoids "${t}"`);
}
// Stable numbering: the generator's fixed order (tier, line, chassis) after the 16 base species.
eq(MUTANT_INDEX_START, 17, 'mutants start right after the 16 base species');
eq(MUTANT_SPECIES[0]!.id, 'crawler_thermal_1', 'first mutant');
eq(species('crawler_thermal_1').index, 17, 'crawler_thermal_1 is #17');
eq(species('crawler_thermal_1').name, 'Sootskit', 'crawler_thermal_1 keeps its name');
eq(species('glider_signal_1').index, 56, 'glider_signal_1 is #56');
eq(species('stalker_cryo_2').index, 121, 'stalker_cryo_2 is #121');
MUTANT_SPECIES.forEach((s, i) => ok(s.index === MUTANT_INDEX_START + i, `${s.id} index follows the generator order`));

section('mutants');
const byBase = new Map<string, number[]>();
for (const s of MUTANT_SPECIES) {
  const base = species(s.base);
  const sum = (x: typeof s.baseStats): number => Object.values(x).reduce((a, b) => a + b, 0);
  ok(sum(s.baseStats) > sum(base.baseStats), `${s.id} stat total above its base form`);
  ok(s.tier >= 1 && s.tier <= 4, `${s.id} tier 1..4`);
  ok((s.sprite.parts ?? []).length >= 1 && (s.sprite.parts ?? []).length <= 3, `${s.id} 1..3 parts`);
  for (const p of s.sprite.parts ?? []) ok(parts.has(p), `${s.id} part ${p} exists`);
  ok(s.traits.length >= 1 && s.traits.length <= 2, `${s.id} 1..2 traits`);
  ok(s.lore.length > 20 && s.lore.length < 220, `${s.id} lore line`);
  ok(s.learnset.some((l) => MUTATION_LINES.some((m) => m.moves.includes(l.move))), `${s.id} learns its line move`);
  for (const l of s.learnset) ok(hasMove(l.move), `${s.id} learnset ${l.move}`);
  ok(s.rebootable === (s.origin === 'hushed'), `${s.id} rebootable iff hushed`);
  ok(s.origin === 'hushed' || s.origin === 'wildlife', `${s.id} hushed or wildlife`);
  if (s.origin === 'hushed') {
    ok(s.rebootRate < base.rebootRate || base.rebootRate <= 8, `${s.id} reboots less often than its base form`);
    const k = `${s.base}:${s.id.split('_')[1]}`;
    byBase.set(k, [...(byBase.get(k) ?? []), s.rebootRate]);
  }
}
for (const [k, rates] of byBase) ok(rates.every((r, i) => i === 0 || r <= rates[i - 1]!), `${k} reboot rate falls by tier`);
for (const l of MUTATION_LINES) {
  for (const m of l.moves) {
    ok(hasMove(m), `line ${l.id} move ${m}`);
    const d = move(m);
    ok(d.power <= 140 && d.cost <= 60, `${m} power ${d.power} / cost ${d.cost} within bounds`);
  }
  ok(l.parts.every((p) => parts.has(p)), `line ${l.id} parts exist`);
}
const FX = new Set(['kinetic_hit', 'thermal_burst', 'cryo_shards', 'ion_arc', 'signal_wave', 'heal', 'shield', 'buff', 'debuff']);
for (const m of allMoves()) ok(FX.has(m.fx), `${m.id} fx ${m.fx} is a contract preset`);
ok(MUTATION_LINES.length >= 11, `at least 11 mutation lines (${MUTATION_LINES.length})`);
ok(MUTATION_LINES.some((l) => l.id === 'choir' && l.quietOnly), 'Choir-touched is a Quiet-only line');

section('Halcyon unchanged');
const hfx = JSON.parse(readFileSync(new URL('./halcyon.fixture.json', import.meta.url), 'utf8')) as { guardian: unknown; encounters: unknown[] };
eq(JSON.stringify(guardianFor(getGalaxy()[1]!)), JSON.stringify(hfx.guardian), 'Halcyon Guardian');
hfx.encounters.forEach((e, i) => eq(JSON.stringify(encountersFor(getGalaxy()[1]!, 1000 + i * 37)), JSON.stringify(e), `Halcyon encounters ${i}`));

section('placement on the real galaxy');
const galaxy = getGalaxy();
const worlds = galaxy.filter((w) => w.index !== 0 && w.special !== 'cantor');
const placed = new Set<string>();
for (const w of worlds) {
  const pool = speciesPool(w);
  pool.forEach((s) => placed.add(s.id));
  if (w.special === 'halcyon') continue; // the tutorial world keeps its fixed three
  ok(pool.length >= 5, `world ${w.index} (${w.name}) has a varied pool (${pool.length})`);
  ok(new Set(pool.flatMap((s) => s.types)).size >= 3, `world ${w.index} pool spans ≥3 types`);
  ok(pool.every((s) => SECTOR_TIERS[w.sector as SectorId].includes(s.tier) || s.tier === 0), `world ${w.index} pool tiers fit sector ${w.sector}`);
  if (w.sector === 0) ok(pool.every((s) => s.tier === 0), `world ${w.index} (sector 0) has base forms only`);
}
for (const s of all.filter((x) => x.origin === 'hushed' || x.origin === 'wildlife')) ok(placed.has(s.id), `${s.id} lives on ≥1 world`);
for (const w of worlds.filter((x) => x.special !== 'halcyon')) {
  const sec = w.sector as SectorId;
  for (const f of encountersFor(w, 7)) {
    for (const e of f.enemies.filter((x) => species(x.species).origin !== 'raider')) { // raider rigs never mutate
      const t = species(e.species).tier;
      ok(SECTOR_TIERS[sec].includes(t) || (t === 0 && sec > 0 && !species(e.species).sectors.includes(0)), `world ${w.index} encounter ${e.species} tier ${t} fits sector ${sec}`);
    }
  }
}
ok(worlds.some((w) => w.sector === 4 && speciesPool(w).some((s) => s.id.includes('_choir_'))), 'Choir-touched lines live in The Quiet');

section('bosses');
const lhWorlds = galaxy.filter((w) => LIGHTHOUSE_GUARDIAN_LEVEL[w.index] !== undefined);
eq(lhWorlds.length, 5, 'five Lighthouse worlds');
const bossIds = new Set<string>();
for (const w of lhWorlds) {
  const b = LIGHTHOUSE_BOSSES[w.index];
  ok(!!b, `Lighthouse ${w.name} has its own Guardian`);
  ok(w.lighthouse || w.special === 'lighthouse', `world ${w.index} (${w.name}) is a Lighthouse world`);
  if (b) console.log(`  ${w.name} (${w.biome}): ${b.name} [${species(b.id).types.join('/')}] L${LIGHTHOUSE_GUARDIAN_LEVEL[w.index]}`);
  if (!b) continue;
  bossIds.add(b.id);
  const setup = lighthouseGuardianFor(w);
  eq(setup.kind, 'lighthouse', `${w.name} setup kind`);
  const lead = setup.enemies[setup.enemies.length - 1]!;
  eq(lead.species, b.id, `${w.name} lead is ${b.name}`);
  eq(lead.level, LIGHTHOUSE_GUARDIAN_LEVEL[w.index], `${b.name} level`);
  ok(!setup.canWithdraw && !setup.canReboot, `${b.name}: no withdraw, no reboot`);
  ok(!!BOSS_SCRIPTS[b.id], `${b.name} has a scripted pattern`);
  ok(lead.moves.includes(BOSS_SCRIPTS[b.id]!.big), `${b.name} carries its charged signature`);
  ok(species(b.id).lore.length > 20 && !!setup.intro, `${b.name} has lore and an intro`);
}
eq(bossIds.size, 5, 'five distinct Lighthouse Guardians');
const ws = wardenSetup(1);
eq(ws.kind, 'warden', 'Warden kind');
eq(ws.enemies.length, 3, 'the Warden has 3 phases');
eq(ws.enemies.map((e) => e.species).join(','), WARDEN_PHASES.map((p) => p.id).join(','), 'phases fought in order');
eq(ws.enemies[2]!.level, 50, 'final phase at level 50');
ok(ws.enemies.every((e, i) => i === 0 || e.level >= ws.enemies[i - 1]!.level), 'phases escalate');
eq(WARDEN_PHASE_LINES.length, 2, 'two phase-change lines');
for (const p of WARDEN_PHASES) ok(!!BOSS_SCRIPTS[p.id] && species(p.id).types.includes('signal'), `${p.id} is Choir-themed and scripted`);

section('boarders');
for (const b of ALIEN_BOARDERS) {
  ok(b.origin === 'alien' && !b.rebootable, `${b.id} alien, not rebootable`);
  for (const p of b.sprite.parts ?? []) ok(parts.has(p), `${b.id} part ${p}`);
}
ok(ALIEN_BOARDERS.length >= 4, 'at least 4 alien boarders');
for (const lvl of [3, 12, 25, 42, 50]) {
  const a = boardingSetup('alien', lvl, 5);
  ok(a.kind === 'boarding' && a.enemies.every((e) => species(e.species).origin === 'alien'), `alien boarding L${lvl}`);
  const r = boardingSetup('raider', lvl, 5);
  ok(!!r.commander?.name && !!r.commander.sprite && r.enemies.every((e) => species(e.species).origin === 'raider'), `raider boarding L${lvl} with commander`);
  const s = boardingSetup('seeder', lvl, 5);
  ok(s.canReboot && s.enemies.every((e) => species(e.species).origin === 'hushed'), `seeder boarding L${lvl} hushed, rebootable`);
  ok([a, r, s].every((x) => x.enemies.length >= 1 && x.enemies.length <= 3 && !x.canWithdraw), `boarding L${lvl}: 1..3 enemies, no withdraw`);
  eq(JSON.stringify(boardingSetup('raider', lvl, 5)), JSON.stringify(r), `boarding L${lvl} deterministic`);
}

done('battle species');
