// What the screen shows. resolveTurn mutates the BattleState before anything is animated, so the overlay keeps its own
// display copy of each side's active robot and updates it event by event (then syncs to the state after a turn).
import type { BattleType, RobotUnit, StatusId } from '../../contracts/battle';
import type { SpriteSheet } from '../../contracts/art';
import { composeSpecies } from '../../art/battle/index';
import { activeE, activeP, nameOf, species, type BattleState, type Fighter, type Side, type StageKey } from '../../systems/battle';

export type Pose = 'idle' | 'attack' | 'hurt' | 'down' | 'gone';

export interface Vis {
  side: Side;
  uid: string;
  name: string;
  speciesId: string;
  level: number;
  types: BattleType[];
  hushed: boolean;
  /** Shown integrity (animated toward hp), the trailing ghost, and the max. */
  shown: number;
  hp: number;
  ghost: number;
  ghostHold: number;
  max: number;
  energy: number;
  energyShown: number;
  emax: number;
  status: StatusId | null;
  stages: Partial<Record<StageKey | 'shield', number>>;
  /** Stage offsets (px at UI scale) and visual state. */
  dx: number;
  dy: number;
  alpha: number;
  flash: number;
  flashColor: string;
  pose: Pose;
  poseT: number;
  /** 0..1 beam in/out (swap). 1 = fully present. */
  beam: number;
  /** Shake amplitude (reboot fail, hits). */
  shake: number;
  xp: number;
  xpFrom: number;
  xpTo: number;
  sheet: SpriteSheet;
}

const sheets = new Map<string, SpriteSheet>();

/** Composed sheet for a species (player robots restored, enemies as their recipe says). Cached. */
export function sheetFor(speciesId: string, hushed: boolean): SpriteSheet {
  const key = `${speciesId}|${hushed ? 1 : 0}`;
  let s = sheets.get(key);
  if (!s) {
    const sp = species(speciesId);
    s = composeSpecies({ ...sp.sprite, hushed: hushed && !!sp.sprite.hushed });
    sheets.set(key, s);
  }
  return s;
}

export function visOf(f: Fighter, side: Side): Vis {
  const sp = species(f.unit.species);
  const hushed = side === 'enemy' && !!sp.sprite.hushed;
  return {
    side,
    uid: f.unit.uid,
    name: f.unit.nickname ?? (side === 'enemy' ? sp.name : nameOf(f)),
    speciesId: f.unit.species,
    level: f.unit.level,
    types: [...sp.types],
    hushed,
    shown: f.unit.integrity,
    hp: f.unit.integrity,
    ghost: f.unit.integrity,
    ghostHold: 0,
    max: f.maxIntegrity,
    energy: f.unit.energy,
    energyShown: f.unit.energy,
    emax: f.maxEnergy,
    status: f.unit.status ?? null,
    stages: { ...f.stages, shield: f.shieldTurns > 0 ? 1 : 0 },
    dx: 0,
    dy: 0,
    alpha: 1,
    flash: 0,
    flashColor: '#ffffff',
    pose: f.unit.integrity > 0 ? 'idle' : 'down',
    poseT: 0,
    beam: 1,
    shake: 0,
    xp: f.unit.xp,
    xpFrom: f.unit.xp,
    xpTo: f.unit.xp,
    sheet: sheetFor(f.unit.species, hushed),
  };
}

/** Bring a Vis in line with the authoritative fighter (after a turn's events are all shown). */
export function syncVis(v: Vis, f: Fighter): void {
  v.hp = f.unit.integrity;
  v.max = f.maxIntegrity;
  v.energy = f.unit.energy;
  v.emax = f.maxEnergy;
  v.status = f.unit.status ?? null;
  v.level = f.unit.level;
  v.stages = { ...f.stages, shield: f.shieldTurns > 0 ? 1 : 0 };
  if (v.pose !== 'down' && v.pose !== 'gone' && f.unit.integrity <= 0) v.pose = 'down';
}

export function activeVis(b: BattleState): { p: Vis; e: Vis } {
  return { p: visOf(activeP(b), 'player'), e: visOf(activeE(b), 'enemy') };
}

/** A squad member (for chips, swap and biogel lists). */
export function unitLabel(u: RobotUnit): string {
  return u.nickname ?? species(u.species).name;
}

/** Linear approach for animated numbers. */
export function approach(cur: number, to: number, rate: number, dt: number, minPerSec = 30): number {
  const d = to - cur;
  const step = Math.max(Math.abs(d) * Math.min(1, rate * dt), minPerSec * dt);
  return Math.abs(d) <= step ? to : cur + Math.sign(d) * step;
}

/** Tick a Vis' animated values. */
export function tickVis(v: Vis, dt: number): void {
  v.shown = approach(v.shown, v.hp, 5, dt, v.max * 0.35);
  if (v.ghostHold > 0) v.ghostHold -= dt;
  else v.ghost = approach(v.ghost, v.shown, 2.5, dt, v.max * 0.2);
  if (v.ghost < v.shown) v.ghost = v.shown;
  v.energyShown = approach(v.energyShown, v.energy, 6, dt, v.emax * 0.4);
  v.flash = Math.max(0, v.flash - dt);
  v.shake = Math.max(0, v.shake - dt * 2);
  v.poseT += dt;
}
