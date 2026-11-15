// The outer lattice without real-time combat: each spawn group (west / east / north) is one Choir-touched encounter
// unit (planEncounters on Cantor's Deep: sector 4, tier 3-4 species, levels ~41-47) guarding a warden node. Beat the
// pack and its node goes quiet; all three quiet = act one done. Beaten groups persist in state.ext['finale.lattice'].

import type { Actor } from '../../engine';
import type { EnemyId } from '../../contracts/gameplay';
import { getWorld } from '../../systems/galaxy/travel';
import { gs } from '../../game';
import { planEncounters } from '../planet/encounters';
import { EncounterUnits, type EncounterUnit } from '../planet/units';
import type { PlanetScene } from '../planet/scene';
import { LATTICE_ENEMIES, SPOTS } from './map';
import { CANTOR } from './state';
import type { FinaleScene } from './scene';

const K_BEATEN = 'finale.lattice';
const K_LANDINGS = 'finale.landings';
export const LATTICE_GROUPS = ['west', 'east', 'north'] as const;

/** Groups whose pack was beaten (their node is silent). */
export function beatenGroups(): string[] {
  const v = gs().ext[K_BEATEN];
  if (Array.isArray(v)) return v as string[];
  const a: string[] = [];
  gs().ext[K_BEATEN] = a;
  return a;
}
export function markBeaten(group: string): void {
  const a = beatenGroups();
  if (!a.includes(group)) a.push(group);
}
export function resetLattice(): void {
  delete gs().ext[K_BEATEN];
  delete gs().ext[K_LANDINGS];
}
export function latticeQuiet(): boolean {
  const b = beatenGroups();
  return LATTICE_GROUPS.every((g) => b.includes(g));
}

export class Lattice {
  units: EncounterUnits | null = null;
  readonly nodes = new Map<string, Actor>();

  constructor(private sc: FinaleScene, onEngage: (u: EncounterUnit) => void) {
    const world = getWorld(CANTOR);
    const beaten = beatenGroups();
    // the warden nodes: stationary spires, one per group
    for (const e of LATTICE_ENEMIES) {
      if (e.id !== 'warden_node') continue;
      const a = sc.addActor({ id: `node_${e.group}`, sprite: 'enemy_warden_node', x: e.x, z: e.z, facing: 'down', radius: 0.5, solid: true });
      a.controlled = true;
      if (beaten.includes(e.group)) this.quiet(a, true);
      else a.glowTint('#ff4fd8', 1);
      this.nodes.set(e.group, a);
    }
    if (!world) return;
    const n = (typeof gs().ext[K_LANDINGS] === 'number' ? (gs().ext[K_LANDINGS] as number) : 0) + 1;
    gs().ext[K_LANDINGS] = n;
    const spawns = LATTICE_ENEMIES.filter((e) => e.id !== 'warden_node' && !beaten.includes(e.group))
      .map((e) => ({ id: e.id as EnemyId, x: e.x, z: e.z, group: e.group }));
    if (!spawns.length) return;
    const plans = planEncounters(world, spawns, { landing: n, tutorialDone: true, origin: { x: SPOTS.landing.x, z: SPOTS.landing.z } });
    for (const p of plans) {
      p.setup = { ...p.setup, backdrop: 'cantor', intro: p.setup.intro ?? 'Choir-touched robots step off the lattice. The song bends around them.' };
    }
    // EncounterUnits only uses GameScene members (actors, particles, interactables, controlActive, player).
    this.units = new EncounterUnits(sc as unknown as PlanetScene, plans, onEngage);
  }

  /** A node goes quiet: its glow fades and the prism stops flickering. */
  quiet(a: Actor, instant = false): void {
    a.glowTint('#ffffff', 0);
    a.tint('#5a5f70', 0.7);
    if (!instant) {
      this.sc.particles.burst('sparkles', a.x, 1.4, a.z, 20, { radius: 0.6, color: '#6fe6ff' });
      a.flash('#6fe6ff', 0.5);
    }
  }

  silence(group: string): void {
    markBeaten(group);
    const a = this.nodes.get(group);
    if (a) this.quiet(a);
  }

  /** Take every remaining unit off the map (debug / the core). */
  clear(): void {
    const us = this.units;
    if (!us) return;
    for (const u of us.live) us.remove(u);
  }

  update(dt: number): EncounterUnit | null {
    return this.units?.update(dt) ?? null;
  }

  dispose(): void {
    this.units?.dispose();
    this.units = null;
  }
}
