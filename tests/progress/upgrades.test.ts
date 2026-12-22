// Everything a player can pay for changes the game the way its text says, and saves holding one of the withdrawn
// ability upgrades get the price back.   node --import tsx tests/progress/upgrades.test.ts
import { headless } from './headless';
import { done, eq, ok, section } from '../ship/harness';
import { SUIT_MODS } from '../../src/contracts/gameplay';
import { newGameState, ROLES, SHIP_SYSTEMS, type Role, type ShipSystemId } from '../../src/contracts/state';
import { applyChapter, continueGame, count, gs, load, save } from '../../src/game';
import { install as installPlanet } from '../../src/scenes/planet';
import { layoutFor } from '../../src/scenes/planet/layouts';
import { install as installUI } from '../../src/ui';
import { createPlayerShip, effPower, evasion, maxLayers, setPower, type ShipSim } from '../../src/systems/shipcombat/sim';
import { energyMaxOf, statsOf, unitFromLead } from '../../src/systems/battle';
import { HAZARD_MOD } from '../../src/systems/gates';
import { getGalaxy } from '../../src/systems/galaxy';
import {
  buyPlating, buyRobotUpgrade, buySuitMod, nextPlating, robotStats, robotUpgradeDef, robotUpgrades, systemEffect, SYSTEM_MAX,
  upgradeReactor, upgradeSystem,
} from '../../src/systems/upgrades';

const g = headless([installPlanet, installUI, (e) => e.register('ship', () => ({ id: 'ship', enter() {}, exit() {}, update() {} }))]);
const PARTS = ['servo', 'capacitor', 'alloy', 'lens', 'coolant', 'logic', 'antenna', 'biogel', 'quantum'];

function rich(role: Role): void {
  applyChapter('planet', role);
  const s = gs();
  s.robot.level = 10;
  s.ship.scrap = 5000;
  for (const id of PARTS) s.inventory[id] = 99;
}

/** Health a ration restores through the real pause menu. */
function eatRation(): number {
  const s = gs();
  g.engine.fast = true;
  if (g.engine.scenes.id !== 'planet') g.engine.scenes.warp('planet', { world: 1, dev: true });
  g.settle();
  s.player.health = 10;
  s.inventory = { ration: 1 };
  const ui = g.engine.debugNamespaces.ui as { page(id: string): string; close(): void };
  ui.page('inventory');
  g.tick(5);
  for (let i = 0; i < 3 && count('ration'); i++) {
    g.engine.input.injectPress('confirm'); // into the list, then use the only item
    g.tick(5);
  }
  ui.close();
  g.tick(5);
  return s.player.health - 10;
}

/** Scrap the robot's own Construct spends on a real gate. */
function buildScrap(): number {
  const s = gs();
  g.engine.fast = true;
  const w = getGalaxy().find((x) => x.index > 1 && x.index < 499 && !x.special && x.gates.includes('chasm'))!;
  delete s.ext[`planet.w${w.index}`]; // every gate closed again
  g.engine.scenes.warp('planet', { world: w.index, dev: true });
  g.settle();
  const sc = g.world() as unknown as { gates: { site: { id: string; type: string } }[] };
  const gate = sc.gates.find((q) => q.site.type === 'chasm')!;
  const before = s.ship.scrap;
  const it = g.world().interactables.get(`gate:${gate.site.id}`)!;
  g.world().use(it);
  const spent = before - s.ship.scrap;
  g.settle();
  return spent;
}

section('robot upgrades on sale');
/** What the player gets from each upgrade, measured in play. */
const EFFECT: Record<string, () => number> = {
  chassis: () => statsOf(unitFromLead(gs())).integrity,
  cell: () => energyMaxOf(unitFromLead(gs())),
  ab_construct_2: () => -buildScrap(),
  ab_ration_synth_2: eatRation,
};
for (const role of ROLES) {
  rich(role);
  for (const u of robotUpgrades(role)) {
    const bag = JSON.stringify(gs().inventory), scrap = gs().ship.scrap;
    const effect = EFFECT[u.id] ?? EFFECT[u.id.replace(/_\d$/, '')];
    ok(!!effect, `${role}: "${u.name}" (${u.desc}) has a measured effect`);
    if (!effect) continue;
    const before = effect();
    gs().inventory = JSON.parse(bag) as Record<string, number>;
    gs().ship.scrap = scrap;
    ok(buyRobotUpgrade(gs(), u.id).ok, `${role}: buy ${u.id}`);
    const after = effect();
    ok(after > before, `${role}: ${u.id} improves play (${before} -> ${after})`);
    gs().inventory = JSON.parse(bag) as Record<string, number>;
  }
}

section('ability upgrade texts');
rich('engineer');
eq(buildScrap(), 3, 'a build costs 3 scrap');
gs().robot.upgrades = ['ab_construct_2'];
eq(buildScrap(), 2, 'Construct II: one less');
ok(/1 less scrap/.test(robotUpgradeDef('ab_construct_2')!.desc) && !/fast/.test(robotUpgradeDef('ab_construct_2')!.desc), 'Construct II promises only that');
rich('scientist');
eq(eatRation(), 15, 'a ration heals 15');
gs().robot.upgrades = ['ab_ration_synth_2'];
eq(eatRation(), Math.round(15 * 1.25), 'Ration Synth II: 25% more');
for (const role of ROLES) {
  rich(role);
  for (const a of robotStats(gs()).abilities) {
    eq(robotUpgradeDef(`ab_${a.id}_1`), undefined, `${a.id} I is not on sale`);
    ok(!buyRobotUpgrade(gs(), `ab_${a.id}_1`).ok, `${a.id} I cannot be bought`);
  }
}

section('suit mods');
/** Health lost in 60 ticks inside a hazard zone of the real planet scene. */
function drain(kind: string, mods: string[]): number {
  applyChapter('planet', 'engineer');
  const s = gs();
  s.player.suit.mods = mods;
  g.engine.fast = true;
  const w = getGalaxy().find((x) => x.index > 1 && x.index < 499 && !x.special && x.hazard === kind && layoutFor(x.index, 'engineer').zones.some((z) => z.kind === 'hazard'))!;
  g.engine.scenes.warp('planet', { world: w.index, dev: true });
  g.settle();
  const zone = (g.world() as unknown as { layout: ReturnType<typeof layoutFor> }).layout.zones.find((z) => z.kind === 'hazard' && z.hazard === kind)!;
  const [x0, z0, x1, z1] = zone.rects[0]!;
  (g.world() as unknown as { units: { hiddenUntil: number } }).units.hiddenUntil = 1e9; // nobody interrupts
  g.world().teleportPlayer((x0 + x1) / 2, (z0 + z1) / 2);
  s.player.health = 100;
  g.tick(60);
  return 100 - s.player.health;
}
for (const m of SUIT_MODS) {
  if (!m.hazard) continue;
  const bare = drain(m.hazard, []);
  ok(bare > 1, `${m.hazard} drains an unprotected suit (${bare.toFixed(2)} in 1 s)`);
  eq(drain(m.hazard, [m.id]), 0, `${m.name}: ${m.desc}`);
  eq(HAZARD_MOD[m.hazard as 'heat'], m.id, `${m.name} matches its hazard`);
  const armored = drain(m.hazard, ['armor']);
  ok(Math.abs(armored - bare * 0.8) < 1e-6, `Armor Weave: 20% less from ${m.hazard} (${bare.toFixed(3)} -> ${armored.toFixed(3)})`);
}
rich('engineer');
ok(buySuitMod(gs(), 'armor').ok && gs().player.suit.mods.includes('armor'), 'Armor Weave is on sale');

section('ship upgrades');
{
  const s = newGameState();
  s.ship.scrap = 9999;
  for (const id of PARTS) s.inventory[id] = 999;
  while (upgradeReactor(s).ok);
  /** The ship as a fight starts it, with every bar this system can take. */
  const full = (k: ShipSystemId): ShipSim => {
    const p = createPlayerShip(s);
    for (const o of SHIP_SYSTEMS) if (o !== k) setPower(p, o, 0);
    setPower(p, k, 99);
    return p;
  };
  for (const k of SHIP_SYSTEMS) {
    while (s.ship.systems[k].level < SYSTEM_MAX[k]) {
      const bars = effPower(full(k), k);
      ok(upgradeSystem(s, k).ok, `raise ${k}`);
      const p = full(k), lv = s.ship.systems[k].level;
      eq(effPower(p, k), bars + 1, `${k} ${lv}: one more bar to power in a fight`);
      if (k === 'shields') ok(systemEffect(k, lv).startsWith(`${maxLayers(p)} layer`), `shields ${lv}: ${systemEffect(k, lv)}`);
      if (k === 'engines') {
        const foe = createPlayerShip(newGameState());
        setPower(foe, 'sensors', 0);
        p.crew = [];
        eq(`${Math.round(evasion(p, foe) * 100)}% evasion at full power`, systemEffect(k, lv), `engines ${lv}`);
      }
      if (k === 'sensors') {
        const foe = createPlayerShip(newGameState());
        const blind = evasion(foe, { ...p, rooms: { ...p.rooms, sensors: { ...p.rooms.sensors, power: 0 } }, crew: [] });
        eq(`enemy interiors + ${Math.round((blind - evasion(foe, { ...p, crew: [] })) * 100)}% enemy evasion cut`, systemEffect(k, lv), `sensors ${lv} (one bar already shows interiors: hud.ts seeInside)`);
      }
    }
  }
  ok(systemEffect('sensors', 1).startsWith('enemy interiors'), 'sensors 1 shows interiors, so level 2 does not sell them');
  for (let p = nextPlating(s); p; p = nextPlating(s)) {
    const hull = createPlayerShip(s).hullMax;
    ok(buyPlating(s).ok && createPlayerShip(s).hullMax === hull + p.hull, `${p.name}: +${p.hull} hull in a fight`);
  }
}

section('refund on load');
rich('scout');
{
  const s = gs();
  s.ship.scrap = 10;
  s.inventory = { logic: 1 };
  s.location = { scene: 'ship', spawn: 'bridge' };
  s.robot.upgrades = ['chassis_1', 'ab_tether_1', 'ab_tether_2', 'ab_recon_1', 'cell_1'];
  ok(save('slot1'), 'a save with three dead upgrades');
  ok(load('slot1'), 'loads');
  eq(gs().robot.upgrades.join(), 'chassis_1,cell_1', 'dead upgrades are gone, working ones stay');
  eq(gs().ship.scrap, 10 + 20 + 45 + 20, 'scrap back in full');
  eq(count('logic'), 1 + 1 + 2 + 1, 'Logic Cores back');
  eq(count('antenna'), 1 + 2 + 1, 'Antenna Arrays back');
  ok(gs().story.log.some((l) => /3 ability upgrades/.test(l.text) && /85 scrap/.test(l.text)), 'the log says what came back');
  ok(save('slot1') && load('slot1'), 'save and load again');
  eq(gs().ship.scrap, 95, 'paid once');
  eq(gs().story.log.filter((l) => /ability upgrade/.test(l.text)).length, 1, 'logged once');
}
rich('engineer');
{
  const s = gs();
  s.ship.scrap = 0;
  s.inventory = {};
  s.location = { scene: 'ship', spawn: 'bridge' };
  s.robot.upgrades = ['ab_construct_1', 'ab_construct_2'];
  save('autosave');
  applyChapter('earth');
  ok(continueGame(), 'Continue');
  eq(gs().robot.upgrades.join(), 'ab_construct_2', 'the working tier stays, the empty one is refunded');
  eq(`${gs().ship.scrap}/${count('logic')}/${count('servo')}`, '20/1/1', 'its price came back');
}
eq(g.errors[0] ?? '', '', 'nothing threw');
done('progress/upgrades');
