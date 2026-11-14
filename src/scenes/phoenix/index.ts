// The Phoenix (FINAL QUALITY): the shuttle's cargo bay climbing away from Earth. Earth fills the big viewport
// behind four robots on charging pads and shrinks as the shuttle climbs. Dr. Castell explains the four roles; the
// player picks one (bouncing cursor, lit pad + light + nameplate), confirms on a card (Robot / Ability / Tradeoff /
// Objective, "Lock in this role?"), names the robot, reads the skill brief, and Moreno calls the descent.

import * as THREE from 'three';
import {
  flash, jingle, say, sfx, shake, textInput, wait, type Actor, type Co, type Engine, type MapDef, type Modal, type SkyBody, type UI,
} from '@/engine';
import { ABILITIES } from '@/contracts/gameplay';
import { ROLE_COLOR, ROLE_LABEL, ROLES, type Role } from '@/contracts/state';
import { GameScene, ROBOT_DEFAULT_NAME, emitChange, gs, isFlag, log, robotLook, setFlag, setObjective, setRole, sfxSafe } from '@/game';
import { grid, paint, rows } from '@/game/maputil';
import { ROLE_OBJECTIVES } from '@/data/story';

// ───────────────────────────── role card data (GDD 4.2–4.3) ─────────────────────────────

interface RoleInfo {
  robot: string;
  ability: string;
  tradeoff: string;
  objective: string;
  you: string;
  pitch: string;
}

const INFO: Record<Role, RoleInfo> = {
  engineer: {
    robot: 'Orange treaded workbot with a wrench arm.',
    ability: 'Construct bridges, pontoons and platforms. Repair machines. Turret at Lv3, Fortify at Lv6.',
    tradeoff: 'Slowest of the four and ground-only until it builds. Building costs scrap.',
    objective: 'Rebuild the Lattice: restore 6 relays to full strength.',
    you: 'You: Patch, Barricade, hack doors and terminals.',
    pitch: 'Builders and planners. If there is no way across, you make one.',
  },
  scout: {
    robot: 'Violet winged jet with twin thrusters. It flies.',
    ability: 'Tether across gaps and water. Recon flights beyond line of sight. Dart Strike at Lv3, Decoy at Lv6.',
    tradeoff: 'Most fragile. The flight battery drains, and it carries nothing heavy.',
    objective: 'Find Pathfinder-1: track the lost first survey team.',
    you: 'You: Pulse Scan, Cloak, +15% speed, see tracks.',
    pitch: 'Eyes past the horizon. You find what everyone else walks past.',
  },
  scientist: {
    robot: 'White hovering drone with a big cyan scanner lens.',
    ability: 'Weather control, Ration Synth and field Experiments. Stasis Field at Lv3, Bloom at Lv6.',
    tradeoff: 'No weapon, only a stun. Hovers low, never over gaps. Storms shut it down.',
    objective: 'Understand the Unknown: scan 5 odd samples and fragments.',
    you: 'You: Analyze, Synthesize, half hazard drain.',
    pitch: 'Curious minds. You ask why something works, then make it work better.',
  },
  military: {
    robot: 'Olive armored mech with a shoulder cannon.',
    ability: 'Cannon and Demolish. Shield Bubble at Lv3, Barrage at Lv6. Weak enemies hesitate.',
    tradeoff: 'Heavy, slow and loud. Power-hungry, overheats, breaks thin ice.',
    objective: 'Secure the Frontier: protect 5 colonies.',
    you: 'You: Overcharge, Breach Charge, +25% Multi-Tool damage.',
    pitch: 'Protectors. When it goes wrong, people stand behind you.',
  },
};

/** Before Station X nobody has heard of the Hush: the card shows the neutral early objective wording. */
function earlyObjective(r: Role): string {
  const o = ROLE_OBJECTIVES[r]?.early;
  return o ? `${o.title}: ${o.text}` : INFO[r].objective;
}

// ───────────────────────────── map ─────────────────────────────

const W = 18, H = 11;
const PAD_X: Record<Role, number> = { engineer: 4.5, scout: 7.5, scientist: 10.5, military: 13.5 };
const PAD_Z = 4.6;
const WIN = { x0: 3, x1: 15 }; // viewport span (columns)

function buildMap(): MapDef {
  const g = grid(W, H, 'f');
  paint(g, 0, 0, W - 1, 0, 'w');
  paint(g, WIN.x0, 0, WIN.x1 - 1, 0, 'v');
  paint(g, 0, 0, 0, H - 2, 'w');
  paint(g, W - 1, 0, W - 1, H - 2, 'w');
  paint(g, 1, 1, W - 2, 1, 'r');
  paint(g, 1, 6, W - 2, 6, 'z');
  paint(g, 7, 9, 10, 10, 'h');
  const props: MapDef['props'] = [];
  // viewport frame: pillars, lintel, and the dark hull above so space only shows through the glass
  for (let x = WIN.x0; x <= WIN.x1; x += 3) props.push({ type: 'box', x, z: 0.5, w: 0.34, d: 1, h: 3.6, tex: 't_phx_wall', top: '#3a4258' });
  props.push({ type: 'box', x: (WIN.x0 + WIN.x1) / 2, z: 0.5, w: WIN.x1 - WIN.x0 + 0.34, d: 1, h: 0.5, y: 3.1, tex: 't_phx_wall', top: '#3a4258' });
  props.push({ type: 'box', x: W / 2, z: -0.7, w: W + 6, d: 1.2, h: 9, y: 3.6, color: '#151a2c', cast: false, collide: false });
  props.push({ type: 'box', x: (WIN.x0 + WIN.x1) / 2, z: 0.62, w: WIN.x1 - WIN.x0, d: 0.04, h: 0.04, y: 0.42, color: '#6fe6ff', glow: 1.1, cast: false, collide: false });
  // charging pads: a dark plinth with a 1-unit pad on top (the lit pads are dynamic props added in setup)
  for (const r of ROLES) {
    props.push({ type: 'box', x: PAD_X[r], z: PAD_Z, w: 2, d: 2, h: 0.1, color: '#232838', cast: false });
    props.push({ type: 'box', x: PAD_X[r], z: PAD_Z, w: 1, d: 1, h: 0.14, tex: '#2a3044', top: 't_phx_pad', cast: false, collide: false });
    props.push({ type: 'box', x: PAD_X[r], z: PAD_Z - 1.55, w: 0.16, d: 1.1, h: 0.06, color: '#1b2233', cast: false, collide: false });
  }
  // cargo
  props.push({ type: 'billboard', x: 1.9, z: 3, sprite: 'prop_cargo_stack', radius: 0.8 });
  props.push({ type: 'billboard', x: 16.1, z: 3.4, sprite: 'prop_cargo_stack', radius: 0.8 });
  props.push({ type: 'billboard', x: 1.6, z: 6.2, sprite: 'prop_crate', radius: 0.4 });
  props.push({ type: 'billboard', x: 2.4, z: 6.5, sprite: 'prop_barrel', radius: 0.35 });
  props.push({ type: 'billboard', x: 16.3, z: 6.8, sprite: 'prop_locker', radius: 0.4 });
  props.push({ type: 'billboard', x: 15.4, z: 7.4, sprite: 'prop_crate', radius: 0.4 });
  props.push({ type: 'billboard', x: 16.2, z: 8.6, sprite: 'prop_console', radius: 0.35 });
  props.push({ type: 'lamp', x: 1.4, z: 9.4, h: 2.6, color: '#ffb85c', intensity: 3.2, range: 8 });
  props.push({ type: 'lamp', x: 16.6, z: 9.4, h: 2.6, color: '#ffb85c', intensity: 3.2, range: 8 });
  return {
    id: 'phoenix',
    tiles: rows(g),
    legend: {
      w: { tex: 't_phx_grate', side: 't_phx_wall', h: 3.6, kind: 'wall' },
      v: { tex: 't_phx_stripe', side: 't_phx_wall', h: 0.4, kind: 'wall' },
      f: { tex: 't_phx_floor', mat: 'metal' },
      r: { tex: 't_phx_grate', mat: 'metal' },
      z: { tex: 't_phx_stripe', mat: 'metal' },
      h: { tex: 't_phx_grate', mat: 'metal' },
    },
    bounds: { minX: 0, minZ: -2, maxX: W, maxZ: H },
    spawns: { start: { x: 9, z: 6.9, facing: 'up' } },
    props,
    lights: [{ x: 9, y: 2.2, z: 1.6, color: '#8fd8ff', intensity: 3.5, range: 8 }],
    env: {
      sky: { top: '#01020a', mid: '#030616', bottom: '#081032', stars: 420, bodies: [] },
      sun: { azimuth: -35, elevation: 42, color: '#cfe0ff', intensity: 1.25 },
      ambient: { sky: '#7f97d8', ground: '#2a2235', intensity: 0.8 },
      bloom: { strength: 1.05, radius: 0.55, threshold: 1.0 },
      tiltShift: 0.55,
      tiltFocus: 0.5,
      grade: { tint: '#eef2ff', contrast: 1.08, saturation: 1.06, vignette: 0.5, grain: 0.025, lift: '#060a1c' },
      particles: [{ preset: 'dust', density: 0.35 }],
      camera: { distance: 15.5, pitch: 40, fov: 32 },
    },
    music: 'phoenix',
    ambience: 'ship_hum',
  };
}

// ───────────────────────────── scene ─────────────────────────────

export class PhoenixScene extends GameScene {
  readonly bots = new Map<Role, Actor>();
  private litPads = new Map<Role, THREE.Object3D>();
  sel = 0;
  selecting = false;
  locked: Role | null = null;
  private earth: SkyBody = { kind: 'earth', tex: 'sky_earth', x: 0.5, y: 0.2, size: 0.36, parallax: 0 };
  private earthT = 0;
  private earthLift = 0;
  private padLight: THREE.PointLight | null = null;
  private padLightTarget = { x: 0, z: 0, color: new THREE.Color('#ffffff') };
  private t = 0;
  private camBase = { x: 9, z: 4.2 };

  constructor(e: Engine) {
    super(e, 'phoenix');
  }

  protected override setup(): void {
    const def = buildMap();
    def.env!.sky!.bodies = [this.earth, { kind: 'moon', tex: 'sky_moon', x: 0.9, y: 0.12, size: 0.05, parallax: 0 }];
    this.loadGameMap(def, { pressurized: true });
    this.spawnParty('start', { robot: false });
    this.showHud = false;
    this.showNameplates = true;
    for (const r of ROLES) {
      this.litPads.set(r, this.addProp({ type: 'box', x: PAD_X[r], z: PAD_Z, w: 1, d: 1, h: 0.15, tex: '#2a3044', top: 't_phx_pad_lit', glow: 1.5, cast: false, collide: false }));
      const look = robotLook(r);
      const bot = this.addActor({
        id: `bot_${r}`, sprite: look.sprite, x: PAD_X[r], z: PAD_Z + 0.05, facing: 'down', hover: look.hover,
        mode: look.flying ? 'fly' : look.hover > 0 ? 'hover' : 'walk', solid: true, radius: 0.5, behavior: { type: 'idle', facing: 'down' },
      });
      this.bots.set(r, bot);
      this.setPad(r, false);
    }
    this.addNpc({ id: 'castell', sprite: 'npc_castell', x: 15.2, z: 6.9, facing: 'left', name: 'Dr. Castell', nameColor: '#ff8a3d', behavior: { type: 'idle', facing: 'left' }, talk: () => this.talkCastell() });
    this.padLight = this.renderer.allocLight(PAD_X.engineer, 0.9, PAD_Z, '#ffffff', 0, 4.5);
    // fixed camera on the bay so the viewport and Earth stay registered
    this.camera.follow = null;
    this.camera.clamp = false;
    this.camera.x = this.camBase.x;
    this.camera.z = this.camBase.z;
    this.camera.lookY = 0.9;
    this.camera.snap();
    const s = gs();
    if (s.player.role && isFlag('phoenix_done')) {
      // resumed after the pick: go straight to the descent
      this.cutscene(this.descent(), 'descent');
    } else {
      setObjective('Listen to {c:engineer}Dr. Castell{/c}, then choose your role');
      this.cutscene(this.intro(), 'intro');
    }
  }

  protected override teardown(): void {
    if (this.padLight) this.renderer.releaseLight(this.padLight);
    this.padLight = null;
  }

  private setPad(r: Role, on: boolean): void {
    const lit = this.litPads.get(r);
    if (lit) lit.visible = on;
  }

  protected override tick(dt: number): void {
    this.t += dt;
    // Earth shrinks in the viewport as The Phoenix climbs; during the descent it slides up and away.
    this.earthT += dt;
    const k = 1 - Math.exp(-this.earthT / 55);
    this.earth.size = 0.36 - 0.22 * k;
    const p = this.renderer.project(10.2, 1.9, 0.3);
    const W2 = this.renderer.width || 1, H2 = this.renderer.height || 1;
    this.earth.x = p.x / W2 + Math.sin(this.t * 0.05) * 0.008;
    this.earth.y = p.y / H2 + 0.05 * (1 - k) - this.earthLift;
    // pad light follows the selection with a soft pulse
    if (this.padLight) {
      const tgt = this.padLightTarget;
      this.padLight.position.x += (tgt.x - this.padLight.position.x) * Math.min(1, dt * 10);
      this.padLight.position.z += (tgt.z - this.padLight.position.z) * Math.min(1, dt * 10);
      this.padLight.color.lerp(tgt.color, Math.min(1, dt * 8));
      this.padLight.intensity = this.selecting || this.locked ? 3 + Math.sin(this.t * 4) * 0.8 : Math.max(0, this.padLight.intensity - dt * 8);
    }
    // fixed framing on the bay (WorldScene.enter re-attaches the follow after setup, so detach here)
    this.camera.follow = null;
    this.camera.x = this.camBase.x;
    this.camera.z = this.camBase.z;
    // fit by aspect: keep all four pads in frame on narrow (portrait) windows
    const want = Math.max(1, (this.camera.zoom * 6.4) / Math.max(0.1, this.camera.extents().hw));
    if (Math.abs(want - this.camera.zoom) > 0.01) this.camera.zoomTo(want, 0);
  }

  highlight(i: number): void {
    const prev = ROLES[this.sel];
    this.sel = ((i % 4) + 4) % 4;
    const r = ROLES[this.sel];
    for (const x of ROLES) this.setPad(x, x === r);
    const bot = this.bots.get(r)!;
    this.padLightTarget = { x: PAD_X[r], z: PAD_Z + 0.2, color: new THREE.Color(ROLE_COLOR[r]) };
    if (prev !== r || !this.selecting) {
      bot.flash(ROLE_COLOR[r], 0.12);
      this.particles.burst('sparkles', PAD_X[r], 0.25, PAD_Z, 6, { radius: 0.7, color: ROLE_COLOR[r] });
      sfxSafe(`robot_beep_${r}`, { volume: 0.6 });
    }
  }

  private *intro(): Co {
    yield 0.6;
    yield* say({ name: 'Lt. Moreno (intercom)', portrait: 'p_moreno', voice: 'radio', color: '#b8c77a' }, 'Cargo bay, this is Moreno. We\'re clear of the atmosphere. Enjoy the view back there.');
    yield 0.3;
    const c = this.actor('castell')!;
    c.face(this.player!);
    yield* say('castell', [
      'Welcome aboard The Phoenix, Specialist {player}. Imani Castell, Robotics Corps.',
      'Every specialist on the colonization tour is paired with a robot. Four roles, four partners.',
      '{c:engineer}Engineers{/c} build. {c:scout}Scouts{/c} find. {c:scientist}Scientists{/c} understand. {c:military}Military contractors{/c} protect.',
      'Your role sets your skills and your robot. Take a look, then choose who stands beside you.',
    ]);
    c.face('left');
    yield* this.selectRole();
  }

  private *talkCastell(): Co {
    if (this.locked) yield* say('castell', 'Look after each other out there. That is the whole job.');
    else yield* this.selectRole();
  }

  /** The role selection loop: select -> card -> lock in -> name -> brief -> descent. */
  private *selectRole(): Co {
    setObjective('Choose your role');
    for (;;) {
      this.selecting = true;
      this.highlight(this.sel);
      const sel = this.ui.push(new RoleSelectModal(this));
      sfxSafe('ui_open');
      yield { until: () => sel.closed };
      const role = ROLES[this.sel];
      const card = this.ui.push(new RoleCardModal(this, role));
      sfxSafe('ui_open');
      yield { until: () => card.closed };
      if (card.result === 0) {
        this.lockIn(role);
        break;
      }
    }
    yield* this.nameRobot();
  }

  private lockIn(role: Role): void {
    this.locked = role;
    this.selecting = false;
    setRole(role);
    for (const r of ROLES) if (r !== role) this.bots.get(r)!.tint('#7a849c', 0.35);
    const bot = this.bots.get(role)!;
    bot.play('ability', { then: 'auto' });
    this.particles.burst('sparkles', PAD_X[role], 0.6, PAD_Z, 24, { radius: 0.9, color: ROLE_COLOR[role] });
    sfxSafe('ui_confirm');
  }

  private *nameRobot(): Co {
    const role = this.locked!;
    yield 0.5;
    yield* say('castell', `${ROLE_LABEL[role]}. Good choice. Every robot needs a name, and the first name sticks.`);
    const name = yield* textInput({ id: 'robot_name', prompt: 'Name your robot', initial: ROBOT_DEFAULT_NAME[role], max: 10, cancelable: true, accent: ROLE_COLOR[role] });
    const s = gs();
    s.robot.name = (name ?? '').trim() || ROBOT_DEFAULT_NAME[role];
    emitChange();
    const bot = this.bots.get(role)!;
    bot.nameplate = s.robot.name;
    bot.nameColor = ROLE_COLOR[role];
    yield* jingle('role_locked');
    yield* flash(ROLE_COLOR[role], 0.25);
    bot.play('ability', { then: 'auto' });
    this.particles.burst('sparkles', bot.x, 0.8 + bot.hover, bot.z, 30, { radius: 0.8, color: ROLE_COLOR[role] });
    setFlag('phoenix_done');
    s.story.phase = 1;
    s.story.chapter = 'nova';
    log('story', `Chose the ${ROLE_LABEL[role]} role. Robot partner: ${s.robot.name}.`);
    yield 0.6;
    yield* say('robot', role === 'engineer' ? 'Unit online. Designation: {robot}. Show me what needs fixing.' : role === 'scout' ? 'Designation {robot}! Thrusters warm! Where are we going?' : role === 'scientist' ? 'Designation {robot}. Fascinating. You have a resting heart rate of seventy-two.' : 'Designation {robot}. I will keep you in one piece.');
    // walk the robot off its pad to stand beside the player
    const brief = this.ui.push(new SkillBriefModal(this, role));
    sfxSafe('ui_open');
    yield { until: () => brief.closed };
    yield* this.joinPlayer(bot);
    yield* this.descent();
  }

  private *joinPlayer(bot: Actor): Co {
    const p = this.player!;
    bot.behavior = null;
    const tx = p.x + 1.1, tz = p.z + 0.2;
    let t = 0;
    while (t < 1.6 && Math.hypot(bot.x - tx, bot.z - tz) > 0.15) {
      const dx = tx - bot.x, dz = tz - bot.z;
      const d = Math.hypot(dx, dz);
      const sp = Math.min(d, 3.2 / 60);
      bot.place(bot.x + (dx / d) * sp, bot.z + (dz / d) * sp);
      bot.facing = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
      t += 1 / 60;
      yield null;
    }
    // hand over to the real companion (spawned beside the player)
    this.removeActor(bot);
    this.bots.delete(this.locked!);
    const r = this.spawnRobotNow();
    if (r) r.face('up');
  }

  private spawnRobotNow(): Actor | null {
    const s = gs();
    const role = s.player.role;
    if (!role) return null;
    const look = robotLook(role);
    const a = this.spawnRobot({ sprite: look.sprite, hover: look.hover, flying: look.flying, name: s.robot.name });
    a.nameplate = s.robot.name;
    a.nameColor = ROLE_COLOR[role];
    return a;
  }

  private *descent(): Co {
    if (!this.robot) this.spawnRobotNow();
    setObjective(null);
    yield 1.2;
    yield* say({ name: 'Lt. Moreno (intercom)', portrait: 'p_moreno', voice: 'radio', color: '#b8c77a' }, ['Cargo bay, Moreno. Nova Galactica dead ahead, starting our descent.', 'Grab a handhold. I land soft, but the Moon doesn\'t.']);
    yield* sfx('thrusters');
    yield* shake(0.07, 2.2);
    // the shuttle pitches over: Earth slides up and out of the viewport
    for (let i = 0; i < 90; i++) {
      this.earthLift += 0.006;
      yield null;
    }
    yield* say('castell', 'Hold on to your stomach, {player}. And welcome to the Moon.');
    yield* sfx('landing');
    yield* shake(0.22, 0.6);
    yield* flash('#ffe2a8', 0.2);
    yield* wait(0.5);
    this.engine.goto('nova', { arrival: true }, { kind: 'fade', duration: 1.4 });
    yield 2;
  }

  /** UI position above a robot's head (for the cursor and nameplates). */
  botUI(r: Role, up = 0): { x: number; y: number } | null {
    const b = this.bots.get(r);
    if (!b) return null;
    const h = b.headPos();
    return this.toUI(h.x, h.y + up, h.z);
  }
  padUI(r: Role): { x: number; y: number } | null {
    return this.toUI(PAD_X[r], 0.1, PAD_Z + 1.05);
  }

  protected override hud(ui: UI): void {
    // nameplates in front of each pad
    for (const r of ROLES) {
      const p = this.padUI(r);
      if (!p || !this.bots.has(r)) continue;
      const on = (this.selecting && ROLES[this.sel] === r) || this.locked === r;
      const label = ROLE_LABEL[r].toUpperCase();
      const tw = ui.measure(label, 'small') + 12;
      const x = Math.round(p.x - tw / 2), y = Math.round(p.y);
      ui.rect(x, y, tw, 11, on ? '#0b0e1f' : '#0b0e1f', on ? 0.92 : 0.7);
      ui.rect(x, y, tw, 1, on ? ROLE_COLOR[r] : '#5b6378');
      ui.rect(x, y + 10, tw, 1, on ? ROLE_COLOR[r] : '#2a3044');
      if (on) ui.rect(x + 1, y + 1, tw - 2, 9, ROLE_COLOR[r], 0.18 + 0.08 * Math.sin(this.t * 6));
      ui.text(label, p.x, y + 3, { font: 'small', align: 'center', color: on ? ROLE_COLOR[r] : '#7a849c' });
    }
    super.hud(ui);
  }
}

// ───────────────────────────── modals ─────────────────────────────

const CURSOR_TINT: Record<Role, string> = { engineer: '#ffc08a', scout: '#d2b8ff', scientist: '#c8f8ff', military: '#d8e89a' };

/** Left/right moves a bouncing cursor over the robots; confirm picks. Debug: choose(i) picks role i. */
class RoleSelectModal implements Modal {
  readonly id = 'role_select';
  closed = false;
  blocking = true;
  private t = 0;

  constructor(private sc: PhoenixScene) {}

  options(): string[] {
    return ROLES.map((r) => ROLE_LABEL[r]);
  }

  choose(i: number): boolean {
    if (i < 0 || i >= 4) return false;
    this.sc.highlight(i);
    this.closed = true;
    return true;
  }

  update(dt: number, ui: UI): void {
    this.t += dt;
    const inp = ui.input;
    if (inp.repeat('left')) {
      this.sc.highlight(this.sc.sel - 1);
      ui.sfx('ui_move');
    }
    if (inp.repeat('right')) {
      this.sc.highlight(this.sc.sel + 1);
      ui.sfx('ui_move');
    }
    // pointer: hover a robot to select, click to pick
    const ptr = inp.pointer;
    for (let i = 0; i < 4; i++) {
      const p = this.sc.botUI(ROLES[i], -0.2);
      if (!p) continue;
      if (ui.hover(p.x - 18, p.y - 6, 36, 46)) {
        if (ptr.moved && this.sc.sel !== i) {
          this.sc.highlight(i);
          ui.sfx('ui_move');
        }
        if (ptr.pressed) {
          this.sc.highlight(i);
          this.pick(ui);
          return;
        }
      }
    }
    if (inp.pressed('confirm') || inp.pressed('interact')) {
      inp.consume('confirm', 'interact');
      this.pick(ui);
    }
  }

  private pick(ui: UI): void {
    ui.sfx('ui_confirm');
    this.closed = true;
  }

  draw(ui: UI): void {
    const r = ROLES[this.sc.sel];
    const c = ROLE_COLOR[r];
    // bouncing cursor over the selected robot
    const p = this.sc.botUI(r, 0.3);
    if (p) {
      const bounce = Math.round(Math.abs(Math.sin(this.t * 6)) * 5);
      const cx = Math.round(p.x), cy = Math.round(p.y - 10 - bounce);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) ui.text('▼', cx + dx, cy + dy, { font: 'big', align: 'center', color: '#0b0e1f', markup: false });
      ui.text('▼', cx, cy, { font: 'big', align: 'center', color: CURSOR_TINT[r], markup: false });
    }
    // info strip
    const w = Math.min(ui.w - 24, 360);
    const x = Math.round(ui.w / 2 - w / 2);
    const y = ui.h - 62;
    ui.panel(x, y, w, 54, { accent: c, title: 'Choose your role' });
    ui.icon(`i_role_${r}`, x + 8, y + 9);
    ui.text(ROLE_LABEL[r], x + 28, y + 11, { font: 'body', color: c });
    ui.text(INFO[r].pitch, x + 8, y + 27, { font: 'body', color: '#d6dde9', maxWidth: w - 16 });
    ui.text('◀ ▶ choose    E select', x + w - 8, y + 11, { font: 'small', align: 'right', color: '#7a849c' });
  }
}

/** Confirm card: Robot / Ability / Tradeoff / Objective, then "Lock in this role?". result 0 = yes, 1 = back. */
class RoleCardModal implements Modal {
  readonly id = 'role_confirm';
  closed = false;
  blocking = true;
  result: number | null = null;
  private idx = 0;
  private t = 0;
  private btn: { x: number; y: number; w: number; h: number }[] = [];

  constructor(private sc: PhoenixScene, private role: Role) {}

  options(): string[] {
    return ['Lock in', 'Back'];
  }

  choose(i: number): boolean {
    if (i !== 0 && i !== 1) return false;
    this.finish(i);
    return true;
  }

  private finish(i: number): void {
    this.result = i;
    this.closed = true;
  }

  update(dt: number, ui: UI): void {
    this.t += dt;
    const inp = ui.input;
    if (inp.repeat('left') || inp.repeat('up')) {
      this.idx = 0;
      ui.sfx('ui_move');
    }
    if (inp.repeat('right') || inp.repeat('down')) {
      this.idx = 1;
      ui.sfx('ui_move');
    }
    this.btn.forEach((b, i) => {
      if (ui.hover(b.x, b.y, b.w, b.h)) {
        if (inp.pointer.moved) this.idx = i;
        if (inp.pointer.pressed) {
          ui.sfx(i === 0 ? 'ui_confirm' : 'ui_cancel');
          this.finish(i);
        }
      }
    });
    if (this.closed) return;
    if (inp.pressed('confirm') || inp.pressed('interact')) {
      inp.consume('confirm', 'interact');
      ui.sfx(this.idx === 0 ? 'ui_confirm' : 'ui_cancel');
      this.finish(this.idx);
    } else if (inp.pressed('cancel')) {
      inp.consume('cancel');
      ui.sfx('ui_cancel');
      this.finish(1);
    }
  }

  draw(ui: UI): void {
    const r = this.role;
    const c = ROLE_COLOR[r];
    const info = INFO[r];
    const k = Math.min(1, this.t / 0.14);
    const ease = 1 - (1 - k) * (1 - k);
    const w = Math.min(ui.w - 20, 330);
    const h = 222;
    const x = Math.round(ui.w / 2 - w / 2);
    const y = Math.round(ui.h / 2 - h / 2 + (1 - ease) * 18);
    ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.45 * ease);
    ui.panel(x, y, w, h, { accent: c, solid: true, alpha: ease });
    // header
    const portrait = this.sc.engine.art.portrait(`p_robot_${r}`);
    if (portrait) {
      ui.rect(x + 9, y + 9, 50, 50, c, 0.6);
      ui.image(portrait.image, x + 10, y + 10);
    }
    ui.icon(`i_role_${r}`, x + 68, y + 10);
    ui.text(ROLE_LABEL[r].toUpperCase(), x + 88, y + 10, { font: 'big', color: c, shadow: true });
    ui.text(info.you, x + 68, y + 36, { font: 'body', color: '#a9b4c9', maxWidth: w - 76 });
    // rows
    let ry = y + 66;
    const rowsDef: [string, string][] = [
      ['ROBOT', info.robot],
      ['ABILITY', info.ability],
      ['TRADEOFF', info.tradeoff],
      ['OBJECTIVE', earlyObjective(r)],
    ];
    for (const [label, text] of rowsDef) {
      ui.rect(x + 8, ry - 2, w - 16, 1, '#2fb7d6', 0.18);
      ui.text(label, x + 10, ry + 2, { font: 'small', color: label === 'TRADEOFF' ? '#ffb85c' : c });
      const l = ui.layout(text, 'body', w - 82);
      ui.drawLayout(l, x + 70, ry);
      ry += Math.max(14, l.lines * 11 + 4);
    }
    // question + buttons
    ui.text('Lock in this role?', x + w / 2, y + h - 36, { font: 'body', align: 'center', color: '#f2f5fb' });
    const labels = ['Lock in', 'Back'];
    this.btn = [];
    const bw = 76, gap = 14;
    const bx0 = Math.round(x + w / 2 - bw - gap / 2);
    labels.forEach((lab, i) => {
      const bx = bx0 + i * (bw + gap), by = y + h - 22;
      const on = this.idx === i;
      ui.rect(bx, by, bw, 15, on ? (i === 0 ? c : '#5b6378') : '#1b2448', on ? 0.9 : 0.8);
      ui.frame(bx, by, bw, 15, on ? '#f2f5fb' : '#5b6378');
      ui.text(lab, bx + bw / 2, by + 4, { font: 'body', align: 'center', color: on ? '#0b0e1f' : '#d6dde9' });
      if (on) ui.cursor(bx - 3, by + 4, c);
      this.btn.push({ x: bx, y: by, w: bw, h: 15 });
    });
  }
}

/** "Robot skills" brief after naming: abilities by unlock level + the tradeoff. Any confirm closes it. */
class SkillBriefModal implements Modal {
  readonly id = 'robot_brief';
  closed = false;
  blocking = true;
  private t = 0;

  constructor(private sc: PhoenixScene, private role: Role) {}

  options(): string[] {
    return ['OK'];
  }
  choose(): boolean {
    this.closed = true;
    return true;
  }
  advance(): void {
    this.closed = true;
  }

  update(dt: number, ui: UI): void {
    this.t += dt;
    const inp = ui.input;
    if (this.t > 0.25 && (inp.pressed('confirm') || inp.pressed('interact') || inp.pressed('cancel') || inp.pointer.pressed)) {
      inp.consume('confirm', 'interact', 'cancel');
      ui.sfx('ui_close');
      this.closed = true;
    }
  }

  draw(ui: UI): void {
    const r = this.role;
    const c = ROLE_COLOR[r];
    const s = gs();
    const abil = ABILITIES.filter((a) => a.owner === 'robot' && a.role === r).sort((a, b) => a.unlockLevel - b.unlockLevel);
    const k = Math.min(1, this.t / 0.14);
    const w = Math.min(ui.w - 20, 320);
    const h = 40 + abil.length * 24 + 34;
    const x = Math.round(ui.w / 2 - w / 2);
    const y = Math.round(ui.h / 2 - h / 2 + (1 - k) * 14);
    ui.panel(x, y, w, h, { accent: c, solid: true, title: 'Robot skills' });
    ui.text(`${s.robot.name.toUpperCase()}`, x + 10, y + 10, { font: 'big', color: c, shadow: true });
    ui.text(`${ROLE_LABEL[r]} robot • Level ${s.robot.level}`, x + w - 10, y + 16, { font: 'small', align: 'right', color: '#a9b4c9' });
    let ry = y + 38;
    for (const a of abil) {
      const unlocked = a.unlockLevel <= s.robot.level;
      ui.icon(this.sc.engine.art.icon(a.icon) ? a.icon : `i_role_${r}`, x + 10, ry);
      ui.text(a.name, x + 30, ry, { font: 'body', color: unlocked ? '#f2f5fb' : '#7a849c' });
      ui.text(unlocked ? 'READY' : `LV ${a.unlockLevel}`, x + w - 10, ry + 1, { font: 'small', align: 'right', color: unlocked ? '#a6e07a' : '#7a849c' });
      ui.text(a.desc, x + 30, ry + 11, { font: 'small', color: '#a9b4c9', maxWidth: w - 44 });
      ry += 24;
    }
    ui.rect(x + 8, ry, w - 16, 1, '#ffb85c', 0.3);
    ui.text(`Tradeoff: ${INFO[r].tradeoff}`, x + 10, ry + 5, { font: 'small', color: '#ffb85c', maxWidth: w - 20 });
    const a = 0.5 + 0.5 * Math.sin(this.t * 4);
    ui.text('▼', x + w - 12, y + h - 10, { font: 'body', color: c, alpha: a });
    void this.sc;
  }
}

export function install(engine: Engine): void {
  engine.register('phoenix', (e) => new PhoenixScene(e));
}
