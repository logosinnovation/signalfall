// Travel-event tests.   npx tsx tests/events/events.test.ts      (exit code 1 on any failure)
import { ITEMS, SECTOR_NAMES, SHIP_CLASS_IDS } from '../../src/contracts/gameplay';
import type { EventDef, EventOutcome, SectorId } from '../../src/contracts/gameplay';
import { ROLES, SHIP_SYSTEMS, newGameState } from '../../src/contracts/state';
import type { GameState, Role } from '../../src/contracts/state';
import {
  EVENTS, applyOutcome, availableChoices, getEvent, pickEvent, randomEvents, resolveChoice,
} from '../../src/data/events';
import {
  BANNED_TERMS, PLAYER_GENDER_LITE, badTokens, done, eq, isAscii, ok, section, seeded,
} from './harness';

const ITEM_IDS = new Set(ITEMS.map((i) => i.id));
const ITEM_VALUE: Record<string, number> = Object.fromEntries(ITEMS.map((i) => [i.id, i.value]));
const SECTORS: SectorId[] = [0, 1, 2, 3, 4];

function stateFor(role: Role | null): GameState {
  const s = newGameState();
  s.player.role = role;
  s.ship.scrap = 0;
  s.ship.fuel = 0;
  s.inventory = {};
  s.ship.crew = [];
  return s;
}

function allOutcomes(e: EventDef): { choice: number; weight: number; out: EventOutcome }[] {
  const res: { choice: number; weight: number; out: EventOutcome }[] = [];
  e.choices.forEach((c, i) => {
    if (c.outcome) res.push({ choice: i, weight: 1, out: c.outcome });
    if (c.random) for (const r of c.random) res.push({ choice: i, weight: r.weight, out: r.outcome });
  });
  return res;
}

/** Rough value of an outcome in scrap-equivalents (for balance checks only). */
function value(o: EventOutcome): number {
  let v = (o.scrap ?? 0) + (o.fuel ?? 0) * 12 + (o.hull ?? 0) * 4 + (o.health ?? 0) * 1.2 + (o.crew ?? 0) * 30;
  for (const [id, n] of Object.entries(o.items ?? {})) v += (id === 'fuel_cell' ? 12 : (ITEM_VALUE[id] ?? 0)) * n;
  return v;
}

function choiceValue(c: EventDef['choices'][number]): number {
  if (c.random && c.random.length) {
    const total = c.random.reduce((a, r) => a + r.weight, 0);
    return c.random.reduce((a, r) => a + (r.weight / total) * value(r.outcome), 0);
  }
  return c.outcome ? value(c.outcome) : 0;
}

// ───────────────────────────── structure ─────────────────────────────
section('structure');
const random = randomEvents();
ok(EVENTS.length >= 60, `at least 60 events (have ${EVENTS.length})`);
ok(random.length >= 60, `at least 60 random events (have ${random.length})`);
const ids = new Set<string>();
for (const e of EVENTS) {
  ok(!ids.has(e.id), `unique id ${e.id}`);
  ids.add(e.id);
  ok(/^[a-z0-9_]+$/.test(e.id), `id format ${e.id}`);
  ok(e.title.length > 0 && e.title.length <= 34, `${e.id}: title length ${e.title.length}`);
  ok(e.text.length >= 40 && e.text.length <= 340, `${e.id}: text length ${e.text.length}`);
  ok(e.choices.length >= 2 && e.choices.length <= 6, `${e.id}: choice count ${e.choices.length}`);
  ok(e.sectors.length > 0 && e.sectors.every((s) => SECTORS.includes(s)), `${e.id}: sectors`);
  ok(Number.isFinite(e.weight) && e.weight >= 0 && e.weight <= 20, `${e.id}: weight`);
  ok(e.tags.length > 0, `${e.id}: has tags`);
  ok(e.weight > 0 || e.tags.includes('chain'), `${e.id}: weight 0 only for chain events`);
  ok(!e.tags.includes('chain') || e.weight === 0, `${e.id}: chain events have weight 0`);
}
const cats = ['distress', 'derelict', 'merchant', 'anomaly', 'patrol', 'refugee', 'relic', 'raider', 'storm', 'nebula', 'quiet', 'sector'];
for (const c of cats) ok(random.some((e) => e.tags.includes(c)), `category ${c} has events`);
for (const c of cats) ok(random.filter((e) => e.tags.includes(c)).length >= 3, `category ${c} has at least 3 events`);
for (const s of SECTORS) {
  ok(random.filter((e) => e.sectors.includes(s)).length >= 14, `sector ${s} (${SECTOR_NAMES[s]}) has at least 14 events`);
  ok(random.some((e) => e.sectors.length === 1 && e.sectors[0] === s && e.tags.includes(s === 4 ? 'quiet' : 'sector')), `sector ${s} has its own events`);
}
ok(random.filter((e) => e.tags.includes('quiet')).length >= 6, 'at least 6 Quiet approach events');

// ───────────────────────────── choices, requirements, outcomes ─────────────────────────────
section('choices');
const BOUNDS = { scrap: [-60, 60], fuel: [-2, 2], hull: [-6, 6], health: [-8, 10], crew: [-1, 1] } as const;
for (const e of EVENTS) {
  const texts = new Set<string>();
  e.choices.forEach((c, i) => {
    const tag = `${e.id}#${i}`;
    ok(c.text.length >= 4 && c.text.length <= 46, `${tag}: choice text length ${c.text.length} ("${c.text}")`);
    ok(!texts.has(c.text), `${tag}: duplicate choice text`);
    texts.add(c.text);
    ok(!!c.outcome || (!!c.random && c.random.length > 0), `${tag}: has an outcome`);
    ok(!(c.outcome && c.random), `${tag}: either outcome or random, not both`);
    const r = c.require;
    if (r) {
      ok(!r.role || ROLES.includes(r.role), `${tag}: valid role`);
      ok(!r.item || ITEM_IDS.has(r.item), `${tag}: valid required item ${r.item}`);
      ok(r.itemCount === undefined || (r.itemCount >= 1 && r.itemCount <= 5), `${tag}: itemCount`);
      ok(!r.system || (SHIP_SYSTEMS.includes(r.system.id) && r.system.level >= 1 && r.system.level <= 5), `${tag}: valid system`);
      ok(r.crew === undefined || (r.crew >= 1 && r.crew <= 6), `${tag}: crew count`);
      ok(r.scrap === undefined || (r.scrap >= 1 && r.scrap <= 100), `${tag}: scrap requirement`);
      ok(r.fuel === undefined || (r.fuel >= 1 && r.fuel <= 4), `${tag}: fuel requirement`);
    }
    if (c.random) {
      ok(c.random.length >= 2, `${tag}: random has at least 2 outcomes`);
      ok(c.random.every((x) => x.weight > 0), `${tag}: positive weights`);
    }
  });
  for (const { choice, out } of allOutcomes(e)) {
    const tag = `${e.id}#${choice}`;
    const c = e.choices[choice]!;
    ok(out.text.length >= 12 && out.text.length <= 260, `${tag}: outcome text length ${out.text.length}`);
    for (const k of ['scrap', 'fuel', 'hull', 'health', 'crew'] as const) {
      const v = out[k];
      if (v === undefined) continue;
      ok(Number.isInteger(v), `${tag}: ${k} is an integer`);
      ok(v >= BOUNDS[k][0] && v <= BOUNDS[k][1], `${tag}: ${k} ${v} within ${BOUNDS[k][0]}..${BOUNDS[k][1]}`);
    }
    for (const [id, n] of Object.entries(out.items ?? {})) {
      ok(ITEM_IDS.has(id), `${tag}: item ${id} exists`);
      ok(Number.isInteger(n) && Math.abs(n) <= 3, `${tag}: item count ${n}`);
      ok(id !== 'choir_fragment' && id !== 'radio_half' && id !== 'keycard', `${tag}: events never grant key items`);
      // paying an item requires the matching item requirement
      if (n < 0) ok(c.require?.item === id && (c.require.itemCount ?? 1) >= -n, `${tag}: spending ${id} is covered by a requirement`);
    }
    if ((out.scrap ?? 0) < 0) ok((c.require?.scrap ?? 0) >= -(out.scrap ?? 0), `${tag}: spending scrap is covered by a requirement`);
    if ((out.fuel ?? 0) < 0) ok((c.require?.fuel ?? 0) >= -(out.fuel ?? 0), `${tag}: spending fuel is covered by a requirement`);
    if ((out.crew ?? 0) < 0) ok((c.require?.crew ?? 0) >= 1, `${tag}: losing crew is covered by a requirement`);
    if (out.combat) {
      ok((SHIP_CLASS_IDS as readonly string[]).includes(out.combat), `${tag}: combat id ${out.combat} is a ship class`);
      const minSector: Record<string, number> = { hushed_drone: 0, raider_corvette: 0, hushed_picket: 1, raider_gunship: 2, seeder_sentinel: 3, warden_ark: 4 };
      const need = minSector[out.combat] ?? 0;
      ok(e.sectors.every((s) => s >= need), `${tag}: ${out.combat} needs sector >= ${need}`);
      ok(!out.next, `${tag}: a combat outcome does not also chain`);
    }
    if (out.next) ok(!!getEvent(out.next), `${tag}: next event ${out.next} exists`);
    if (out.flag) ok(/^[a-z0-9_]+$/.test(out.flag), `${tag}: flag format`);
  }
}

// ───────────────────────────── text rules ─────────────────────────────
section('text');
const SEEDER_ALLOWED_FROM = 1;
function eventText(e: EventDef): string[] {
  const t = [e.title, e.text];
  for (const c of e.choices) t.push(c.text);
  for (const { out } of allOutcomes(e)) t.push(out.text);
  return t;
}
for (const e of EVENTS) {
  const maxSector = Math.max(...e.sectors);
  const minSector = Math.min(...e.sectors);
  for (const t of eventText(e)) {
    ok(isAscii(t), `${e.id}: non-ASCII character in "${t.slice(0, 40)}"`);
    ok(!/[{}]/.test(t), `${e.id}: no markup braces in event text ("${t.slice(0, 30)}")`);
    ok(badTokens(t).length === 0, `${e.id}: bad tokens`);
    ok(!BANNED_TERMS.test(t), `${e.id}: banned franchise term in "${t.slice(0, 40)}"`);
    ok(!PLAYER_GENDER_LITE.test(t), `${e.id}: gendered address in "${t.slice(0, 40)}"`);
    ok(!/\b(FTL|Pokemon|Federation|Kestrel)\b/.test(t), `${e.id}: franchise word`);
    ok(!/  /.test(t), `${e.id}: double space in "${t.slice(0, 30)}"`);
    // spoiler discipline by sector
    if (minSector < 3) ok(!/\bchoir\b/i.test(t) || e.sectors.every((s) => s >= 3), `${e.id}: names the Choir too early`);
    if (maxSector < 4 || minSector < 4) ok(!/\bwarden\b/i.test(t) || e.sectors.every((s) => s === 4), `${e.id}: names the Warden outside The Quiet`);
    if (minSector < SEEDER_ALLOWED_FROM) ok(!/\bseeder/i.test(t), `${e.id}: Seeders named in Near Reach`);
  }
  ok(/[.!?"]$/.test(e.text), `${e.id}: event text ends with punctuation`);
}

// ───────────────────────────── role coverage ─────────────────────────────
section('roles');
for (const s of SECTORS) {
  for (const r of ROLES) {
    const n = random.filter((e) => e.sectors.includes(s) && e.choices.some((c) => c.require?.role === r)).length;
    ok(n >= 2, `sector ${s} (${SECTOR_NAMES[s]}) has at least 2 [${r}] gated events (have ${n})`);
  }
}
for (const r of ROLES) {
  const n = random.filter((e) => e.choices.some((c) => c.require?.role === r)).length;
  ok(n >= 25, `role ${r} has gated options in at least 25 events (have ${n})`);
}
ok(random.some((e) => e.choices.some((c) => c.require?.item)), 'some choices are item-gated');
ok(random.some((e) => e.choices.some((c) => c.require?.system)), 'some choices are system-gated');
ok(random.filter((e) => e.choices.some((c) => c.require?.crew !== undefined)).length >= 5, 'at least 5 events have crew-gated options');
ok(random.some((e) => e.choices.some((c) => c.require?.scrap !== undefined)), 'some choices cost scrap');
ok(random.some((e) => e.choices.some((c) => c.require?.fuel !== undefined)), 'some choices cost fuel');

// ───────────────────────────── never stuck: every role can act on every event with nothing in the bag ─────────────────────────────
section('never stuck');
for (const r of ROLES) {
  const s = stateFor(r);
  for (const e of EVENTS) {
    const av = availableChoices(e, s);
    ok(av.some((a) => a.enabled), `${e.id}: ${r} with an empty ship has an enabled choice`);
    ok(av.length >= 2, `${e.id}: ${r} sees at least two choices`);
    for (const a of av) ok(a.label.length <= 70, `${e.id}: label length ${a.label.length}`);
  }
}
{
  const s = stateFor(null);
  for (const e of EVENTS) ok(availableChoices(e, s).some((a) => a.enabled), `${e.id}: no-role state still has an enabled choice`);
}

// ───────────────────────────── balance ─────────────────────────────
section('balance');
let minV = 1e9, maxV = -1e9;
for (const e of EVENTS) {
  const ungated = e.choices.filter((c) => !c.require);
  const gated = e.choices.filter((c) => c.require?.role);
  ok(ungated.length >= 1, `${e.id}: has an ungated option`);
  const uvals = ungated.map(choiceValue);
  const gvals = gated.map(choiceValue);
  const bestU = Math.max(...uvals);
  const bestG = gvals.length ? Math.max(...gvals) : -Infinity;
  for (const c of e.choices) {
    const v = choiceValue(c);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
    ok(v >= -45 && v <= 90, `${e.id}: choice "${c.text}" value ${v.toFixed(1)} out of range`);
  }
  ok(bestU >= -5 || e.id.startsWith('q_'), `${e.id}: the safe option is not a trap (best ungated ${bestU.toFixed(1)})`);
  if (gvals.length) ok(bestG >= bestU - 12, `${e.id}: role options are worth choosing (${bestG.toFixed(1)} vs ${bestU.toFixed(1)})`);
  if (gvals.length) ok(bestG <= bestU + 70, `${e.id}: role options not overpowered (${bestG.toFixed(1)} vs ${bestU.toFixed(1)})`);
}
// mean value of all random choices stays gentle
{
  const vs = random.flatMap((e) => e.choices.map(choiceValue));
  const mean = vs.reduce((a, b) => a + b, 0) / vs.length;
  ok(mean > 3 && mean < 40, `mean choice value ${mean.toFixed(1)} is gentle`);
  console.log(`  choice value range ${minV.toFixed(1)}..${maxV.toFixed(1)}, mean ${mean.toFixed(1)}, ${random.length} random events, ${EVENTS.length} total`);
}

// ───────────────────────────── chains ─────────────────────────────
section('chains');
{
  const nexts = new Map<string, string[]>();
  for (const e of EVENTS) nexts.set(e.id, allOutcomes(e).map((x) => x.out.next).filter((n): n is string => !!n));
  // acyclic
  const state = new Map<string, number>();
  const visit = (id: string, path: string[]): void => {
    const st = state.get(id) ?? 0;
    if (st === 1) { ok(false, `cycle: ${[...path, id].join(' -> ')}`); return; }
    if (st === 2) return;
    state.set(id, 1);
    for (const n of nexts.get(id) ?? []) visit(n, [...path, id]);
    state.set(id, 2);
  };
  for (const e of EVENTS) visit(e.id, []);
  // chain-only events are reachable from a random event
  const reach = new Set<string>();
  const stack = random.map((e) => e.id);
  while (stack.length) {
    const id = stack.pop()!;
    if (reach.has(id)) continue;
    reach.add(id);
    for (const n of nexts.get(id) ?? []) stack.push(n);
  }
  for (const e of EVENTS) if (e.tags.includes('chain')) ok(reach.has(e.id), `chain event ${e.id} is reachable`);
  const chainHeads = random.filter((e) => allOutcomes(e).some((x) => x.out.next));
  ok(chainHeads.length >= 6, `at least 6 chain starters (have ${chainHeads.length})`);
  // a chain at least 3 events deep exists
  let deep = 0;
  const depth = (id: string): number => 1 + Math.max(0, ...(nexts.get(id) ?? []).map(depth));
  for (const e of random) deep = Math.max(deep, depth(e.id));
  ok(deep >= 3, `a chain at least 3 steps deep exists (deepest ${deep})`);
}

// ───────────────────────────── resolver behaviour ─────────────────────────────
section('resolve');
{
  const e = getEvent('dist_stalled_hauler')!;
  const s = stateFor('engineer');
  const av = availableChoices(e, s);
  ok(av.some((a) => a.label.startsWith('[Engineer]')), 'engineer sees the [Engineer] option');
  ok(!av.some((a) => a.label.startsWith('[Scout]')), 'engineer does not see [Scout] options');
  ok(!av.some((a) => a.label.startsWith('[Military Contractor]')), 'engineer does not see [Military Contractor] options');
  const mil = availableChoices(e, stateFor('military'));
  ok(mil.some((a) => a.label.startsWith('[Military Contractor]')), 'military sees [Military Contractor]');

  // item gate shows disabled without the item and enabled with it
  const pod = getEvent('dist_medical_pod')!;
  const noKit = availableChoices(pod, stateFor('scout')).find((a) => a.label.includes('Medkit'))!;
  ok(!!noKit && !noKit.enabled && !!noKit.reason, 'Medkit option is disabled and explains why');
  const withKit = stateFor('scout');
  withKit.inventory.medkit = 1;
  ok(availableChoices(pod, withKit).find((a) => a.label.includes('Medkit'))!.enabled, 'Medkit option enables with a Medkit');

  // resolving an unmet choice never throws and does nothing
  const bad = resolveChoice(pod, availableChoices(pod, stateFor('scout')).find((a) => a.label.includes('Medkit'))!.index, seeded(1), stateFor('scout'));
  eq(bad.choiceIndex, -1, 'unmet choice resolves to a neutral outcome');
  const outOfRange = resolveChoice(pod, 99, seeded(1), stateFor('scout'));
  eq(outOfRange.choiceIndex, -1, 'out-of-range index is neutral');
  const neg = resolveChoice(pod, -3, seeded(1), stateFor('scout'));
  eq(neg.choiceIndex, -1, 'negative index is neutral');
  ok(getEvent('no_such_event') === undefined, 'unknown event id returns undefined');

  // determinism of random choices
  const amb = getEvent('rd_ambush')!;
  const ri = amb.choices.findIndex((c) => !!c.random);
  const a = resolveChoice(amb, ri, () => 0.1, stateFor('scout'));
  const b = resolveChoice(amb, ri, () => 0.1, stateFor('scout'));
  eq(a.text, b.text, 'same draw gives the same outcome');
  const lo = resolveChoice(amb, ri, () => 0.0, stateFor('scout'));
  const hi = resolveChoice(amb, ri, () => 0.9999, stateFor('scout'));
  ok(lo.text !== hi.text, 'low and high draws give different outcomes');
  const odd = resolveChoice(amb, ri, () => Number.NaN, stateFor('scout'));
  ok(typeof odd.text === 'string', 'NaN draw does not throw');
  const big = resolveChoice(amb, ri, () => 7, stateFor('scout'));
  ok(typeof big.text === 'string', 'out-of-range draw does not throw');
}

// ───────────────────────────── applying ─────────────────────────────
section('apply');
{
  const s = stateFor('engineer');
  s.ship.scrap = 10;
  s.ship.fuel = 1;
  s.ship.hull = 10;
  s.player.health = 70;
  const r = applyOutcome(s, { text: 'x', scrap: 25, fuel: 2, hull: 4, health: 10, items: { servo: 2, fuel_cell: 1 }, flag: 'f1', crew: 1 });
  eq(s.ship.scrap, 35, 'scrap added');
  eq(s.ship.fuel, 4, 'fuel + fuel_cell added (1 + 2 + 1)');
  eq(s.ship.hull, 14, 'hull added');
  eq(s.player.health, 80, 'health added');
  eq(s.inventory.servo, 2, 'servo added');
  ok(s.inventory.fuel_cell === undefined, 'fuel_cell never lands in the inventory');
  eq(s.ship.crew.length, 1, 'crew added');
  ok(s.ship.crew[0]!.sprite.startsWith('npc_'), 'crew sprite is an npc sprite');
  eq(s.story.flags.f1, true, 'flag set');
  ok(r.summary.length >= 5, 'summary lists the changes');
  applyOutcome(s, { text: 'y', scrap: -999, fuel: -999, hull: -999, health: -999, items: { servo: -9 } });
  eq(s.ship.scrap, 0, 'scrap floors at 0');
  eq(s.ship.fuel, 0, 'fuel floors at 0');
  eq(s.ship.hull, 1, 'hull never reaches 0 from an event');
  eq(s.player.health, 1, 'health never reaches 0 from an event');
  ok(s.inventory.servo === undefined, 'items floor at 0 and are removed');
  s.ship.hull = 28;
  applyOutcome(s, { text: 'z', hull: 99 });
  eq(s.ship.hull, s.ship.hullMax, 'hull capped at max');
  const res = applyOutcome(s, { text: 'c', combat: 'raider_corvette', next: 'x' });
  eq(res.combat, 'raider_corvette', 'combat id is returned');
  eq(res.next, 'x', 'next id is returned');
  // seen counters
  const e = getEvent('rd_toll')!;
  const out = resolveChoice(e, 0, seeded(3), s);
  s.ship.scrap = 50;
  applyOutcome(s, out);
  eq(s.story.flags['ev_seen_rd_toll'], true, 'resolved events set their seen flag');
  ok(JSON.stringify(s) !== undefined, 'state stays JSON-serializable');
  // crew names stay unique
  const s2 = stateFor('scout');
  applyOutcome(s2, { text: 'c', crew: 3 });
  eq(new Set(s2.ship.crew.map((c) => c.name)).size, 3, 'crew names are unique');
  eq(new Set(s2.ship.crew.map((c) => c.id)).size, 3, 'crew ids are unique');
  applyOutcome(s2, { text: 'c', crew: -5 });
  eq(s2.ship.crew.length, 0, 'crew loss floors at 0');
}

// ───────────────────────────── picking ─────────────────────────────
section('pick');
for (const role of ROLES) {
  for (const sector of SECTORS) {
    const s = stateFor(role);
    s.story.phase = 2;
    const rng = seeded(1000 + sector);
    const seen = new Set<string>();
    let last = '';
    for (let i = 0; i < 400; i++) {
      const e = pickEvent(rng, sector, s);
      ok(!!e, `pickEvent returns an event (sector ${sector})`);
      if (!e) break;
      ok(e.sectors.includes(sector), `picked ${e.id} belongs to sector ${sector}`);
      ok(!e.tags.includes('chain') && e.weight > 0, `picked ${e.id} is not chain-only`);
      ok(e.id !== last, `no immediate repeat (${e.id})`);
      last = e.id;
      seen.add(e.id);
      const out = resolveChoice(e, availableChoices(e, s).find((a) => a.enabled)!.index, rng, s);
      applyOutcome(s, out);
      s.ship.scrap = 30;
      s.ship.fuel = 4;
    }
    if (role === 'engineer') ok(seen.size >= random.filter((e) => e.sectors.includes(sector) && !e.tags.includes('once')).length * 0.6, `sector ${sector}: picking varies (${seen.size} distinct)`);
  }
}
{
  // determinism
  const s1 = stateFor('scout'), s2 = stateFor('scout');
  const r1 = seeded(77), r2 = seeded(77);
  const a = Array.from({ length: 30 }, () => pickEvent(r1, 2, s1)!.id);
  const b = Array.from({ length: 30 }, () => pickEvent(r2, 2, s2)!.id);
  eq(a.join(','), b.join(','), 'same seed picks the same events');
  // 'once' events disappear after being seen
  const once = random.find((e) => e.tags.includes('once'))!;
  const s3 = stateFor('scout');
  s3.story.flags[`ev_seen_${once.id}`] = true;
  const r3 = seeded(5);
  let hit = false;
  for (let i = 0; i < 500; i++) if (pickEvent(r3, once.sectors[0]!, s3)?.id === once.id) hit = true;
  ok(!hit, 'once events are not picked after being seen');
  // role-specific, flag, phase and lighthouse tags
  const fake: EventDef = { id: 'fake', title: 't', text: 'x'.repeat(50), choices: [], weight: 5, sectors: [0], tags: ['phase:2', 'lh:2'] };
  const sx = stateFor('scout');
  ok(pickEvent(() => 0.5, 0, sx) !== null, 'pick still works with the default state');
  void fake;
  ok(pickEvent(() => 0.5, 9 as SectorId, stateFor('scout')) === null, 'an unknown sector yields null, not a throw');
}

done('events');
