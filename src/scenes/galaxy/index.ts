// The galaxy map: all 500 worlds of the Outer Reach. Pan (drag, keys, stick), zoom (wheel, Q/F, LB/RB, 1-3 levels),
// select a world for its survey panel, jump along lanes or between restored relays. Phase 1 locks the drive to the
// assigned world (CORA's Command-lock lines). Sensors scan on arrival; The Quiet is charted after 3 Lighthouses.
//
// Test contract: while the map takes input the modal 'galaxy_menu' is on top. choose(i) activates world i (select it
// and press its action: lock line, descend confirm, jump); choose(-1) returns to the ship. Tab (or the PAUSE button)
// opens the shared pause menu on top of the map through window.__game.ui.openPause (the src/ui API); Esc keeps its
// map meaning (deselect, then back to the ship). Every jump costs 1 fuel (lane, relay or orders); the panel says so.

import { Scheduler, confirm, say, type Co, type Engine, type Modal, type Scene, type UI } from '@/engine';
import { gs, setObjective, sfxSafe } from '@/game';
import { commandLockBeat } from '../../data/story';
import { getGalaxy, MAP, quietOpen, WORLD } from '../../systems/galaxy';
import { jumpTargets, routeTo, scanAround, sectorName, SPACE_EXT, type JumpKind } from '@/game/ext/space';
import { MapView, type MapMarks, type ZoomLevel } from './map';
import { drawPanel, panelAction, type PanelAction, type Rect } from './panel';
import { lighthouseGlyph } from './planets';
import { playBeat } from '../travel/story';
import { strandedFlow } from '../travel/stranded';
import { keyHint } from '../../ui/kit';

type MapResult = { kind: 'back' } | { kind: 'activate'; index: number };

/** Zoom kept between visits (cosmetic only). */
let lastCam: { cx: number; cy: number; s: number } | null = null;

class GalaxyModal implements Modal {
  readonly id = 'galaxy_menu';
  closed = false;
  result: MapResult | null = null;
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;

  constructor(private scene: GalaxyScene) {}

  update(dt: number, ui: UI): void {
    const sc = this.scene;
    const inp = ui.input;
    const v = sc.view;
    const p = inp.pointer;
    // pointer: wheel zoom, drag pan, click select / activate
    if (p.wheel) {
      v.zoomBy(p.wheel > 0 ? 1 / 1.3 : 1.3, p.x, p.y);
      sc.useMouse = true;
    }
    if (p.pressed) {
      this.drag = { x: p.x, y: p.y, cx: v.tcx, cy: v.tcy, moved: false };
      sc.useMouse = true;
    }
    if (this.drag && p.down) {
      const dx = p.x - this.drag.x, dy = p.y - this.drag.y;
      if (!this.drag.moved && dx * dx + dy * dy > 16 && !sc.overPanel(this.drag.x, this.drag.y)) this.drag.moved = true;
      if (this.drag.moved) {
        v.tcx = this.drag.cx - dx / v.s;
        v.tcy = this.drag.cy - dy / v.s;
        v.cx = v.tcx;
        v.cy = v.tcy;
      }
    }
    if (p.released && this.drag) {
      const wasDrag = this.drag.moved;
      const sx = this.drag.x, sy = this.drag.y;
      this.drag = null;
      if (!wasDrag) this.click(sx, sy);
    }
    if (p.rightPressed) {
      sc.selected = gs().galaxy.current;
      sfxSafe('ui_cancel', { volume: 0.5 });
    }
    if (p.moved) sc.useMouse = true;
    if (sc.useMouse) sc.hover = p.inside && !sc.overPanel(p.x, p.y) ? v.pick(gs(), p.x, p.y, 9, sc.mistFade) : null;

    // keyboard / gamepad: pan the camera, the reticle at the centre hovers the nearest world
    const ax = (inp.down('right') ? 1 : 0) - (inp.down('left') ? 1 : 0);
    const ay = (inp.down('down') ? 1 : 0) - (inp.down('up') ? 1 : 0);
    if (ax || ay) {
      sc.useMouse = false;
      const speed = 260 / Math.max(0.05, v.s);
      v.tcx += ax * speed * dt;
      v.tcy += ay * speed * dt;
    }
    if (!sc.useMouse) sc.hover = v.pick(gs(), v.centerX(), v.centerY(), 16, sc.mistFade);
    if (inp.pressed('skillA')) this.zoom(v, -1);
    if (inp.pressed('skillB')) this.zoom(v, 1);
    if (inp.pressed('ability1')) this.level(v, 'galaxy');
    if (inp.pressed('ability2')) this.level(v, 'sector');
    if (inp.pressed('ability3')) this.level(v, 'region');
    if (inp.pressed('map')) {
      const w = getGalaxy(gs().galaxy.seed)[gs().galaxy.current];
      if (w) v.centerOn(w.x, w.y);
      sc.selected = gs().galaxy.current;
      sfxSafe('ui_move');
    }
    if (inp.pressed('assist')) sc.cycleTarget();
    // the map is an always-open modal, so the global pause opener never sees Tab here: open it ourselves.
    // Esc maps to both 'cancel' and 'menu'; it keeps its map meaning (deselect, then back to the ship).
    if (inp.pressed('menu') && !inp.pressed('cancel')) {
      sc.openPause();
      return;
    }
    if (inp.pressed('confirm')) {
      if (sc.useMouse && sc.hover === null) {
        if (sc.selected !== null) this.activate(sc.selected);
      } else {
        const h = sc.hover;
        if (h !== null && h !== sc.selected) sc.select(h, false);
        else if (sc.selected !== null) this.activate(sc.selected);
      }
    }
    if (inp.pressed('cancel')) {
      if (sc.selected !== null && sc.selected !== gs().galaxy.current) {
        sc.selected = gs().galaxy.current;
        sfxSafe('ui_cancel', { volume: 0.6 });
      } else {
        this.result = { kind: 'back' };
        this.closed = true;
      }
    }
  }

  private zoom(v: MapView, dir: number): void {
    v.zoomBy(dir > 0 ? 1.35 : 1 / 1.35);
    sfxSafe('ui_tab', { volume: 0.4 });
  }

  private level(v: MapView, lv: ZoomLevel): void {
    v.setZoom(lv);
    sfxSafe('ui_tab', { volume: 0.5 });
  }

  private click(x: number, y: number): void {
    const sc = this.scene;
    const b = sc.buttonRect;
    if (b && x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h) {
      if (sc.selected !== null) this.activate(sc.selected);
      return;
    }
    if (sc.backRect && x >= sc.backRect.x && y >= sc.backRect.y && x < sc.backRect.x + sc.backRect.w && y < sc.backRect.y + sc.backRect.h) {
      this.result = { kind: 'back' };
      this.closed = true;
      return;
    }
    const pr = sc.pauseRect;
    if (pr && x >= pr.x && y >= pr.y && x < pr.x + pr.w && y < pr.y + pr.h) {
      sc.openPause();
      return;
    }
    if (sc.overPanel(x, y)) return;
    const hit = sc.view.pick(gs(), x, y, 9, sc.mistFade);
    if (hit === null) return;
    if (hit === sc.selected) this.activate(hit);
    else sc.select(hit, false);
  }

  private activate(i: number): void {
    this.result = { kind: 'activate', index: i };
    this.closed = true;
  }

  draw(): void {
    /* the scene draws the map and the panel */
  }

  choose(i: number): boolean {
    const g = getGalaxy(gs().galaxy.seed);
    if (i < 0 || i >= g.length) {
      this.result = { kind: 'back' };
    } else {
      this.scene.select(i, true);
      this.result = { kind: 'activate', index: i };
    }
    this.closed = true;
    return true;
  }

  options(): string[] {
    const s = gs();
    const t = jumpTargets(s);
    return [...t.keys()].map((i) => `${i} ${getGalaxy(s.galaxy.seed)[i]?.name ?? '?'} (${t.get(i)})`);
  }
}

export class GalaxyScene implements Scene {
  readonly id = 'galaxy';
  readonly view = new MapView();
  private scripts = new Scheduler();
  private t = 0;
  hover: number | null = null;
  selected: number | null = null;
  useMouse = true;
  mistFade = 0;
  private scans: { i: number; t: number }[] = [];
  private targets = new Map<number, JumpKind>();
  private route: number[] | null = null;
  private modal: GalaxyModal | null = null;
  buttonRect: Rect | null = null;
  backRect: Rect | null = null;
  pauseRect: Rect | null = null;
  /** "Sensors swept N worlds": drawn on the map (a toast would sit on the info panel's header). */
  private sweepNote: { text: string; t: number } | null = null;
  private panelRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private cycle = 0;
  private busy = false;
  private objText = '';

  constructor(private engine: Engine) {}

  enter(): void {
    const s = gs();
    this.engine.renderer.setEnv({
      sky: { top: '#010208', mid: '#040616', bottom: '#080c22', stars: 160, nebula: { color: '#2a1550', color2: '#0f4f66', strength: 0.35, seed: 21 } },
      tiltShift: 0,
      bloom: { strength: 0.4, radius: 0.4, threshold: 1.05 },
      grade: { vignette: 0.6, saturation: 1.05 },
    });
    try {
      this.engine.audio.playMusic('galaxy', { fade: 1 });
      this.engine.audio.ambience('space', 1);
      this.engine.audio.setMuffle(0);
    } catch {
      /* optional */
    }
    s.location = { scene: 'galaxy' };
    this.targets = jumpTargets(s);
    // camera: remembered, else the ship at sector zoom
    this.layoutFor(this.engine.ui);
    const cur = getGalaxy(s.galaxy.seed)[s.galaxy.current];
    if (lastCam) this.view.ts = lastCam.s;
    else this.view.setZoom('sector');
    if (cur) this.view.centerOn(cur.x, cur.y);
    this.view.snap();
    this.selected = s.galaxy.navLocked && s.galaxy.assigned !== null && s.galaxy.assigned !== s.galaxy.current ? s.galaxy.assigned : s.galaxy.current;
    this.mistFade = 0;
    // sensors sweep
    const fresh = scanAround(s);
    const g = getGalaxy(s.galaxy.seed);
    this.scans = fresh.map((i) => {
      const w = g[i]!;
      const d = cur ? Math.hypot(w.x - cur.x, w.y - cur.y) : 0;
      return { i, t: 0.35 + Math.min(1.6, d / 400) };
    });
    this.objective();
    const here = cur?.name ?? 'deep space';
    this.engine.ui.banner('Star Map', `${sectorName(cur?.sector ?? 0)} • ${here}`);
    this.scripts.run(this.main(fresh.length), 'galaxy');
  }

  exit(): void {
    this.scripts.cancelAll();
    if (this.modal) this.modal.closed = true;
    lastCam = { cx: this.view.tcx, cy: this.view.tcy, s: this.view.ts };
  }

  update(dt: number): void {
    this.t += dt;
    this.layoutFor(this.engine.ui);
    // the objective lives in the top bar here (the engine's tracker would sit on the map)
    if (this.engine.ui.objective) {
      this.objText = this.engine.ui.objective;
      this.engine.ui.objective = null;
    }
    this.view.tick(dt);
    this.scripts.tick(dt);
    if (this.sweepNote) {
      this.sweepNote.t += dt;
      if (this.sweepNote.t > 4) this.sweepNote = null;
    }
    const s = gs();
    this.route = null;
    if (this.selected !== null && this.selected !== s.galaxy.current && !this.targets.has(this.selected)) {
      const w = getGalaxy(s.galaxy.seed)[this.selected];
      if (w && !(w.sector === 4 && !quietOpen(s)) && !s.galaxy.navLocked) this.route = routeTo(s, this.selected);
    }
  }

  private objective(): void {
    const s = gs();
    if (s.galaxy.navLocked) {
      setObjective(s.galaxy.current === s.galaxy.assigned ? 'Descend to {c:green}Halcyon{/c}' : 'Jump to {c:green}Halcyon{/c} (orders)');
    } else if (quietOpen(s)) {
      setObjective(s.story.flags['warden_ark_defeated'] ? "Descend into {c:magenta}Cantor's Deep{/c}" : "Find a way through {c:magenta}The Quiet{/c} to Cantor's Deep");
    } else {
      const lh = s.story.lighthousesRestored.length;
      setObjective(`Restore the {c:amber}Lighthouses{/c} (${lh}/3)`);
    }
  }

  // ───────────────────────────── layout ─────────────────────────────
  private layoutFor(ui: UI): void {
    const narrow = ui.w < 470;
    this.view.W = ui.w;
    this.view.H = ui.h;
    this.view.top = 18;
    if (narrow) {
      this.view.right = 0;
      this.view.bottom = 158;
      this.panelRect = { x: 4, y: ui.h - 154, w: ui.w - 8, h: 138 };
    } else {
      const pw = Math.min(170, Math.max(150, Math.round(ui.w * 0.26)));
      this.view.right = pw + 8;
      this.view.bottom = 16;
      this.panelRect = { x: ui.w - pw - 4, y: 20, w: pw, h: ui.h - 38 };
    }
  }

  overPanel(x: number, y: number): boolean {
    const r = this.panelRect;
    return (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) || y < 17 || y > this.engine.ui.h - 14;
  }

  /** Open the shared pause menu (src/ui) through its registered API; the map stays underneath. */
  openPause(): void {
    const api = this.engine.debugNamespaces.ui as { openPause?: () => boolean } | undefined;
    if (api?.openPause?.()) sfxSafe('ui_open', { volume: 0.6 });
    else sfxSafe('ui_error', { volume: 0.5 });
  }

  select(i: number, snapCam: boolean): void {
    if (this.selected === i) return;
    this.selected = i;
    sfxSafe('ui_move', { volume: 0.6 });
    const w = getGalaxy(gs().galaxy.seed)[i];
    if (w && snapCam) this.view.centerOn(w.x, w.y);
  }

  /** Cycle through the legal jump targets (R / L3). */
  cycleTarget(): void {
    const list = [...this.targets.keys()];
    if (!list.length) {
      sfxSafe('ui_error', { volume: 0.5 });
      return;
    }
    this.cycle = (this.cycle + 1) % list.length;
    const i = list[this.cycle]!;
    this.selected = null;
    this.select(i, true);
    this.useMouse = false;
  }

  // ───────────────────────────── flow ─────────────────────────────
  private *main(scanned: number): Co {
    const s = gs();
    if (scanned > 0) {
      sfxSafe('scan', { volume: 0.6 });
      this.sweepNote = { text: `Sensors swept ${scanned} world${scanned > 1 ? 's' : ''}`, t: 0 };
    }
    yield 0.2;
    if (quietOpen(s) && !s.ext[SPACE_EXT.quietCharted]) yield* this.chartTheQuiet();
    if (s.story.phase >= 2 && !s.ext[SPACE_EXT.freeNav]) {
      s.ext[SPACE_EXT.freeNav] = true;
      yield* playBeat('cora_free_navigation');
    }
    if (s.ship.fuel > 0 && s.ship.fuel <= 2 && s.ext['space.lowFuelDay'] !== s.clock.day && s.story.phase >= 2) {
      s.ext['space.lowFuelDay'] = s.clock.day;
      yield* playBeat('cora_low_fuel');
    }
    for (;;) {
      this.targets = jumpTargets(gs());
      this.objective();
      this.modal = new GalaxyModal(this);
      this.engine.ui.push(this.modal);
      const m = this.modal;
      yield { until: () => m.result !== null || m.closed };
      this.modal = null;
      const r = m.result ?? { kind: 'back' as const };
      if (r.kind === 'back') {
        sfxSafe('ui_close');
        this.engine.goto('ship', { spawn: 'bridge' }, 'fade');
        return;
      }
      const done = yield* this.act(r.index);
      if (done) return;
    }
  }

  /** Perform the selected world's action. Returns true when the scene is leaving. */
  private *act(i: number): Co<boolean> {
    const s = gs();
    const g = getGalaxy(s.galaxy.seed);
    const w = g[i];
    if (!w) return false;
    const act: PanelAction = panelAction(s, i, this.targets);
    switch (act.kind) {
      case 'locked': {
        sfxSafe('ui_error');
        const n = Number(s.ext[SPACE_EXT.lockCount] ?? 0) || 0;
        s.ext[SPACE_EXT.lockCount] = n + 1;
        yield* playBeat(commandLockBeat(n));
        return false;
      }
      case 'descend': {
        if (i === WORLD.CANTOR && !s.story.flags['warden_ark_defeated']) {
          yield* say('cora', 'The Ark is between us and the Deep. We do not get to go around it.');
          return false;
        }
        const label = i === WORLD.NOVA ? 'Dock at Nova Galactica?' : `Descend to ${w.name}?`;
        const ok = yield* confirm(label, { accent: '#a6e07a' });
        if (!ok) return false;
        sfxSafe('takeoff');
        if (i === WORLD.NOVA) this.engine.goto('nova', { hub: true }, 'fade');
        else if (i === WORLD.CANTOR && this.engine.scenes.has('finale')) this.engine.goto('finale', {}, 'fade');
        else this.engine.goto('planet', { world: i }, 'fade');
        return true;
      }
      case 'jump':
      case 'relay':
      case 'command': {
        if (s.ship.fuel < 1) {
          const ok = yield* strandedFlow();
          if (!ok) return false;
        }
        if (this.busy) return false;
        this.busy = true;
        sfxSafe('jump_charge', { volume: 0.7 });
        this.engine.goto('travel', { from: s.galaxy.current, to: i, relay: act.kind === 'relay' }, 'fade');
        return true;
      }
      case 'route':
        sfxSafe('ui_error', { volume: 0.6 });
        yield* say('cora', `No direct lane to ${w.name}. The best route is ${act.jumps ?? '?'} jumps; I have marked it in gold. Pick the first hop.`);
        return false;
      case 'quiet':
        sfxSafe('ui_error', { volume: 0.6 });
        if (w.sector === 4 && !quietOpen(s)) yield* say('cora', ['The Quiet. No charts, no echoes, no lanes I trust.', 'The Lighthouses could map a way in. Three of them should do it.']);
        else yield* say('cora', 'I cannot find a charted route there. Not yet.');
        return false;
      default:
        return false;
    }
  }

  /** The Lighthouses agree: the mist over The Quiet burns away and its lanes light up. */
  private *chartTheQuiet(): Co {
    const s = gs();
    s.ext[SPACE_EXT.quietCharted] = true;
    const v = this.view;
    const keep = { x: v.tcx, y: v.tcy, s: v.ts };
    v.setZoom('galaxy');
    v.centerOn(0, 0);
    this.mistFade = 1;
    yield this.engine.fast ? 0 : 0.8;
    sfxSafe('relay_lock');
    try {
      this.engine.audio.jingle('discovery');
    } catch {
      /* optional */
    }
    const dur = this.engine.fast ? 0.05 : 3;
    for (let t = 0; t < dur; t += 1 / 60) {
      this.mistFade = Math.max(0, 1 - t / dur);
      yield null;
    }
    this.mistFade = 0;
    this.engine.ui.flash('#ff4fd8', 0.2);
    this.engine.ui.toast('The Quiet is charted', 'i_ship_sensors');
    yield* say('cora', ['Three Lighthouses, one bearing. The Quiet is charted.', 'Every lane into it just lit up on my board. I did not know I could feel this nervous.']);
    v.tcx = keep.x;
    v.tcy = keep.y;
    v.ts = keep.s;
  }

  // ───────────────────────────── drawing ─────────────────────────────
  drawUI(ui: UI): void {
    const s = gs();
    this.layoutFor(ui);
    const marks: MapMarks = {
      targets: this.targets, hover: this.hover, selected: this.selected, route: this.route, scans: this.scans,
      mistFade: this.mistFade, time: this.t, reticle: !this.useMouse && this.modal ? { x: Math.round(this.view.centerX()), y: Math.round(this.view.centerY()) } : null,
    };
    // backdrop: deep space under the map
    const grad = ui.ctx.createLinearGradient(0, 0, 0, ui.h);
    grad.addColorStop(0, 'rgba(2,3,10,0.55)');
    grad.addColorStop(1, 'rgba(8,10,28,0.35)');
    ui.ctx.fillStyle = grad;
    ui.ctx.fillRect(0, 0, ui.w, ui.h);
    this.view.draw(ui, s, marks);
    this.drawTopBar(ui);
    this.drawSweepNote(ui);
    // info panel
    const sel = this.selected ?? s.galaxy.current;
    const act = panelAction(s, sel, this.targets);
    this.buttonRect = drawPanel(ui, this.panelRect, s, sel, act, this.t);
    this.drawHints(ui);
    if (s.galaxy.navLocked) this.drawLockBadge(ui);
  }

  private drawTopBar(ui: UI): void {
    const s = gs();
    ui.rect(0, 0, ui.w, 16, '#05070f', 0.82);
    ui.rect(0, 16, ui.w, 1, '#2fb7d6', 0.5);
    ui.text('STAR MAP', 6, 4, { font: 'small', color: '#6fe6ff' });
    const phase = s.galaxy.navLocked ? 'PHASE 1' : s.story.phase >= 3 ? 'PHASE 3' : 'PHASE 2';
    ui.text(phase, 48, 4, { font: 'small', color: s.galaxy.navLocked ? '#ffb85c' : '#a6e07a' });
    if (this.objText && ui.w >= 470) ui.text(`▶ ${this.objText}`, 86, 3, { font: 'body', color: '#f2f5fb', maxWidth: ui.w - 330, markup: true });
    // zoom level pips (bottom-left of the map)
    const lv = this.view.level();
    const lvTxt = lv === 'galaxy' ? 'GALAXY' : lv === 'sector' ? 'SECTOR' : 'REGION';
    let x = 6;
    const zy = this.view.top + 4;
    for (const [n, k] of [['1', 'GALAXY'], ['2', 'SECTOR'], ['3', 'REGION']] as const) {
      const on = k === lvTxt;
      ui.text(`${n} ${k}`, x, zy, { font: 'small', color: on ? '#ffe2a8' : '#5b6378', shadow: true });
      x += ui.measure(`${n} ${k}`, 'small') + 6;
    }
    const right = `FUEL ${s.ship.fuel}  SCRAP ${s.ship.scrap}  HULL ${s.ship.hull}/${s.ship.hullMax}  DAY ${s.clock.day}`;
    const fuelCol = s.ship.fuel <= 1 ? (Math.sin(this.t * 6) > 0 ? '#ff5a5f' : '#ffb85c') : '#a9b4c9';
    ui.text(right, ui.w - 6, 4, { font: 'small', align: 'right', color: fuelCol });
  }

  /** The sensor sweep notice: on the map under the zoom pips, clear of the info panel; fades after a few seconds. */
  private drawSweepNote(ui: UI): void {
    const n = this.sweepNote;
    if (!n) return;
    const a = n.t < 0.25 ? n.t / 0.25 : Math.max(0, 1 - (n.t - 3.2) / 0.8);
    if (a <= 0) return;
    const txt = `• ${n.text}`;
    const w = ui.measure(txt, 'small') + 10;
    const x = 6, y = this.view.top + 16;
    ui.rect(x, y, w, 12, '#05070f', 0.75 * a);
    ui.frame(x, y, w, 12, '#6fe6ff', 0.6 * a);
    ui.text(txt, x + 5, y + 3, { font: 'small', color: '#c8f8ff', alpha: a });
  }

  private drawHints(ui: UI): void {
    const y = ui.h - 12;
    ui.rect(0, y - 2, this.view.W - this.view.right, 14, '#05070f', 0.6);
    let x = 6;
    const narrow = ui.w < 470;
    if (!narrow) {
      x += keyHint(ui, x, y, 'DRAG', 'pan');
      x += keyHint(ui, x, y, 'WHEEL', 'zoom');
      x += keyHint(ui, x, y, 'R', 'next jump');
      x += keyHint(ui, x, y, 'M', 'ship');
    }
    // back button
    const label = 'BACK [ESC]';
    const bw = ui.measure(label, 'small') + 10;
    const bx = narrow ? ui.w - bw - 6 : this.view.W - this.view.right - bw - 6;
    this.backRect = { x: bx, y: y - 1, w: bw, h: 11 };
    const hov = ui.hover(bx, y - 1, bw, 11);
    ui.rect(bx, y - 1, bw, 11, hov ? '#2fb7d6' : '#1b2448', hov ? 0.5 : 0.8);
    ui.frame(bx, y - 1, bw, 11, '#6fe6ff', 0.6);
    ui.text(label, bx + bw / 2, y + 2, { font: 'small', align: 'center', color: '#d6dde9' });
    // pause button (Tab): the map modal would otherwise swallow the pause key
    const pl = 'PAUSE [TAB]';
    const pw = ui.measure(pl, 'small') + 10;
    const px = bx - pw - 4;
    this.pauseRect = { x: px, y: y - 1, w: pw, h: 11 };
    const phov = ui.hover(px, y - 1, pw, 11);
    ui.rect(px, y - 1, pw, 11, phov ? '#2fb7d6' : '#1b2448', phov ? 0.5 : 0.8);
    ui.frame(px, y - 1, pw, 11, '#6fe6ff', 0.6);
    ui.text(pl, px + pw / 2, y + 2, { font: 'small', align: 'center', color: '#d6dde9' });
    // legend
    if (!narrow && ui.h >= 300) {
      const ly = y - 14;
      let lx = 6;
      const ring = (cx: number, col: string) => {
        ui.ctx.save();
        ui.ctx.strokeStyle = col;
        ui.ctx.beginPath();
        ui.ctx.arc(cx + 0.5, ly + 3.5, 3, 0, Math.PI * 2);
        ui.ctx.stroke();
        ui.ctx.restore();
      };
      ring(lx + 3, '#6fe6ff');
      ui.text('lane jump', lx + 9, ly + 1, { font: 'small', color: '#7a849c' });
      lx += 56;
      ring(lx + 3, '#ffd27a');
      ui.text('relay', lx + 9, ly + 1, { font: 'small', color: '#7a849c' });
      lx += 36;
      ui.rect(lx, ly + 2, 4, 4, '#ffd27a', 0.8);
      ui.text('restored', lx + 7, ly + 1, { font: 'small', color: '#7a849c' });
      lx += 46;
      ui.ctx.drawImage(lighthouseGlyph(true), lx, ly - 1);
      ui.text('lighthouse', lx + 8, ly + 1, { font: 'small', color: '#7a849c' });
    }
  }

  private drawLockBadge(ui: UI): void {
    const txt = 'JUMP DRIVE LOCKED BY COMMAND';
    const w = ui.measure(txt, 'small') + 12;
    const x = Math.round((this.view.W - this.view.right) / 2 - w / 2);
    const y = 22;
    const a = 0.75 + 0.25 * Math.sin(this.t * 3);
    ui.rect(x, y, w, 11, '#3a1408', 0.8 * a);
    ui.frame(x, y, w, 11, '#ffb85c', a);
    ui.text(txt, x + w / 2, y + 3, { font: 'small', align: 'center', color: '#ffb85c', alpha: a });
  }
}

export function install(engine: Engine): void {
  engine.register('galaxy', (e) => new GalaxyScene(e));
}
