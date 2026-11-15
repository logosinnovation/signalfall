// Routine Chip catalog and rules.   npx tsx tests/ship/chips.test.ts
import { BATTLE_TYPES } from '../../src/contracts/battle';
import { allSpecies, hasMove, move, species } from '../../src/systems/battle';
import { allChips, chip, chipStatus, chipsFor, forgettable, speciesCanRun, teachChip } from '../../src/systems/chips';
import { done, eq, ok, section } from './harness';
import { shipState } from './fixture';

section('catalog');
const chips = allChips();
ok(chips.length >= 25 && chips.length <= 40, `curated size (${chips.length})`);
for (const c of chips) {
  ok(hasMove(c.move), `${c.id} move exists`);
  const m = move(c.move);
  ok(!m.signature, `${c.id} not a signature`);
  ok(m.cost > 0, `${c.id} not a 0-cost basic`);
  ok(c.cost.scrap > 0 && Object.keys(c.cost.items).length > 0, `${c.id} has a cost`);
  ok(c.level >= 5 && c.level <= 22, `${c.id} level in range`);
}
eq(new Set(chips.map((c) => c.id)).size, chips.length, 'unique ids');
for (const t of BATTLE_TYPES) ok(chips.filter((c) => c.type === t).length >= 5, `${t} has 5+ chips`);
ok(chips.some((c) => c.universal), 'some universal chips');
ok(chip('chip_ion_lance')?.tier === 3 && chip('ion_lance')?.cost.items.logic === 1, 'tier 3 needs a Logic Core');

section('who can learn');
for (const sp of allSpecies().filter((x) => x.origin === 'companion' || (x.rebootable && x.tier === 0))) {
  const n = chips.filter((c) => speciesCanRun(sp.id, c)).length;
  ok(n >= 6, `${sp.id} can run ${n} chips`);
}
ok(!speciesCanRun('crawler', chip('flare_shot')!) || species('crawler').types.includes('thermal'), 'type mismatch refused');

section('teach');
{
  const s = shipState(12);
  s.inventory = { servo: 10, capacitor: 10, logic: 5, coolant: 5, lens: 5, antenna: 5 };
  const lead = s.robot.moves!;
  eq(lead.length, 4, 'lead knows 4');
  const pick = chipsFor(s, 'lead').find((c) => c.tier === 1 && !lead.includes(c.move))!;
  ok(!!pick, 'a tier 1 chip for the engineer');
  eq(chipStatus(s, 'lead', pick.id), 'ok', 'ready');
  ok(!teachChip(s, 'lead', pick.id).ok, 'needs a slot to forget at 4 moves');
  const basic = lead.findIndex((m) => move(m).cost === 0);
  ok(!forgettable(lead)[basic], 'the only 0-cost move is locked');
  ok(!teachChip(s, 'lead', pick.id, basic).ok, 'cannot forget the only basic');
  const scrap = s.ship.scrap;
  const slot = basic === 3 ? 2 : 3;
  ok(teachChip(s, 'lead', pick.id, slot).ok, 'taught');
  eq(s.robot.moves![slot], pick.move, 'move replaced');
  eq(s.ship.scrap, scrap - pick.cost.scrap, 'scrap paid');
  eq(chipStatus(s, 'lead', pick.id), 'known', 'now known');
  const heavy = chipsFor(s, 'lead').find((c) => c.tier === 3)!;
  eq(chipStatus(s, 'lead', heavy.id), 'level', 'tier 3 locked at level 12');
  // crew with fewer than 4 moves just learns
  const c2 = s.ship.crew[2]!;
  const n0 = c2.moves!.length;
  const cc = chipsFor(s, 'crew_2').find((c) => c.tier === 1 && !c2.moves!.includes(c.move));
  if (cc) {
    s.ship.crew[2]!.level = 6;
    ok(teachChip(s, 'crew_2', cc.id).ok, 'crew learns into a free slot');
    eq(c2.moves!.length, n0 + 1, 'move appended');
  }
  s.ship.scrap = 0;
  const any = chipsFor(s, 'crew_0').find((c) => c.tier === 1 && !s.ship.crew[0]!.moves!.includes(c.move))!;
  eq(chipStatus(s, 'crew_0', any.id), 'parts', 'no scrap = parts');
  ok(!teachChip(s, 'crew_0', any.id).ok, 'refused without parts');
}

done('ship/chips');
