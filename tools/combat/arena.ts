// Combat dev arena: boots its own engine with the real art and audio, a test map with one gate of every type
// and enemy groups of every kind. ?role=engineer|scout|scientist|military (default engineer); ?level=N.
// Served by Vite at http://localhost:5173/tools/combat/arena.html. Backquote (`) toggles the debug panel.

import { createEngine, WorldScene, type Engine, type MapDef, type UI } from '../../src/engine';
import { art } from '../../src/art';
import { createAudio } from '../../src/audio';
import { ENEMY_IDS, ROBOT_XP_TABLE, type GateSite, type GateType, type Hazard } from '../../src/contracts/gameplay';
import { newGameState, PARTNER_ROLE, ROLE_COLOR, ROLES, type GameState, type Role } from '../../src/contracts/state';
import { addGateBlockers, attachCombat, setGateBlockers, type CombatController } from '../../src/systems/combat';
import type * as THREE from 'three';

// ───────────────────────────── params ─────────────────────────────
const qs = new URLSearchParams(location.search);
const ROLE: Role = (ROLES as readonly string[]).includes(qs.get('role') ?? '') ? (qs.get('role') as Role) : 'engineer';
const PARTNER: Role = PARTNER_ROLE[ROLE];
const LEVEL = Math.max(1, Math.min(10, Number(qs.get('level') ?? '1') || 1));

// ───────────────────────────── map ─────────────────────────────
const W = 58;
const H = 34;
const GATE_ORDER: GateType[] = ['chasm', 'water', 'rubble', 'door', 'hazard', 'dark', 'power', 'storm'];
const GATE_CHAR: Record<GateType, string> = { chasm: ' ', water: '~', rubble: 'r', door: 'd', hazard: 'L', dark: 'k', power: 'p', storm: 's' };

function pocketX(i: number): number {
  return 2 + i * 5;
}

function buildTiles(): string[] {
  const g: string[][] = [];
  for (let r = 0; r < H; r++) g.push(new Array(W).fill('.'));
  const set = (c: number, r: number, ch: string) => {
    if (r >= 0 && r < H && c >= 0 && c < W) g[r][c] = ch;
  };
  // border
  for (let c = 0; c < W; c++) {
    set(c, 0, '#');
    set(c, H - 1, '#');
  }
  for (let r = 0; r < H; r++) {
    set(0, r, '#');
    set(W - 1, r, '#');
  }
  // gate pockets along the north: walls rows 1-5 except each pocket interior
  for (let r = 1; r <= 5; r++) for (let c = 1; c < 43; c++) set(c, r, '#');
  GATE_ORDER.forEach((type, i) => {
    const c0 = pocketX(i);
    for (let c = c0; c < c0 + 3; c++) {
      for (let r = 1; r <= 3; r++) set(c, r, '=');
      for (let r = 4; r <= 5; r++) set(c, r, GATE_CHAR[type]);
    }
  });
  // a metal apron in front of the gates
  for (let c = 1; c < 43; c++) set(c, 6, ',');
  // cover rocks
  const rocks: [number, number, number, number][] = [[17, 11, 2, 2], [31, 17, 2, 3], [23, 21, 3, 1], [44, 13, 1, 3], [12, 26, 2, 1], [40, 27, 2, 2], [50, 20, 1, 2]];
  for (const [c, r, w, h] of rocks) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) set(x, y, '#');
  // toxic hazard patch
  for (let r = 17; r <= 19; r++) for (let c = 13; c <= 16; c++) set(c, r, 'x');
  // landing pad
  for (let r = 27; r <= 29; r++) for (let c = 19; c <= 21; c++) set(c, r, '=');
  return g.map((row) => row.join(''));
}

function gateSites(): GateSite[] {
  return GATE_ORDER.map((type, i) => {
    const c0 = pocketX(i);
    const cells: { col: number; row: number }[] = [];
    for (let r = 4; r <= 5; r++) for (let c = c0; c < c0 + 3; c++) cells.push({ col: c, row: r });
    const props: { kind: string; x: number; z: number }[] = [];
    if (type === 'chasm') props.push({ kind: 'pylon', x: c0 + 0.95, z: 6.9 });
    if (type === 'rubble') props.push({ kind: 'vent', x: c0 + 2.6, z: 6.7 });
    if (type === 'door') props.push({ kind: 'terminal', x: c0 + 2.6, z: 6.5 }, { kind: 'keycard', x: c0 + 1.5, z: 13.5 });
    if (type === 'power') props.push({ kind: 'terminal', x: c0 + 2.6, z: 6.5 });
    return {
      id: `g_${type}`,
      type,
      cells,
      patch: { kind: 'floor', walk: true, top: 0, mat: type === 'water' || type === 'chasm' ? 'metal' : 'hard' },
      use: { x: c0 + 1.5, z: 7.3 },
      far: { x: c0 + 1.5, z: 2.5 },
      axis: 'z',
      props,
      leadsTo: i + 1,
    };
  });
}

const MAP: MapDef = {
  id: 'combat_arena',
  tiles: buildTiles(),
  legend: {
    '.': { tex: 't_terran_grass', side: 't_terran_rock', mat: 'soft' },
    ',': { tex: 't_terran_dirt', side: 't_terran_rock', mat: 'soft' },
    '=': { tex: 't_metal_floor', side: 't_terran_rock', mat: 'metal' },
    '#': { tex: 't_terran_rock_top', side: 't_terran_rock', h: 2, kind: 'wall' },
    ' ': { tex: 't_chasm', kind: 'gap' },
    '~': { tex: 't_terran_water', kind: 'water', mat: 'water' },
    L: { tex: 't_lava', kind: 'lava' },
    r: { tex: 't_terran_dirt', kind: 'floor', walk: false },
    d: { tex: 't_metal_floor', kind: 'floor', walk: false, mat: 'metal' },
    k: { tex: 't_terran_dirt', kind: 'floor', walk: false },
    p: { tex: 't_metal_floor', kind: 'floor', walk: false, mat: 'metal' },
    s: { tex: 't_terran_grass', kind: 'floor', walk: false, mat: 'soft' },
    x: { tex: 't_acid', kind: 'hazard', glow: 0.5 },
  },
  spawns: { start: { x: 20.5, z: 25.5, facing: 'up' } },
  bounds: { minX: 0, minZ: -5, maxX: W, maxZ: H },
  props: [
    { type: 'cylinder', x: 20.5, z: 30.4, r: 0.25, h: 2.2, color: '#d6dde9', cap: 'cone', beacon: '#6fe6ff' },
    { type: 'lamp', x: 13, z: 7.6, color: '#ffb85c' },
    { type: 'lamp', x: 33, z: 7.6, color: '#6fe6ff' },
    { type: 'lamp', x: 52, z: 28, color: '#ff4fd8' },
  ],
  env: {
    sky: { top: '#2a4f9a', mid: '#6f9fe0', bottom: '#cfe6ff', stars: 0, bodies: [{ kind: 'ringed', x: 0.8, y: 0.12, size: 0.16, color: '#ffc08a', color2: '#9c6bff' }] },
    sun: { azimuth: -40, elevation: 34, color: '#fff2dc', intensity: 3.0 },
    ambient: { sky: '#bcd4ff', ground: '#4a5a30', intensity: 0.8 },
    bloom: { strength: 0.8, radius: 0.5, threshold: 1.05 },
    tiltShift: 0.55,
    grade: { contrast: 1.06, saturation: 1.08, tint: '#fff8ee', vignette: 0.4, grain: 0.02 },
    particles: [{ preset: 'dust', density: 0.4 }],
    camera: { distance: 17, pitch: 50 },
  },
  music: 'planet_terran',
  ambience: 'wind',
};

// enemy groups: [id, x, z, count]
const WAVE: [string, number, number, number][] = [
  ['crawler', 9, 13, 3], ['drone', 28, 12, 2], ['sentinel', 40.5, 10.5, 1], ['brute', 49, 15, 1], ['swarmling', 7, 21, 5],
  ['seeder', 50, 25, 1], ['warden_node', 54, 31, 1], ['raider', 37, 22, 2], ['grazer', 5, 30, 3], ['stalker', 30, 30, 1], ['glider', 52, 9, 2],
];

// ───────────────────────────── scene ─────────────────────────────
class ArenaScene extends WorldScene {
  combat: CombatController | null = null;
  god = false;
  hazardType: Hazard = 'toxic';
  private stormFx: { stop(): void }[] = [];

  constructor(e: Engine, readonly state: GameState) {
    super(e, 'combat_arena');
  }

  protected override setup(): void {
    const st = this.state;
    this.loadMap(MAP);
    const player = this.spawnPlayer({
      sprite: { character: { skin: 1, hairStyle: 'short', hairColor: '#3b2a20', outfit: 'suit_helmet', outfitColor: ROLE_COLOR[ROLE] } },
      at: 'start',
    });
    const robot = this.spawnRobot({ sprite: `robot_${ROLE}`, flying: ROLE === 'scout', name: st.robot.name });
    const juno = this.addActor({ id: 'juno', sprite: 'npc_juno_suit', x: player.x - 1.6, z: player.z + 1, solid: false, name: 'Juno', nameColor: ROLE_COLOR[PARTNER] });
    const jr = this.addActor({
      id: 'partner_robot', sprite: `robot_${PARTNER}_alt`, x: player.x - 2.4, z: player.z + 1.6, solid: false, radius: 0.28,
      mode: PARTNER === 'scout' ? 'fly' : undefined, name: st.partner.robotName,
    });
    const sites = gateSites();
    this.buildGateVisuals(sites);
    this.combat = attachCombat(this, {
      state: st, player, robot, partner: juno, partnerRobot: jr, role: ROLE, partnerRole: PARTNER, gates: sites,
      landingZone: { x: 20.5, z: 29.5 }, autoApply: true, hud: { vitals: true },
    });
    this.spawnWave();
    this.engine.events.on('combat:aggro', (p) => {
      const ag = (p as { aggro: boolean }).aggro;
      try {
        this.audio.playMusic(ag ? 'combat' : 'planet_terran', { fade: 1.2 });
        this.audio.setIntensity(ag ? 1 : 0.2);
      } catch (e) {
        console.warn('[arena] music failed', e);
      }
    });
    this.engine.events.on('gate:opened', (p) => {
      if ((p as { type: string }).type === 'storm') for (const s of this.stormFx) s.stop();
    });
    this.engine.events.on('combat:downed', () => {
      this.ui.toast('Downed! Reviving in 2s (arena)', 'i_alert');
      this.run((function* (sc: ArenaScene) {
        yield 2;
        sc.combat?.revive(100);
      })(this));
    });
    this.ui.objective = `Arena — {c:${ROLE_COLOR[ROLE]}}${ROLE}{/c} with Juno ({c:${ROLE_COLOR[PARTNER]}}${PARTNER}{/c})`;
    this.ui.objectiveDetail = 'J/click fire · Shift dash · Q/F skills · 1-4 robot · R assist · E interact';
  }

  spawnWave(): void {
    for (const [id, x, z, n] of WAVE) this.combat?.spawnGroup(id, x, z, n);
  }

  private buildGateVisuals(sites: GateSite[]): void {
    for (const g of sites) {
      const c0 = g.cells[0].col;
      // terminals the hack/patch sequences walk to (scenery, not blockers)
      if (g.type === 'door' || g.type === 'power')
        this.addProp({ type: 'box', x: c0 + 2.6, z: 6.5, w: 0.4, d: 0.3, h: 1.0, color: '#1b2448', front: g.type === 'door' ? '#2fb7d6' : '#3a3f55', glow: 1.2, collide: false });
      if (g.type === 'rubble') this.addProp({ type: 'box', x: c0 + 2.6, z: 6.75, w: 0.6, d: 0.1, h: 0.4, y: 0.05, color: '#3a3f55', collide: false });
      if (g.type === 'power') {
        // a sealed blast door with a red "no power" strip (custom blockers)
        const objs: THREE.Object3D[] = [
          this.addProp({ type: 'box', x: c0 + 1.5, z: 5.6, w: 3, d: 0.4, h: 2.2, tex: 't_metal_door', collide: false }),
          this.addProp({ type: 'box', x: c0 + 1.5, z: 5.35, w: 2.4, d: 0.06, h: 0.12, y: 1.9, color: '#ff5a5f', glow: 2, collide: false }),
        ];
        setGateBlockers(this, g.id, objs);
      } else addGateBlockers(this, g); // the shared default visuals (door, rubble, dark, storm, pylon)
    }
  }

  protected override tick(dt: number): void {
    const c = this.combat;
    if (!c) return;
    c.update(dt);
    const p = this.player;
    if (p && this.map.tileAt(p.x, p.z)?.kind === 'hazard') c.hazardTick(this.hazardType, dt);
    if (this.god) {
      this.state.player.health = 100;
      this.state.robot.energy = this.state.robot.energyMax;
    }
    this.state.playtimeSec += dt;
  }

  protected override hud(ui: UI): void {
    this.combat?.drawUI(ui);
  }

  protected override teardown(): void {
    for (const s of this.stormFx) s.stop();
    this.combat?.dispose();
    this.combat = null;
  }
}

// ───────────────────────────── boot ─────────────────────────────
function makeState(): GameState {
  const s = newGameState();
  s.player.role = ROLE;
  s.player.health = 100;
  s.player.outfit = 'suit';
  s.player.helmet = true;
  s.player.suit = { issued: true, color: ROLE_COLOR[ROLE], mods: [] };
  s.robot.role = ROLE;
  s.robot.name = { engineer: 'Rivet', scout: 'Swift', scientist: 'Petri', military: 'Bastion' }[ROLE];
  s.robot.level = LEVEL;
  s.robot.xp = ROBOT_XP_TABLE[LEVEL] ?? 0;
  s.partner = { assigned: true, name: 'Juno Reyes', role: PARTNER, robotName: { engineer: 'Patch', scout: 'Zip', scientist: 'Beaker', military: 'Brick' }[PARTNER] };
  s.inventory = { sample: 4, ration: 1 };
  s.ship.scrap = 40;
  s.location = { scene: 'combat_arena' };
  return s;
}

const root = document.getElementById('game');
if (!root) throw new Error('#game root element missing');
const engine = createEngine({ root, seed: 7 });
engine.setArt(art);
engine.setAudio(createAudio());
const state = makeState();
engine.setStateProvider(() => state);
engine.setTextVars(() => ({ player: state.player.name, robot: state.robot.name, partner: 'Juno' }));
let scene: ArenaScene | null = null;
engine.register('combat_arena', (e) => (scene = new ArenaScene(e, state)));
engine.goto('combat_arena', undefined, 'fade');

engine.registerDebug('arena', {
  scene: () => scene,
  state: () => state,
  combat: () => scene?.combat ?? null,
  role: ROLE,
  partnerRole: PARTNER,
  setLevel: (n: number) => setLevel(n),
  wave: () => scene?.spawnWave(),
});

function setLevel(n: number): void {
  state.robot.level = Math.max(1, Math.min(10, n));
  state.robot.xp = ROBOT_XP_TABLE[state.robot.level] ?? 0;
  renderPanel();
}

// ───────────────────────────── debug panel ─────────────────────────────
const panel = document.getElementById('dbg')!;
for (const ev of ['pointerdown', 'pointerup', 'wheel', 'keydown'] as const) panel.addEventListener(ev, (e) => e.stopPropagation());
window.addEventListener('keydown', (e) => {
  if (e.code === 'Backquote') panel.classList.toggle('hidden');
});

function button(parent: HTMLElement, label: string, fn: () => void): void {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', () => {
    fn();
    (document.activeElement as HTMLElement | null)?.blur();
  });
  parent.appendChild(b);
}

function section(title: string): HTMLDivElement {
  const h = document.createElement('h2');
  h.textContent = title;
  panel.appendChild(h);
  const row = document.createElement('div');
  row.className = 'row';
  panel.appendChild(row);
  return row;
}

let statusEl: HTMLPreElement | null = null;

function renderPanel(): void {
  panel.innerHTML = '';
  const h = document.createElement('h1');
  h.textContent = 'Combat arena';
  panel.appendChild(h);
  const roles = section('Role (reloads)');
  for (const r of ROLES) {
    const a = document.createElement('a');
    a.className = 'btn' + (r === ROLE ? ' on' : '');
    a.href = `?role=${r}&level=${state.robot.level}`;
    a.textContent = r;
    roles.appendChild(a);
  }
  const lvl = section(`Robot level ${state.robot.level}`);
  button(lvl, '−', () => setLevel(state.robot.level - 1));
  button(lvl, '+', () => setLevel(state.robot.level + 1));
  button(lvl, 'Lv 1', () => setLevel(1));
  button(lvl, 'Lv 6', () => setLevel(6));
  const sp = section('Spawn near you');
  for (const id of ENEMY_IDS) button(sp, id, () => (window as unknown as { __game: { combat: { spawn(id: string): void } } }).__game.combat.spawn(id));
  const act = section('Actions');
  const dbg = () => (window as unknown as { __game: { combat: Record<string, (...a: unknown[]) => unknown> } }).__game.combat;
  button(act, 'Wave', () => scene?.spawnWave());
  button(act, 'Kill all', () => dbg().killAll());
  button(act, 'Clear', () => dbg().clear());
  button(act, 'Heal', () => dbg().heal());
  button(act, 'Cooldowns', () => dbg().resetCooldowns());
  button(act, scene?.god ? 'God: on' : 'God: off', () => {
    if (scene) scene.god = !scene.god;
    renderPanel();
  });
  button(act, `Shake ${engine.settings.get().shake ? 'on' : 'off'}`, () => {
    engine.settings.set({ shake: engine.settings.get().shake ? 0 : 1 });
    renderPanel();
  });
  const hz = section(`Hazard patch: ${scene?.hazardType ?? 'toxic'}`);
  for (const z of ['heat', 'cold', 'toxic', 'radiation'] as Hazard[]) button(hz, z, () => {
    if (scene) scene.hazardType = z;
    renderPanel();
  });
  const mods = section(`Suit mods: ${state.player.suit.mods.join(', ') || 'none'}`);
  for (const m of ['thermal', 'insulation', 'rebreather', 'radshield', 'armor']) button(mods, m, () => {
    const l = state.player.suit.mods;
    const i = l.indexOf(m);
    if (i >= 0) l.splice(i, 1);
    else l.push(m);
    renderPanel();
  });
  const gates = section('Gates (own · R assist)');
  for (const t of GATE_ORDER) button(gates, t, () => {
    const pos = gateSites().find((g) => g.type === t)!.use;
    scene?.teleportPlayer(pos.x, pos.z + 0.6, 'up');
  });
  statusEl = document.createElement('pre');
  panel.appendChild(statusEl);
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = '` toggles this panel. Walk to a gate and press E (own kit) or R (Partner Assist).';
  panel.appendChild(hint);
}

renderPanel();
setInterval(() => {
  if (!statusEl || !scene?.combat) return;
  const s = scene.combat.snapshot();
  const en = (s.enemies as { id: string; state: string }[]) ?? [];
  const alive = en.filter((e) => e.state !== 'disabled').length;
  statusEl.textContent =
    `hp ${s.health}  energy ${s.energy}  integrity ${s.integrity}\n` +
    `heat ${s.heat}${s.overheated ? ' HOT' : ''}  assist ${s.assist}  aggro ${s.aggro}\n` +
    `enemies ${alive} active / ${en.length}  scrap ${state.ship.scrap}  crew ${state.ship.crew.length}\n` +
    `xp ${state.robot.xp}  solved ${(s.gates as { solved: boolean }[]).filter((g) => g.solved).length}/8\n` +
    `cd ${JSON.stringify(s.cooldowns)}`;
}, 250);

