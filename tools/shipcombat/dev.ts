// Ship combat dev page: its own engine with the real art and audio, a picker scene (enemy, ship preset, seed)
// and the real 'shipcombat' scene. Served by Vite at http://localhost:5173/tools/shipcombat/dev.html
// Debug: window.__game.shipdev.start('raider_corvette', 'fresh', 7), window.__game.shipcombat.snapshot().

import { createEngine, type Engine, type Scene, type UI } from '../../src/engine/index';
import { art } from '../../src/art/index';
import { createAudio } from '../../src/audio/index';
import { SHIP_CLASS_IDS, type ShipClassId } from '../../src/contracts/gameplay';
import { newGameState, type GameState, type Role } from '../../src/contracts/state';
import { install } from '../../src/scenes/shipcombat/index';
import type { ShipCombatEnd } from '../../src/scenes/shipcombat/index';
import { shipClass } from '../../src/systems/shipcombat/index';

type Preset = 'fresh' | 'crewed' | 'mid' | 'late';
const PRESETS: Preset[] = ['fresh', 'crewed', 'mid', 'late'];

function makeState(p: Preset, role: Role = 'engineer'): GameState {
  const s = newGameState();
  if (p === 'fresh') return s;
  s.player.name = 'Avery';
  s.player.role = role;
  s.robot.role = role;
  s.robot.name = 'Rivet';
  s.partner.assigned = true;
  s.partner.role = 'scout';
  s.partner.robotName = 'Zip';
  s.story.flags.shipcombat_tutorial = true;
  if (p === 'mid' || p === 'late') {
    s.ship.reactor = p === 'late' ? 15 : 11;
    s.ship.systems.shields = { level: p === 'late' ? 6 : 4, power: p === 'late' ? 6 : 4, damage: 0 };
    s.ship.systems.weapons = { level: p === 'late' ? 5 : 3, power: p === 'late' ? 5 : 3, damage: 0 };
    s.ship.weapons = p === 'late' ? ['burst_laser', 'heavy_laser', 'missile_pod', 'ion_blast'] : ['burst_laser', 'pulse_laser'];
    s.ship.crew = [{ id: 'c1', name: 'Moth', sprite: 'npc_bot_cleaner', station: 'bay', skill: 1, hp: 100 }];
  }
  if (p === 'late') {
    s.ship.hull = s.ship.hullMax = 40;
    s.ship.systems.engines = { level: 3, power: 3, damage: 0 };
    s.ship.crew.push({ id: 'c2', name: 'Quill', sprite: 'npc_bot_cargo', station: 'engines', skill: 2, hp: 100 });
  }
  return s;
}

const dev = {
  enemy: 0,
  preset: 0,
  seed: 1,
  row: 0,
  state: makeState('fresh'),
  last: null as ShipCombatEnd | null,
};

class DevPicker implements Scene {
  readonly id = 'shipcombat_dev';
  constructor(private engine: Engine) {}
  enter(): void {
    this.engine.renderer.setEnv({ sky: { stars: 300, nebula: { color: '#3b1f6b', color2: '#1a7f9e', strength: 0.6 } }, tiltShift: 0 });
    this.engine.audio.playMusic('galaxy', { fade: 1 });
  }
  exit(): void {}
  update(): void {
    const i = this.engine.input;
    if (i.repeat('up')) dev.row = (dev.row + 3) % 4;
    if (i.repeat('down')) dev.row = (dev.row + 1) % 4;
    const d = i.repeat('right') ? 1 : i.repeat('left') ? -1 : 0;
    if (d) {
      if (dev.row === 0) dev.enemy = (dev.enemy + d + SHIP_CLASS_IDS.length) % SHIP_CLASS_IDS.length;
      if (dev.row === 1) {
        dev.preset = (dev.preset + d + PRESETS.length) % PRESETS.length;
        dev.state = makeState(PRESETS[dev.preset]);
      }
      if (dev.row === 2) dev.seed = Math.max(1, dev.seed + d);
    }
    if (i.pressed('confirm')) {
      if (dev.row === 3) {
        dev.state = makeState(PRESETS[dev.preset]);
        delete dev.state.story.flags.shipcombat_tutorial;
      } else start(SHIP_CLASS_IDS[dev.enemy], PRESETS[dev.preset], dev.seed, false);
    }
    if (i.pointer.pressed) start(SHIP_CLASS_IDS[dev.enemy], PRESETS[dev.preset], dev.seed, false);
  }
  drawUI(ui: UI): void {
    const w = Math.min(330, ui.w - 16), x = Math.round(ui.w / 2 - w / 2), y = 40;
    ui.panel(x, y, w, 176);
    ui.text('SHIP COMBAT (dev)', ui.w / 2, y + 10, { font: 'big', align: 'center', color: '#6fe6ff' });
    const s = dev.state.ship;
    const rows = [
      `Enemy:  ${shipClass(SHIP_CLASS_IDS[dev.enemy]).name}`,
      `Ship:   ${PRESETS[dev.preset]}  (hull ${s.hull}/${s.hullMax}, scrap ${s.scrap}, crew ${s.crew.length})`,
      `Seed:   ${dev.seed}`,
      'Reset ship (and show the tutorial again)',
    ];
    rows.forEach((r, k) => {
      const ry = y + 46 + k * 18;
      if (k === dev.row) ui.cursor(x + 14, ry, '#ffb85c');
      ui.text(r, x + 18, ry, { color: k === dev.row ? '#ffe2a8' : '#d6dde9', maxWidth: w - 24 });
    });
    ui.text('W/S pick, A/D change, Space start (click also starts)', ui.w / 2, y + 126, { font: 'small', align: 'center', color: '#7a849c' });
    if (dev.last) {
      const l = dev.last;
      const crew = l.loot.crew ? ` +crew ${l.loot.crew.name}` : '';
      ui.text(`Last: ${l.result.toUpperCase()}${l.escaped ? ' (escaped)' : ''} vs ${l.enemy}  +${l.loot.scrap} scrap +${l.loot.fuel} fuel${crew}`,
        ui.w / 2, y + 146, { font: 'small', align: 'center', color: l.result === 'lose' ? '#ff5a5f' : '#a6e07a', maxWidth: w - 16 });
    }
  }
}

const root = document.getElementById('game');
if (!root) throw new Error('#game missing');
const engine = createEngine({ root });

function start(enemy: ShipClassId, preset: Preset, seed: number, fresh = true): void {
  if (fresh || PRESETS[dev.preset] !== preset) {
    dev.preset = Math.max(0, PRESETS.indexOf(preset));
    dev.state = makeState(preset);
  }
  dev.enemy = Math.max(0, SHIP_CLASS_IDS.indexOf(enemy));
  dev.seed = seed;
  if (dev.state.ship.hull <= 1) dev.state = makeState(preset);
  engine.goto('shipcombat', { state: dev.state, enemy, seed, returnTo: { scene: 'shipcombat_dev' } }, 'fade');
}

engine.setArt(art);
engine.setAudio(createAudio());
engine.setStateProvider(() => dev.state);
engine.setTextVars(() => ({ player: dev.state.player.name, robot: dev.state.robot.name || 'Rivet', partner: dev.state.partner.name }));
install(engine);
engine.register('shipcombat_dev', (e) => new DevPicker(e));
engine.events.on('shipcombat:end', (p: unknown) => {
  dev.last = p as ShipCombatEnd;
  dev.seed++;
});
engine.registerDebug('shipdev', {
  start: (enemy: ShipClassId = 'hushed_drone', preset: Preset = 'fresh', seed = 1) => start(enemy, preset, seed, true),
  last: () => dev.last,
  state: () => ({ hull: dev.state.ship.hull, scrap: dev.state.ship.scrap, fuel: dev.state.ship.fuel, crew: dev.state.ship.crew.length, inventory: dev.state.inventory }),
});
engine.goto('shipcombat_dev', undefined, 'none');
