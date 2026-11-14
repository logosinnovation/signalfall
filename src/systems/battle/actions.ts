// Non-move player actions: Command, Partner Assist, items, swap, reboot, withdraw.
import { ROLE_COMMAND, type RobotUnit } from '../../contracts/battle';
import { companionSpecies, move, species } from './data';
import { applyStage, cureStatus, heal } from './effects';
import { performMove } from './execute';
import { activeE, activeP, capName, effStat, hasTrait, makeFighter, nameOf, ref } from './fighter';
import { enemyDefeated } from './rewards';
import { chance, hashSeed } from './rng';
import type { BattleState, Fighter, TurnEvent } from './types';
import { weaknessesOf } from './traits';
import { createUnit } from './units';

export const COMMAND_COOLDOWN = 3;
/** Partner Assist deals at most this fraction of the target's max integrity. */
export const ASSIST_CAP = 0.5;
export const REBOOT_THRESHOLD = 0.35;
export const BATTLE_ITEMS = ['biogel', 'coolant', 'reset_chip', 'capacitor'] as const;
export const ITEM_LABEL: Readonly<Record<string, string>> = {
  biogel: 'Biogel', coolant: 'Coolant', reset_chip: 'Reset Chip', capacitor: 'Capacitor', logic: 'Logic Core',
};

export function useCommand(s: BattleState, ev: TurnEvent[]): void {
  const role = s.role ?? 'engineer';
  const c = ROLE_COMMAND[role];
  const p = activeP(s);
  const e = activeE(s);
  s.commandCd = COMMAND_COOLDOWN + 1; // the end-of-turn tick brings it to 3
  ev.push({ t: 'command', id: c.id, name: c.name, text: `Command: ${c.name}!` });
  if (c.id === 'field_repair') heal(p, p.maxIntegrity * 0.35, ev);
  else if (c.id === 'scan') {
    s.revealed = true;
    ev.push({ t: 'text', text: `Scan complete: ${capName(e)} is open to ${weakText(e)}.` });
    for (const f of s.player) if (f.unit.integrity > 0 && f.stages.accuracy < 1) applyStage(f, 'accuracy', 1 - f.stages.accuracy, ev, false);
  } else if (c.id === 'expose') {
    s.revealed = true;
    // Expose does not stack: it brings Shielding down to −2 at most.
    if (e.stages.shielding > -2) applyStage(e, 'shielding', -2 - e.stages.shielding, ev, true);
    ev.push({ t: 'text', text: `Weakness exposed: ${weakText(e)}.` });
  } else if (c.id === 'overcharge') {
    p.overcharged = true;
    ev.push({ t: 'text', text: `${capName(p)} is overcharged. Next attack ×1.6, ignores shields.` });
  }
}

function weakText(e: Fighter): string {
  const sp = species(e.unit.species);
  const w = weaknessesOf(sp.types, sp.traits);
  return w.length ? w.join(' and ') : 'nothing in particular';
}

/** Juno's robot (the partner role's companion at the lead's level) fires its signature move, free. */
export function useAssist(s: BattleState, ev: TurnEvent[]): void {
  s.assistUsed = true;
  const role = s.partnerRole ?? 'scout';
  const spId = companionSpecies(role);
  const sig = species(spId).learnset.map((l) => l.move).find((m) => move(m).signature) ?? species(spId).learnset[0]!.move;
  const lead = s.player[0]!;
  const helper: RobotUnit = createUnit(spId, lead.unit.level, hashSeed('assist', s.setup.seed), { uid: 'partner', quirks: false });
  const hf = makeFighter(helper, 'player');
  ev.push({ t: 'assist', move: sig, name: move(sig).name, text: `Juno's robot cuts in!` });
  const cap = Math.max(1, Math.round(activeE(s).maxIntegrity * ASSIST_CAP));
  performMove(s, hf, activeE(s), sig, ev, { free: true, label: "Juno's robot", virtual: true, damageCap: cap });
}

export function canUseItem(s: BattleState, item: string, f: Fighter | undefined): boolean {
  if (!f || (s.items[item] ?? 0) <= 0 || f.unit.integrity <= 0) return false;
  switch (item) {
    case 'biogel': return f.unit.integrity < f.maxIntegrity;
    case 'coolant': return f.unit.status === 'overheat';
    case 'reset_chip': return f.unit.status === 'shorted' || f.unit.status === 'jammed';
    case 'capacitor': return f.unit.energy < f.maxEnergy;
    default: return false;
  }
}

export function useItem(s: BattleState, item: string, f: Fighter, ev: TurnEvent[]): void {
  s.items[item] = (s.items[item] ?? 0) - 1;
  s.itemsUsed[item] = (s.itemsUsed[item] ?? 0) + 1;
  ev.push({ t: 'item', item, target: ref(f), text: `Used ${ITEM_LABEL[item] ?? item} on ${nameOf(f)}.` });
  if (item === 'biogel') heal(f, f.maxIntegrity * 0.4 * (hasTrait(f, 'resourceful') ? 1.25 : 1), ev);
  else if (item === 'coolant' || item === 'reset_chip') cureStatus(f, ev);
  else if (item === 'capacitor') {
    const before = f.unit.energy;
    f.unit.energy = Math.min(f.maxEnergy, f.unit.energy + Math.round(f.maxEnergy * 0.5));
    ev.push({ t: 'energy', target: ref(f), amount: f.unit.energy - before, energy: f.unit.energy, max: f.maxEnergy, text: `${capName(f)} recharged.` });
  }
}

export function doSwap(s: BattleState, to: number, ev: TurnEvent[]): void {
  const from = activeP(s);
  s.pa = to;
  const nf = activeP(s);
  from.stages = { attack: 0, defense: 0, tech: 0, shielding: 0, speed: 0, accuracy: 0, evasion: 0 };
  from.overcharged = false;
  from.critUp = false;
  from.charging = null;
  if (from.unit.status === 'jammed') from.unit.status = null;
  nf.fought = true;
  ev.push({ t: 'swap', side: 'player', from: from.unit.uid, to: nf.unit.uid, index: to, text: `Go, ${nameOf(nf)}!` });
}

/** Chance (0..1) that a Logic Core reboots the active enemy now; 0 when not allowed. */
export function rebootChance(s: BattleState): number {
  if (!s.setup.canReboot || s.phase !== 'choose') return 0;
  const e = activeE(s);
  const sp = species(e.unit.species);
  if (!sp.rebootable || e.unit.integrity <= 0) return 0;
  const frac = e.unit.integrity / e.maxIntegrity;
  if (frac > REBOOT_THRESHOLD) return 0;
  let c = (sp.rebootRate / 255) * (0.4 + 0.9 * (1 - frac));
  if (e.unit.status === 'frozen' || e.unit.status === 'shorted') c *= 1.5;
  if (s.role === 'engineer') c *= 1.25;
  return Math.max(0.02, Math.min(0.95, c));
}

export function canReboot(s: BattleState): boolean {
  return (s.items.logic ?? 0) > 0 && rebootChance(s) > 0;
}

/** Returns true when the enemy was rebooted (it leaves the fight). */
export function tryReboot(s: BattleState, ev: TurnEvent[]): boolean {
  const e = activeE(s);
  const c = rebootChance(s);
  s.items.logic = (s.items.logic ?? 0) - 1;
  s.itemsUsed.logic = (s.itemsUsed.logic ?? 0) + 1;
  ev.push({ t: 'reboot_try', target: ref(e), chance: c, text: `Logic Core in. Rebooting ${nameOf(e)}...` });
  if (!chance(s, c)) {
    ev.push({ t: 'reboot_fail', target: ref(e), text: `The Hush pulled it back. Reboot failed.` });
    return false;
  }
  const u = e.unit;
  const restored: RobotUnit = { ...u, uid: `r${hashSeed('reboot', s.setup.seed, u.uid, s.turn).toString(36)}`, status: null, moves: [...u.moves], upgrades: [...u.upgrades], quirks: { ...(u.quirks ?? {}) } };
  restored.integrity = e.maxIntegrity;
  restored.energy = e.maxEnergy;
  s.rebooted.push(restored);
  enemyDefeated(s, e, true, ev);
  e.out = true;
  u.integrity = 0;
  ev.push({ t: 'reboot_ok', target: ref(e), unit: restored, text: `Its colors are coming back. ${species(u.species).name} rebooted!` });
  return true;
}

export function withdrawChance(s: BattleState): number {
  if (!s.setup.canWithdraw) return 0;
  const r = effStat(activeP(s), 'speed') / effStat(activeE(s), 'speed');
  return Math.max(0.35, Math.min(1, 0.4 + 0.4 * r));
}
