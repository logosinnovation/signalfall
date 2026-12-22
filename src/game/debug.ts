// Debug namespaces on window.__game:
//   __game.cheat    setRole, chapter(id, role?), give(item, n), flag(k, v), health(n), phase(n), save(slot), load(slot)
//   __game.autoplay run(role) -> { ok, steps, failures, errors }, runAll(),
//                   full(role, { ending }) -> Promise<summary> (the whole game), last (the last full() result)
// Autoplay drives the game through the public hook (teleport + strict interact + advance + choose) and the owners'
// debug namespaces (__game.mission, __game.space, __game.finale) in fast mode, and asserts the key state after each beat.

import type { Engine, SaveSlot, WorldScene } from '../engine';
import { ROLES, type Role } from '../contracts/state';
import { addItem, count, emitChange, gs, hasItem, isFlag, latestSave, load, save, setFlag, setHealth } from './game';
import { applyChapter, setRole } from './chapters';
import { syncHelmet } from './actors';
import { P as SHIP_P } from '../scenes/ship/map';
import { criticalPath, getGalaxy, getWorld, LIGHTHOUSES, quietOpen, shortestPath, WORLD } from '../systems/galaxy';
import { wardenSetup, worldBand } from '../systems/battle';
import type { EngagementSetup } from '../contracts/battle';
import { hashSeed } from '../systems/battle/rng';
import { bestSquad, bestSquadFor, readiness } from './autoready';
import { relayGuardianBase } from './bosses';

interface Hook {
  scene(): string;
  warp(id: string, params?: unknown): void;
  dialogue(): { open: boolean; speaker: string; text: string; choices: string[] | null };
  advance(): void;
  choose(i: number): void;
  modal(): string | null;
  player(): { x: number; z: number } | null;
  teleport(x: number, z: number): void;
  interactables(): { id: string; x: number; z: number; label: string }[];
  interact(id: string, opts?: { strict?: boolean }): boolean;
  typeText(t: string): void;
  press(a: string): void;
}

/** Owner debug namespaces the autoplay uses (all optional: a missing one is a failure, never a throw). */
interface MissionNs {
  info(): {
    active: boolean; restored?: boolean; climax?: boolean; guardian?: boolean; enemies?: number;
    gates?: { id: string; solved: boolean }[]; pois?: { id: string; kind: string; taken: boolean }[];
  };
  goto(target: string): boolean;
  solveGates(): number;
  /** Resolves every encounter unit through engagements (auto); returns the units queued. */
  clearEnemies(): number;
  restoreRelay(o?: { skipTuning?: boolean; skipGuardian?: boolean }): boolean;
  fightGuardian(o?: { force?: 'withdrew' | 'lose' }): boolean;
  tune(): boolean;
  complete(): boolean;
}
interface SquadNs {
  levels(): { uid: string; species: string; level: number; integrity: number }[];
  train(o?: { lead?: number; min?: number; n?: number; max?: number }): boolean;
}
interface SpaceNs {
  jump(index: number, opts?: { event?: string | boolean; instant?: boolean; legal?: boolean; warden?: boolean }): boolean;
  autoResolveEvent(): string | null;
  winCombat(): boolean;
}
interface FinaleNs {
  toCore(): boolean;
  choose(kind: 'silence' | 'share'): string;
  stage(): number;
}

export interface AutoplayResult {
  ok: boolean;
  role: Role;
  steps: string[];
  failures: string[];
  errors: string[];
  warnings: number;
  ticks: number;
}

export type Ending = 'silence' | 'share';

export interface FullResult extends AutoplayResult {
  ending: Ending;
  /** Stage names in order, with ok flags. */
  stages: { name: string; ok: boolean; ticks: number }[];
  /** First stage that could not finish (null when the run reached the title). */
  stoppedAt: string | null;
  ms: number;
  final: Record<string, unknown>;
}

export function installDebug(engine: Engine): void {
  const cheat = {
    setRole: (role: Role, name?: string) => {
      if (!ROLES.includes(role)) return console.warn(`[cheat] unknown role "${role}"`);
      setRole(role, name);
    },
    /** Reset to the canonical entry state of a scene and warp there. */
    chapter: (id: string, role: Role = 'engineer') => {
      if (!applyChapter(id, role)) return false;
      engine.scenes.warp(id, { dev: true });
      syncHelmet(engine, true);
      return true;
    },
    give: (item: string, n = 1) => addItem(item, n),
    flag: (k: string, v: boolean | number | string = true) => setFlag(k, v),
    health: (n: number) => setHealth(n),
    phase: (n: 0 | 1 | 2 | 3) => {
      const s = gs();
      s.story.phase = n;
      s.galaxy.navLocked = n < 2;
      if (n >= 2) s.galaxy.assigned = null;
      emitChange();
    },
    save: (slot: SaveSlot = 'slot1') => save(slot),
    load: (slot: SaveSlot = 'autosave') => load(slot),
    time: (hhmm: string) => {
      const [h, m] = hhmm.split(':').map(Number);
      gs().clock.minutes = (h || 0) * 60 + (m || 0);
    },
  };
  engine.registerDebug('cheat', cheat);
  const autoplay = {
    run: (role: Role = 'engineer') => runAutoplay(engine, role),
    runAll: () => ROLES.map((r) => {
      const res = runAutoplay(engine, r);
      return { role: r, ok: res.ok, failures: res.failures, errors: res.errors, steps: res.steps.length };
    }),
    /**
     * Play the WHOLE game for a role: the spine, Halcyon, galaxy jumps (events auto-resolved, ship fights won), Choir
     * Fragments (for 'share'), three Lighthouses, triangulation, the Warden Ark, world 499, the finale, the ending, the
     * credits and the title. Resolves to a small summary; the full result stays in __game.autoplay.last.
     */
    full: (role: Role = 'engineer', o: { ending?: Ending } = {}) => runFull(engine, role, o.ending === 'share' ? 'share' : 'silence').then((r) => {
      autoplay.last = r;
      return {
        ok: r.ok, role: r.role, ending: r.ending, stoppedAt: r.stoppedAt, ms: r.ms, ticks: r.ticks, steps: r.steps.length,
        stages: r.stages.map((s) => `${s.ok ? 'ok' : 'FAIL'} ${s.name}`), failures: r.failures.slice(0, 12), errors: r.errors.slice(0, 6), final: r.final,
      };
    }),
    last: null as FullResult | null,
    /**
     * Formation check: in `scene` (default Nova, Juno assigned), walk the party north from open spots and count samples
     * where the robot, Juno or Juno's robot stands in front of (occludes) the player on screen.
     */
    formation: (role: Role = 'military', scene = 'nova') => formationCheck(engine, role, scene),
  };
  engine.registerDebug('autoplay', autoplay);
}

// ───────────────────────────── the driver (shared by run and full) ─────────────────────────────

class Driver {
  readonly steps: string[] = [];
  readonly failures: string[] = [];
  ticks = 0;
  readonly err0: number;
  readonly warn0: number;
  readonly hook: Hook;

  constructor(readonly engine: Engine, readonly role: Role) {
    this.hook = (window as unknown as { __game: Hook }).__game;
    this.err0 = engine.errors.length;
    this.warn0 = engine.warnings.length;
  }

  ns<T>(name: string): T | null {
    return (this.engine.debugNamespaces[name] as T | undefined) ?? null;
  }

  tick(n = 1): void {
    for (let i = 0; i < n; i++) {
      this.engine.tick();
      this.ticks++;
    }
  }

  world(): WorldScene | null {
    const c = this.engine.current as WorldScene | null;
    return c && 'inCutscene' in c ? c : null;
  }

  settledNow(): boolean {
    const e = this.engine;
    if (e.scenes.transitioning) return false;
    if (e.dialogue.open) return false;
    const w = this.world();
    if (w) return !w.inCutscene && !e.ui.blocking;
    return true;
  }

  /**
   * Advance dialogue / tick until `until` holds (or, without it, until settled for a few ticks). Non-dialogue modals
   * stop the pump (the caller handles them). `pick` chooses dialogue choices (default: the first).
   */
  pump(label: string, max = 6000, until?: () => boolean, pick: (choices: string[]) => number = () => 0): boolean {
    const e = this.engine, h = this.hook;
    let calm = 0;
    for (let i = 0; i < max; i++) {
      if (until && until()) return true;
      const top = e.ui.top();
      if (e.dialogue.open && (!top || top.id === 'dialogue')) {
        const d = h.dialogue();
        if (d.choices && d.choices.length) h.choose(Math.max(0, Math.min(pick(d.choices), d.choices.length - 1)));
        else h.advance();
      } else if (top && top.id !== 'dialogue' && !top.closed) {
        if (!until) return true;
      } else if (!until) {
        calm = this.settledNow() ? calm + 1 : 0;
        if (calm >= 3) return true;
      }
      this.tick(1);
    }
    this.failures.push(`${label}: timed out (scene=${h.scene()}, modal=${h.modal()})`);
    return false;
  }

  check(label: string, cond: boolean, detail = ''): boolean {
    if (cond) this.steps.push(`✓ ${label}`);
    else this.failures.push(`${label}${detail ? ` (${detail})` : ''}`);
    return cond;
  }

  note(text: string): void {
    this.steps.push(`• ${text}`);
  }

  waitModal(id: string, max = 3000): boolean {
    return this.pump(`wait modal ${id}`, max, () => this.hook.modal() === id);
  }

  waitScene(id: string, max = 3000): boolean {
    return this.pump(`wait scene ${id}`, max, () => this.hook.scene() === id && !this.engine.scenes.transitioning);
  }

  /**
   * Settle, teleport (to `at`, or else beside the interactable itself), then use it strictly (reach, enabled, no
   * cutscene/modal lock). With `at`, the stand point is the only one tried (the helm stand, a spawn).
   */
  interact(id: string, at?: { x: number; z: number } | [number, number], strict = true): boolean {
    const h = this.hook;
    this.pump(`settle before ${id}`);
    const it = h.interactables().find((i) => i.id === id);
    if (!it) {
      this.failures.push(`interactable "${id}" not available in ${h.scene()}`);
      return false;
    }
    const spots = at ? [Array.isArray(at) ? { x: at[0], z: at[1] } : at]
      : [{ x: it.x, z: it.z + 0.7 }, { x: it.x, z: it.z - 0.7 }, { x: it.x + 0.7, z: it.z }, { x: it.x - 0.7, z: it.z }, { x: it.x, z: it.z }];
    let ok = false;
    const warn = console.warn;
    for (let k = 0; k < spots.length && !ok; k++) {
      h.teleport(spots[k]!.x, spots[k]!.z);
      this.tick(2);
      // refusals at the probe spots are expected; only the final verdict counts
      if (k < spots.length - 1) console.warn = () => {};
      try {
        ok = h.interact(id, { strict });
      } finally {
        console.warn = warn;
      }
    }
    if (!ok) {
      const p = h.player();
      this.failures.push(`interact "${id}" refused in ${h.scene()} (player ${p ? `${p.x.toFixed(1)},${p.z.toFixed(1)}` : '?'}, target ${it.x.toFixed(1)},${it.z.toFixed(1)})`);
      return false;
    }
    this.tick(1);
    return true;
  }

  /** The robot is present in every walkable scene (and beside the player unless a cutscene moved it). */
  robotBeside(label: string, near = true): void {
    const w = this.world();
    if (!w || !w.player) return;
    if (!gs().player.role) return;
    const r = w.robot;
    if (!near) {
      this.check(`${label}: robot present`, !!r && !r.removed);
      return;
    }
    const d = r ? Math.hypot(r.x - w.player.x, r.z - w.player.z) : -1;
    this.check(`${label}: robot beside the player`, !!r && d < 3, r ? `d=${d.toFixed(2)}` : 'no robot');
  }

  errors(): string[] {
    return this.engine.errors.slice(this.err0);
  }

  result(): AutoplayResult {
    const errors = this.errors();
    return {
      ok: this.failures.length === 0 && errors.length === 0, role: this.role, steps: this.steps, failures: this.failures, errors,
      warnings: this.engine.warnings.length - this.warn0, ticks: this.ticks,
    };
  }
}

// ───────────────────────────── the spine: title -> Halcyon -> back on the ship ─────────────────────────────

function spinePrologue(d: Driver, role: Role): void {
  const h = d.hook, s = gs, engine = d.engine;
  // ── title -> newgame ──
  h.warp('title');
  d.tick(2);
  if (h.modal() !== 'title_menu') {
    h.press('confirm');
    d.tick(2);
  }
  d.waitModal('title_menu', 120);
  h.choose(0);
  // with an autosave there (the role before left one) the title asks first, and again if storage is full
  for (let i = 0; i < 120 && h.scene() === 'title' && !engine.scenes.transitioning; i++) {
    d.tick(1);
    if (h.modal() === 'confirm') h.choose(0);
  }
  d.waitScene('newgame');
  d.waitModal('newgame', 240);
  d.check('title -> new game', h.scene() === 'newgame');
  h.choose(0); // Name
  d.tick(2);
  if (d.waitModal('name_entry', 120)) h.choose(0); // accept the current name
  d.tick(2);
  h.choose(4); // Begin
  d.waitScene('earth');
  d.check('name entered', !!s().player.name, s().player.name);

  // ── earth ──
  d.pump('graduation');
  d.check('graduation beat', isFlag('earth_grad'));
  d.check('phase 0 on Earth', s().story.phase === 0, String(s().story.phase));
  d.interact('talk:pip');
  d.pump('family');
  d.check("Pip's radio received", hasItem('radio_half'));
  d.interact('talk:officer');
  d.pump('officer');
  d.check('plan given', isFlag('earth_plan'));
  d.interact('shuttle');
  d.waitModal('confirm', 300);
  h.choose(0);
  d.waitScene('phoenix');

  // ── phoenix ──
  d.waitModal('role_select', 3000);
  d.check('role select opened after Castell', h.modal() === 'role_select');
  h.choose(ROLES.indexOf(role));
  d.tick(1);
  d.waitModal('role_confirm', 120);
  h.choose(0);
  d.waitModal('robot_name', 1200);
  h.choose(0);
  d.waitModal('robot_brief', 1200);
  d.check('role locked', s().player.role === role && s().robot.role === role, String(s().player.role));
  d.check('robot named', !!s().robot.name, s().robot.name);
  h.choose(0);
  d.waitScene('nova', 6000);
  d.check('partner role set', s().partner.role !== null && s().partner.role !== role, String(s().partner.role));
  d.check('phase 1 and nav lock from The Phoenix', s().story.phase === 1 && s().galaxy.navLocked, `phase ${s().story.phase}`);

  // ── nova ──
  d.pump('nova arrival');
  d.robotBeside('nova');
  d.interact('talk:okafor');
  d.pump('suit issue');
  d.check('suit issued', s().player.outfit === 'suit' && s().player.suit.issued);
  d.check('helmet on outside', s().player.helmet === true);
  h.teleport(16.5, 7.2); // mess hall (atmosphere)
  d.tick(3);
  d.check('helmet slides back inside an atmosphere region', s().player.helmet === false);
  h.teleport(16.5, 14);
  d.tick(3);
  d.check('helmet back on outside', s().player.helmet === true);
  d.robotBeside('nova after teleport');
  const need = (18 * 60 - s().clock.minutes - 1) * 60;
  if (need > 0) {
    for (let i = 0; i < need; i += 600) {
      d.tick(Math.min(600, need - i));
      if (engine.dialogue.open) d.pump('nova dialogue');
    }
  }
  d.check('no alarm before 18:00', !isFlag('alarm'), `clock ${s().clock.minutes}`);
  d.pump('alarm', 600, () => isFlag('alarm'));
  d.check('alarm at 18:00', isFlag('alarm') && s().clock.minutes >= 18 * 60);
  d.pump('alarm PA');
  d.interact('stationx_door');
  d.waitScene('stationx');

  // ── station x ──
  d.pump('station x entry');
  d.interact('chair');
  let seatedAtBriefing: boolean | null = null;
  d.pump('briefing', 8000, () => {
    const dl = h.dialogue();
    if (seatedAtBriefing === null && dl.open && dl.speaker.startsWith('Col.')) seatedAtBriefing = isFlag('seated');
    return isFlag('briefed') && !engine.dialogue.open;
  });
  d.pump('after briefing');
  d.check('seated before the briefing', seatedAtBriefing === true);
  d.check('partner assigned', s().partner.assigned);
  d.robotBeside('station x');
  d.check('partner present', !!d.world()?.actor('juno'));
  d.interact('hangar');
  d.waitScene('ship');

  // ── ship: CORA, the first night ──
  d.pump('cora intro');
  d.check('CORA met', isFlag('cora_met'));
  d.robotBeside('ship');
  d.check('health 70 before the first night', s().player.health === 70, String(s().player.health));
  d.interact('bunk');
  d.pump('sleep');
  d.check('health 100 after the first sleep', s().player.health === 100, String(s().player.health));
  d.check('first sleep flag', isFlag('first_sleep'));
  d.check('arrived at Halcyon', s().galaxy.current === 1 && s().clock.day === 2);
  d.check('autosaved', latestSave() !== null);
  // the helm: stand at the helm and use it strictly (reach, enabled, no lock)
  d.interact('helm', SHIP_P.helmStand);
  d.waitScene('galaxy');

  // ── galaxy (Phase 1: locked to Halcyon) ──
  d.waitModal('galaxy_menu', 300);
  d.check('phase 1 nav lock', s().galaxy.navLocked && s().story.phase === 1);
  h.choose(3); // a locked world
  d.tick(2);
  const dl = h.dialogue();
  d.check('Command-lock line plays', dl.open && /locked/i.test(dl.text), dl.text);
  d.pump('lock line', 600, () => h.modal() === 'galaxy_menu');
  d.check('partner assigned before Halcyon', s().partner.assigned && !!s().partner.role);
  h.choose(1); // Halcyon
  d.waitModal('confirm', 120);
  h.choose(0);
  d.waitScene('planet');
}

/** Halcyon on the real planet flow: gates (strict interact), wild engagements, relay with SIGNAL TUNING + the Guardian, beacon home. */
function spineHalcyon(d: Driver): void {
  const h = d.hook, s = gs;
  const m = d.ns<MissionNs>('mission');
  d.pump('landing');
  d.robotBeside('planet');
  d.check('partner on the planet', !!d.world()?.actor('juno'));
  if (!m) {
    d.failures.push('__game.mission is not installed');
    return;
  }
  d.check('landed on Halcyon', m.info().active && s().galaxy.current === WORLD.HALCYON);
  const gates = m.info().gates ?? [];
  gates.forEach((g, i) => {
    if (g.solved) return;
    d.pump(`settle before gate ${g.id}`);
    m.goto(`gate${i}`);
    d.tick(2);
    if (d.interact(`gate:${g.id}`)) d.pump(`gate ${g.id}`);
  });
  d.check('Halcyon gates opened', (m.info().gates ?? []).every((g) => g.solved), JSON.stringify(m.info().gates));
  // wild robots: every encounter unit through an engagement (auto); the first is the tutorial
  d.check('kit before the first engagement: 3 Logic Cores, 3 Biogel', count('logic') >= 3 && count('biogel') >= 3, `logic ${count('logic')} biogel ${count('biogel')}`);
  const reboot0 = s().stats.robotsRebooted;
  if (!clearUnits(d, m, 'Halcyon')) descendAfterLoss(d, 'Halcyon wild');
  d.check('Halcyon tutorial engagement played', isFlag('halcyon_tutorial_engaged'));
  d.check('rebooted a robot on Halcyon', s().stats.robotsRebooted > reboot0 && s().ship.crew.length > 0, `rebooted ${s().stats.robotsRebooted}`);
  d.check('a rebooted robot joined the squad', s().squad.length > 0, JSON.stringify(s().squad));
  // the relay: tuning, then the relay Guardian (level 6), then RESTORED (Signal lost -> rest, train, retry)
  d.pump('settle before the relay');
  m.goto('relay');
  d.tick(2);
  d.check('relay console in reach', !!h.interactables().find((i) => i.id === 'relay'));
  m.restoreRelay({ skipTuning: false });
  d.pump('signal tuning', 3000, () => h.modal() === 'signal_tuning');
  d.check('signal tuning opened', h.modal() === 'signal_tuning');
  m.tune();
  d.pump('relay Guardian', 6000, () => (!!m.info().restored || h.scene() === 'ship') && !d.world()?.inCutscene && !d.engine.dialogue.open);
  if (!m.info().restored) relayRetry(d, m, WORLD.HALCYON);
  d.check('relay Guardian beaten, relay restored', !!m.info().restored);
  d.pump('after the relay');
  d.check('phase 2 after the relay', s().story.phase === 2 && !s().galaxy.navLocked && s().galaxy.restored.includes(1));
  d.check('robot leveled up', s().robot.level >= 2, `lv ${s().robot.level}`);
  // leave by the landing beacon (the shuttle interactable sits at the beacon)
  leavePlanet(d, m);
  d.waitScene('ship');
  d.pump('back on ship');
  d.check('back on the ship', h.scene() === 'ship');
  d.robotBeside('ship after Halcyon', false);
  const slot = latestSave();
  const f = slot ? d.engine.save.read<{ story: { phase: number }; location: { scene: string } }>(slot) : null;
  d.check('autosave holds phase 2 on the ship', !!f && f.state.story.phase === 2 && f.state.location.scene === 'ship');
}

function leavePlanet(d: Driver, m: MissionNs): void {
  d.pump('settle before leaving');
  m.goto('beacon');
  d.tick(2);
  if (!d.interact('shuttle')) return;
  d.pump('lift off', 3000, () => d.hook.scene() === 'ship', (c) => Math.max(0, c.findIndex((x) => /lift off/i.test(x))));
}

// ───────────────────────────── engagements (planets) ─────────────────────────────

/** Resolve every encounter unit on the planet (auto). False when an engagement was lost (Signal lost -> the ship). */
function clearUnits(d: Driver, m: MissionNs, label: string): boolean {
  d.pump(`settle before the robots on ${label}`);
  const n = m.clearEnemies();
  d.pump(`engagements on ${label}`, 20000, () => (d.hook.scene() === 'ship' || !d.world()?.inCutscene) && !d.engine.dialogue.open && !d.engine.scenes.transitioning);
  d.pump(`after the engagements on ${label}`);
  if (d.hook.scene() === 'ship') {
    d.note(`${label}: an engagement was lost (Signal lost: woke in the bunk)`);
    return false;
  }
  d.check(`${label}: ${n} encounter unit(s) resolved`, (m.info().enemies ?? 0) === 0, `left ${m.info().enemies}`);
  return true;
}

/** Training Sim engagements (auto) until the squad reaches the goal (honest XP; nothing lost). */
function trainSquad(d: Driver, goal: { lead?: number; min?: number }, label: string): void {
  const sq = d.ns<SquadNs>('squad');
  if (!sq) {
    d.failures.push('__game.squad is not installed');
    return;
  }
  const before = sq.levels().map((u) => u.level).join('/');
  d.pump(`settle before training (${label})`);
  if (!sq.train({ ...goal, max: 600 })) return;
  d.pump(`training (${label})`, 60000, () => !d.world()?.inCutscene && !d.engine.dialogue.open);
  d.note(`training for ${label}: squad ${before} -> ${sq.levels().map((u) => u.level).join('/')}`);
}

/**
 * Honest readiness before a boss: the strongest crew into the squad, Training Sim to the goal, then simulateEngagement
 * (greedy, fully repaired) until it wins at least 3 of 4; each miss raises the goal (capped at level 50).
 */
function readyFor(d: Driver, boss: EngagementSetup, label: string, goal: { lead: number; min: number }): void {
  const sq = d.ns<SquadNs>('squad');
  let g = { lead: Math.min(50, goal.lead), min: Math.min(50, goal.min) };
  // a powered-down robot never takes the field in the Training Sim (so it never levels): sleep first, as a player would
  restBunk(d);
  for (let k = 0; k < 6; k++) {
    bestSquadFor(boss, g.lead);
    trainSquad(d, g, `${label}${k ? ` +${k}` : ''}`);
    const r = readiness(boss, 4, label);
    d.note(`${label}: squad ${sq?.levels().map((u) => u.level).join('/')} sim win ${Math.round(r * 100)}%`);
    if (r >= 0.75) return;
    const next = { lead: Math.min(50, g.lead + 2), min: Math.min(50, g.min + 3) };
    if (next.lead === g.lead && next.min === g.min) return;
    g = next;
  }
}

/** Sleep in the bunk (full robot repair). */
function restBunk(d: Driver): void {
  if (d.hook.scene() !== 'ship') return;
  d.interact('bunk');
  d.pump('sleep', 4000, undefined, (c) => Math.max(0, c.findIndex((x) => /^sleep$/i.test(x))));
}

/** After Signal lost: rest, then back down to the planet. */
function descendAfterLoss(d: Driver, label: string): void {
  d.waitScene('ship');
  d.pump(`wake after ${label}`);
  restBunk(d);
  descend(d);
  d.waitScene('planet');
  d.pump(`landing again after ${label}`);
}

/** The relay Guardian lost: rest, train harder, land again and retry (bounded). */
function relayRetry(d: Driver, m: MissionNs, world: number): void {
  const w = getWorld(world);
  const g = w ? relayGuardianBase(w).enemies.at(-1)!.level : 6;
  for (let k = 1; k <= 3 && !m.info().restored; k++) {
    d.note(`world ${world}: the relay Guardian (L${g}) won; retry ${k}`);
    d.waitScene('ship');
    d.pump('wake');
    restBunk(d);
    bestSquad();
    trainSquad(d, { lead: Math.min(50, g + 2 * k), min: Math.min(50, g - 2 + k) }, `Guardian retry ${k}`);
    descend(d);
    d.waitScene('planet');
    d.pump(`landing on ${world} (retry ${k})`);
    m.solveGates();
    d.tick(2);
    m.fightGuardian();
    d.pump(`Guardian retry ${k}`, 8000, () => (!!m.info().restored || d.hook.scene() === 'ship') && !d.world()?.inCutscene && !d.engine.dialogue.open);
    d.pump('after the Guardian');
  }
}

function runAutoplay(engine: Engine, role: Role): AutoplayResult {
  const d = new Driver(engine, role);
  const wasFast = engine.fast;
  engine.fast = true;
  try {
    spinePrologue(d, role);
    if (d.hook.scene() === 'planet') spineHalcyon(d);
  } catch (e) {
    d.failures.push(`exception: ${String(e)}`);
    console.warn('[autoplay] exception', e);
  } finally {
    engine.fast = wasFast;
  }
  return d.result();
}

// ───────────────────────────── the whole game ─────────────────────────────

/** Let the page breathe between stages. A MessageChannel hop is not throttled in background tabs (setTimeout is). */
const yieldToBrowser = (): Promise<void> => new Promise((r) => {
  try {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      r();
    };
    ch.port2.postMessage(0);
  } catch {
    setTimeout(r, 0);
  }
});

async function runFull(engine: Engine, role: Role, ending: Ending): Promise<FullResult> {
  const d = new Driver(engine, role);
  const t0 = performance.now();
  const stages: FullResult['stages'] = [];
  let stoppedAt: string | null = null;
  const wasFast = engine.fast;
  const wasRunning = (engine as unknown as { running?: boolean }).running === true;
  engine.fast = true;
  if (wasRunning) engine.stop(); // only step() drives time while the autoplay runs
  const stage = async (name: string, fn: () => void): Promise<boolean> => {
    if (stoppedAt) return false;
    const f0 = d.failures.length, e0 = engine.errors.length, k0 = d.ticks;
    try {
      fn();
    } catch (e) {
      d.failures.push(`${name}: exception ${String(e)}`);
      console.warn(`[autoplay.full] ${name}`, e);
    }
    const ok = d.failures.length === f0 && engine.errors.length === e0;
    stages.push({ name, ok, ticks: d.ticks - k0 });
    if (!ok) stoppedAt = name;
    await yieldToBrowser();
    return ok;
  };
  try {
    await stage('prologue to Halcyon', () => spinePrologue(d, role));
    await stage('Halcyon (mission)', () => spineHalcyon(d));
    const plan = planRoute(ending);
    d.note(`plan: lighthouses ${plan.lighthouses.join(',')}${plan.fragments.length ? `; fragments from ${plan.fragments.join(',')}` : ''}`);
    // Choir Fragments first (charted space), then the Lighthouses; each stop is the nearest remaining one
    const todo = new Set<number>([...plan.fragments, ...plan.lighthouses]);
    let guard = 0;
    while (todo.size && !stoppedAt && guard++ < 12) {
      const target = nearest(todo, ending, plan);
      todo.delete(target);
      const kind = plan.lighthouses.includes(target) ? 'lighthouse' : 'fragment';
      await stage(`travel to ${target} (${kind})`, () => travelTo(d, target));
      await stage(`world ${target}: ${kind}`, () => visitWorld(d, target, kind === 'lighthouse', ending === 'share'));
    }
    await stage('triangulation', () => {
      const s = gs();
      d.check('3 Lighthouses restored', s.story.lighthousesRestored.length >= 3, String(s.story.lighthousesRestored));
      d.check('phase 3 (The Source)', s.story.phase === 3, String(s.story.phase));
      d.check('triangulated', isFlag('triangulated'));
      d.check('The Quiet is charted', quietOpen(s));
      if (ending === 'share') d.check('3 Choir Fragments', s.story.choirFragments >= 3, String(s.story.choirFragments));
    });
    await stage('through The Quiet to the Warden Ark', () => travelTo(d, WORLD.CANTOR));
    await stage('Warden Ark defeated, world 499', () => {
      d.check('Warden Ark defeated', isFlag('warden_ark_defeated'));
      d.check("in orbit over Cantor's Deep", gs().galaxy.current === WORLD.CANTOR, String(gs().galaxy.current));
    });
    await stage('finale', () => playFinale(d, ending));
    await stage('ending, credits, title', () => playEnding(d, ending));
  } finally {
    engine.fast = wasFast;
    if (wasRunning) engine.start();
  }
  const s = gs();
  const base = d.result();
  return {
    ...base, ending, stages, stoppedAt, ms: Math.round(performance.now() - t0),
    final: {
      scene: d.hook.scene(), phase: s.story.phase, lighthouses: s.story.lighthousesRestored.slice(), fragments: s.story.choirFragments,
      ending: s.story.ending ?? null, gameComplete: isFlag('game_complete'), finaleReached: isFlag('finale_reached'), restored: s.galaxy.restored.length,
      jumps: s.stats.jumps, crew: s.ship.crew.length, robotLevel: s.robot.level, playtimeMin: Math.round(s.playtimeSec / 60),
    },
  };
}

interface RoutePlan {
  lighthouses: number[];
  fragments: number[];
}

/** The cheapest three Lighthouses, plus (for 'share') the three charted fragment worlds nearest the route. */
function planRoute(ending: Ending): RoutePlan {
  const s = gs();
  const lh = criticalPath(s.galaxy.seed).lighthouses.filter((i) => !s.story.lighthousesRestored.includes(i));
  const lighthouses = lh.length ? lh.slice(0, 3 - s.story.lighthousesRestored.length) : LIGHTHOUSES.slice(0, 3);
  const fragments: number[] = [];
  const needFrags = ending === 'share' ? Math.max(0, 3 - s.story.choirFragments) : 0;
  if (needFrags) {
    const g = getGalaxy(s.galaxy.seed);
    const stops = [s.galaxy.current, ...lighthouses];
    const cand = g.filter((w) => w.hasFragment && w.sector <= 3 && !lighthouses.includes(w.index) && w.index !== WORLD.NOVA)
      .map((w) => {
        let best = Infinity;
        for (const st of stops) best = Math.min(best, shortestPath(st, w.index, { chartedOnly: true }, s.galaxy.seed)?.length ?? Infinity);
        return { i: w.index, d: best };
      })
      .filter((c) => isFinite(c.d))
      .sort((a, b) => a.d - b.d || a.i - b.i);
    for (const c of cand.slice(0, needFrags)) fragments.push(c.i);
  }
  return { lighthouses, fragments };
}

/** Nearest remaining stop; fragment worlds go before the Lighthouse that would chart The Quiet (any order works). */
function nearest(todo: Set<number>, ending: Ending, plan: RoutePlan): number {
  const s = gs();
  let best = -1, bd = Infinity;
  const lhLeft = [...todo].filter((i) => plan.lighthouses.includes(i)).length;
  for (const i of todo) {
    if (ending === 'share' && lhLeft === 1 && plan.lighthouses.includes(i) && todo.size > 1) continue;
    const p = shortestPath(s.galaxy.current, i, { chartedOnly: !quietOpen(s) }, s.galaxy.seed);
    const dd = p ? p.length : Infinity;
    if (dd < bd || (dd === bd && i < best)) {
      bd = dd;
      best = i;
    }
  }
  return best >= 0 ? best : [...todo][0]!;
}

/** Keep the tank above the next hop (a test top-up through the cheat; recorded as a step). */
function ensureFuel(d: Driver): void {
  const s = gs();
  if (s.ship.fuel >= 2) return;
  addItem('fuel_cell', 6, { silent: true });
  d.note(`fuel top-up to ${s.ship.fuel}`);
}

/** From the ship: helm -> galaxy -> jump hop by hop (events auto-resolved, ship fights won) until in orbit at `to`. */
function travelTo(d: Driver, to: number): void {
  const s = gs, h = d.hook;
  const space = d.ns<SpaceNs>('space');
  if (!space) {
    d.failures.push('__game.space is not installed');
    return;
  }
  let hops = 0;
  while (s().galaxy.current !== to && hops < 30 && d.failures.length === 0) {
    const path = shortestPath(s().galaxy.current, to, { chartedOnly: !quietOpen(s()) }, s().galaxy.seed);
    if (!path || path.length < 2) {
      d.failures.push(`no route from ${s().galaxy.current} to ${to}`);
      return;
    }
    const next = path[1]!;
    ensureFuel(d);
    // the real way to the map: stand at the helm and use it
    if (h.scene() !== 'ship') d.waitScene('ship');
    d.interact('helm', SHIP_P.helmStand);
    d.waitModal('galaxy_menu', 600);
    if (!d.check(`galaxy map open for the hop to ${next}`, h.scene() === 'galaxy')) return;
    const fuel0 = s().ship.fuel;
    if (!space.jump(next, { legal: true, event: true })) {
      d.failures.push(`illegal jump ${s().galaxy.current} -> ${next}`);
      return;
    }
    let fought = false;
    const done = d.pump(`hop to ${next}`, 20000, () => {
      const sc = h.scene();
      const top = h.modal();
      if (sc === 'shipcombat') {
        fought = true;
        space.winCombat();
      } else if (top === 'travel_event' || top === 'travel_result') space.autoResolveEvent();
      else if (top === 'confirm') h.choose(0);
      else if (top === 'shop' || top === 'pause') (d.ns<{ close(): void }>('ui'))?.close();
      return sc === 'ship' && !d.engine.scenes.transitioning && d.settledNow();
    });
    if (!done) return;
    hops++;
    d.check(`jumped to ${next}${fought ? ' (ship fight won)' : ''}`, s().galaxy.current === next, `at ${s().galaxy.current}`);
    if (s().ship.fuel >= fuel0) d.note(`hop to ${next}: fuel ${fuel0} -> ${s().ship.fuel} (an event refuelled)`);
    d.robotBeside(`ship over ${next}`, false);
    if (next === WORLD.CANTOR) d.check('the Warden Ark fight played before world 499', fought);
  }
  d.check(`arrived at ${to}`, s().galaxy.current === to);
}

/** From the ship: descend, collect a Choir Fragment if wanted, restore the relay for a Lighthouse, back to the ship. */
function visitWorld(d: Driver, world: number, lighthouse: boolean, wantFragment: boolean): void {
  const s = gs, h = d.hook;
  const m = d.ns<MissionNs>('mission');
  if (!m) {
    d.failures.push('__game.mission is not installed');
    return;
  }
  const lh0 = s().story.lighthousesRestored.length;
  const fr0 = s().story.choirFragments;
  // level gating, the honest way: Training Sim aboard until the squad matches the world's band (and its Guardian)
  const wi = getWorld(world);
  if (wi) {
    const [lo, hi] = worldBand(wi);
    const boss = relayGuardianBase(wi);
    const g = boss.enemies.at(-1)!.level;
    if (lighthouse) readyFor(d, boss, `Lighthouse ${world} Guardian`, { lead: g + 2, min: g - 1 });
    else trainSquad(d, { lead: hi, min: lo }, `world ${world}`);
  }
  descend(d);
  if (!d.check(`landed on world ${world}`, h.scene() === 'planet' && m.info().active, h.scene())) return;
  d.pump(`landing on ${world}`);
  d.robotBeside(`planet ${world}`);
  d.check(`partner on world ${world}`, !!d.world()?.actor('juno'));
  // keep one squad slot open so the engagements can reboot new crew (a wider choice before the bosses)
  if (s().squad.length > 1) s().squad = s().squad.slice(0, 1);
  if (!clearUnits(d, m, `world ${world}`)) descendAfterLoss(d, `world ${world} wild`);
  bestSquad();
  if (wantFragment && s().story.choirFragments < 3) {
    const frag = (m.info().pois ?? []).find((q) => q.kind === 'fragment' && !q.taken);
    if (frag) {
      d.pump('settle before the fragment');
      m.goto(frag.id);
      d.tick(2);
      if (d.interact(`poi:${frag.id}`)) d.pump(`fragment on ${world}`);
      d.check(`Choir Fragment collected on ${world}`, s().story.choirFragments === fr0 + 1, `${fr0} -> ${s().story.choirFragments}`);
    } else if (!lighthouse) d.failures.push(`world ${world} has no fragment to collect`);
  }
  if (lighthouse) {
    d.pump('settle before the relay');
    m.complete();
    d.pump(`lighthouse ${world} restored`, 12000, () => h.scene() === 'ship' && !d.engine.scenes.transitioning);
    if (!s().galaxy.restored.includes(world)) {
      relayRetry(d, m, world);
      if (m.info().restored) leavePlanet(d, m);
    }
    d.check(`Lighthouse ${world} restored`, s().story.lighthousesRestored.length === lh0 + 1 && s().galaxy.restored.includes(world));
  } else {
    leavePlanet(d, m);
  }
  d.waitScene('ship');
  d.pump(`back aboard from ${world}`);
  d.check(`back on the ship from ${world}`, h.scene() === 'ship');
}

/** Shuttle Bay: use the drop pod strictly and accept its prompt. */
function descend(d: Driver): void {
  const h = d.hook;
  if (h.scene() !== 'ship') d.waitScene('ship');
  d.interact('shuttle', SHIP_P.shuttle);
  d.pump('descend', 4000, () => h.scene() !== 'ship' && !d.engine.scenes.transitioning, (c) => Math.max(0, c.findIndex((x) => /descend|go|yes|launch|drop/i.test(x))));
  if (h.modal() === 'confirm') h.choose(0);
}

function playFinale(d: Driver, ending: Ending): void {
  const h = d.hook, s = gs;
  const fin = d.ns<FinaleNs>('finale');
  if (!fin || !d.engine.scenes.has('finale')) {
    d.failures.push('finale not installed');
    return;
  }
  // the Warden (three phases, levels 45/47/50): earn the levels in the Training Sim, strongest crew in the squad
  const warden = wardenSetup(hashSeed('cantor-warden', s().player.role ?? 'x'));
  readyFor(d, warden, 'the Warden', { lead: 50, min: 46 });
  descend(d);
  if (!d.check("descended into Cantor's Deep", h.scene() === 'finale', h.scene())) return;
  d.pump('finale landing', 8000);
  d.robotBeside('finale');
  d.check('finale reached', isFlag('finale_reached') || s().location.scene === 'finale');
  // the outer lattice and both crossings are the finale owner's to test; go to the core and make the choice
  fin.toCore();
  const want = ending === 'share' ? /share the sky/i : /silence/i;
  let offered: string[] = [];
  d.pump('the core and the choice', 20000, () => h.scene() === 'ending' || (h.scene() === 'ship' && !d.engine.scenes.transitioning), (c) => {
    offered = c;
    const i = c.findIndex((x) => want.test(x));
    return i >= 0 ? i : 0;
  });
  // Signal lost at the Warden: wake in the bunk, rest, train harder, descend again (the finale resumes at the Warden)
  for (let k = 1; k <= 5 && h.scene() === 'ship'; k++) {
    d.note(`the Warden won (Signal lost); retry ${k}`);
    d.pump('wake after the Warden');
    restBunk(d);
    readyFor(d, warden, `the Warden retry ${k}`, { lead: 50, min: Math.min(50, 46 + 2 * k) });
    descend(d);
    d.pump(`finale descent ${k + 1}`, 8000);
    // the checkpoint lands at the core: walk up to the dais and speak with the Warden (as a player would)
    if (h.scene() === 'finale' && fin.stage() < 3) fin.toCore();
    else if (h.scene() === 'finale') d.check(`speak with the Warden (retry ${k})`, d.interact('warden'));
    d.pump(`the core and the choice (retry ${k})`, 20000, () => h.scene() === 'ending' || (h.scene() === 'ship' && !d.engine.scenes.transitioning), (c) => {
      offered = c;
      const i = c.findIndex((x) => want.test(x));
      return i >= 0 ? i : 0;
    });
  }
  d.check(`the choice offered ${ending}`, offered.some((x) => want.test(x) && !/needs/i.test(x)), offered.join(' | '));
  d.check(`ending scene: ${ending}`, h.scene() === 'ending');
}

function playEnding(d: Driver, ending: Ending): void {
  const h = d.hook, s = gs;
  if (h.scene() !== 'ending') {
    d.failures.push(`not in the ending (scene ${h.scene()})`);
    return;
  }
  const phases = new Set<string>();
  const endNs = d.ns<{ phase(): string | null }>('ending');
  d.pump('ending to the title', 30000, () => {
    const ph = endNs?.phase();
    if (ph) phases.add(ph);
    return h.scene() === 'title' && !d.engine.scenes.transitioning;
  });
  // in fast mode the roll finishes within its first tick, so 'end' (after the credits) also proves it ran
  d.check('credits rolled', phases.has('credits') || phases.has('end'), [...phases].join(','));
  d.check('back at the title', h.scene() === 'title');
  d.check(`ending recorded: ${ending}`, s().story.ending === ending, String(s().story.ending));
  d.check('game complete', isFlag('game_complete'));
}

// ───────────────────────────── formation (followers never occlude the player) ─────────────────────────────

function formationCheck(engine: Engine, role: Role, sceneId: string): { role: Role; scene: string; spots: number; samples: number; occluded: number; worst: string[] } {
  const d = new Driver(engine, role);
  const h = d.hook;
  const wasFast = engine.fast;
  engine.fast = true;
  const worst: string[] = [];
  let samples = 0, occluded = 0, spots = 0;
  try {
    applyChapter(sceneId, role);
    gs().partner.assigned = true;
    engine.scenes.warp(sceneId, { dev: true });
    d.pump('formation settle', 3000);
    const w = d.world();
    if (!w?.player) return { role, scene: sceneId, spots: 0, samples: 0, occluded: 0, worst: ['no walkable scene'] };
    const p = w.player;
    const b = w.map.bounds;
    const open: { x: number; z: number }[] = [];
    for (let z = Math.ceil(b.minZ) + 8; z < b.maxZ - 1 && open.length < 6; z += 2) {
      for (let x = Math.ceil(b.minX) + 3; x < b.maxX - 3 && open.length < 6; x += 2) {
        let ok = true;
        for (let dz = -7; dz <= 1 && ok; dz += 0.5) for (let dx = -2.5; dx <= 2.5 && ok; dx += 0.5) {
          const t = w.map.tileAt(x + dx, z + dz);
          if (!t || !t.walk || w.collision.blockedAt(x + dx, z + dz, 0.4)) ok = false;
        }
        if (ok) open.push({ x: x + 0.5, z: z + 0.5 });
      }
    }
    spots = open.length;
    const occludes = (a: { x: number; z: number; sheet: { frameW: number } } | null | undefined): boolean => {
      if (!a) return false;
      const lim = ((p.sheet.frameW + a.sheet.frameW) / 32) * 0.85;
      return a.z - p.z > 0.05 && Math.abs(a.x - p.x) < lim;
    };
    for (const st of open) {
      w.teleportPlayer(st.x, st.z, 'down');
      d.tick(60);
      for (let k = 0; k < 12; k++) {
        (h as unknown as { axis(x: number, y: number, n: number): void }).axis(0, -1, 8);
        d.tick(8);
        if (k < 4) continue; // the first steps turn the party around (standing positions are what counts)
        for (const a of [w.robot, w.actor('juno'), w.actor('partner_robot')]) {
          if (!a) continue;
          samples++;
          if (occludes(a)) {
            occluded++;
            if (worst.length < 6) worst.push(`${a.id} dx ${(a.x - p.x).toFixed(2)} dz ${(a.z - p.z).toFixed(2)}`);
          }
        }
      }
    }
  } finally {
    engine.fast = wasFast;
  }
  return { role, scene: sceneId, spots, samples, occluded, worst };
}
