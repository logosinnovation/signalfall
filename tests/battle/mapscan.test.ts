// What the map says about a robot is what the battle does.   npx tsx tests/battle/mapscan.test.ts
// A scanned nameplate names only real weaknesses, and the first strike toast never promises a status to a robot that is
// immune to it.
import type { EngagementSetup, StatusId } from '../../src/contracts/battle';
import { FONT_SYMBOLS } from '../../src/engine/ui/font';
import { FIELD_USES } from '../../src/game/field';
import { allSpecies, createUnit, weaknessesOf } from '../../src/systems/battle';
import { withFirstStrike } from '../../src/scenes/planet/encounters';
import { FieldAbilities, type FieldSlot } from '../../src/scenes/planet/field';
import type { PlanetScene } from '../../src/scenes/planet/scene';
import { unitLabel, type EncounterUnit } from '../../src/scenes/planet/units';
import { done, eq, ok, section } from './harness';

const pack = (sp: string): EngagementSetup => ({ kind: 'wild', enemies: [createUnit(sp, 10, 1)], backdrop: 'terran', canWithdraw: true, canReboot: true, seed: 1 });

section('scanned nameplates');
for (const sp of allSpecies()) {
  const label = unitLabel({ scanned: true, plan: { setup: pack(sp.id) } } as unknown as EncounterUnit);
  const said = (/weak (.+)$/.exec(label)?.[1] ?? '').toLowerCase();
  // a character the pixel font lacks is drawn as "?", which reads as a doubt ("? weak Ion")
  ok([...label].every((c) => /[ -~]/.test(c) || FONT_SYMBOLS.includes(c)), `${sp.id}: the font has every character of "${label}"`);
  eq(said, weaknessesOf(sp.types, sp.traits).slice(0, 2).join('/'), `${sp.id}: "${label}"`);
}

section('first strike toasts');
const strikes = Object.entries(FIELD_USES).filter(([, f]) => f.effect === 'strike');
ok(strikes.some(([, f]) => f.status === 'shorted') && strikes.some(([, f]) => f.status === 'overheat'), 'the field has strikes with a status');
// one toast speaks for every unit an area strike hits, so a status there could be true for some and false for others
ok(strikes.every(([, f]) => !(f.area && f.status)), 'no area strike carries a status');
let immune = 0;
for (const sp of allSpecies().filter((x) => x.origin === 'hushed' || x.origin === 'mutant' || x.origin === 'wildlife')) {
  for (const [id, use] of strikes) {
    const setup = pack(sp.id);
    const actor = { x: 1, z: 0, flash: () => undefined };
    const u = { plan: { setup }, actors: [actor], st: { gone: false, ignoreUntil: 0 }, scanned: false } as unknown as EncounterUnit;
    const said: string[] = [];
    const sc = {
      player: { x: 0, z: 0 }, robot: null, units: { live: [u], time: 0 }, particles: { burst: () => undefined },
      ui: { toast: (t: string) => said.push(t) },
    } as unknown as PlanetScene;
    const slot: FieldSlot = { key: 'ability1', id, name: id, icon: '', use, robot: false, locked: 0, cd: 0 };
    ok(new FieldAbilities(sc).use(slot), `${id} on ${sp.id}: fires`);
    const line = said.join(' ');
    // what the engagement really starts with
    const lead = withFirstStrike(setup, u.st.strike).enemies[0]!;
    const got = (lead.status ?? null) as StatusId | null;
    if (use.status && !got) immune++;
    for (const st of ['shorted', 'overheat'] as const) eq(new RegExp(st, 'i').test(line), got === st, `${id} on ${sp.id}: "${line}" (starts ${got ?? 'without a status'})`);
    if (!got) eq(/% down/.test(line), lead.integrity < setup.enemies[0]!.integrity, `${id} on ${sp.id}: "${line}" (integrity ${lead.integrity} of ${setup.enemies[0]!.integrity})`);
    eq(/shrugs it off/.test(line), !got && lead.integrity === setup.enemies[0]!.integrity, `${id} on ${sp.id}: "${line}"`);
  }
}
ok(immune > 0, `some robots are immune to a strike's status (${immune} cases)`);

done('battle map scan');
