// Demo scene: a moon-base plaza. Exercises the whole WorldScene API (see src/engine/README.md).

import type { CharacterOpts } from '../../contracts/art';
import type { Co } from '../core/script';
import { banner, camFollow, camPan, choose, confirm, grid, menu, say, sfx, shake, textInput, toast, walkTo } from '../cutscene';
import type { Engine } from '../engine';
import type { UI } from '../ui/ui';
import type { Actor } from '../world/actors';
import type { MapDef } from '../world/map';
import { WorldScene } from '../world/worldscene';
import { demoState, PLAYER_HELMET, PLAYER_SUIT } from './state';

// 30 × 22 tiles. Row 0 is north (far from the camera).
// . regolith   = metal path   - glowing path   r rim rock (h1)   # interior wall (h2)   _ low wall (h0.4)
// i interior floor   c coolant (animated, glowing)   ' ' chasm (gap)   ^ raised deck (h0.5)
const TILES = [
  '..rrrr..........rrrrr.........',
  '.rrrrr.........rrrrrr.........',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '...............=..............',
  '...............=..............',
  '..=============-=============.',
  '...............=..............',
  '..########.....=..............',
  '..#iiiiii#.....=...cccc.......',
  '..#iiiiiii.....=...cccc.......',
  '..#iiiiii#.....=...cccc...  ..',
  '..#iiiiii#.....=.........   ..',
  '..#iiiiii#.....=.....^^^.   ..',
  '..__________...=.....^^^.  ...',
  '...............=..............',
  '..............................',
];

const PLAZA: MapDef = {
  id: 'demo_plaza',
  tiles: TILES,
  legend: {
    '.': { tex: 'demo_regolith', side: 'demo_regolith_side', mat: 'soft' },
    '=': { tex: 'demo_path', side: 'demo_regolith_side', mat: 'metal' },
    '-': { tex: 'demo_path_glow', side: 'demo_regolith_side', mat: 'metal' },
    r: { tex: 'demo_regolith', side: 'demo_regolith_side', h: 1, kind: 'wall' },
    '#': { tex: 'demo_roof', side: 'demo_wall_in', h: 2, kind: 'wall' },
    _: { tex: 'demo_roof', side: 'demo_panel', h: 0.4, kind: 'wall' },
    i: { tex: 'demo_floor_in', mat: 'metal' },
    c: { tex: 'demo_coolant', kind: 'water', glow: 0.35 },
    '^': { tex: 'demo_path', side: 'demo_panel', h: 0.5, mat: 'metal' },
  },
  bounds: { minX: 0, minZ: -5, maxX: 30, maxZ: 22 },
  spawns: {
    start: { x: 15.5, z: 17.5, facing: 'up' },
    airlock: { x: 24.5, z: 10.2, facing: 'down' },
  },
  props: [
    { type: 'building', x: 6, z: 6, w: 7, d: 4, h: 3, wall: 'demo_panel', roof: 'demo_roof', base: '#5b6378', door: { side: 's', at: 1.5, tex: 'demo_door', light: '#6fe6ff' }, windows: { tex: 'demo_window_cyan', strip: true, glow: 2.2, sides: ['s', 'e', 'w'] }, roofDetail: true },
    { id: 'comms', type: 'building', x: 24.5, z: 6.5, w: 5, d: 4, h: 4, wall: 'demo_panel', roof: 'demo_roof', door: { side: 's', at: 0, tex: 'demo_door', light: '#ffb85c' }, windows: { tex: 'demo_window_amber', glow: 2, spacing: 1.4, sides: ['s', 'w'] } },
    { type: 'cylinder', x: 27.6, z: 4.6, r: 0.6, h: 6, tex: 'demo_panel', cap: 'cone', top: '#5b6378', beacon: '#ff5a5f' },
    { type: 'dome', x: 24, z: 17, r: 2.4, hScale: 0.8, tex: 'demo_panel', ring: '#6fe6ff' },
    { type: 'extrude', x: 21.5, z: 5, sprite: 'demo_antenna', depth: 2, radius: 0.3 },
    { type: 'extrude', x: 13, z: 3.5, sprite: 'demo_antenna', depth: 2, rot: 0.5, radius: 0.3 },
    { type: 'billboard', x: 8.5, z: 9.3, sprite: 'demo_crate', radius: 0.4 },
    { type: 'billboard', x: 9.4, z: 9.6, sprite: 'demo_crate', radius: 0.4 },
    { type: 'billboard', x: 3.8, z: 9.5, sprite: 'demo_crate', radius: 0.4 },
    { type: 'box', x: 18.5, z: 8.2, w: 1.2, d: 0.6, h: 1.1, tex: 'demo_panel', front: 'demo_window_cyan', top: 'demo_roof', glow: 0 },
    { type: 'sign', x: 17.6, z: 13.2, tex: 'demo_window_amber', w: 1.4, h: 0.6, glow: 1.6 },
    { type: 'fence', points: [[25.6, 15.4], [25.6, 20.6], [28.8, 20.6]], h: 1.2, razor: true, spacing: 1.6 },
    { type: 'lamp', x: 12.2, z: 10.2, color: '#6fe6ff' },
    { type: 'lamp', x: 18.8, z: 10.2, color: '#6fe6ff' },
    { type: 'lamp', x: 12.2, z: 12.8, color: '#ffb85c' },
    { type: 'lamp', x: 18.8, z: 12.8, color: '#ffb85c' },
    { type: 'lamp', x: 14.2, z: 19.5, color: '#6fe6ff' },
    { type: 'lamp', x: 22.4, z: 13.4, color: '#6fe6ff', light: false },
    { type: 'box', x: 22.5, z: 19, w: 3, d: 2, h: 0.08, y: 0.5, tex: 'demo_path_glow', collide: false, cast: false },
  ],
  lights: [{ x: 6, y: 1.6, z: 16, color: '#ffe2a8', intensity: 5, range: 7 }],
  regions: [{ id: 'interior', rect: [3, 14, 10, 19], flags: { atmosphere: true } }],
  env: {
    sky: { top: '#020308', mid: '#04050d', bottom: '#0b0e1f', stars: 320, bodies: [{ kind: 'earth', x: 0.74, y: 0.14, size: 0.34 }, { kind: 'moon', x: 0.18, y: 0.08, size: 0.06, color: '#c3c0ce', color2: '#6c6980' }] },
    sun: { azimuth: -42, elevation: 26, color: '#f4f1ff', intensity: 2.9 },
    ambient: { sky: '#8a90b8', ground: '#2a2440', intensity: 0.75 },
    bloom: { strength: 0.85, radius: 0.5, threshold: 1.05 },
    tiltShift: 0.7,
    grade: { contrast: 1.08, saturation: 1.02, tint: '#f2f3ff', vignette: 0.45, grain: 0.025 },
    particles: [{ preset: 'dust', density: 0.7 }],
    camera: { distance: 16, pitch: 50 },
  },
  music: 'nova',
  ambience: 'base_hum',
};

const OKAFOR: CharacterOpts = { skin: 3, hairStyle: 'buzz', hairColor: '#1b1410', outfit: 'officer', outfitColor: '#556b2f', accentColor: '#ffb85c', accessory: 'beard' };
const COLONIST: CharacterOpts = { skin: 0, hairStyle: 'ponytail', hairColor: '#c4531e', outfit: 'suit_helmet', outfitColor: '#d6dde9', accentColor: '#9c6bff' };

export class PlazaScene extends WorldScene {
  private hushed: Actor | null = null;

  constructor(engine: Engine) {
    super(engine, 'demo_plaza');
  }

  protected override setup(params: unknown): void {
    const from = (params as { from?: string } | undefined)?.from;
    this.loadMap(PLAZA);
    this.spawnPlayer({ sprite: { character: PLAYER_HELMET }, at: from === 'hangar' ? 'airlock' : 'start' });
    this.spawnRobot({ sprite: 'demo_drone', name: 'Pixel', follow: { side: 1.1 } });

    // NPC with a 3-line dialogue and a choice
    this.addNpc({
      id: 'okafor', sprite: { character: OKAFOR }, x: 13.5, z: 8.2, facing: 'down', name: 'Okafor', nameColor: '#b8c77a',
      behavior: { type: 'idle', facing: 'down' }, talk: () => this.talkOkafor(),
    });
    // background NPCs: wander + patrol
    this.addNpc({ id: 'colonist', sprite: { character: COLONIST }, x: 20, z: 12.5, behavior: { type: 'wander', radius: 2.5 }, name: 'Colonist', talk: () => say({ name: 'Colonist', character: COLONIST }, 'Earthrise every forty minutes and I still stop to look.') });
    this.addNpc({ id: 'rover', sprite: 'demo_treadbot', x: 4, z: 11.5, radius: 0.3, behavior: { type: 'patrol', points: [[4, 11.5], [27, 11.5]], pause: 1.2 }, speed: 1.6 });
    // a hushed robot: grey tint, magenta eyes, static glitch particles
    const h = (this.hushed = this.addNpc({ id: 'hushed', sprite: 'demo_treadbot', x: 9.5, z: 20.3, facing: 'right', name: 'HUSHED', nameColor: '#ff4fd8', talkLabel: 'Reboot', talk: () => this.reboot() }));
    h.tint('#9aa0b0', 0.85);
    h.glowTint('#ff4fd8', 1);
    const glitch = this.particles.emitter('glitch', { rate: 14, at: () => (this.hushed ? { x: this.hushed.x, y: 0.5, z: this.hushed.z } : null), radius: 0.35 });
    h.data.glitch = glitch;

    this.addInteractable({ id: 'terminal', x: 18.5, z: 8.9, label: 'Use terminal', handler: () => this.terminal() });
    this.addInteractable({ id: 'kiosk', x: 4.2, z: 14.9, label: 'Registration', handler: () => this.registration() });
    this.addInteractable({ id: 'airlock', x: 24.5, z: 9.1, label: 'Airlock', radius: 1.3, handler: () => this.toHangar() });

    this.addTrigger({ id: 'rim', rect: [24, 14.5, 30, 22], once: true, onEnter: () => this.rimBanner() });
    this.addTrigger({ id: 'interior-toast', rect: [3, 14, 10, 19], onEnter: () => this.helmet(false), onExit: () => this.helmet(true) });

    if (!from) this.run(this.intro(), 'intro');
    else this.engine.ui.toast('Back on the plaza');
    this.engine.ui.objective = 'Talk to {c:olive}Okafor{/c}, then visit the {c:cyan}hangar{/c}';
  }

  protected override hud(ui: UI): void {
    const s = demoState;
    const x = ui.w - 112, y = ui.h - 30;
    ui.panel(x, y, 104, 22);
    ui.text('HEALTH', x + 6, y + 5, { font: 'small', color: '#a9b4c9' });
    ui.bar(x + 34, y + 5, 64, 5, s.health, 100, '#ff5a5f', { segments: 10 });
    ui.text('O2', x + 6, y + 13, { font: 'small', color: '#a9b4c9' });
    ui.bar(x + 34, y + 13, 64, 4, this.inRegion('atmosphere') ? 100 : 82, 100, '#6fe6ff');
  }

  private *intro(): Co {
    yield 0.4;
    yield* banner('Nova Plaza', 'Engine demo • moon base');
  }

  private *talkOkafor(): Co {
    yield* say('okafor', 'Specialist {player}! Mind the regolith. It gets into {shake}everything{/shake}.');
    yield* say('okafor', 'The {c:cyan}comms tower{/c} is east. The airlock past it leads to the hangar.');
    yield* say('okafor', 'Lamps run all night.{p} Earth does the rest. {wave}Pretty, isn\'t it?{/wave}');
    const i = yield* choose(null, ['It really is.', 'Seen better.', 'Walk me there?']);
    if (i === 0) yield* say('okafor', 'Never gets old. Go on, I\'ll watch the crates.');
    else if (i === 1) yield* say('okafor', 'Ha. Tough crowd, {player}.');
    else {
      yield* say('okafor', 'Follow me.');
      const ok = this.actor('okafor')!;
      yield* camPan(ok.x + 4, ok.z + 2, 0.8);
      yield* walkTo(ok, 18.5, 10.5);
      yield* say('okafor', 'Airlock is up those steps. Back to my post.');
      yield* walkTo(ok, 13.5, 8.2);
      ok.face('down');
      if (this.player) yield* camFollow(this.player, 0.4);
    }
    demoState.talkedToOkafor = true;
    this.engine.ui.objective = 'Visit the {c:cyan}hangar{/c} through the airlock';
  }

  private *rimBanner(): Co {
    yield* banner('Crater Rim', 'Mind the drop');
  }

  private *helmet(on: boolean): Co {
    this.player?.setSprite({ character: on ? PLAYER_HELMET : PLAYER_SUIT });
    yield* sfx(on ? 'helmet_on' : 'helmet_off');
    yield* toast(on ? 'Helmet sealed' : 'Atmosphere detected: helmet off', on ? 'gear' : 'signal');
  }

  private *reboot(): Co {
    const h = this.hushed;
    if (!h) return;
    yield* say(null, 'The robot\'s eyes pulse magenta. Static crawls over its shell.');
    const yes = yield* confirm('Reboot the hushed robot?');
    if (!yes) return;
    h.flash('#ffffff', 0.5);
    yield* shake(0.12, 0.35);
    yield* sfx('robot_reboot');
    (h.data.glitch as { stop(): void } | undefined)?.stop();
    h.tint('#ffffff', 0);
    h.glowTint('#ffffff', 0);
    h.nameplate = 'Rebooted';
    h.nameColor = '#a6e07a';
    this.particles.burst('sparkles', h.x, 0.6, h.z, 18, { radius: 0.4 });
    this.removeInteractable(`talk:${h.id}`);
    this.hushed = null;
    yield* toast('Robot rebooted', 'star');
  }

  private *registration(): Co {
    yield* say({ name: 'Kiosk', voice: 'robot', color: '#6fe6ff' }, 'REGISTRATION. Please enter your name, Specialist.');
    const name = yield* textInput({ prompt: 'Enter your name', initial: demoState.name, max: 12, cancelable: true });
    if (!name) {
      yield* say({ name: 'Kiosk', voice: 'robot', color: '#6fe6ff' }, 'Registration cancelled.');
      return;
    }
    demoState.name = name;
    yield* toast(`Registered: ${name}`, 'star');
    yield* say({ name: 'Kiosk', voice: 'robot', color: '#6fe6ff' }, 'Welcome aboard, Specialist {c:amber}{player}{/c}.');
  }

  private *terminal(): Co {
    const s = this.engine.settings;
    const qualities = ['low', 'medium', 'high'] as const;
    const speeds = ['slow', 'normal', 'fast', 'instant'] as const;
    let action = '';
    yield* menu({
      id: 'terminal',
      title: 'Plaza Terminal',
      keepOpen: true,
      tabs: [
        {
          label: 'Tests',
          items: [
            { label: 'Shake the ground', value: 'shake', desc: 'Camera shake (scaled by the setting).' },
            { label: 'Supply grid', value: 'grid', icon: 'scrap', desc: 'Opens an icon grid on top of this menu.' },
            { label: 'Reset name', value: 'reset', desc: 'Asks for confirmation first.' },
            { label: 'Locked option', disabled: true, desc: 'Disabled items cannot be chosen.' },
            { label: 'Close', value: 'close' },
          ],
        },
        {
          label: 'Settings',
          items: [
            { label: 'Music', kind: 'slider', min: 0, max: 1, step: 0.1, get: () => s.get().music, set: (v) => s.set({ music: v as number }) },
            { label: 'Effects', kind: 'slider', min: 0, max: 1, step: 0.1, get: () => s.get().sfx, set: (v) => s.set({ sfx: v as number }) },
            { label: 'Text speed', kind: 'choice', choices: [...speeds], get: () => speeds.indexOf(s.get().textSpeed), set: (v) => s.set({ textSpeed: speeds[v as number] }) },
            { label: 'Quality', kind: 'choice', choices: [...qualities], get: () => qualities.indexOf(s.get().quality), set: (v) => s.set({ quality: qualities[v as number] }) },
            { label: 'Screen shake', kind: 'toggle', get: () => s.get().shake > 0, set: (v) => s.set({ shake: v ? 1 : 0 }) },
            { label: 'Close', value: 'close' },
          ],
        },
      ],
      onSelect: (_i, item, m) => {
        action = String(item.value ?? '');
        if (action === 'close') m.close(-1);
        else if (action === 'shake') this.run(shake(0.25, 0.6));
        else if (action === 'grid') this.run(this.supplyGrid());
        else if (action === 'reset') this.run(this.resetName());
      },
    });
  }

  private *supplyGrid(): Co {
    const i = yield* grid({
      title: 'Supplies',
      cols: 5,
      cells: [
        { label: 'Scrap', icon: 'scrap', count: 40, desc: 'Scrap: currency and build material.' },
        { label: 'Signal', icon: 'signal', count: 2, desc: 'Antenna Array.' },
        { label: 'Medkit', icon: 'heart', count: 1, desc: 'Restores 35 health.' },
        { label: 'Core', icon: 'star', count: 0, disabled: true, desc: 'Quantum Coil (none yet).' },
        { label: 'Gear', icon: 'gear', count: 3, desc: 'Servo.' },
      ],
    });
    if (i >= 0) this.engine.ui.toast(`Picked cell ${i}`, 'scrap');
  }

  private *resetName(): Co {
    const yes = yield* confirm('Reset the name to Avery?', { defaultNo: true });
    if (yes) {
      demoState.name = 'Avery';
      this.engine.ui.toast('Name reset');
    }
  }

  private *toHangar(): Co {
    yield* sfx('airlock_cycle');
    this.engine.goto('demo_hangar', { from: 'plaza' }, 'iris');
    yield 1;
  }
}
