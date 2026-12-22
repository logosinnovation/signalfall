// Self-check for the upgrade rules (Node): npx tsx src/systems/upgrades/check.ts
// Not imported by the game. Exits non-zero on failure.

import { newGameState, ROLES, SHIP_SYSTEMS } from '../../contracts/state';
import { ABILITIES, SUIT_MODS } from '../../contracts/gameplay';
import {
  applyPaint, buyPlating, buyRobotUpgrade, buySuitMod, buyWeapon, cycleStation, repairFull, repairHullAlloy, repairRobot,
  ABILITY_MASTERY, refundWithdrawn, robotStats, robotUpgrades, sellWeapon, SUIT_PAINTS, systemCost, SYSTEM_MAX, upgradeReactor, upgradeSystem, weaponBlueprints,
} from './index';

let bad = 0;
const ok = (label: string, cond: boolean, extra = ''): void => {
  if (!cond) {
    bad++;
    console.log(`FAIL ${label} ${extra}`);
  }
};

const rich = () => {
  const s = newGameState();
  s.player.role = 'engineer';
  s.robot.role = 'engineer';
  s.player.suit.issued = true;
  s.ship.scrap = 5000;
  for (const id of ['servo', 'capacitor', 'alloy', 'lens', 'coolant', 'logic', 'antenna', 'biogel', 'quantum']) s.inventory[id] = 99;
  return s;
};

// robot
{
  const s = rich();
  s.robot.integrity = 40;
  ok('repair biogel', repairRobot(s, 'biogel').ok && s.robot.integrity === 70 && s.inventory.biogel === 98);
  ok('repair full', repairFull(s).ok && s.robot.integrity === s.robot.integrityMax);
  ok('repair when full fails', !repairRobot(s, 'alloy').ok);
  ok('chassis 2 needs chassis 1', !buyRobotUpgrade(s, 'chassis_2').ok);
  ok('chassis 1', buyRobotUpgrade(s, 'chassis_1').ok && s.robot.integrityMax === 115);
  ok('chassis 2 needs level 3', !buyRobotUpgrade(s, 'chassis_2').ok);
  s.robot.level = 10;
  for (const u of robotUpgrades('engineer')) if (!s.robot.upgrades.includes(u.id)) ok(`buy ${u.id}`, buyRobotUpgrade(s, u.id).ok);
  const st = robotStats(s);
  ok('stats chassis 3', st.chassis === 3 && st.cell === 3 && st.bonusIntegrity === 50 && st.bonusEnergy === 50);
  ok('construct mastered', st.abilities.length === 4 && st.abilities.filter((a) => a.tier === 2).map((a) => a.id).join() === 'construct');
  ok('foreign ability refused', !buyRobotUpgrade(s, 'ab_ration_synth_2').ok);
  ok('withdrawn tier refused', !buyRobotUpgrade(s, 'ab_construct_1').ok);
  const sold = ROLES.flatMap((r) => robotUpgrades(r).filter((u) => u.kind === 'ability'));
  ok('only the abilities listed in ABILITY_MASTERY are sold', sold.length === Object.keys(ABILITY_MASTERY).length && sold.every((u) => ABILITIES.some((a) => a.id === u.ability && a.owner === 'robot')));
  s.robot.upgrades.push('ab_construct_1');
  ok('refund', refundWithdrawn(s)?.paid.scrap === 20 && !s.robot.upgrades.includes('ab_construct_1') && refundWithdrawn(s) === null);
  const fresh = newGameState();
  ok('stats never throw on a fresh state', robotStats(fresh).abilities.length === 0);
}
// ship
{
  const s = rich();
  for (const k of SHIP_SYSTEMS) {
    while (s.ship.systems[k].level < SYSTEM_MAX[k]) ok(`upgrade ${k}`, upgradeSystem(s, k).ok);
    ok(`${k} capped`, !upgradeSystem(s, k).ok);
  }
  ok('power never exceeds reactor', SHIP_SYSTEMS.reduce((n, k) => n + s.ship.systems[k].power, 0) <= s.ship.reactor);
  while (upgradeReactor(s).ok);
  ok('reactor 20', s.ship.reactor === 20);
  ok('system cost grows', systemCost('shields', 6).scrap > systemCost('shields', 2).scrap);
  s.ship.hull = 10;
  ok('hull alloy', repairHullAlloy(s).ok && s.ship.hull === 15);
  ok('plating', buyPlating(s).ok && s.ship.hullMax === 35);
  ok('locked blueprint', !buyWeapon(s, 'seeder_lance').ok);
  s.story.phase = 3;
  ok('all blueprints at phase 3', weaponBlueprints(s).every((b) => b.unlocked));
  ok('buy 3 weapons', buyWeapon(s, 'burst_laser').ok && buyWeapon(s, 'ion_blast').ok && buyWeapon(s, 'missile_pod').ok);
  ok('max 4', !buyWeapon(s, 'heavy_laser').ok && s.ship.weapons.length === 4);
  const sc = s.ship.scrap;
  ok('sell', sellWeapon(s, 0).ok && s.ship.scrap === sc + 15 && s.ship.weapons.length === 3);
  s.ship.weapons = ['pulse_laser'];
  ok('cannot sell last', !sellWeapon(s, 0).ok);
}
// suit + crew
{
  const s = rich();
  for (const m of SUIT_MODS) ok(`suit ${m.id}`, buySuitMod(s, m.id).ok);
  ok('paint', applyPaint(s, SUIT_PAINTS[5]!.id).ok && s.player.suit.color === SUIT_PAINTS[5]!.color);
  s.ship.crew = [0, 1, 2].map((i) => ({ id: `c${i}`, name: `C${i}`, sprite: 'crew_crawler', station: null, skill: 1, hp: 100 }));
  ok('cycle', cycleStation(s, 'c0').ok && s.ship.crew[0]!.station === 'shields');
  cycleStation(s, 'c1');
  cycleStation(s, 'c2');
  ok('cap 2 per station', s.ship.crew[2]!.station === 'engines', String(s.ship.crew[2]!.station));
}

console.log(bad ? `${bad} failure(s)` : 'upgrades: all checks passed');
if (bad) process.exit(1);
