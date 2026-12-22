// 'travel' { from, to, relay? } — the jump: drive charge, warp streaks (fx_warp), FOV punch, drop-out; fuel spend;
// maybe an event (src/data/events) with its choices and results; maybe a ship fight (shipcombat returns here with
// { resume }); then arrival bookkeeping (current, visited, jumps, scan) and on to the ship { arrived: true }.
// Jumping into Cantor's Deep the first time forces the Warden Ark fight. Beating the Ark anywhere, there or in a travel
// event, sets the flag warden_ark_defeated and opens the way.
// Losing a fight restores the state from the start of the jump (the last safe point) and returns to the map.

import { RNG, Scheduler, say, type Co, type Engine, type Scene, type UI } from '@/engine';
import type { SectorId } from '../../contracts/gameplay';
import { SHIP_CLASS_IDS } from '../../contracts/gameplay';
import {
  advanceMinutes, emitChange, gs, load, log, replaceState, setFlag, sfxSafe,
} from '@/game';
import type { GameState } from '../../contracts/state';
import {
  applyOutcome, availableChoices, getEvent, nextEvent, pickEvent, resolveChoice, EVENTS, type AppliedOutcome,
} from '../../data/events';
import type { EventDef } from '../../contracts/gameplay';
import { getGalaxy, WORLD } from '../../systems/galaxy';
import { shopStock } from '@/game/ext/shops';
import { BIOME_PALETTE, jumpHours, jumpTargets, recordArrival, sectorName, SECTOR_TINT, SPACE_EXT } from '@/game/ext/space';
import { openShop, type ShopStock } from '../../ui';
import type { ShipCombatEnd } from '../shipcombat/scene';
import { activeShipCombat } from '../shipcombat/scene';
import { EventModal, ResultModal, SHOP_CHOICE, summaryLines } from './panels';
import { drawSheet, sheetOf } from './sprites';
import { playBeat } from './story';
import { strandedFlow } from './stranded';
import { alienBoarders } from './boarders';
import { healCrew } from '../../systems/shipcombat/index';
import { suitDamageMul } from '@/systems/upgrades/suit';

export { strandedFlow } from './stranded';
export { playBeat } from './story';

/** Plain data carried through shipcombat's returnTo so the scene can pick up where it left off. */
export interface TravelResume {
  id: number;
  from: number;
  to: number;
  relay: boolean;
  kind: 'event' | 'warden';
  /** Chained event to show after the fight. */
  next: string | null;
  step: number;
  enemy: string;
}

export interface TravelParams {
  from?: number;
  to?: number;
  relay?: boolean;
  resume?: TravelResume;
  /** Debug: force an event id, true for a random one, false for none. */
  event?: string | boolean;
  /** Debug: allow any destination (skips the legality check). */
  force?: boolean;
  dev?: boolean;
}

/** Event chance on arrival, by destination sector. */
export const EVENT_CHANCE: readonly number[] = [0.45, 0.55, 0.6, 0.65, 0.75];
export const RELAY_EVENT_CHANCE = 0.25;

const snapshots = new Map<number, string>();
let travelSeq = 0;
let lastCombat: ShipCombatEnd | null = null;
let forcedEvent: string | null = null;
let lastEventId: string | null = null;

function mix(...n: number[]): number {
  let h = 0x811c9dc5;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 0x01000193);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  }
  return (h >>> 0) || 1;
}

function audio(fn: () => void): void {
  try {
    fn();
  } catch {
    /* optional */
  }
}

/** The hours a jump takes: the clock runs and the wounded aboard mend. */
function passJump(from: number, to: number, relay: boolean): void {
  const minutes = jumpHours(from, to, relay) * 60;
  advanceMinutes(minutes);
  healCrew(gs(), minutes);
}

/** Stock for a merchant event's hold, by sector (deterministic). */
export function merchantStock(sector: number, evId: string): ShopStock[] {
  const h = mix(sector, evId.length, evId.charCodeAt(4) || 0);
  const out: ShopStock[] = [
    { id: 'fuel', price: 16 + sector * 2, qty: 2 + (h % 3) },
    { id: 'hull', price: 5 + sector, qty: 6 },
    { id: 'ration', price: 8, qty: 3 },
    { id: 'medkit', price: 22, qty: 1 + (h % 2) },
  ];
  const comps = ['servo', 'capacitor', 'alloy', 'coolant', 'biogel'];
  if (sector >= 1) comps.push('lens', 'antenna');
  if (sector >= 2) comps.push('logic');
  for (let i = 0; i < 3; i++) {
    const id = comps[(h >>> (i * 3)) % comps.length]!;
    if (!out.some((s) => s.id === id)) out.push({ id, price: 12 + i * 2 + sector * 2, qty: 2 });
  }
  if (sector >= 3) out.push({ id: 'quantum', price: 60, qty: 1 });
  return out;
}

interface Streak {
  x: number;
  y: number;
  len: number;
  v: number;
  c: string;
  b: number;
}

type Phase = 'charge' | 'warp' | 'drop' | 'space' | 'arrive';

export class TravelScene implements Scene {
  readonly id = 'travel';
  private scripts = new Scheduler();
  private t = 0;
  phase: Phase = 'space';
  private phaseT = 0;
  private warpK = 0;
  private chargeK = 0;
  private fovPunch = 0;
  private shakeT = 0;
  private streaks: Streak[] = [];
  private from = 0;
  private to = 0;
  private relay = false;
  private subtitle = '';
  private subT = 0;
  private fxRand = new RNG(0x5ace);
  private rng = new RNG(1);
  private tid = 0;
  /** Event currently on screen (debug). */
  eventId: string | null = null;

  constructor(private engine: Engine) {}

  enter(raw?: unknown): void {
    const p = (raw ?? {}) as TravelParams;
    const s = gs();
    this.fxRand = new RNG(mix(s.stats.jumps, 77));
    const g = getGalaxy(s.galaxy.seed);
    if (p.resume) {
      this.from = p.resume.from;
      this.to = p.resume.to;
      this.relay = p.resume.relay;
      this.tid = p.resume.id;
    } else {
      this.from = Number.isInteger(p.from) ? p.from! : s.galaxy.current;
      let to = Number.isInteger(p.to) ? p.to! : -1;
      if (!g[to]) {
        // dev warp without a destination: first legal jump, else the first lane
        to = [...jumpTargets(s).keys()][0] ?? g[s.galaxy.current]?.lanes[0] ?? 1;
      }
      this.to = to;
      this.relay = !!p.relay;
      this.tid = ++travelSeq;
    }
    const sec = (g[this.to]?.sector ?? 0) as SectorId;
    this.rng = new RNG(mix(s.galaxy.seed, s.stats.jumps, this.from, this.to, Number(s.ext['space.retry'] ?? 0)));
    this.setSpace(sec, !!p.resume);
    for (let i = 0; i < 140; i++) this.streaks.push(this.newStreak(true));
    audio(() => {
      this.engine.audio.playMusic('galaxy', { fade: 1 });
      this.engine.audio.ambience('space', 1);
      this.engine.audio.setMuffle(0);
    });
    this.scripts.run(p.resume ? this.resumeFlow(p.resume) : this.jumpFlow(p), 'travel');
  }

  exit(): void {
    this.scripts.cancelAll();
    for (const id of ['travel_event', 'travel_result']) this.engine.ui.pop(id);
    const cam = this.engine.renderer.camera;
    cam.fov = 32;
    cam.updateProjectionMatrix();
  }

  private setSpace(sector: SectorId, arrived: boolean): void {
    const tint = SECTOR_TINT[sector] ?? SECTOR_TINT[0]!;
    const w = getGalaxy(gs().galaxy.seed)[this.to];
    const pal = w ? BIOME_PALETTE[w.biome] : ['#8f8a86', '#5b6378', '#2a3550'];
    this.engine.renderer.setEnv({
      sky: {
        top: '#02030a', mid: '#05071a', bottom: '#0a0e26', stars: 520,
        nebula: { color: tint.wash, color2: '#1b2448', strength: 0.7, seed: mix(this.to) % 997 },
        bodies: arrived && w
          ? [{ kind: w.biome === 'gas' ? 'ringed' : 'planet', x: 0.78, y: 0.82, size: 0.42, color: pal[1], color2: pal[2], seed: w.seed, parallax: 0 }]
          : [],
      },
      tiltShift: 0,
      bloom: { strength: 0.6, radius: 0.4, threshold: 1.05 },
      grade: { vignette: 0.55, saturation: 1.1, grain: 0.02 },
      camera: { distance: 20, pitch: 0, fov: 32, lead: 0 },
    });
  }

  private newStreak(anywhere: boolean): Streak {
    const r = this.fxRand;
    const cols = ['#ffffff', '#c8f8ff', '#6fe6ff', '#d2b8ff', '#9c6bff'];
    return { x: anywhere ? r.next() : 1.05 + r.next() * 0.3, y: r.next(), len: 0, v: 0.02 + r.next() * 0.06, c: cols[r.int(0, cols.length - 1)]!, b: 0.3 + r.next() * 0.7 };
  }

  update(dt: number): void {
    this.t += dt;
    this.phaseT += dt;
    this.subT += dt;
    this.shakeT = Math.max(0, this.shakeT - dt);
    const targetWarp = this.phase === 'warp' ? 1 : this.phase === 'charge' ? 0.08 + this.chargeK * 0.25 : 0;
    this.warpK += (targetWarp - this.warpK) * Math.min(1, dt * (this.phase === 'warp' ? 5 : 3));
    this.fovPunch *= Math.pow(0.04, dt);
    const speed = 0.04 + this.warpK * 2.6;
    for (const st of this.streaks) {
      st.x -= st.v * speed * dt * 20;
      st.len = st.v * speed * 0.9 * (0.3 + this.warpK);
      if (st.x + st.len < -0.05) Object.assign(st, this.newStreak(false));
    }
    this.scripts.tick(dt);
  }

  preRender(): void {
    const cam = this.engine.renderer.camera;
    const sh = this.shakeT > 0 ? Math.min(1, this.shakeT * 3) * 0.25 : 0;
    const sx = sh ? (this.fxRand.next() - 0.5) * sh : 0, sy = sh ? (this.fxRand.next() - 0.5) * sh : 0;
    cam.fov = 32 + this.fovPunch + this.warpK * 6;
    cam.updateProjectionMatrix();
    cam.position.set(sx, sy, 20);
    cam.lookAt(sx + this.warpK * 0.5, sy, 0);
  }

  focus(): { x: number; z: number } {
    return { x: 0, z: 0 };
  }

  private setPhase(p: Phase): void {
    this.phase = p;
    this.phaseT = 0;
  }

  private sub(text: string): void {
    this.subtitle = text;
    this.subT = 0;
  }

  private wait(sec: number): number {
    return this.engine.fast ? 0 : sec;
  }

  // ───────────────────────────── flows ─────────────────────────────
  private *jumpFlow(p: TravelParams): Co {
    const s = gs();
    const g = getGalaxy(s.galaxy.seed);
    const dest = g[this.to];
    if (!dest || this.to === s.galaxy.current) {
      this.engine.goto(dest ? 'ship' : 'galaxy', dest ? { arrived: true } : {}, 'fade');
      return;
    }
    const legal = jumpTargets(s).get(this.to);
    if (!legal && !p.force && !p.dev) {
      console.warn(`[travel] ${this.to} is not a legal jump from ${s.galaxy.current}; back to the map`);
      this.engine.goto('galaxy', {}, 'fade');
      return;
    }
    if (legal === 'relay') this.relay = true;
    const command = legal === 'command';
    snapshots.set(this.tid, JSON.stringify(s));
    if (snapshots.size > 4) snapshots.delete([...snapshots.keys()][0]!);
    if (s.ship.fuel < 1) {
      const ok = yield* strandedFlow();
      if (!ok) {
        this.engine.goto('galaxy', {}, 'fade');
        return;
      }
      snapshots.set(this.tid, JSON.stringify(s));
    }
    s.ship.fuel = Math.max(0, s.ship.fuel - 1);
    // charge
    this.setPhase('charge');
    this.sub(this.relay ? `Relay handshake: ${g[this.from]?.name ?? '?'} to ${dest.name}` : `Spooling the jump drive for ${dest.name}`);
    sfxSafe('jump_charge', { volume: 0.9 });
    const cd = this.wait(1.4);
    for (let t = 0; t < cd; t += 1 / 60) {
      this.chargeK = t / cd;
      if (this.fxRand.next() < 0.1) this.shakeT = Math.max(this.shakeT, 0.05);
      yield null;
    }
    this.chargeK = 1;
    // warp
    this.setPhase('warp');
    sfxSafe('jump_warp');
    this.engine.ui.flash('#c8f8ff', 0.18);
    this.fovPunch = 16;
    this.shakeT = 0.35;
    this.sub(this.relay ? 'Riding the relay beam' : 'In the lane');
    yield this.wait(1.7);
    // drop out
    this.setPhase('drop');
    this.engine.ui.flash('#ffffff', 0.25);
    this.fovPunch = -6;
    this.shakeT = 0.3;
    sfxSafe('thrusters', { volume: 0.7 });
    this.setSpace(dest.sector, true);
    this.chargeK = 0;
    yield this.wait(0.6);
    this.setPhase('space');
    this.sub(`${dest.name}  ${sectorName(dest.sector)}`);
    passJump(this.from, this.to, this.relay);
    // first time into The Quiet
    if (dest.sector === 4 && !s.ext[SPACE_EXT.quietEntered]) {
      s.ext[SPACE_EXT.quietEntered] = true;
      yield* playBeat('quiet_jump');
    }
    // The Warden Ark guards Cantor's Deep
    if (this.to === WORLD.CANTOR && !s.story.flags['warden_ark_defeated']) {
      yield* this.wardenEncounter();
      return;
    }
    // events
    let ev: EventDef | null = null;
    const forced = p.event ?? (forcedEvent !== null ? forcedEvent : undefined);
    forcedEvent = null;
    if (typeof forced === 'string') ev = getEvent(forced) ?? null;
    else if (forced === true) ev = pickEvent(() => this.rng.next(), dest.sector, s);
    else if (forced === undefined && !command) {
      const chance = this.relay ? RELAY_EVENT_CHANCE : EVENT_CHANCE[dest.sector] ?? 0.5;
      if (this.rng.next() < chance) ev = pickEvent(() => this.rng.next(), dest.sector, s);
    }
    if (ev) {
      const r = yield* this.eventChain(ev, 0);
      if (r === 'left') return;
    }
    yield* this.arrive();
  }

  private *resumeFlow(r: TravelResume): Co {
    const s = gs();
    const c = lastCombat;
    lastCombat = null;
    const result = c?.result ?? 'flee';
    const dest = getGalaxy(s.galaxy.seed)[r.to];
    this.setPhase('space');
    if (result === 'lose') {
      yield* this.loseFlow(r);
      return;
    }
    if (result === 'win' && r.enemy === 'warden_ark') {
      setFlag('warden_ark_defeated');
      log('story', "The Warden Ark fell. The way to Cantor's Deep is open.");
      yield this.wait(0.5);
      yield* say('cora', ["The Ark is down. Its lattice is going dark, piece by piece.", "The way to Cantor's Deep is open, Captain. Whenever you are ready."]);
    } else if (r.kind === 'warden') {
      // the Ark jams the drive, so this should not happen; never strand the player
      this.engine.goto('galaxy', {}, 'fade');
      return;
    }
    if (r.next) {
      const ev = getEvent(r.next);
      if (ev) {
        const res = yield* this.eventChain(ev, r.step);
        if (res === 'left') return;
      }
    }
    void dest;
    yield* this.arrive();
  }

  private *wardenEncounter(): Co {
    const s = gs();
    audio(() => this.engine.audio.sfx('alarm_siren', { volume: 0.6 }));
    this.engine.ui.flash('#ff4fd8', 0.3);
    this.shakeT = 0.8;
    this.sub('CONTACT: LATTICE VESSEL');
    yield this.wait(0.8);
    yield* say('cora', ['Contact, dead ahead. It is huge. It is made of the same lattice as the Hush.', 'And it is looking at us.']);
    yield* say('warden', 'TOO LOUD. TOO MANY. TURN BACK.');
    yield* say('cora', 'It is jamming the drive. We cannot run from this one. Battle stations, Captain.');
    this.startCombat('warden_ark', { id: this.tid, from: this.from, to: this.to, relay: this.relay, kind: 'warden', next: null, step: 0, enemy: 'warden_ark' });
    void s;
  }

  private startCombat(enemy: string, resume: TravelResume): void {
    const s = gs();
    const id = (SHIP_CLASS_IDS as readonly string[]).includes(enemy) ? enemy : 'hushed_drone';
    const seed = mix(this.rng.int(0, 0x7fffffff), s.stats.jumps);
    const sector = getGalaxy(s.galaxy.seed)[this.to]?.sector ?? 0;
    this.engine.goto('shipcombat', { state: s, enemy: id, seed, sector, returnTo: { scene: 'travel', params: { resume } } }, 'fade');
  }

  private *loseFlow(r: TravelResume): Co {
    const snap = snapshots.get(r.id);
    let restored = false;
    if (snap) {
      try {
        replaceState(JSON.parse(snap) as GameState);
        emitChange();
        restored = true;
      } catch (e) {
        console.warn('[travel] snapshot restore failed', e);
      }
    }
    if (!restored) restored = load('autosave');
    const s = gs();
    s.ext['space.retry'] = (Number(s.ext['space.retry']) || 0) + 1;
    this.engine.ui.toast('CORA restored the last safe point', 'i_save');
    yield this.wait(0.4);
    const back = s.location.scene === 'ship' ? 'ship' : 'galaxy';
    this.engine.goto(back, { resume: true }, 'fade');
  }

  /** Show an event and its chain. Returns 'left' when a fight took over the scene. */
  private *eventChain(first: EventDef, step0: number): Co<'left' | 'done'> {
    const s = gs();
    let ev: EventDef | null = first;
    let step = step0;
    const sector = getGalaxy(s.galaxy.seed)[this.to]?.sector ?? 0;
    while (ev) {
      this.eventId = ev.id;
      lastEventId = ev.id;
      sfxSafe('radio_chatter', { volume: 0.5 });
      const choices = availableChoices(ev, s);
      const modal = this.engine.ui.push(new EventModal(this.engine, ev, choices, sector, step, ev.tags.includes('merchant'), s.ship.hull / s.ship.hullMax < 0.34));
      yield { until: () => modal.closed };
      const pick = modal.result;
      if (pick === null) {
        // closed without a pick (should not happen): take the first open choice so nobody is stuck
        const first0 = choices.find((c) => c.enabled);
        if (!first0) break;
        yield* this.resolve(ev, first0.index, step);
        break;
      }
      if (pick === SHOP_CHOICE) {
        yield* openShop(this.engine, { title: ev.title, stock: shopStock(s, `trader:${ev.id}`, merchantStock(sector, ev.id)), sellRate: 0.5 });
        continue;
      }
      const res: { combat: string | null; boarding: boolean; next: string | null; nextEv: EventDef | null } = yield* this.resolve(ev, pick, step);
      if (res.boarding) {
        this.eventId = null;
        const fight = yield* alienBoarders(this.engine, sector, mix(this.rng.int(0, 0x7fffffff), s.stats.jumps));
        if (fight === 'lose') return 'left';
      }
      if (res.combat) {
        this.eventId = null;
        this.startCombat(res.combat, { id: this.tid, from: this.from, to: this.to, relay: this.relay, kind: 'event', next: res.next, step: step + 1, enemy: res.combat });
        return 'left';
      }
      ev = res.nextEv;
      step++;
    }
    this.eventId = null;
    return 'done';
  }

  private *resolve(ev: EventDef, index: number, step: number): Co<{ combat: string | null; boarding: boolean; next: string | null; nextEv: EventDef | null }> {
    const s = gs();
    const rolled = resolveChoice(ev, index, () => this.rng.next(), s);
    const harm = Math.min(0, rolled.health ?? 0);
    const out = harm ? { ...rolled, health: Math.round(harm * suitDamageMul(s)) } : rolled; // Armor Weave
    const applied: AppliedOutcome = applyOutcome(s, out);
    const d = applied.delta;
    if (d.hull < 0 || d.health < 0) {
      this.shakeT = 0.4;
      sfxSafe(d.hull < 0 ? 'ship_hit' : 'hit_player');
      this.engine.ui.flash('#ff5a5f', 0.15);
    }
    if (d.crew > 0) sfxSafe('robot_reboot');
    const tint = SECTOR_TINT[getGalaxy(s.galaxy.seed)[this.to]?.sector ?? 0]!.accent;
    const alert = applied.combat ? 'HOSTILE CONTACT!  BATTLE STATIONS' : applied.boarding ? 'INTRUDERS ABOARD!  SQUAD TO THE CORRIDORS' : null;
    const lines = summaryLines(applied);
    if (!lines.length && !alert) lines.push({ icon: 'i_star', text: 'Nothing gained, nothing lost.', color: '#a9b4c9' });
    const rm = this.engine.ui.push(new ResultModal(this.engine, step > 0 ? `${ev.title.toUpperCase()}` : 'OUTCOME', applied.text, lines, alert, alert ? '#ff5a5f' : tint));
    yield { until: () => rm.closed };
    if (applied.combat) audio(() => this.engine.audio.sfx('alarm_siren', { volume: 0.5 }));
    return { combat: applied.combat, boarding: !!applied.boarding, next: applied.next, nextEv: applied.next ? nextEvent(out) ?? null : null };
  }

  private *arrive(): Co {
    const s = gs();
    const w = getGalaxy(s.galaxy.seed)[this.to];
    const rep = recordArrival(s, this.to);
    s.ext['space.lastJump'] = { from: this.from, to: this.to, relay: this.relay, day: s.clock.day };
    if (w) log('note', `Jumped to ${w.name} (${w.designation}).`);
    this.setPhase('arrive');
    sfxSafe('ui_open', { volume: 0.5 });
    if (w) this.engine.ui.banner(w.name, `${sectorName(w.sector)} • ${w.designation}${rep.firstVisit ? ' • first visit' : ''}`);
    if (rep.scanned.length) this.engine.ui.toast(`Sensors swept ${rep.scanned.length} world${rep.scanned.length > 1 ? 's' : ''}`, 'i_ship_sensors');
    yield this.wait(1.8);
    this.engine.goto('ship', { arrived: true }, 'fade');
  }

  // ───────────────────────────── drawing ─────────────────────────────
  drawUI(ui: UI): void {
    const ctx = ui.ctx;
    const W = ui.w, H = ui.h;
    const k = this.warpK;
    if (k > 0.01) ui.rect(0, 0, W, H, '#02030a', 0.55 * k);
    // star streaks
    ctx.save();
    for (const st of this.streaks) {
      const x = st.x * W, y = Math.round(st.y * H);
      const len = Math.max(1, st.len * W);
      const a = st.b * (0.35 + 0.65 * Math.min(1, k * 2 + 0.2));
      if (len <= 2) {
        ui.rect(Math.round(x), y, 1, 1, st.c, a);
        continue;
      }
      const g = ctx.createLinearGradient(x, 0, x + len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, st.c);
      ctx.globalAlpha = a;
      ctx.fillStyle = g;
      ctx.fillRect(Math.round(x), y, Math.round(len), 1);
    }
    ctx.restore();
    // ship position
    const shake = this.shakeT > 0 ? Math.round((this.fxRand.next() - 0.5) * 4 * Math.min(1, this.shakeT * 3)) : 0;
    const cx = Math.round(W * 0.42 + k * 18) + shake;
    const cy = Math.round(H * 0.46 + Math.sin(this.t * 1.2) * 2) + (this.shakeT > 0 ? Math.round((this.fxRand.next() - 0.5) * 3) : 0);
    // fx_warp bands around the ship
    if (k > 0.05) {
      const s = sheetOf(this.engine, 'fx_warp');
      if (s) {
        const sw = s.frameW * 2, sh = s.frameH * 2;
        const off = Math.floor((this.t * 900) % sw);
        for (const dy of [-sh, 0, sh * 0.6]) {
          for (let x = -sw + off * -1; x < W + sw; x += sw) {
            drawSheet(ui, this.engine, 'fx_warp', x, cy - sh / 2 + dy, { t: this.t, scale: 2, alpha: Math.min(1, k * 1.2) * (dy === 0 ? 0.9 : 0.45) });
          }
        }
      }
    }
    // engine glow (charging) behind the tail
    const glow = Math.max(this.chargeK, k);
    if (glow > 0.02) {
      const gx = cx - 86, gy = cy;
      const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 18 + glow * 40);
      rg.addColorStop(0, `rgba(200,248,255,${0.8 * glow})`);
      rg.addColorStop(0.4, `rgba(111,230,255,${0.4 * glow})`);
      rg.addColorStop(1, 'rgba(111,230,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(gx - 60, gy - 60, 120, 120);
    }
    const s = gs();
    const shipId = s.ship.hull / s.ship.hullMax < 0.34 ? 'ship_player_damaged' : 'ship_player';
    drawSheet(ui, this.engine, shipId, cx, cy, { t: this.t, center: true });
    if (this.phase === 'charge') {
      // charge ring
      ctx.save();
      ctx.strokeStyle = '#6fe6ff';
      ctx.globalAlpha = 0.5 + 0.5 * this.chargeK;
      ctx.beginPath();
      ctx.arc(cx + 0.5, cy + 0.5, 90 - this.chargeK * 50, 0, Math.PI * 2 * this.chargeK);
      ctx.stroke();
      ctx.restore();
    }
    this.drawHud(ui);
  }

  private drawHud(ui: UI): void {
    const s = gs();
    const g = getGalaxy(s.galaxy.seed);
    const a = g[this.from], b = g[this.to];
    const y = ui.h - 30;
    ui.rect(0, y - 4, ui.w, 34, '#05070f', 0.75);
    ui.rect(0, y - 4, ui.w, 1, '#2fb7d6', 0.5);
    const mode = this.relay ? 'RELAY JUMP' : 'LANE JUMP';
    ui.text(mode, 8, y, { font: 'small', color: this.relay ? '#ffd27a' : '#6fe6ff' });
    ui.text(`${a?.name ?? '?'}  ▶  ${b?.name ?? '?'}`, 8, y + 9, { font: 'body', color: '#f2f5fb' });
    ui.text(`FUEL ${s.ship.fuel}   SCRAP ${s.ship.scrap}   HULL ${s.ship.hull}/${s.ship.hullMax}`, ui.w - 8, y + 2, { font: 'small', align: 'right', color: '#a9b4c9' });
    const prog = this.phase === 'charge' ? this.chargeK * 0.25 : this.phase === 'warp' ? 0.25 + Math.min(1, this.phaseT / 1.7) * 0.65 : this.phase === 'drop' ? 0.95 : 1;
    const bw = Math.min(200, ui.w - 180);
    if (bw > 40) ui.bar(ui.w - 8 - bw, y + 12, bw, 4, prog, 1, this.relay ? '#ffd27a' : '#6fe6ff');
    if (this.subtitle) {
      const al = Math.min(1, this.subT * 4);
      ui.text(this.subtitle.toUpperCase(), ui.w / 2, 26, { font: 'small', align: 'center', color: '#c8f8ff', alpha: al * (0.75 + 0.25 * Math.sin(this.t * 4)), shadow: true });
    }
  }
}

// ───────────────────────────── debug ─────────────────────────────
function debugApi(engine: Engine): Record<string, unknown> {
  const travel = (): TravelScene | null => (engine.scenes.current instanceof TravelScene ? engine.scenes.current : null);
  return {
    /**
     * Jump to world `index`. opts.event: an event id, true (random) or false (none, the default); opts.instant: skip the
     * travel scene and arrive at once (no events, no fight; Cantor's Deep still goes through the Warden fight unless
     * opts.warden === false); opts.legal: refuse illegal jumps like the map does (default: any world).
     */
    jump: (index: number, opts: { event?: string | boolean; instant?: boolean; legal?: boolean; warden?: boolean } = {}): boolean => {
      const s = gs();
      if (!getGalaxy(s.galaxy.seed)[index]) return false;
      const kind = jumpTargets(s).get(index);
      if (opts.legal && !kind) return false;
      if (s.ship.fuel < 1) s.ship.fuel = 1;
      if (opts.instant && !(index === WORLD.CANTOR && !s.story.flags['warden_ark_defeated'] && opts.warden !== false)) {
        s.ship.fuel = Math.max(0, s.ship.fuel - 1);
        passJump(s.galaxy.current, index, kind === 'relay');
        recordArrival(s, index);
        if (index === WORLD.CANTOR) s.story.flags['warden_ark_defeated'] = true;
        engine.goto('ship', { arrived: true }, 'none');
        return true;
      }
      engine.goto('travel', { from: s.galaxy.current, to: index, relay: kind === 'relay', event: opts.event ?? false, force: true }, 'none');
      return true;
    },
    /** The next jump shows this event (or the current travel scene, if it is between events). */
    forceEvent: (id: string): boolean => {
      if (!getEvent(id)) return false;
      forcedEvent = id;
      return true;
    },
    /** Answer whatever travel panel is open: the first enabled choice of an event, or close a result. */
    autoResolveEvent: (): string | null => {
      const top = engine.ui.top();
      if (!top) return null;
      if (top.id === 'travel_event') {
        const opts = top.options?.() ?? [];
        const i = opts.findIndex((o) => !/\(.*\)$/.test(o) && !o.startsWith('[Trade]'));
        top.choose?.(Math.max(0, i));
        return `event:${opts[Math.max(0, i)] ?? '?'}`;
      }
      if (top.id === 'travel_result') {
        top.choose?.(0);
        return 'result';
      }
      return null;
    },
    /** Win the current ship fight at once (loot applied) and return to travel. */
    winCombat: (): boolean => activeShipCombat(engine)?.forceFinish('win') ?? false,
    loseCombat: (): boolean => activeShipCombat(engine)?.forceFinish('lose') ?? false,
    info: () => {
      const s = gs();
      const g = getGalaxy(s.galaxy.seed);
      const w = g[s.galaxy.current];
      const tr = travel();
      return {
        scene: engine.scenes.id, current: s.galaxy.current, name: w?.name, sector: w?.sector, fuel: s.ship.fuel, scrap: s.ship.scrap,
        hull: s.ship.hull, phase: s.story.phase, navLocked: s.galaxy.navLocked, lighthouses: s.story.lighthousesRestored.length,
        quietOpen: s.story.lighthousesRestored.length >= 3, wardenDefeated: !!s.story.flags['warden_ark_defeated'],
        targets: [...jumpTargets(s).entries()].slice(0, 12), travelPhase: tr?.phase ?? null, event: tr?.eventId ?? null,
        lastEvent: lastEventId, modal: engine.ui.top()?.id ?? null, visited: s.galaxy.visited.length, scanned: s.galaxy.scanned.length,
        events: EVENTS.length,
      };
    },
  };
}

/** Register the 'travel' scene, the shipcombat result listener and the 'space' debug helpers. */
export function install(engine: Engine): void {
  engine.register('travel', (e) => new TravelScene(e));
  engine.events.on('shipcombat:end', (e: unknown) => {
    lastCombat = (e ?? null) as ShipCombatEnd | null;
  });
  engine.registerDebug('space', debugApi(engine));
}
