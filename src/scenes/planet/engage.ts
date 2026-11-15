// Planet engagements: touching an encounter unit freezes the world and runs openEngagement; the outcome plays out on
// the map (win: rebooted robots beam up to the ship, others leave a salvage glint; withdraw: the unit ignores you for
// a while; lose: Signal lost). Debug can force an outcome ('withdrew' | 'lose') to exercise those paths.

import { say, shake, type Co } from '../../engine';
import type { EngagementOutcome, EngagementResult, EngagementSetup } from '../../contracts/battle';
import { addItem, count, gs, isFlag, log, relayGuardianBase, setFlag, signalLost } from '../../game';
import { restoreUnit, unitFromCrew, unitFromLead, writeCrew, writeLead } from '../../systems/battle';
import { hashSeed } from '../../systems/battle/rng';
import { openEngagement } from '../../ui/battle';
import { bankLedger } from './mission';
import { lootText } from './pois';
import { LOST_LINES } from './beats';
import { afterOutcome, spriteOf, withFirstStrike } from './encounters';
import type { EncounterUnit } from './units';
import type { PlanetScene } from './scene';

export type ForcedOutcome = 'withdrew' | 'lose';

/** The quartermaster's kit: the player holds at least 3 Logic Cores and 3 Biogel (returns true if anything was added). */
export function topUpKit(): boolean {
  let added = false;
  for (const id of ['logic', 'biogel']) {
    const n = 3 - count(id);
    if (n > 0) {
      addItem(id, n, { silent: true });
      added = true;
    }
  }
  return added;
}

/** Run one engagement (or a forced outcome for tests). Never throws: a failure counts as a withdraw. */
export function* runEngagement(sc: PlanetScene, setup: EngagementSetup, force?: ForcedOutcome): Co<EngagementResult> {
  if (force) return { outcome: force, xp: {}, rebooted: [], salvaged: {}, turns: 0, seen: [] };
  try {
    return yield* openEngagement(sc.engine, setup, { worldIndex: sc.worldIndex, auto: sc.engine.fast || sc.autoEngage });
  } catch (e) {
    console.warn('[planet] engagement failed', e);
    return { outcome: 'withdrew', xp: {}, rebooted: [], salvaged: {}, turns: 0, seen: [] };
  }
}

/** Touch / interact with an encounter unit. */
export function* engageUnit(sc: PlanetScene, u: EncounterUnit, force?: ForcedOutcome): Co<EngagementOutcome | null> {
  const units = sc.units;
  if (!units || u.st.gone || sc.leaving) return null;
  const fast = sc.engine.fast;
  const p = sc.player;
  // the robots notice you
  for (const a of u.actors) {
    if (p) a.face(p);
    a.flash('#ffffff', 0.2);
  }
  sc.particles.burst('sparkles', u.actors[0]!.x, 1.2, u.actors[0]!.z, 6, { radius: 0.3, color: '#ff4fd8' });
  if (!fast) yield 0.35;
  const setup = withFirstStrike(u.plan.setup, u.st.strike);
  if (setup.tutorial) {
    if (topUpKit()) log('mission', 'Checked the quartermaster\'s kit: 3 Logic Cores, 3 Biogel.');
    if (!isFlag('halcyon_tutorial_engaged') && !isFlag('halcyon_tutorial_briefed')) {
      setFlag('halcyon_tutorial_briefed'); // once: a withdraw or a loss does not replay the briefing
      yield* say('partner', [
        'Easy, {player}. That one is barely running. Let {robot} take it on: pick a move, then watch what it does back.',
        'Bring it under a third of its integrity and use a Logic Core. If the Reboot holds, it comes home with us.',
      ]);
    }
  }
  const res = yield* runEngagement(sc, setup, force);
  if (setup.tutorial && res.outcome === 'win') setFlag('halcyon_tutorial_engaged');
  u.st = afterOutcome(u.st, res.outcome, units.time);
  units.graceUntil = units.time + 1.5;
  if (res.outcome === 'lose') {
    if (!fast) yield* say('robot', LOST_LINES[gs().robot.role ?? sc.role].squad);
    bankLedger(); // CORA recovers you with your pack
    yield* signalLost(sc.engine, 'squad');
    return 'lose';
  }
  if (res.outcome === 'withdrew') {
    if (!force || !fast) sc.ui.toast('Withdrawn. They lose interest for a few seconds: walk on by.', 'i_alert', 3.5);
    for (const a of u.actors) if (p) a.face({ x: a.x * 2 - p.x, z: a.z * 2 - p.z });
    return 'withdrew';
  }
  yield* winBeat(sc, u, res);
  return 'win';
}

/** Win: rebooted robots beam up to the ship, the rest leave a salvage glint (already credited). */
function* winBeat(sc: PlanetScene, u: EncounterUnit, res: EngagementResult): Co {
  const fast = sc.engine.fast;
  const s = gs();
  const rebootedSpecies = res.rebooted.map((r) => r.species);
  for (const a of u.actors) {
    const k = rebootedSpecies.indexOf(u.plan.members[u.actors.indexOf(a)]?.species ?? '');
    if (k >= 0) {
      rebootedSpecies.splice(k, 1);
      a.tint('#ffffff', 0);
      a.glowTint('#6fe6ff', 1);
      sc.particles.burst('sparkles', a.x, 0.6, a.z, 18, { radius: 0.5, color: '#6fe6ff' });
      sc.particles.burst('sparkles', a.x, 2.4, a.z, 12, { radius: 0.3, color: '#ffffff' });
    } else sc.particles.burst('sparkles', a.x, 0.4, a.z, 10, { radius: 0.4, color: '#ffb85c' });
  }
  if (!fast) yield 0.6;
  sc.units?.remove(u);
  for (const r of res.rebooted) {
    const c = s.ship.crew.find((x) => x.id === r.uid);
    const name = c?.name ?? 'A rebooted robot';
    sc.ui.toast(`${name} beams up to the ship: it joins the crew`, 'i_crew', 4);
    if (s.squad.includes(r.uid)) sc.ui.toast(`${name} joins your squad`, 'i_crew', 4);
    log('mission', `Rebooted ${name} on ${sc.world.name}; it joined the crew.`);
  }
  const loot = Object.values(res.salvaged).reduce((a, b) => a + b, 0);
  if (loot > 0) sc.ui.toast(`Salvaged: ${lootText(res.salvaged)}`, 'i_scrap', 3.5);
  sc.halcyon?.onEngaged(res.rebooted.length > 0);
  if (!fast) sc.banter(res.rebooted.length ? 'reboot' : 'engage_win');
}

/** The relay's carrier floods the squad before the Guardian: every squad robot fully charged (integrity, energy). */
export function rechargeSquad(): void {
  const s = gs();
  const lead = unitFromLead(s);
  restoreUnit(lead);
  writeLead(s, lead);
  for (const id of s.squad) {
    const c = s.ship.crew.find((x) => x.id === id);
    if (!c) continue;
    const u = unitFromCrew(c);
    restoreUnit(u);
    writeCrew(c, u);
  }
}

const TRIES = 'planet.guardianTries';

/**
 * The relay Guardian: a short build-up at the tower, then an engagement with no withdraw. True = won (the
 * relay-restored flow continues); false = Signal lost (the relay stays unrestored; retry on a later landing).
 */
export function* fightGuardian(sc: PlanetScene, force?: ForcedOutcome): Co<boolean> {
  const fast = sc.engine.fast;
  const s = gs();
  const base = relayGuardianBase(sc.world);
  const tries = (s.ext[TRIES] as Record<string, number> | undefined) ?? {};
  const n = tries[sc.worldIndex] ?? 0;
  tries[sc.worldIndex] = n + 1;
  s.ext[TRIES] = tries;
  const setup: EngagementSetup = { ...base, seed: hashSeed(base.seed, 'try', n) };
  // build-up: the ground shakes and the Guardian unfolds beside the tower
  const R = sc.layout.relay;
  const at = sc.walkableNear(R.interact.x + 1.8, R.interact.z + 1.2) ?? { x: R.interact.x + 1.5, z: R.interact.z + 1 };
  // nobody else stands at the tower while the Guardian unfolds
  if (sc.units) {
    sc.units.keepOut = { x: R.interact.x, z: R.interact.z, r: 9 };
    sc.units.clearAround(R.interact.x, R.interact.z, 9);
  }
  const look = spriteOf(setup.enemies[setup.enemies.length - 1]!.species);
  const g = sc.addActor({ id: 'relay_guardian', sprite: look.sprite, x: at.x, z: at.z, facing: 'left', radius: 0.5, solid: false });
  g.controlled = true;
  if (look.hushed) {
    g.tint('#9aa0b0', 0.85);
    g.glowTint('#ff4fd8', 1);
  }
  sc.guardianActor = g;
  const boss = setup.enemies[setup.enemies.length - 1]!;
  g.nameplate = `${setup.kind === 'lighthouse' ? 'Lighthouse' : 'Relay'} Guardian Lv ${boss.level}${setup.enemies.length > 1 ? ` +${setup.enemies.length - 1}` : ''}`;
  g.nameColor = '#ff4fd8';
  g.glow = 2.2;
  const aura = sc.particles.emitter('glitch', { rate: 14, radius: 0.9, at: () => (g.removed ? null : { x: g.x, y: g.y + g.height * 0.5, z: g.z }) });
  sc.disposers.push(() => aura.stop());
  yield* sc.look(at.x, at.z, 0.7);
  yield* shake(0.25, fast ? 0.05 : 0.8);
  sc.particles.burst('sparkles', at.x, 0.8, at.z, 24, { radius: 0.8, color: '#ff4fd8' });
  g.flash('#ff4fd8', 0.4);
  if (sc.player) g.face(sc.player);
  if (sc.halcyon) yield* sc.halcyon.beforeGuardian();
  else yield* say('robot', 'Something is wired into the tower. It woke when the carrier locked. It is not going to let go of that relay politely.');
  rechargeSquad();
  sc.ui.toast('The relay carrier floods your squad: integrity and energy restored', 'i_relay', 4);
  const res = yield* runEngagement(sc, setup, force);
  if (res.outcome === 'win') {
    sc.particles.burst('sparkles', g.x, 0.9, g.z, 26, { radius: 0.6, color: '#6fe6ff' });
    aura.stop();
    if (!g.removed) g.remove();
    sc.guardianActor = null;
    log('mission', `Beat the ${sc.world.name} relay Guardian.`);
    return true;
  }
  if (res.outcome === 'lose') {
    bankLedger(); // CORA recovers you with your pack
    yield* signalLost(sc.engine, 'squad');
    return false;
  }
  aura.stop();
  if (!g.removed) g.remove();
  sc.guardianActor = null;
  return false;
}
