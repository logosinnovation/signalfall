// Title: SIGNALFALL logo over a layered 3D starfield (pointer parallax), Earth, a slow relay satellite pinging
// signal rings, shooting stars. New Game / Continue (with save info) / Load Game / Settings / Credits (a real roll).
// Music 'title'. The first key or click unlocks audio (the engine does that on any gesture).
// Stable ids the autoplay depends on: modal 'title_menu' (0 New Game, 1 Continue, 2 Load Game, 3 Settings, 4 Credits).
// New Game asks first (modal 'confirm', 0 = start) when it would take over an autosave.

import * as THREE from 'three';
import { Menu, Scheduler, menu, type Co, type Engine, type MenuItem, type Scene, type SkyBody, type UI } from '@/engine';
import { ROLE_COLOR, ROLE_LABEL } from '@/contracts/state';
import { CREDITS, CREDITS_TITLE } from '@/data/story';
import {
  GAMEPLAY_SCENES, continueGame, handoverText, hasSave, keepBeforeSwitch, keptSaves, latestSave, newGame, newerSave, planSwitch, resumeSave,
  sessionOnly, sfxSafe, slotInfo, slotProblem, stuckText, type SlotInfo,
} from '@/game';

const QUALITIES = ['low', 'medium', 'high'] as const;
const SPEEDS = ['slow', 'normal', 'fast', 'instant'] as const;

const WHERE: Record<string, string> = {
  earth: 'Cape Meridian', phoenix: 'The Phoenix', nova: 'Nova Galactica', stationx: 'Station X',
  ship: 'Galactic Cruiser', galaxy: 'Galactic Cruiser', planet: 'A far world', finale: 'The Quiet',
};

const TIPS = [
  'Every signal has someone on the other end.',
  'Your robot is crew. Treat it that way.',
  'Four roles. Four ways to answer the same call.',
  'Not every locked door is an enemy.',
  'Call someone you love.',
];

interface SaveInfo {
  name: string;
  role: string | null;
  roleColor: string;
  day: number;
  where: string;
  play: string;
  savedAt: string;
}

function playtime(sec: number): string {
  const m = Math.floor(sec / 60);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${Math.max(1, m)}m`;
}

/** What the menus show about a save (null if it cannot be loaded). */
function saveInfo({ file: f }: SlotInfo): SaveInfo | null {
  if (!f) return null;
  const st = f.state;
  const role = st.player.role ?? null;
  let savedAt = '';
  try {
    const d = new Date(f.meta.savedAt);
    savedAt = `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}  ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    savedAt = '';
  }
  return {
    name: st.player.name || 'Specialist',
    role: role ? ROLE_LABEL[role] : null,
    roleColor: role ? ROLE_COLOR[role] : '#a9b4c9',
    day: st.clock.day ?? 1,
    where: WHERE[f.meta.scene] ?? f.meta.scene,
    play: playtime(f.meta.playtimeSec ?? 0),
    savedAt,
  };
}

/** Cheap deterministic hash in [0,1) for decorative placement. */
function hash(n: number): number {
  let x = (n * 374761393 + 668265263) | 0;
  x = (x ^ (x >>> 13)) * 1274126177;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export class TitleScene implements Scene {
  readonly id = 'title';
  private root = new THREE.Group();
  private sat = new THREE.Group();
  private layers: THREE.Points[] = [];
  private rings: THREE.Mesh[] = [];
  private beacon: THREE.MeshBasicMaterial | null = null;
  private scripts = new Scheduler();
  private t = 0;
  private ready = false;
  private menuOpen = false;
  private px = 0;
  private py = 0;
  private info: SaveInfo | null = null;
  /** Why Continue cannot load the latest save. */
  private problem: string | null = null;
  private roll: { y: number; speed: number; height: number } | null = null;
  private earth: SkyBody = { kind: 'earth', tex: 'sky_earth', x: 0.8, y: 0.9, size: 0.8, parallax: 0 };
  private moon: SkyBody = { kind: 'moon', tex: 'sky_moon', x: 0.14, y: 0.2, size: 0.07, parallax: 0 };

  constructor(private engine: Engine) {}

  enter(): void {
    const r = this.engine.renderer;
    r.setEnv({
      sky: { top: '#020309', mid: '#05071a', bottom: '#0b1030', stars: 260, bodies: [this.earth, this.moon], nebula: { color: '#3b1f6b', color2: '#1a7f9e', strength: 0.45, seed: 11 } },
      sun: { azimuth: -70, elevation: 25, color: '#fff2dc', intensity: 3.2, shadows: false },
      ambient: { sky: '#6f7fb8', ground: '#1b1830', intensity: 0.5 },
      bloom: { strength: 1.0, radius: 0.55, threshold: 1.0 },
      tiltShift: 0,
      grade: { contrast: 1.08, saturation: 1.08, vignette: 0.55, grain: 0.03 },
      camera: { fov: 40 },
    });
    r.world.add(this.root);
    this.buildStars();
    this.buildSatellite();
    this.buildRings();
    try {
      this.engine.audio.playMusic('title', { fade: 1.5 });
      this.engine.audio.ambience('space');
    } catch (e) {
      console.warn('[title] audio failed', e);
    }
    this.engine.ui.hudVisible = false;
    this.refreshInfo();
    // with audio already unlocked (returning from the game), skip the "press any key" step
    if (this.engine.audio.unlocked || this.engine.fast) this.openMenu();
  }

  exit(): void {
    this.scripts.cancelAll();
    this.engine.ui.hudVisible = true;
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mat) for (const x of Array.isArray(mat) ? mat : [mat]) x.dispose();
    });
    this.root.removeFromParent();
    this.layers = [];
    this.rings = [];
  }

  // ───────────────────────────── build ─────────────────────────────

  /** Three star shells (far, mid, near) so the pointer parallax separates them. */
  private buildStars(): void {
    const tints = [[1, 1, 1], [0.7, 0.85, 1], [1, 0.88, 0.7], [0.8, 1, 1], [0.85, 0.75, 1]];
    const specs = [
      { n: 900, r0: 150, r1: 190, size: 1.5, lo: 0.3, hi: 0.8 },
      { n: 420, r0: 100, r1: 140, size: 2, lo: 0.45, hi: 1.0 },
      { n: 130, r0: 60, r1: 90, size: 3, lo: 0.7, hi: 1.4 },
    ];
    let seed = 0x5eed;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (const sp of specs) {
      const pos = new Float32Array(sp.n * 3);
      const col = new Float32Array(sp.n * 3);
      for (let i = 0; i < sp.n; i++) {
        const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2;
        const rr = sp.r0 + rnd() * (sp.r1 - sp.r0);
        const s = Math.sqrt(1 - u * u);
        pos.set([Math.cos(th) * s * rr, u * rr, Math.sin(th) * s * rr], i * 3);
        const t = tints[Math.floor(rnd() * tints.length)];
        const b = sp.lo + rnd() * (sp.hi - sp.lo);
        col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.PointsMaterial({ size: sp.size, sizeAttenuation: false, vertexColors: true, depthWrite: false });
      const p = new THREE.Points(g, m);
      this.layers.push(p);
      this.root.add(p);
    }
  }

  private buildSatellite(): void {
    const steel = new THREE.MeshStandardMaterial({ color: '#d6dde9', roughness: 0.5, metalness: 0.4, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#3a4258', roughness: 0.7, metalness: 0.3, flatShading: true });
    const panel = new THREE.MeshStandardMaterial({ color: '#1b3f8a', emissive: '#0d2a66', emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.6, flatShading: true });
    const gold = new THREE.MeshStandardMaterial({ color: '#d9a43a', roughness: 0.35, metalness: 0.8, flatShading: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.6), gold);
    this.sat.add(body);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.25, 8), steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.z = 0.9;
    this.sat.add(ring);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), dark);
      arm.position.x = side * 1.05;
      this.sat.add(arm);
      for (let k = 0; k < 3; k++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 1.2), panel);
        p.position.set(side * (1.7 + k * 1.05), 0, 0);
        this.sat.add(p);
      }
    }
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.45, 10, 1, true), steel);
    dish.rotation.x = -Math.PI / 2;
    dish.position.z = -1.1;
    this.sat.add(dish);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 4), steel);
    mast.position.y = 1.2;
    this.sat.add(mast);
    this.beacon = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.4) });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), this.beacon);
    b.position.y = 1.95;
    this.sat.add(b);
    this.sat.scale.setScalar(0.75);
    this.root.add(this.sat);
  }

  /** Expanding signal rings: the satellite is calling home. */
  private buildRings(): void {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.2), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 56), mat);
      this.rings.push(m);
      this.root.add(m);
    }
  }

  // ───────────────────────────── save info ─────────────────────────────

  private refreshInfo(): void {
    const newer = newerSave();
    const slot = latestSave();
    this.info = !newer && slot ? saveInfo(slotInfo(slot)) : null;
    this.problem = newer && slotProblem(newer);
  }

  // ───────────────────────────── per tick ─────────────────────────────

  update(dt: number): void {
    this.t += dt;
    this.scripts.tick(dt);
    const inp = this.engine.input;
    if (!this.ready && !this.menuOpen) {
      if (inp.pressed('confirm') || inp.pressed('interact') || inp.pressed('cancel') || inp.pressed('menu') || inp.pointer.pressed || this.engine.audio.unlocked) {
        inp.consume('confirm', 'interact', 'cancel', 'menu');
        sfxSafe('ui_confirm');
        this.openMenu();
      }
    }
    // pointer parallax: smoothed, centered on the screen
    const ui = this.engine.ui;
    const p = inp.pointer;
    const tx = p.inside && ui.w > 0 ? p.x / ui.w - 0.5 : 0;
    const ty = p.inside && ui.h > 0 ? p.y / ui.h - 0.5 : 0;
    const k = 1 - Math.exp(-dt * 2.5);
    this.px += (tx - this.px) * k;
    this.py += (ty - this.py) * k;

    // the credits roll
    if (this.roll) {
      const r = this.roll;
      const fast = inp.down('confirm') || inp.down('interact') || inp.down('down');
      r.speed += ((fast ? 90 : 24) - r.speed) * Math.min(1, dt * 6);
      r.y -= r.speed * dt;
      if (inp.pressed('cancel') || inp.pressed('menu') || r.y < -r.height - 40) {
        inp.consume('cancel', 'menu');
        this.roll = null;
      }
    }

    // the satellite drifts slowly across the frame
    const t = this.t;
    this.sat.position.set(-2.9 + Math.sin(t * 0.05) * 0.9, -2.0 + Math.sin(t * 0.11) * 0.25, -6 + Math.cos(t * 0.05) * 0.8);
    this.sat.rotation.set(0.35 + Math.sin(t * 0.07) * 0.1, t * 0.08, 0.2);
    if (this.beacon) {
      const on = (t % 1.6) < 0.18 ? 1 : 0.12;
      this.beacon.color.setRGB(3.2 * on, 1.7 * on, 0.4 * on);
    }
    // signal rings, staggered
    const cam = this.engine.renderer.camera;
    this.rings.forEach((m, i) => {
      const kk = ((t / 5.4 + i / this.rings.length) % 1);
      const s = 0.4 + kk * 4.6;
      m.position.copy(this.sat.position);
      m.position.y += 0.1;
      m.scale.setScalar(s);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - kk) * (1 - kk) * Math.min(1, kk * 8);
      m.quaternion.copy(cam.quaternion);
    });
    // star layers rotate against each other
    this.layers.forEach((l, i) => {
      const depth = 1 + i * 0.9;
      l.rotation.y = t * 0.004 * depth - this.px * 0.05 * depth;
      l.rotation.x = -this.py * 0.035 * depth;
    });
    this.earth.y = 0.9 - Math.sin(t * 0.03) * 0.015;
    this.earth.x = 0.8 - this.px * 0.015;
    this.moon.x = 0.14 - this.px * 0.03;
    this.moon.y = 0.2 + this.py * 0.02;
  }

  preRender(): void {
    const cam = this.engine.renderer.camera;
    const t = this.t;
    const intro = this.engine.fast ? 1 : Math.min(1, t / 5);
    const dolly = (1 - intro) * (1 - intro) * 1.8;
    cam.position.set(Math.sin(t * 0.02) * 0.6 + this.px * 0.5, 0.5 - this.py * 0.3, 6 + dolly);
    cam.lookAt(0, 0.6, -4);
    this.engine.renderer.focus.set(0, 0, 0);
  }

  // ───────────────────────────── ui ─────────────────────────────

  drawUI(ui: UI): void {
    const t = this.t;
    this.drawTwinkles(ui);
    this.drawShootingStar(ui);
    if (this.roll) {
      this.drawRoll(ui, this.roll);
      return;
    }
    const intro = this.engine.fast ? 1 : Math.min(1, t / 2.2);
    const logo = this.engine.art.logo();
    const scale = ui.w >= 560 ? 2 : 1;
    const lw = logo.w * scale;
    const lx = Math.round(ui.w / 2 - lw / 2);
    const ly = Math.round(ui.h * 0.16 + Math.sin(t * 0.8) * 2 - (1 - intro) * 10);
    // a slow glow breathing behind the wordmark
    const glow = 0.06 + 0.04 * Math.sin(t * 1.3);
    ui.rect(lx - 30, ly + logo.h * scale * 0.5 - 1, lw + 60, 2, '#6fe6ff', glow * intro);
    ui.rect(lx + 10, ly + logo.h * scale * 0.5 - 8, lw - 20, 16, '#6fe6ff', glow * 0.5 * intro);
    ui.image(logo, lx, ly, { scale, alpha: intro });
    const sub = Math.max(0, Math.min(1, (t - 1.4) / 1.2));
    const subOn = this.engine.fast ? 1 : sub;
    ui.text('A SPACE FORCE STORY', ui.w / 2, ly + logo.h * scale + 6, { font: 'small', align: 'center', color: '#a9b4c9', shadow: true, alpha: subOn });
    // the underline sweep
    const sweep = ((t * 0.35) % 1.6) - 0.3;
    const sw = Math.round(lw * 0.18);
    const sx = Math.round(lx + sweep * lw);
    const x0 = Math.max(lx, sx), x1 = Math.min(lx + lw, sx + sw);
    if (x1 > x0) ui.rect(x0, ly + logo.h * scale + 18, x1 - x0, 1, '#ffe2a8', 0.5 * subOn);
    if (!this.ready) {
      const a = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.2));
      ui.text('PRESS ANY KEY', ui.w / 2, Math.round(ui.h * 0.68), { font: 'body', align: 'center', color: '#ffe2a8', alpha: a * (this.engine.fast ? 1 : Math.min(1, Math.max(0, (t - 2.2) / 0.8))), shadow: true });
    } else {
      this.drawContinuePanel(ui);
    }
    // a quiet line at the bottom
    if (sessionOnly(this.engine.save)) {
      ui.text('This browser gives the game no storage. Saves last only until you close the page.', ui.w / 2, ui.h - 28, { font: 'small', align: 'center', color: '#ffb85c', shadow: true, maxWidth: ui.w - 16 });
    } else {
      const ti = Math.floor(t / 6.5) % TIPS.length;
      const tk = (t % 6.5) / 6.5;
      const ta = Math.min(1, tk * 6, (1 - tk) * 6) * 0.85;
      ui.text(TIPS[ti], ui.w / 2, ui.h - 22, { font: 'small', align: 'center', color: '#8d9ab8', alpha: Math.max(0, ta), shadow: true });
    }
    ui.text('v1.0', ui.w - 6, ui.h - 10, { font: 'small', align: 'right', color: '#5b6378' });
  }

  private drawTwinkles(ui: UI): void {
    const t = this.t;
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(hash(i * 3 + 1) * ui.w);
      const y = Math.floor(hash(i * 3 + 2) * ui.h * 0.9);
      const ph = hash(i * 3 + 3) * 6.28;
      const a = Math.max(0, Math.sin(t * (0.7 + hash(i) * 1.2) + ph));
      if (a < 0.2) continue;
      const bright = i % 5 === 0;
      ui.rect(x, y, 1, 1, '#ffffff', a * (bright ? 0.9 : 0.55));
      if (bright && a > 0.6) {
        ui.rect(x - 2, y, 5, 1, '#cfe8ff', (a - 0.6) * 1.1);
        ui.rect(x, y - 2, 1, 5, '#cfe8ff', (a - 0.6) * 1.1);
      }
    }
  }

  /** A streak across the sky every nine seconds or so, a different line each time. */
  private drawShootingStar(ui: UI): void {
    const period = 9;
    const n = Math.floor(this.t / period);
    const k = (this.t % period) / 1.1;
    if (k >= 1 || this.t < 3) return;
    const x0 = hash(n * 7 + 11) * ui.w * 0.7 + ui.w * 0.05;
    const y0 = hash(n * 7 + 12) * ui.h * 0.3 + 6;
    const dx = 150 + hash(n * 7 + 13) * 90;
    const dy = dx * (0.25 + hash(n * 7 + 14) * 0.25);
    for (let j = 0; j < 18; j++) {
      const kk = k - j * 0.012;
      if (kk < 0) break;
      const a = (1 - j / 18) * Math.sin(Math.min(1, k) * Math.PI);
      ui.rect(Math.round(x0 + dx * kk), Math.round(y0 + dy * kk), 2, 1, j < 2 ? '#ffffff' : '#a8dfff', a * 0.9);
    }
  }

  private drawContinuePanel(ui: UI): void {
    const top = ui.top();
    if (!top || top.id !== 'title_menu') return;
    const idx = (top as Menu).index;
    const info = this.info;
    if (idx !== 1 || !(info || this.problem)) return;
    const w = 186, h = 86;
    const wide = ui.w >= 520;
    const x = wide ? Math.round(ui.w / 2 + 75 + 14) : Math.round(ui.w / 2 - w / 2);
    const y = wide ? Math.round(ui.h * 0.56) : Math.round(ui.h * 0.56) + 110;
    ui.panel(x, y, w, h, { accent: '#6fe6ff', title: 'Latest save' });
    if (!info) {
      ui.text(this.problem!, x + 10, y + 22, { font: 'body', color: '#ffb85c', maxWidth: w - 20 });
      return;
    }
    ui.text(`Specialist ${info.name}`, x + 10, y + 22, { font: 'body', color: '#ffe2a8', maxWidth: w - 20 });
    ui.text(info.role ?? 'Role not chosen yet', x + 10, y + 36, { font: 'small', color: info.roleColor });
    ui.text(`Day ${info.day}  •  ${info.where}`, x + 10, y + 50, { font: 'small', color: '#cfd6e6', maxWidth: w - 20 });
    ui.text(`Playtime ${info.play}`, x + 10, y + 62, { font: 'small', color: '#a9b4c9' });
    if (info.savedAt) ui.text(info.savedAt, x + 10, y + 73, { font: 'small', color: '#6b758c' });
  }

  // ───────────────────────────── credits roll ─────────────────────────────

  private drawRoll(ui: UI, r: { y: number; speed: number; height: number }): void {
    // a soft panel behind the column so text reads over the stars
    const colW = Math.min(300, ui.w - 24);
    const cx = Math.round(ui.w / 2);
    ui.rect(cx - colW / 2, 0, colW, ui.h, '#02030a', 0.55);
    let y = r.y;
    const fade = (yy: number) => Math.max(0, Math.min(1, Math.min(yy / 48, (ui.h - yy) / 48)));
    const put = (text: string, font: 'small' | 'body' | 'big', color: string, gap: number) => {
      const a = fade(y);
      if (a > 0 && y > -20 && y < ui.h + 4) ui.text(text, cx, Math.round(y), { font, align: 'center', color, alpha: a, shadow: true, maxWidth: colW - 16 });
      y += gap;
    };
    put(CREDITS_TITLE.split('').join(' '), 'big', '#ffe2a8', 34);
    put('A SPACE FORCE STORY', 'small', '#a9b4c9', 44);
    for (const s of CREDITS) {
      if (s.heading) put(s.heading.toUpperCase(), 'small', '#6fe6ff', 16);
      const last = !s.heading;
      for (const l of s.lines) put(l, last ? 'big' : 'body', last ? '#ffe2a8' : '#e6ebf5', last ? 26 : 14);
      y += last ? 20 : 26;
    }
    r.height = y - r.y + (ui.h * 0.5);
    ui.text('Esc: back   Hold E: faster', ui.w - 8, ui.h - 12, { font: 'small', align: 'right', color: '#5b6378' });
  }

  private *creditsRoll(): Co {
    this.roll = { y: this.engine.ui.h + 8, speed: 24, height: 2000 };
    sfxSafe('ui_open');
    yield { until: () => this.roll === null };
    sfxSafe('ui_close');
  }

  // ───────────────────────────── menu ─────────────────────────────

  private openMenu(): void {
    if (this.menuOpen) return;
    this.ready = true;
    this.menuOpen = true;
    this.scripts.run(this.mainMenu(), 'title-menu');
  }

  private *mainMenu(): Co {
    for (;;) {
      this.refreshInfo();
      const canContinue = hasSave() || !!this.problem;
      const damaged = slotInfo('autosave').state === 'unreadable';
      const saves = this.savedGames();
      const items: MenuItem[] = [
        { label: 'New Game', value: 'new', desc: 'Graduation day at Cape Meridian.' },
        { label: 'Continue', value: 'continue', disabled: !canContinue, desc: this.problem ? 'This version cannot load it.' : damaged ? `The autosave is damaged.${canContinue ? ' This is your next newest save.' : ''}` : canContinue ? 'Resume from your latest save.' : 'No save yet.' },
        { label: 'Load Game', value: 'load', disabled: !saves.length, desc: saves.length ? 'Save slots, and games kept when you started another.' : 'No save yet.' },
        { label: 'Settings', value: 'settings', desc: 'Volume, text speed, screen shake, quality.' },
        { label: 'Credits', value: 'credits', desc: 'Who made the signal.' },
      ];
      const ui = this.engine.ui;
      const i = yield* menu({ id: 'title_menu', items, w: 150, x: Math.round(ui.w / 2 - 75), y: Math.round(ui.h * 0.56), cancelable: false, accent: '#6fe6ff', index: canContinue ? 1 : 0 });
      const v = items[i]?.value;
      if (v === 'new') {
        if (!(yield* this.askSwitch(null, 'Start a new game?', 'Start'))) continue;
        newGame();
        this.engine.goto('newgame', undefined, 'fade');
        return;
      }
      if (v === 'continue') {
        if (continueGame()) return;
        if (this.problem) yield* menu({ id: 'title_notice', title: 'Latest save', w: this.boxW(), dim: true, items: [{ label: 'OK', desc: this.problem }] });
        else ui.toast('No save found');
      }
      if (v === 'load' && (yield* this.loadGame())) return;
      if (v === 'settings') yield* settingsMenu(this.engine);
      if (v === 'credits') yield* this.creditsRoll();
    }
  }

  private boxW(): number {
    return Math.min(230, this.engine.ui.w - 16);
  }

  /** Every slot that holds something: the autosave, the numbered slots, then kept games. */
  private savedGames(): SlotInfo[] {
    return [...(['autosave', 'slot1', 'slot2', 'slot3'] as const).map(slotInfo).filter((i) => i.state !== 'empty'), ...keptSaves()];
  }

  /** The list of saved games. True once one is loading. */
  private *loadGame(): Co<boolean> {
    let index = 0;
    for (;;) {
      const saves = this.savedGames();
      const names = saves.map(({ slot }) => (slot === 'autosave' ? 'Autosave' : slot.startsWith('slot') ? `Slot ${slot.slice(4)}` : 'Kept game'));
      const items = saves.map((i, k): MenuItem => {
        const info = saveInfo(i);
        return {
          label: names[k],
          right: info ? `Day ${info.day}` : i.state === 'newer' ? 'Newer version' : 'Damaged',
          disabled: !info || !GAMEPLAY_SCENES.includes(i.meta!.scene),
          desc: info ? `${info.name}, ${info.role ?? 'role not chosen'}. ${info.where}. Played ${info.play}. ${info.savedAt}` : slotProblem(i)!,
        };
      });
      index = yield* menu({ id: 'title_load', title: 'Load Game', items, w: this.boxW(), dim: true, accent: '#6fe6ff', index });
      const target = saves[index];
      if (!target) return false;
      const what = names[index] === 'Kept game' ? 'this kept game' : names[index];
      if ((yield* this.askSwitch(target, `Load ${what}?`, 'Load')) && resumeSave(target)) return true;
    }
  }

  /** Before another game takes over the autosave: say what becomes of it, ask, and keep it. False: the player stays. */
  private *askSwitch(to: SlotInfo | null, title: string, yes: string): Co<boolean> {
    const w = this.boxW();
    const ask = function* (q: string, desc: string, label: string): Co<boolean> {
      return (yield* menu({ id: 'confirm', title: q, w, dim: true, index: 1, items: [{ label, desc }, { label: 'Cancel', desc }] })) === 0;
    };
    const stakes = (): string | null => {
      const plan = planSwitch(to);
      return plan && handoverText(plan);
    };
    for (;;) {
      const text = stakes();
      if (!text) return true;
      if (!(yield* ask(title, text, yes))) return false;
      if (stakes() === text) break; // else a second tab saved meanwhile: other games are at stake now
    }
    if (keepBeforeSwitch(to)) return true;
    return yield* ask('Storage is full', `There is no room to keep the autosave. It stays as it is. ${stuckText(planSwitch(to), to ? 'The loaded game' : 'The new game')}`, `${yes} anyway`);
  }
}

/** Settings page (also used by the pause menu later). */
export function* settingsMenu(engine: Engine): Co {
  const s = engine.settings;
  yield* menu({
    id: 'settings',
    title: 'Settings',
    keepOpen: true,
    w: 220,
    dim: true,
    items: [
      { label: 'Master volume', kind: 'slider', min: 0, max: 1, step: 0.1, get: () => s.get().master, set: (v) => s.set({ master: v as number }) },
      { label: 'Music', kind: 'slider', min: 0, max: 1, step: 0.1, get: () => s.get().music, set: (v) => s.set({ music: v as number }) },
      { label: 'Effects', kind: 'slider', min: 0, max: 1, step: 0.1, get: () => s.get().sfx, set: (v) => s.set({ sfx: v as number }) },
      { label: 'Text speed', kind: 'choice', choices: [...SPEEDS], get: () => Math.max(0, SPEEDS.indexOf(s.get().textSpeed)), set: (v) => s.set({ textSpeed: SPEEDS[v as number] }) },
      { label: 'Screen shake', kind: 'slider', min: 0, max: 1, step: 0.25, get: () => s.get().shake, set: (v) => s.set({ shake: v as number }) },
      { label: 'See-through walls', kind: 'toggle', desc: 'Fade walls that hide you or your crew.', get: () => s.get().xray, set: (v) => s.set({ xray: !!v }) },
      { label: 'Quality', kind: 'choice', choices: [...QUALITIES], desc: 'Low turns off bloom and tilt-shift.', get: () => Math.max(0, QUALITIES.indexOf(s.get().quality)), set: (v) => s.set({ quality: QUALITIES[v as number] }) },
      { label: 'Fullscreen', kind: 'toggle', get: () => s.get().fullscreen, set: (v) => s.set({ fullscreen: !!v }) },
      { label: 'Back', value: 'back' },
    ],
    onSelect: (_i, item, m: Menu) => {
      if (item.value === 'back') m.close(-1);
    },
  });
}

export function install(engine: Engine): void {
  engine.register('title', (e) => new TitleScene(e));
}
