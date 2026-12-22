// The 'shipcombat' scene: real-time-with-pause ship battle. Drives the pure simulation from src/systems/shipcombat
// at the engine's fixed tick, routes mouse/keyboard orders through one command API (also exposed on
// window.__game.shipcombat for tests), presents the fight in 3D + pixel UI, then writes the outcome into the
// GameState, emits 'shipcombat:end' once and returns to params.returnTo.

import { Scheduler, type Engine, type Scene, type UI } from '@/engine';
import type { SfxId } from '../../contracts/audio';
import type { ShipClassId } from '../../contracts/gameplay';
import { newGameState, type GameState, type ShipSystemId } from '../../contracts/state';
import { SHIP_SYSTEMS } from '../../contracts/state';
import {
  type Battle, type BattleEvent, type Loot, type Side, NO_LOOT, SIM_DT, SYSTEM_LABEL, FACTION, addPower, applyBattle, assignCrew,
  canFlee, capacity, createBattle, end, flee, isShipClassId, rememberPower, runAi, setAuto, setTarget, shipClass, step, weaponExtra,
} from '../../systems/shipcombat/index';
import { type EndInfo, type HudModel, type Layout, type Popup, type TutorialCard, POWER_ORDER, computeLayout, drawHud, hitTest } from './hud';
import { CombatView } from './view3d';
import { type BreachState, createBreach, forceBreach, tickBreach } from '../../systems/shipcombat/index';
import { boardingFlow, drawBreachWarning, fightSector } from './boarding';
import type { PixelImage } from '../../contracts/art';
import type { CrewSim } from '../../systems/shipcombat/index';
import { playerLook } from '../../game/look';
import { PARTNER_ROLE } from '../../contracts/state';

export interface ShipCombatParams {
  state: GameState;
  enemy: ShipClassId;
  seed: number;
  returnTo: { scene: string; params?: unknown };
  /** Sector of the fight (the jump's destination); sets the boarders' level. Default: the ship's current world. */
  sector?: number;
}

export interface ShipCombatEnd {
  result: 'win' | 'flee' | 'lose';
  /** What was granted. Already added to the GameState by the scene — do not add it again. */
  loot: Loot;
  enemy: string;
  /** The enemy escaped (raiders): result is 'win' with reduced loot. */
  escaped: boolean;
}

export const TUTORIAL_FLAG = 'shipcombat_tutorial';
const BEGIN = 'Space to begin';

const TUTORIAL: readonly TutorialCard[] = [
  { title: 'Contact!', text: 'Time is stopped. {c:cyan}Space{/c} pauses and resumes the fight. You can give orders while paused.', focus: 'pause' },
  { title: 'Power', text: 'The reactor ring feeds five system dials. Click a dial to add power, right-click to take it away. Keys: {c:cyan}A/D{/c} pick, {c:cyan}W/S{/c} adjust.', focus: 'power' },
  { title: 'Weapons', text: 'Powered weapons charge up. Click a weapon card (or press {c:cyan}1-4{/c}), then a room marker on the enemy hull. Knock out their {c:cyan}Shields{/c} first.', focus: 'weapons' },
  { title: 'Auto-fire', text: 'A weapon fires once, then waits for new orders. Turn on {c:green}Auto-fire{/c} ({c:cyan}Q{/c}) to keep hitting the same room.', focus: 'auto' },
  { title: 'Hull and shields', text: 'The arc under your ship is your hull. Each shield pip stops one shot; missiles fly straight through. Engines dodge shots and charge your jump drive.', focus: 'status' },
  { title: 'Crew', text: 'Crew fix damaged rooms they stand in, and work stations faster. Click a portrait on the left, then a room on your ship.', focus: 'crew' },
  { title: 'Ready', text: 'Shoot first, fix fast. Jump away ({c:cyan}Shift{/c}) when the drive is full if it goes badly. Good luck, Specialist.', focus: 'jump' },
];

const END_TEXT: Record<string, { title: string; sub: string; color: string }> = {
  win_hushed: { title: 'SIGNAL SILENCED', sub: 'The drone goes dark and drifts. Salvage floats free.', color: '#a6e07a' },
  win_raider: { title: 'VICTORY', sub: 'The raiders are adrift. Their cargo is yours.', color: '#a6e07a' },
  win_seeder: { title: 'VICTORY', sub: 'The Sentinel powers down, still humming.', color: '#a6e07a' },
  win_warden: { title: 'THE ARK FALLS', sub: "Its lattice goes dark. The way to Cantor's Deep is open.", color: '#c8f8ff' },
  escaped: { title: 'THEY GOT AWAY', sub: 'The raiders jumped out, shedding scrap as they ran.', color: '#ffb85c' },
  flee: { title: 'JUMPED AWAY', sub: 'You slipped out. Nothing gained, nothing lost.', color: '#6fe6ff' },
  lose: { title: 'HULL BREACHED', sub: 'The cruiser goes dark. CORA falls back to the last safe point.', color: '#ff5a5f' },
};

const FIRE_SFX: Record<string, SfxId> = { laser: 'ship_laser', missile: 'ship_missile', ion: 'ship_ion', beam: 'ship_laser' };

/** The running ship-combat scene, or null. */
export function activeShipCombat(engine: Engine): ShipCombatScene | null {
  const c = engine.scenes.current;
  return c instanceof ShipCombatScene ? c : null;
}

export class ShipCombatScene implements Scene {
  readonly id = 'shipcombat';
  private params!: ShipCombatParams;
  private state!: GameState;
  private enemyId = 'hushed_drone';
  private b!: Battle;
  private view!: CombatView;
  private paused = false;
  private selWeapon: number | null = null;
  private selCrew: string | null = null;
  private selSys: ShipSystemId = 'shields';
  private keyRoom: ShipSystemId | null = null;
  private tutIndex = -1;
  private popups: Popup[] = [];
  private banner: { text: string; t: number; color: string } | null = null;
  private end: EndInfo | null = null;
  private endWait = 0;
  private loot: Loot = NO_LOOT;
  private finished = false;
  private applied = false;
  private time = 0;
  private layout: Layout | null = null;
  private lowHullWarned = false;
  private lastIntensity = -1;
  private br!: BreachState;
  private sector = 0;
  /** Boarders aboard: the simulation and orders stop until the engagement is over. */
  private boarding = false;
  private local = new Scheduler();

  constructor(private engine: Engine) {}

  // ───────────────────────────── lifecycle ─────────────────────────────
  enter(raw?: unknown): void {
    const p = (raw ?? {}) as Partial<ShipCombatParams>;
    if (!p.state) console.warn('[shipcombat] no state passed; using a fresh GameState');
    this.state = p.state ?? newGameState();
    const enemy = typeof p.enemy === 'string' ? p.enemy : 'hushed_drone';
    if (!isShipClassId(enemy)) console.warn(`[shipcombat] unknown enemy "${enemy}"`);
    this.enemyId = shipClass(enemy).id;
    const seed = Number.isFinite(p.seed) ? (p.seed as number) >>> 0 : 1;
    this.params = { state: this.state, enemy: enemy as ShipClassId, seed, returnTo: p.returnTo ?? { scene: 'title' } };
    this.b = createBattle(this.state, this.enemyId, seed);
    this.sector = fightSector(this.state, p.sector);
    this.br = createBreach(this.enemyId, seed, this.sector);
    this.view = new CombatView(this.engine, this.b);
    const firstFight = !this.state.story?.flags?.[TUTORIAL_FLAG];
    if (firstFight) {
      this.tutIndex = 0;
      this.paused = true;
    } else {
      this.paused = true;
      this.flashBanner(BEGIN, '#c8f8ff');
    }
    const a = this.engine.audio;
    a.playMusic('shipcombat', { fade: 0.8 });
    a.ambience('space', 1);
    a.setMuffle(0);
    a.sfx('alarm_siren', { volume: 0.4 });
    this.engine.registerDebug('shipcombat', this.debugApi());
  }

  exit(): void {
    this.local.cancelAll();
    this.view?.dispose();
    try {
      this.engine.audio.setIntensity(0);
      this.engine.audio.setMuffle(0);
    } catch {
      /* optional */
    }
  }

  // ───────────────────────────── commands (pointer, keys, debug) ─────────────────────────────
  cmdPower(sys: ShipSystemId, delta: number): boolean {
    if (this.b.result) return false;
    const s = this.b.player;
    const before = s.rooms[sys].power;
    addPower(s, sys, delta);
    rememberPower(s);
    const changed = s.rooms[sys].power !== before;
    this.engine.audio.sfx(changed ? (delta > 0 ? 'ui_confirm' : 'ui_cancel') : 'ui_error', { volume: 0.6 });
    if (!changed && delta > 0) {
      const r = s.rooms[sys];
      if (r.level === 0) this.flashBanner(`No ${SYSTEM_LABEL[sys]} installed`, '#ff5a5f');
      else if (r.power >= capacity(r)) this.flashBanner(r.damage > 0 ? `${SYSTEM_LABEL[sys]} damaged: repair it` : `${SYSTEM_LABEL[sys]} is full`, '#ffb85c');
      else this.flashBanner('Reactor empty: take power from another system', '#ffb85c');
    }
    return changed;
  }

  /** `cursor`: highlight a room for the keys. A pointer pick has none until an arrow key is used (it clicks a room). */
  cmdSelectWeapon(i: number | null, cursor = true): void {
    if (this.b.result) return;
    if (i === null || i === this.selWeapon || !this.b.player.weapons[i]) {
      this.selWeapon = null;
      this.keyRoom = null;
      return;
    }
    this.selWeapon = i;
    this.selCrew = null;
    if (cursor) this.showCursor();
    else this.keyRoom = null;
    this.engine.audio.sfx('ui_move');
  }

  cmdTarget(i: number, sys: ShipSystemId | null): boolean {
    if (this.b.result) return false;
    const w = this.b.player.weapons[i];
    if (!w) return false;
    if (sys && this.b.enemy.rooms[sys].level <= 0) {
      this.engine.audio.sfx('ui_error');
      return false;
    }
    setTarget(this.b.player, i, sys);
    this.selWeapon = null;
    this.keyRoom = null;
    this.engine.audio.sfx('ui_confirm');
    return true;
  }

  cmdAuto(on?: boolean): boolean {
    const s = this.b.player;
    const next = on ?? !(s.weapons.length > 0 && s.weapons.every((w) => w.auto));
    setAuto(s, next);
    this.engine.audio.sfx('ui_tab');
    return next;
  }

  cmdSelectCrew(id: string | null, cursor = true): void {
    if (this.b.result) return;
    if (!id || id === this.selCrew) {
      this.selCrew = null;
      this.keyRoom = null;
      return;
    }
    const c = this.b.player.crew.find((x) => x.id === id);
    if (!c || c.down) {
      this.engine.audio.sfx('ui_error');
      return;
    }
    this.selCrew = id;
    this.selWeapon = null;
    if (cursor) this.showCursor();
    else this.keyRoom = null;
    this.engine.audio.sfx('ui_move');
  }

  /** Highlight a room for the keys: the weapon's current target, or where the crew member is. Confirm now gives the order. */
  private showCursor(): void {
    const at = this.selWeapon !== null ? this.b.player.weapons[this.selWeapon].target : this.b.player.crew.find((c) => c.id === this.selCrew)?.dest;
    this.keyRoom = at ?? 'shields';
    if (this.banner?.text === BEGIN) this.banner = null;
  }

  cmdMoveCrew(id: string, sys: ShipSystemId): boolean {
    if (this.b.result) return false;
    const ok = assignCrew(this.b.player, id, sys);
    this.selCrew = null;
    this.keyRoom = null;
    this.engine.audio.sfx(ok ? 'ui_confirm' : 'ui_error');
    return ok;
  }

  cmdPause(on?: boolean): boolean {
    if (this.b.result || this.tutIndex >= 0) return this.paused;
    this.paused = on ?? !this.paused;
    this.engine.audio.sfx(this.paused ? 'ui_open' : 'ui_close', { volume: 0.6 });
    try {
      this.engine.audio.setMuffle(this.paused ? 0.35 : 0);
    } catch {
      /* optional */
    }
    return this.paused;
  }

  cmdFlee(): boolean {
    if (this.b.fleeJammed) {
      this.flashBanner('The Ark is jamming your drive!', '#ff4fd8');
      this.engine.audio.sfx('ui_error');
      return false;
    }
    if (!canFlee(this.b)) {
      this.flashBanner('Jump drive still charging', '#ffb85c');
      this.engine.audio.sfx('ui_error');
      return false;
    }
    this.engine.audio.sfx('jump_warp');
    return flee(this.b);
  }

  private tutorialNext(skip = false): void {
    if (this.tutIndex < 0) return;
    this.engine.audio.sfx(skip ? 'ui_cancel' : 'ui_confirm', { volume: 0.6 });
    this.tutIndex = skip ? -1 : this.tutIndex + 1;
    if (this.tutIndex >= TUTORIAL.length) this.tutIndex = -1;
    if (this.tutIndex < 0) {
      this.state.story.flags[TUTORIAL_FLAG] = true;
      this.paused = false;
      this.flashBanner('Fight!', '#ffe2a8');
    }
  }

  // ───────────────────────────── input ─────────────────────────────
  private handleInput(): void {
    const inp = this.engine.input;
    const L = this.layout;
    // end panel
    if (this.end) {
      if (this.end.t > 0.6 && (inp.pressed('confirm') || inp.pressed('cancel') || inp.pointer.pressed)) this.finish();
      return;
    }
    if (this.b.result) return;
    if (this.tutIndex >= 0) {
      if (inp.pressed('cancel')) this.tutorialNext(true);
      else if (inp.pressed('confirm') || inp.pressed('fire')) this.tutorialNext();
      else if (inp.pointer.pressed && L) {
        const h = hitTest(L, this.model(), inp.pointer.x, inp.pointer.y);
        if (h?.kind === 'tut_skip') this.tutorialNext(true);
        else this.tutorialNext();
      }
      return;
    }
    // with a room highlighted, confirm gives the order (hud.ts drawOrderHint says so); otherwise it pauses the fight
    if (this.keyRoom && (this.selWeapon !== null || this.selCrew !== null) && (inp.pressed('confirm') || inp.pressed('fire'))) {
      if (this.selWeapon !== null) this.cmdTarget(this.selWeapon, this.keyRoom);
      else if (this.selCrew) this.cmdMoveCrew(this.selCrew, this.keyRoom);
      return;
    }
    if (inp.pressed('confirm')) this.cmdPause();
    if (inp.pressed('skillA')) this.cmdAuto();
    if (inp.pressed('dash')) this.cmdFlee();
    const abil = ['ability1', 'ability2', 'ability3', 'ability4'] as const;
    abil.forEach((a, i) => {
      if (inp.pressed(a)) this.cmdSelectWeapon(i);
    });
    if (inp.pressed('skillB')) {
      // cycle crew selection
      const list = this.b.player.crew.filter((c) => !c.down);
      if (list.length) {
        const i = list.findIndex((c) => c.id === this.selCrew);
        this.cmdSelectCrew(list[(i + 1) % list.length].id);
      }
    }
    if (inp.pressed('cancel')) {
      this.selWeapon = null;
      this.selCrew = null;
      this.keyRoom = null;
    }
    // arrows: room cursor while choosing a target / destination, otherwise the power console
    const order: ShipSystemId[] = ['engines', 'shields', 'bay', 'weapons', 'sensors'];
    if (this.selWeapon !== null || this.selCrew !== null) {
      const ships = this.selWeapon !== null ? this.b.enemy : this.b.player;
      const avail = order.filter((k) => ships.rooms[k].level > 0);
      const step = (inp.repeat('right') || inp.repeat('down') ? 1 : 0) - (inp.repeat('left') || inp.repeat('up') ? 1 : 0);
      if (this.keyRoom) this.keyRoom = avail[(Math.max(0, avail.indexOf(this.keyRoom)) + step + avail.length) % avail.length] ?? null;
      else if (step) this.showCursor();
    } else {
      // power columns sit side by side: A/D (left/right) pick a column, W/S (up/down) raise or lower it
      let i = POWER_ORDER.indexOf(this.selSys);
      if (inp.repeat('right')) i = (i + 1) % POWER_ORDER.length;
      if (inp.repeat('left')) i = (i - 1 + POWER_ORDER.length) % POWER_ORDER.length;
      this.selSys = POWER_ORDER[i];
      if (inp.repeat('up')) this.cmdPower(this.selSys, 1);
      if (inp.repeat('down')) this.cmdPower(this.selSys, -1);
    }
    // pointer
    const p = inp.pointer;
    if (L && (p.pressed || p.rightPressed)) {
      const h = hitTest(L, this.model(), p.x, p.y);
      if (p.rightPressed) {
        if (h?.kind === 'power') this.cmdPower(h.sys, -1);
        else if (h?.kind === 'room' && h.side === 'enemy' && this.selWeapon === null) {
          // right-click an enemy room: clear any weapons aimed there
          this.b.player.weapons.forEach((w, i) => w.target === h.sys && setTarget(this.b.player, i, null));
        } else {
          this.selWeapon = null;
          this.selCrew = null;
          this.keyRoom = null;
        }
      } else if (h) {
        switch (h.kind) {
          case 'pause': this.cmdPause(); break;
          case 'jump': this.cmdFlee(); break;
          case 'auto': this.cmdAuto(); break;
          case 'power': this.cmdPower(h.sys, 1); break;
          case 'weapon': this.cmdSelectWeapon(h.i, false); break;
          case 'crew': this.cmdSelectCrew(h.id, false); break;
          case 'room':
            if (h.side === 'enemy' && this.selWeapon !== null) this.cmdTarget(this.selWeapon, h.sys);
            else if (h.side === 'player' && this.selCrew) this.cmdMoveCrew(this.selCrew, h.sys);
            else if (h.side === 'enemy') this.flashBanner('Pick a weapon first (1-4)', '#ffb85c');
            break;
          default: break;
        }
      } else {
        this.selWeapon = null;
        this.selCrew = null;
        this.keyRoom = null;
      }
    }
  }

  // ───────────────────────────── tick ─────────────────────────────
  update(dt: number): void {
    this.time += dt;
    this.local.tick(dt);
    if (!this.boarding) this.handleInput();
    if (!this.paused && !this.boarding && !this.b.result && this.tutIndex < 0) {
      step(this.b, SIM_DT, runAi);
      this.onBreach(tickBreach(this.br, this.b, SIM_DT));
    }
    for (const e of this.b.events) this.onEvent(e);
    this.b.events.length = 0;
    this.view.tick(dt, (this.paused || this.boarding) && !this.b.result);
    // drop a selection that became invalid
    if (this.selCrew && this.b.player.crew.find((c) => c.id === this.selCrew)?.down) this.selCrew = this.keyRoom = null;
    for (let i = this.popups.length - 1; i >= 0; i--) {
      if (!this.paused) this.popups[i].t += dt;
      if (this.popups[i].t > 1.6) this.popups.splice(i, 1);
    }
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > 2.6) this.banner = null;
    }
    // music intensity follows danger
    const danger = this.b.result ? 0 : Math.min(1, 0.45 + (1 - this.b.player.hull / this.b.player.hullMax) * 0.8);
    if (Math.abs(danger - this.lastIntensity) > 0.05) {
      this.lastIntensity = danger;
      try {
        this.engine.audio.setIntensity(danger);
      } catch {
        /* optional */
      }
    }
    // end flow: wait for death/warp animations, then show the panel
    if (this.b.result && !this.end) {
      this.endWait += dt;
      if ((this.view.settled && this.endWait > 1.2) || this.endWait > 4) this.showEnd();
    }
    if (this.end) this.end.t += dt;
  }

  // ───────────────────────────── boarding ─────────────────────────────
  private onBreach(sig: 'warn' | 'repelled' | 'breach' | null): void {
    if (!sig) return;
    const a = this.engine.audio;
    if (sig === 'warn') {
      a.sfx('alarm_siren', { volume: 0.7 });
      this.engine.ui.flash('#ff5a5f', 0.12);
      this.flashBanner('Boarding pods inbound! Raise your shields!', '#ff5a5f');
    } else if (sig === 'repelled') {
      a.sfx('ship_shield_hit');
      this.flashBanner('The pods glanced off the shields', '#6fe6ff');
    } else {
      this.startBoarding();
    }
  }

  private startBoarding(): void {
    if (this.boarding) return;
    this.boarding = true;
    this.selWeapon = null;
    this.selCrew = null;
    const self = this;
    const host = {
      engine: this.engine, state: this.state, br: this.br, sector: this.sector, seed: this.params.seed,
      banner: (t: string, c: string) => self.flashBanner(t, c),
    };
    this.local.run((function* () {
      const out = yield* boardingFlow(host);
      if (out === 'win') self.boarding = false;
    })(), 'boarding');
  }

  private onEvent(e: BattleEvent): void {
    this.view.onEvent(e);
    const a = this.engine.audio;
    switch (e.type) {
      case 'launch':
        a.sfx(FIRE_SFX[e.kind] ?? 'ship_laser', { pitch: weaponExtra(e.weaponId).pitch * (e.side === 'enemy' ? 0.92 : 1), volume: e.side === 'player' ? 0.9 : 0.75, pan: e.side === 'player' ? -0.4 : 0.4 });
        break;
      case 'shield':
        a.sfx('ship_shield_hit', { pan: e.side === 'player' ? -0.4 : 0.4 });
        this.popupAt(e.side, null, 'BLOCKED', '#6fe6ff');
        break;
      case 'miss':
        this.popupAt(e.side, null, 'MISS', '#a9b4c9');
        break;
      case 'hit':
        a.sfx('ship_hit', { pan: e.side === 'player' ? -0.4 : 0.4, pitch: e.damage >= 2 ? 0.8 : 1 });
        if (e.damage >= 2) a.sfx('explosion_small', { volume: 0.7 });
        this.popupAt(e.side, e.room, `-${e.damage}`, e.side === 'enemy' ? '#ffe2a8' : '#ff5a5f');
        if (e.side === 'player' && !this.lowHullWarned && this.b.player.hull / this.b.player.hullMax < 0.34) {
          this.lowHullWarned = true;
          a.sfx('hull_breach');
          this.flashBanner('Hull critical!', '#ff5a5f');
        }
        break;
      case 'ion':
        a.sfx('static_burst', { volume: 0.5 });
        this.popupAt(e.side, e.room, 'ION', '#6fe6ff');
        break;
      case 'system_down':
        a.sfx('system_down', { volume: 0.8 });
        this.popupAt(e.side, e.room, `${SYSTEM_LABEL[e.room].toUpperCase()} DOWN`, '#ff5a5f', 8);
        break;
      case 'repaired':
        if (e.side === 'player') {
          a.sfx('system_repaired', { volume: 0.6 });
          this.popupAt(e.side, e.room, 'FIXED', '#a6e07a');
        }
        break;
      case 'crew_down':
        if (e.side === 'player') {
          const c = this.b.player.crew.find((x) => x.id === e.crew);
          this.flashBanner(`${c?.name ?? 'Crew'} is hurt: heading to the Bay`, '#ff5a5f');
        }
        break;
      case 'flee_ready':
        a.sfx('jump_charge', { volume: 0.7 });
        this.flashBanner('Jump drive ready (Shift)', '#c8f8ff');
        break;
      case 'enemy_escaping':
        this.flashBanner('They are spooling their drive!', '#ff5a5f');
        break;
      case 'end':
        this.selWeapon = null;
        this.selCrew = null;
        a.setMuffle(0);
        if (e.result === 'win') a.jingle('mission_complete');
        else if (e.result === 'lose') a.jingle('game_over');
        break;
      default:
        break;
    }
  }

  private popupAt(side: Side, room: ShipSystemId | null, text: string, color: string, dy = 0): void {
    const p = room ? this.view.roomPoint(side, room) : this.view.shipPoint(side);
    const u = this.view.toUI(p);
    if (!Number.isFinite(u.x) || !Number.isFinite(u.y)) return;
    this.popups.push({ x: u.x, y: u.y - 8 + dy, text, color, t: 0 });
    if (this.popups.length > 12) this.popups.shift();
  }

  private flashBanner(text: string, color: string): void {
    this.banner = { text, t: 0, color };
  }

  /** Tests: end the fight now with `result`, apply it to the state, emit 'shipcombat:end' and leave (no animation wait). */
  forceFinish(result: 'win' | 'lose' | 'flee'): boolean {
    if (this.finished || this.boarding) return false;
    if (!this.b.result) {
      if (result === 'win') this.b.enemy.hull = 0;
      else if (result === 'lose') this.b.player.hull = 0;
      end(this.b, result, false);
    }
    this.b.events.length = 0;
    this.tutIndex = -1;
    this.showEnd();
    this.finish();
    return true;
  }

  // ───────────────────────────── ending ─────────────────────────────
  private showEnd(): void {
    const b = this.b;
    const result = b.result!;
    if (!this.applied) {
      this.applied = true;
      try {
        this.loot = applyBattle(this.state, b, this.enemyId, this.params.seed);
      } catch (err) {
        console.error('[shipcombat] applying the result failed', err);
        this.loot = NO_LOOT;
      }
    }
    const key = result === 'win' ? (b.escaped ? 'escaped' : `win_${shipClass(this.enemyId).faction}`) : result;
    const t = END_TEXT[key] ?? END_TEXT.win_raider;
    this.end = { ...t, loot: result === 'win' ? this.loot : null, t: 0 };
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    if (!this.applied) this.showEnd();
    const payload: ShipCombatEnd = { result: this.b.result ?? 'flee', loot: this.loot, enemy: this.enemyId, escaped: this.b.escaped };
    try {
      this.engine.events.emit('shipcombat:end', payload);
    } catch (err) {
      console.error('[shipcombat] a shipcombat:end listener threw', err);
    }
    const rt = this.params.returnTo;
    if (rt && this.engine.scenes.has(rt.scene)) this.engine.goto(rt.scene, rt.params, 'fade');
    else console.warn(`[shipcombat] returnTo scene "${rt?.scene}" is not registered; staying here`);
  }

  // ───────────────────────────── drawing ─────────────────────────────
  private portraits = new Map<string, PixelImage | null>();
  private readonly portraitFn = (c: CrewSim): PixelImage | null => {
    if (this.portraits.has(c.id)) return this.portraits.get(c.id)!;
    let img: PixelImage | null = null;
    const art = this.engine.art;
    const byId = (id: string): PixelImage | null => {
      try {
        return art.portrait(id)?.image ?? null;
      } catch {
        return null;
      }
    };
    const role = this.state.player.role;
    const pRole = this.state.partner.role ?? (role ? PARTNER_ROLE[role] : null);
    switch (c.kind) {
      case 'player':
        try {
          img = art.characterPortrait(playerLook()).image;
        } catch {
          img = null;
        }
        img ??= byId('p_crew_a');
        break;
      case 'robot':
        img = byId(`p_robot_${c.role ?? role ?? 'engineer'}`);
        break;
      case 'partner':
        img = byId('p_juno');
        break;
      case 'partner_robot':
        img = byId(`p_robot_${c.role ?? pRole ?? 'scout'}_alt`) ?? byId(`p_robot_${c.role ?? pRole ?? 'scout'}`);
        break;
      default:
        img = byId(['p_crew_a', 'p_crew_b', 'p_crew_c'][[...c.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 3]);
    }
    this.portraits.set(c.id, img);
    return img;
  };

  private model(): HudModel {
    return {
      b: this.b, view: this.view, paused: this.paused, selWeapon: this.selWeapon, selCrew: this.selCrew, selSys: this.selSys,
      keyRoom: this.keyRoom, tutorial: this.tutIndex >= 0 ? { card: TUTORIAL[this.tutIndex], index: this.tutIndex, count: TUTORIAL.length } : null,
      end: this.end, popups: this.popups, banner: this.banner, time: this.time, portrait: this.portraitFn,
    };
  }

  preRender(): void {
    this.view.preRender();
  }

  drawUI(ui: UI): void {
    const m = this.model();
    this.layout = computeLayout(ui, m);
    drawHud(ui, this.layout, m);
    if (!this.b.result && !this.boarding) drawBreachWarning(ui, this.br, this.time);
  }

  focus(): { x: number; y?: number; z: number } | null {
    return { x: 0, z: 0 };
  }

  // ───────────────────────────── debug / tests ─────────────────────────────
  private debugApi(): Record<string, unknown> {
    const self = this;
    const live = () => self.engine.scenes.current === self;
    return {
      /** Small JSON snapshot of the fight. */
      snapshot: () => live() ? {
        t: Math.round(self.b.t * 10) / 10, paused: self.paused, tutorial: self.tutIndex, result: self.b.result, escaped: self.b.escaped,
        player: { hull: self.b.player.hull, shields: self.b.player.shields, flee: Math.round(self.b.player.flee * 100) / 100,
          power: Object.fromEntries(SHIP_SYSTEMS.map((k) => [k, self.b.player.rooms[k].power])),
          damage: Object.fromEntries(SHIP_SYSTEMS.map((k) => [k, self.b.player.rooms[k].damage])),
          weapons: self.b.player.weapons.map((w) => ({ id: w.id, charge: Math.round(w.charge * 10) / 10, powered: w.powered, target: w.target, auto: w.auto })),
          crew: self.b.player.crew.map((c) => ({ id: c.id, room: c.room, dest: c.dest, hp: Math.round(c.hp), down: c.down })) },
        enemy: { id: self.enemyId, hull: self.b.enemy.hull, shields: self.b.enemy.shields, escaping: self.b.enemy.escaping,
          damage: Object.fromEntries(SHIP_SYSTEMS.map((k) => [k, self.b.enemy.rooms[k].damage])) },
        end: self.end ? { title: self.end.title } : null,
        breach: { source: self.br.source, phase: self.br.phase, count: self.br.count, max: self.br.max, warnT: Math.round(self.br.warnT * 10) / 10, boarding: self.boarding, sector: self.sector },
      } : null,
      skipTutorial: () => live() && self.tutorialNext(true),
      pause: (on?: boolean) => live() && self.cmdPause(on),
      power: (sys: ShipSystemId, delta: number) => live() && self.cmdPower(sys, delta),
      target: (weapon: number, sys: ShipSystemId | null) => live() && self.cmdTarget(weapon, sys),
      auto: (on?: boolean) => live() && self.cmdAuto(on),
      crew: (id: string, sys: ShipSystemId) => live() && self.cmdMoveCrew(id, sys),
      flee: () => live() && self.cmdFlee(),
      /** Force an outcome (tests). */
      win: () => {
        if (!live() || self.b.result || self.boarding) return false;
        self.b.enemy.hull = 0;
        end(self.b, 'win', false);
        return true;
      },
      lose: () => {
        if (!live() || self.b.result || self.boarding) return false;
        self.b.player.hull = 0;
        end(self.b, 'lose', false);
        return true;
      },
      /** Knock the player's shields out (power to 0, layers 0) so a breach can land. */
      dropShields: () => {
        if (!live() || self.b.result) return false;
        const room = self.b.player.rooms.shields;
        addPower(self.b.player, 'shields', -room.power);
        rememberPower(self.b.player);
        self.b.player.shields = 0;
        return true;
      },
      /** Start the boarding warning now (capable enemies only; lands if the shields stay down). */
      breach: () => live() && forceBreach(self.br, self.b),
      /** Skip the warning: boarders land now (capable enemies only). */
      breachNow: () => {
        if (!live() || !forceBreach(self.br, self.b)) return false;
        self.br.warnT = 0;
        self.b.player.shields = 0;
        self.paused = false;
        return true;
      },
      chargeDrive: () => live() && (self.b.player.flee = 1),
      /** UI rects (virtual px) of the clickable parts, for pointer tests. */
      rects: () => {
        const L = self.layout;
        if (!live() || !L) return null;
        const c = (r: { x: number; y: number; w: number; h: number }) => [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)];
        return {
          ui: [L.w, L.h], pause: c(L.pause), jump: c(L.jump), auto: c(L.auto), cards: L.cards.map(c), console: c(L.console), reactor: c(L.reactor),
          crew: Object.fromEntries(L.crew.map((x) => [x.id, c(x.r)])),
          power: Object.fromEntries(POWER_ORDER.map((k) => [k, c(L.cols[k])])),
          enemy: Object.fromEntries(SHIP_SYSTEMS.map((k) => [k, c(L.rooms.enemy[k])])),
          player: Object.fromEntries(SHIP_SYSTEMS.map((k) => [k, c(L.rooms.player[k])])),
        };
      },
      continue: () => live() && self.end && self.finish(),
      /** Win / lose at once: apply, emit and leave without waiting for the animations. */
      finishNow: (result: 'win' | 'lose' | 'flee' = 'win') => live() && self.forceFinish(result),
      factions: () => Object.keys(FACTION),
      /** Pixel-scale facts of the 3D view (art px vs on-screen virtual px). */
      view: () => (live() ? self.view.debugInfo() : null),
    };
  }
}
