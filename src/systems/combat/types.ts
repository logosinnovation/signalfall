// Public and internal types of the combat system.

import type { SfxId } from '../../contracts/audio';
import type { GateSite, Hazard } from '../../contracts/gameplay';
import type { CrewMember, GameState, Role } from '../../contracts/state';
import type { Actor, RNG, UI, WorldScene } from '../../engine';
import type { CombatEnemyDef } from './defs';
import type { Fx } from './fx';

export interface CombatOptions {
  state: GameState;
  player: Actor;
  robot: Actor;
  partner?: Actor;
  partnerRobot?: Actor;
  role: Role;
  partnerRole: Role;
  /**
   * Gates the controller should manage: it adds an interact prompt at each gate's `use` point, runs the
   * player's own solution (or Partner Assist) with performGateSolution, and lets ability/skill keys pressed near
   * a gate solve it. Leave empty if the scene drives gates itself.
   */
  gates?: GateSite[];
  /** Ids of gates already solved (they get no prompt). */
  solvedGates?: string[];
  /** Rebooted robots walk here and leave (landing zone). Default: the player's position at attach time. */
  landingZone?: { x: number; z: number };
  /**
   * Apply rewards directly to the state (XP + level ups, loot to inventory, scrap, crew, stats). Default false:
   * the game layer listens to the combat events and banks them itself. The dev arena sets true.
   */
  autoApply?: boolean;
  /** HUD options. vitals: also draw player health and robot integrity (default false; the game HUD owns them). */
  hud?: { vitals?: boolean; visible?: boolean };
  /** Seconds a non-Engineer must hold interact to reboot (default 1.5). */
  rebootHold?: number;
}

export interface SpawnOpts {
  /** Group id: an alerted enemy alerts its whole group. Default: one group per spawnGroup call, else none. */
  group?: string;
  /** Home point for the leash (default: spawn point). */
  home?: { x: number; z: number };
  facing?: 'down' | 'up' | 'left' | 'right';
  /** Start aggroed on the player. */
  aggro?: boolean;
  /** HP multiplier (difficulty scaling). */
  hpMul?: number;
  /** Damage multiplier (difficulty scaling). */
  dmgMul?: number;
}

export type EnemyState =
  | 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'return' | 'flee'
  | 'disabled' | 'rebooting' | 'leaving' | 'gone';

/** Read-only view of an enemy for game code and tests. */
export interface EnemyHandle {
  readonly uid: number;
  readonly id: string;
  readonly def: CombatEnemyDef;
  readonly actor: Actor;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly state: EnemyState;
  readonly aggro: boolean;
  readonly group: string | null;
}

export interface CombatController {
  /** Run one fixed tick. Call from the host scene's tick(dt). */
  update(dt: number): void;
  /** Draw the combat HUD, damage numbers and enemy bars. Call from the host scene's hud(ui). */
  drawUI(ui: UI): void;
  /** Remove everything the controller added (enemies, fx, interactables) and restore the robot follower. */
  dispose(): void;

  spawnEnemy(id: string, x: number, z: number, opts?: SpawnOpts): EnemyHandle;
  /** Spawn `count` (default def.pack) around (x, z) sharing one group. */
  spawnGroup(id: string, x: number, z: number, count?: number, opts?: SpawnOpts): EnemyHandle[];
  /** Instantly remove every enemy (no rewards). */
  clearEnemies(): void;
  readonly enemies: readonly EnemyHandle[];
  /** Any hostile enemy currently aggroed. */
  readonly aggro: boolean;
  /** Player health reached 0 (combat:downed was emitted). Cleared by revive(). */
  readonly downed: boolean;
  /** Restore the player after being downed (sets health, clears the flag). */
  revive(health?: number): void;

  /** Hazard zone tick: drains health unless the suit has the matching mod (Scientist drains half). Returns the drain. */
  hazardTick(zone: Hazard, dt?: number): number;
  /** Check and spend energy + cooldown for an ability (robot or player). Returns false (with a toast) when not ready. */
  tryUseAbility(id: string, opts?: { silent?: boolean; free?: boolean; ignoreCooldown?: boolean }): boolean;
  /** Seconds left on an ability's cooldown (0 = ready). */
  cooldown(id: string): number;
  /** Partner Assist charge 0..1 (1 = ready). */
  readonly assistCharge: number;
  /** Solve a managed gate now: own solution, or Partner Assist when `assist` (returns false if nobody can). */
  solveGate(gateId: string, assist?: boolean): boolean;
  /** Ids of managed gates that are solved. */
  readonly solvedGates: readonly string[];
  /** Damage the player (respects i-frames, shields, armor). */
  damagePlayer(amount: number, from?: { x: number; z: number }): void;
  /** Multi-Tool heat 0..1 and overheat flag. */
  readonly heat: number;
  readonly overheated: boolean;
  /** Pause all combat simulation (enemies freeze, input ignored). */
  paused: boolean;
  /** Hide the HUD (enemy bars and numbers still draw). */
  hudVisible: boolean;
  /** Debug snapshot (small JSON). */
  snapshot(): Record<string, unknown>;
}

// ───────────────────────────── internal ─────────────────────────────
export type TargetKind = 'player' | 'robot' | 'partner' | 'partnerRobot' | 'decoy' | 'turret' | 'barricade';

export interface Target {
  kind: TargetKind;
  actor: Actor | null;
  x: number;
  z: number;
  y: number;
  r: number;
  /** Lower = preferred (distance multiplier). */
  weight: number;
  /** Deployable index for decoys/turrets/barricades. */
  ref?: unknown;
}

export interface ShotOpts {
  x: number;
  z: number;
  y?: number;
  angle: number;
  speed: number;
  damage: number;
  color: string;
  range?: number;
  size?: number;
  look?: 'bolt' | 'orb';
  /** Splash radius (0 = single target). */
  splash?: number;
  pierce?: boolean;
  knockback?: number;
}

/** What enemy AI needs from the controller. */
export interface EnemyCtx {
  readonly scene: WorldScene;
  readonly fx: Fx;
  readonly rng: RNG;
  /** Enemy-facing targets (cloaked player excluded). */
  targets(): Target[];
  hurtTarget(t: Target, dmg: number, from: { x: number; z: number }): void;
  /** Hurt every ally inside a circle (shockwaves, explosions). */
  hurtAllies(x: number, z: number, r: number, dmg: number, from: { x: number; z: number }): void;
  enemyShot(o: ShotOpts): void;
  spawnMinion(id: string, x: number, z: number, parentUid: number): void;
  minionCount(parentUid: number): number;
  sfx(id: SfxId, opts?: { volume?: number; pitch?: number }): void;
  shake(amount: number, sec: number): void;
  alert(uid: number): void;
  /** Rebooted robots head here. */
  landing: { x: number; z: number };
}

/** Event payloads (engine.events). */
export interface CombatEvents {
  'combat:disabled': { uid: number; enemy: string; name: string; rebootable: boolean; x: number; z: number };
  'combat:rebooted': { uid: number; enemy: string; crew: CrewMember; x: number; z: number };
  /** `fled: true` when a raider or wildlife ran off and dropped its loot (not a player Salvage). */
  'combat:salvaged': { uid: number; enemy: string; loot: Record<string, number>; scrap: number; x: number; z: number; fled?: boolean };
  'combat:downed': { x: number; z: number };
  'combat:xp': { amount: number; source: string };
  'combat:aggro': { aggro: boolean };
  'combat:gate': { id: string; type: string; ability: string; assist: boolean };
  'combat:scan': { x: number; z: number; radius: number; kind: 'pulse_scan' | 'recon' | 'analyze' };
}
