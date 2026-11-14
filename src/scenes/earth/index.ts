// Earth: Cape Meridian, the Space Force Academy at golden hour by the sea.
//  (a) Graduation: the class in dress uniforms before the stage, Admiral Kade's speech, your name is called, you walk
//      up and salute, applause, the cap toss and confetti.
//  (b) An hour later: free roam in the courtyard (cadet blues), classmates with one line each.
//  (c) The family goodbye at the shuttle field: Dana, Teo, Pip and Biscuit, staged hugs, Pip's radio.
//  (d) The officer gives the plan: The Phoenix -> Nova Galactica -> the Delta Centauri.
//  (e) Board The Phoenix on pad 3: takeoff cutscene (rumble, thrusters, camera tilt, fade) -> phoenix.
// Outfit: dress_uniform during the ceremony only; cadet from the courtyard on (and on The Phoenix).
// Resumes by flags: earth_grad -> courtyard, earth_family -> field, earth_plan -> by the pad.

import {
  ambience, banner, camPan, camZoom, confirm, ease, fadeIn, fadeOut, flash, fxRandom, getEngine, say, sfx, shake, tween, walkTo,
  type Actor, type Co, type Engine, type EmitterHandle, type SpeakerDef, type UI,
} from '@/engine';
import type { CharacterOpts } from '@/contracts/art';
import { EARTH_CROWD, getBeat, type Beat, type Line } from '@/data/story';
import { GameScene, addItem, emitChange, gs, hasItem, isFlag, log, setFlag, setObjective, sfxSafe } from '@/game';
import { GATE_GUARD, HONOR_GUARD, OFFICER_LOOK, classmateLook, guestLook } from './cast';
import { P, buildMap } from './map';
import {
  CAPE_CONTROL, CAP_TOSS_LINE, CHEERS, CLASSMATES, FAMILY_AFTER, KADE_COURTYARD, MORENO_RADIO, OFFICER_AFTER, OFFICER_EARLY,
  SHUTTLE_EARLY, SHUTTLE_NO_FAMILY, TIME_SKIP, dur, fw, playBeat,
} from './story';

const OBJ_FAMILY = 'Find your family by the {c:amber}shuttle field{/c}';
const OBJ_OFFICER = 'Report to the {c:amber}officer{/c} on the launch pad';
const OBJ_BOARD = 'Board {c:amber}The Phoenix{/c} on pad 3';

type Stage = 'ceremony' | 'courtyard' | 'field' | 'pad';

function stageFromFlags(): Stage {
  if (isFlag('earth_plan')) return 'pad';
  if (isFlag('earth_family')) return 'field';
  if (isFlag('earth_grad')) return 'courtyard';
  return 'ceremony';
}

function lineText(l: Line): string {
  return Array.isArray(l.t) ? l.t.join(' ') : l.t;
}

function isLine(n: Beat[number]): n is Line {
  return !!n && typeof n === 'object' && 's' in n && 't' in n;
}

export class EarthScene extends GameScene {
  private sprites = new Set<string>();
  private ceremonyCast: Actor[] = [];
  private guests: Actor[] = [];
  private caps: Actor[] = [];
  private shuttle: Actor | null = null;
  private engineLight: ReturnType<GameScene['renderer']['allocLight']> = null;
  private engineGlow = 0;
  private emitters: EmitterHandle[] = [];
  private basePitch = 48;
  private t = 0;
  private cheerT = 0;
  private familyRunning = false;
  private departing = false;

  constructor(e: Engine) {
    super(e, 'earth');
  }

  private has(id: string): boolean {
    return this.sprites.has(id);
  }

  // ───────────────────────────── setup ─────────────────────────────

  protected override setup(params: unknown): void {
    void params;
    this.sprites = new Set(this.engine.art.listSprites());
    const def = buildMap();
    this.decorate(def);
    this.loadGameMap(def);
    this.basePitch = this.camera.pitch;
    const s = gs();
    const stage = stageFromFlags();
    if (s.player.outfit !== 'suit') s.player.outfit = stage === 'ceremony' ? 'dress_uniform' : 'cadet';
    emitChange();
    this.showHud = false;
    this.spawnParty(stage === 'ceremony' ? 'start' : stage === 'courtyard' ? 'courtyard' : stage === 'field' ? 'field' : 'pad');
    this.spawnShuttle();
    this.spawnStageProps();
    this.spawnFamily(stage === 'ceremony');
    this.spawnFieldCrew();
    this.spawnKade(stage === 'ceremony');
    if (stage === 'ceremony') this.spawnCeremony();
    else this.spawnCourtyard();
    this.addInteractable({ id: 'shuttle', x: P.hatch.x, z: P.hatch.z, radius: 1.7, label: 'Board The Phoenix', handler: () => this.board() });
    this.addTrigger({
      id: 'field_banner', rect: [31.6, 1, 45, 13], once: true,
      onEnter: () => {
        if (isFlag('earth_grad') && !this.inCutscene) this.ui.banner('Shuttle Field', 'Pad 3  •  The Phoenix', 3);
      },
    });
    this.addTrigger({
      id: 'family_meet', rect: [31.4, 7.2, 33.4, 12.8],
      onEnter: () => {
        if (!isFlag('earth_grad') || isFlag('earth_family') || this.familyRunning || this.inCutscene) return;
        this.cutscene(this.family('pip'), 'family');
      },
    });
    // ambient life: glints on the sea, spray over the fountain
    this.emitters.push(this.particles.emitter('sparkles', { rate: 7, at: () => ({ x: fxRandom() * 46, y: 0.05, z: 17.2 + fxRandom() * 3.6 }), radius: 0.1, color: '#ffe2a8' }));
    this.emitters.push(this.particles.emitter('sparkles', { rate: 3, at: { x: P.fountain.x, y: 1.3, z: P.fountain.z }, radius: 0.4, color: '#c8f8ff' }));
    if (stage === 'ceremony') this.cutscene(this.ceremony(), 'graduation');
    else {
      setObjective(stage === 'courtyard' ? OBJ_FAMILY : stage === 'field' ? OBJ_OFFICER : OBJ_BOARD);
      if (stage === 'pad') for (const id of ['dana', 'teo', 'pip']) this.actor(id)?.play('wave_down');
      this.run(this.resumeBanner(stage), 'resume-banner');
    }
  }

  private *resumeBanner(stage: Stage): Co {
    yield* fw(0.5);
    if (stage === 'courtyard') yield* banner('Academy Courtyard', 'Cape Meridian');
    else yield* banner('Shuttle Field', 'Pad 3  •  The Phoenix');
  }

  /** Optional art: the banner backdrop on the hall facade (geometry fallback until the sprite exists). */
  private decorate(def: ReturnType<typeof buildMap>): void {
    const props = def.props ?? (def.props = []);
    if (!this.has('prop_banner_spaceforce')) {
      props.push({ type: 'box', x: P.kade.x, z: 1.16, w: 2.2, d: 0.05, h: 2.1, y: 0.95, color: '#26346a', cast: false, collide: false });
      props.push({ type: 'box', x: P.kade.x, z: 1.2, w: 2.2, d: 0.05, h: 0.08, y: 0.95, color: '#d9a43a', cast: false, collide: false });
      props.push({ type: 'box', x: P.kade.x, z: 1.2, w: 0.5, d: 0.05, h: 0.5, y: 1.9, color: '#ffb85c', glow: 0.5, cast: false, collide: false });
    }
  }

  private propActor(id: string, sprite: string, x: number, z: number, radius = 0.3, solid = true): Actor | null {
    if (!this.has(sprite)) return null;
    return this.addActor({ id, sprite, x, z, solid, radius, mode: 'walk', behavior: { type: 'idle', facing: 'down' } });
  }

  private spawnStageProps(): void {
    this.propActor('podium', 'prop_podium', P.podium.x, P.podium.z, 0.35);
    this.propActor('flag_w', 'prop_flag_spaceforce', 3.6, 2.3, 0.2);
    this.propActor('flag_e', 'prop_flag_spaceforce', 13.5, 2.3, 0.2);
    this.propActor('banner', 'prop_banner_spaceforce', P.kade.x, 1.45, 0.2, false);
    if (this.has('prop_stage')) this.propActor('stage_deco', 'prop_stage', 5.4, 2.2, 0.3, false);
  }

  private spawnShuttle(): void {
    const s = this.addActor({ id: 'phoenix_shuttle', sprite: 'prop_shuttle_phoenix', x: P.shuttle.x, z: P.shuttle.z, solid: false, radius: 0.4, mode: 'fly', hover: 0, bob: 0, behavior: null as never });
    s.behavior = null;
    this.shuttle = s;
    this.engineLight = this.renderer.allocLight(P.shuttle.x - 3, 0.8, P.shuttle.z + 0.3, '#ff9a4a', 0, 7);
  }

  private spawnKade(ceremony: boolean): void {
    const at = ceremony ? P.kade : P.kadeCourtyard;
    this.addNpc({
      id: 'kade', sprite: 'npc_kade', x: at.x, z: at.z, facing: 'down', name: 'Adm. Kade', nameColor: '#ffe2a8',
      behavior: { type: 'idle', facing: 'down' }, talk: () => this.talkKade(),
    });
  }

  private spawnFamily(ceremony: boolean): void {
    const z = P.audienceZ;
    const pos = ceremony
      ? { dana: { x: 11.4, z }, teo: { x: 12.4, z: z + 0.1 }, pip: { x: 10.6, z: z + 0.2 }, biscuit: { x: 13.3, z: z + 0.3 } }
      : { dana: P.dana, teo: P.teo, pip: P.pip, biscuit: P.biscuit };
    const face = ceremony ? 'up' : 'left';
    this.addNpc({ id: 'dana', sprite: 'npc_dana', x: pos.dana.x, z: pos.dana.z, facing: face, name: 'Mom', nameColor: '#ffc08a', behavior: { type: 'idle', facing: face }, talk: () => this.family('dana') });
    this.addNpc({ id: 'teo', sprite: 'npc_teo', x: pos.teo.x, z: pos.teo.z, facing: face, name: 'Dad', nameColor: '#a6e07a', behavior: { type: 'idle', facing: face }, talk: () => this.family('teo') });
    this.addNpc({ id: 'pip', sprite: 'npc_pip', x: pos.pip.x, z: pos.pip.z, facing: face, name: 'Pip', nameColor: '#ffe2a8', behavior: { type: 'idle', facing: face }, talk: () => this.family('pip') });
    if (this.has('npc_biscuit')) {
      this.addNpc({
        id: 'biscuit', sprite: 'npc_biscuit', x: pos.biscuit.x, z: pos.biscuit.z, facing: 'left', name: 'Biscuit', nameColor: '#ffc08a', radius: 0.25,
        behavior: ceremony ? { type: 'idle', facing: 'up' } : { type: 'wander', radius: 0.7, pause: [1, 2.5] }, talk: () => this.petBiscuit(), talkLabel: 'Pet',
      });
    }
  }

  private spawnFieldCrew(): void {
    this.addNpc({
      id: 'officer', sprite: { character: OFFICER_LOOK }, x: P.officer.x, z: P.officer.z, facing: 'left', name: 'Lt. Cmdr. Hale', nameColor: '#ffe2a8',
      behavior: { type: 'idle', facing: 'left' }, talk: () => this.officer(),
    });
    const guard = EARTH_CROWD.find((n) => isLine(n) && n.s === 'guard') as Line | undefined;
    this.addNpc({
      id: 'gate_guard', sprite: { character: GATE_GUARD }, x: 30.4, z: 7.3, facing: 'down', name: 'Pad Marshal', nameColor: '#a9b4c9',
      behavior: { type: 'idle', facing: 'down' }, talk: () => this.oneLiner('Pad Marshal', GATE_GUARD, guard ? lineText(guard) : 'Shuttle pad is that way. Gentle walk.', 'low'),
    });
  }

  /** The class in formation before the stage, the stands behind them, honor guards on the stage. */
  private spawnCeremony(): void {
    let i = 0;
    for (let r = 0; r < P.formation.rows.length; r++) {
      for (let c = 0; c < P.formation.cols.length; c++) {
        const x = P.formation.cols[c], z = P.formation.rows[r];
        if (Math.abs(x - P.playerSlot.x) < 0.1 && Math.abs(z - P.playerSlot.z) < 0.1) continue;
        const a = this.addActor({ id: `grad${i}`, sprite: { character: classmateLook(i, true) }, x, z, facing: 'up', solid: true, radius: 0.3, behavior: { type: 'idle', facing: 'up' } });
        this.ceremonyCast.push(a);
        i++;
      }
    }
    const gx = [3.4, 4.6, 5.8, 7.0, 14.2, 15.0];
    gx.forEach((x, k) => {
      const a = this.addActor({ id: `guest${k}`, sprite: { character: guestLook(k) }, x, z: P.audienceZ + (k % 2) * 0.25, facing: 'up', solid: true, radius: 0.3, behavior: { type: 'idle', facing: 'up' } });
      this.ceremonyCast.push(a);
      this.guests.push(a);
    });
    for (const x of [5.2, 12.2]) {
      this.ceremonyCast.push(this.addActor({ id: `honor${x}`, sprite: { character: HONOR_GUARD }, x, z: 2.45, facing: 'down', solid: true, radius: 0.3, behavior: { type: 'idle', facing: 'down' } }));
    }
  }

  /** After the ceremony: classmates and guests mingling in the courtyard. */
  private spawnCourtyard(): void {
    const spots: [number, number][] = [[20.6, 6.4], [21.4, 9.4], [26.2, 6], [26.8, 9.2], [19.4, 8.2], [28.2, 7.6]];
    CLASSMATES.forEach((c, k) => {
      const [x, z] = spots[k % spots.length];
      const look = classmateLook(k + 2, false);
      this.addNpc({
        id: `classmate${k}`, sprite: { character: look }, x, z, facing: k % 2 ? 'left' : 'right', name: c.name.replace('Cadet ', ''), nameColor: '#a9b4c9',
        behavior: k % 3 === 0 ? { type: 'idle', facing: k % 2 ? 'left' : 'right' } : { type: 'wander', radius: 1.1, pause: [1.5, 4] },
        talk: () => this.oneLiner(c.name, look, c.line),
      });
    });
    // the crowd lines (EARTH_CROWD) on guests and graduates, the guard's goes to the pad marshal
    const crowd = EARTH_CROWD.filter((n): n is Line => isLine(n) && n.s !== 'guard');
    const where: [number, number][] = [[25.4, 3.4], [22.4, 11.6], [18.8, 3.6], [29, 9.8], [24.6, 11.8]];
    crowd.forEach((l, k) => {
      const name = l.name ?? 'Guest';
      const look = /cadet|graduate/i.test(name) ? classmateLook(k + 7, false) : /sibling/i.test(name) ? guestLook(3) : guestLook(k);
      const [x, z] = where[k % where.length];
      this.addNpc({
        id: `crowd${k}`, sprite: { character: look }, x, z, facing: 'down', name: name, nameColor: '#8d8a9c',
        behavior: { type: 'wander', radius: 0.8, pause: [2, 5] }, talk: () => this.oneLiner(name, look, lineText(l)),
      });
    });
  }

  protected override teardown(): void {
    for (const e of this.emitters) e.stop();
    this.emitters = [];
    if (this.engineLight) this.renderer.releaseLight(this.engineLight);
    this.engineLight = null;
  }

  // ───────────────────────────── per tick ─────────────────────────────

  protected override tick(dt: number): void {
    this.t += dt;
    if (this.cheerT > 0) this.cheerT -= dt;
    const sh = this.shuttle;
    if (this.engineLight && sh) {
      this.engineLight.position.set(sh.x - 2.9, sh.hover + 0.7, sh.z + 0.3);
      const flicker = this.engineGlow > 0 ? 0.85 + 0.15 * Math.sin(this.t * 37) * Math.sin(this.t * 11) : 0;
      this.engineLight.intensity = this.engineGlow * flicker;
    }
  }

  // ───────────────────────────── helpers ─────────────────────────────

  private oneLiner(name: string, look: CharacterOpts, text: string, voice: SpeakerDef['voice'] = 'default'): Co {
    const sp: SpeakerDef = { name, character: look, voice, pitch: 1, color: '#a9b4c9' };
    return (function* (): Co {
      yield* say(sp, text);
    })();
  }

  /** Walk an actor somewhere; far away (or blocked) it fades and places instead, so nothing ever hangs. */
  private *go(a: Actor, x: number, z: number, timeout = 4): Co {
    const far = Math.hypot(a.x - x, a.z - z) > 7;
    if (!far && !getEngine().fast) {
      const ok = yield* walkTo(a, x, z, { timeout });
      if (ok) return;
    }
    if (a === this.player && far && !getEngine().fast) {
      yield* fadeOut(0.3);
      a.place(x, z);
      this.camera.lookAt(x, z, true);
      yield* fadeIn(0.3);
    } else a.place(x, z);
  }

  private restoreCamera(): void {
    this.camera.follow = this.player;
    this.camera.pitch = this.basePitch;
    this.camera.lookY = 0.6;
    this.camera.zoomTo(1, dur(0.6));
  }

  private *hearts(a: Actor, b: Actor, color = '#ff8fb1'): Co {
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    this.particles.burst('sparkles', mx, 1.2, mz, 12, { radius: 0.35, color });
    this.particles.burst('sparkles', mx, 1.5, mz, 6, { radius: 0.2, color: '#ffe2a8' });
    a.flash('#ffe2a8', 0.15);
    b.flash('#ffe2a8', 0.15);
    sfxSafe('heal', { volume: 0.45 });
    yield* fw(0.45);
  }

  /** A staged hug: step in beside them, face each other, a warm squeeze. */
  private *hug(a: Actor | null | undefined): Co {
    const p = this.player;
    if (!a || !p) return;
    const side = a.x >= p.x ? -1 : 1;
    yield* this.go(p, a.x + side * 0.72, a.z + 0.05, 2.5);
    p.face(a);
    a.face(p);
    yield* this.hearts(p, a);
  }

  // ───────────────────────────── (a) graduation ─────────────────────────────

  private *ceremony(): Co {
    const cam = this.camera;
    const p = this.player!;
    ambience('crowd');
    this.familyRunning = false;
    // open on the sea, then tilt up over the promenade to the stage
    cam.follow = null;
    cam.lookAt(9, 16.2, true);
    cam.pitch = 32;
    cam.zoomTo(1.2, 0);
    yield* banner('Cape Meridian', 'Space Force Academy  •  Graduation Day', { dur: 3.6 });
    yield* fw(1.0);
    yield* tween(dur(3.4), (k) => {
      cam.x = 9 + (8.8 - 9) * k;
      cam.z = 16.2 + (5.6 - 16.2) * k;
      cam.pitch = 32 + (this.basePitch - 32) * k;
    }, ease.inOut);
    cam.zoomTo(0.9, dur(1.2));
    const beat = getBeat('earth_graduation');
    const nameIdx = beat.findIndex((n) => isLine(n) && n.s === 'kade' && lineText(n).includes('{player}'));
    const before = nameIdx >= 0 ? beat.slice(0, nameIdx) : beat;
    const nameCall = nameIdx >= 0 ? beat.slice(nameIdx, nameIdx + 1) : [];
    const after = nameIdx >= 0 ? beat.slice(nameIdx + 1) : [];
    let closeUp = false;
    yield* playBeat(before, {
      beforeLine: (l) => {
        if (l.s !== 'kade' || closeUp) return;
        closeUp = true;
        return (function* (this: EarthScene): Co {
          yield* camPan(P.kade.x, P.kade.z + 2.4, 1.1);
          yield* camZoom(0.72, 0.8);
        }).call(this);
      },
    });
    // the name: the camera finds you in the front row
    yield* camPan(p.x, p.z + 0.6, 0.9);
    yield* camZoom(0.62, 0.5);
    let walked = false;
    const walkUp = function* (this: EarthScene): Co {
      if (walked) return;
      walked = true;
      sfxSafe('applause');
      this.cheerT = 3;
      for (const g of this.guests) g.play('wave_down');
      this.camera.follow = p;
      yield* camZoom(0.7, 0.6);
      yield* this.go(p, P.playerSlot.x, P.stepsBottom.z, 2);
      yield* this.go(p, P.stepsBottom.x, 4.4, 2);
      yield* this.go(p, P.onStage.x, P.onStage.z, 2.5);
      p.face('down');
      const k = this.actor('kade');
      k?.face(p);
      this.camera.follow = null;
      yield* camPan((P.kade.x + P.onStage.x) / 2, P.onStage.z + 1.3, 0.7);
      yield* camZoom(0.62, 0.5);
    }.bind(this);
    yield* playBeat(nameCall);
    yield* playBeat(after, {
      cue: (name, arg) => (name === 'sfx' && arg === 'applause' ? walkUp() : undefined),
      beforeChoice: function* (this: EarthScene): Co {
        yield* walkUp();
        p.face('down');
        p.play('salute_down', { then: 'hold' });
        sfxSafe('ui_confirm', { volume: 0.5 });
        yield* fw(0.4);
      }.bind(this),
      afterChoice: (key) => {
        if (key !== 'grad_salute') return;
        this.particles.burst('sparkles', p.x, 1.8, p.z, 10, { radius: 0.4, color: '#ffe2a8' });
        return shake(0.03, 0.3);
      },
    });
    if (!walked) yield* walkUp();
    p.play(null);
    // the cap toss
    yield* say('kade', CAP_TOSS_LINE);
    yield* this.capToss();
    yield* this.timeSkip();
  }

  private *capToss(): Co {
    const cam = this.camera;
    yield* camPan(8.6, 7.4, 0.8);
    yield* camZoom(1.05, 0.6);
    yield* fw(0.2);
    sfxSafe('crowd_cheer');
    sfxSafe('applause', { volume: 0.7 });
    this.cheerT = 4;
    yield* shake(0.06, 0.6);
    yield* flash('#fff4d8', 0.18);
    const heads = [...this.ceremonyCast.filter((a) => a.id.startsWith('grad')), this.player!];
    const colors = ['#ffe2a8', '#ff8fb1', '#6fe6ff', '#ffffff', '#ffb85c', '#d2b8ff'];
    heads.forEach((a, i) => {
      this.particles.burst('sparks', a.x, 1.6, a.z, 4, { radius: 0.1, color: colors[i % colors.length], speed: 1.2 });
      if (this.has('prop_mortarboard')) {
        const cap = this.addActor({ id: `cap${i}`, sprite: 'prop_mortarboard', x: a.x, z: a.z + 0.02, solid: false, radius: 0.1, mode: 'fly', hover: 1.4, bob: 0 });
        cap.behavior = null;
        cap.data.vy = 5.2 + ((i * 37) % 10) / 10;
        cap.data.vx = (((i * 53) % 7) - 3) * 0.12;
        this.caps.push(cap);
      }
    });
    // confetti: drifting snowfall of colors, plus a shower prop if the art exists
    // confetti: colored drifting emitters over the class for a few seconds
    colors.forEach((col, k) => {
      this.emitters.push(this.particles.emitter('snow', { rate: 55, duration: 3.2, at: () => ({ x: 3.5 + fxRandom() * 10.5, y: 3.2 + fxRandom() * 1.2, z: 5.6 + fxRandom() * 4.5 }), radius: 0.2, color: col }));
      this.particles.burst('sparks', 5 + k * 1.4, 2.2, 7.5, 10, { radius: 0.6, color: col, speed: 1.4 });
    });
    const confetti: Actor[] = [];
    if (this.has('prop_confetti')) {
      for (let k = 0; k < 8; k++) {
        const c = this.addActor({ id: `confetti${k}`, sprite: 'prop_confetti', x: 4 + k * 1.4, z: 6.4 + (k % 3) * 1.2, solid: false, radius: 0.1, mode: 'fly', hover: 3.5 + (k % 3) * 0.5, bob: 0 });
        c.behavior = null;
        confetti.push(c);
      }
    }
    // caps fly up and tumble back down
    const T = dur(2.4);
    let t = 0;
    const g = 9;
    while (t < T) {
      const dt = 1 / 60;
      t += dt;
      for (const c of this.caps) {
        c.data.vy = (c.data.vy as number) - g * dt;
        c.hover = Math.max(0.05, c.hover + (c.data.vy as number) * dt);
        c.place(c.x + (c.data.vx as number) * dt, c.z);
      }
      for (const c of confetti) c.hover = Math.max(0.05, c.hover - 1.2 * dt);
      yield null;
    }
    for (const c of confetti) c.remove();
    for (let k = 0; k < 4; k++) this.particles.burst('snow', 8.6 + (k - 2) * 2, 3.6, 8, 14, { radius: 2, color: colors[(k + 2) % colors.length] });
    yield* fw(1.2);
    void cam;
  }

  /** Fade, change into cadet blues, reset the cast to the courtyard. */
  private *timeSkip(): Co {
    const s = gs();
    yield* fadeOut(0.9);
    s.player.outfit = 'cadet';
    emitChange();
    this.refreshLook(false);
    for (const a of this.ceremonyCast) this.removeActor(a);
    for (const c of this.caps) this.removeActor(c);
    this.ceremonyCast = [];
    this.caps = [];
    this.guests = [];
    this.actor('kade')?.place(P.kadeCourtyard.x, P.kadeCourtyard.z);
    this.actor('kade')?.face('down');
    for (const [id, at] of [['dana', P.dana], ['teo', P.teo], ['pip', P.pip], ['biscuit', P.biscuit]] as const) {
      const a = this.actor(id);
      if (!a) continue;
      a.play(null);
      a.place(at.x, at.z);
      a.face('left');
      a.behavior = id === 'biscuit' ? { type: 'wander', radius: 0.7, pause: [1, 2.5] } : { type: 'idle', facing: 'left' };
    }
    this.spawnCourtyard();
    this.player!.play(null);
    this.teleportPlayer(P.courtyard.x, P.courtyard.z, 'right');
    this.restoreCamera();
    this.camera.zoomTo(1, 0);
    this.camera.snap();
    ambience('ocean');
    setFlag('earth_grad');
    log('story', 'Graduated from the Space Force Academy at Cape Meridian.');
    setObjective(OBJ_FAMILY);
    gs().location = { scene: 'earth', spawn: 'courtyard' };
    yield* fw(0.4);
    yield* fadeIn(0.9);
    yield* say(null, TIME_SKIP);
    yield* banner('Academy Courtyard', 'Cape Meridian');
  }

  // ───────────────────────────── (b) courtyard ─────────────────────────────

  private *talkKade(): Co {
    if (!isFlag('earth_grad')) return;
    yield* say('kade', isFlag('earth_plan') ? KADE_COURTYARD.after : KADE_COURTYARD.before);
  }

  private *petBiscuit(): Co {
    const b = this.actor('biscuit');
    sfxSafe('dog_bark');
    if (b && this.player) yield* this.hearts(this.player, b, '#ffc08a');
    yield* say(null, isFlag('earth_family') ? 'Biscuit sits on your boot, very deliberately, so you cannot leave.' : 'Biscuit wags so hard his whole back half joins in.');
  }

  // ───────────────────────────── (c) family goodbye ─────────────────────────────

  private *family(who: 'dana' | 'teo' | 'pip'): Co {
    if (!isFlag('earth_grad') || this.familyRunning) return;
    if (isFlag('earth_family')) {
      yield* say(who, FAMILY_AFTER[who]);
      return;
    }
    this.familyRunning = true;
    const p = this.player!;
    const dana = this.actor('dana'), teo = this.actor('teo'), pip = this.actor('pip'), biscuit = this.actor('biscuit');
    const fam = [dana, teo, pip].filter((a): a is Actor => !!a);
    // meet them at the field gate
    yield* this.go(p, P.dana.x - 1.3, P.dana.z + 0.4, 5);
    for (const a of fam) a.face(p);
    p.face('right');
    this.camera.follow = null;
    yield* camPan(P.dana.x - 0.2, P.dana.z + 1.2, 0.8);
    yield* camZoom(0.66, 0.6);
    const targets: (Actor | null | undefined)[] = [dana, teo, pip, biscuit ?? pip];
    yield* playBeat(getBeat('earth_family_goodbye'), {
      beforeLine: (l) => {
        const txt = lineText(l);
        if (l.s === null && /Biscuit/.test(txt) && biscuit) {
          return (function* (this: EarthScene): Co {
            biscuit.behavior = null;
            sfxSafe('dog_bark');
            yield* this.go(biscuit, p.x + 0.55, p.z + 0.35, 1.6);
            biscuit.face(p);
            yield* this.hearts(p, biscuit, '#ffc08a');
          }).call(this);
        }
        if (l.s === 'pip' && /something|hand/i.test(txt) && pip) {
          return (function* (this: EarthScene): Co {
            yield* this.go(pip, p.x + 0.7, p.z + 0.1, 1.6);
            pip.face(p);
            p.face(pip);
          }).call(this);
        }
        if (l.s && l.s !== 'player') {
          const a = this.actor(l.s);
          if (a) a.face(p);
        }
        return;
      },
      afterChoice: (key, i) => {
        if (key === 'goodbye_first') return this.hug(targets[i] ?? pip);
        if (key === 'pip_promise') return this.hug(pip);
        return;
      },
      cue: (name, arg) => {
        if (name === 'give' && arg === 'radio_half') {
          if (!hasItem('radio_half')) addItem('radio_half');
          if (pip) this.particles.burst('sparkles', p.x, 1.1, p.z, 10, { radius: 0.3, color: '#ffe2a8' });
          return true;
        }
        return false;
      },
    });
    if (!hasItem('radio_half')) addItem('radio_half');
    // one last group hug
    yield* camZoom(0.6, 0.4);
    const ring: [number, number][] = [[0.75, -0.15], [0.55, 0.55], [-0.1, 0.7]];
    yield* fw(0.2);
    fam.forEach((a, k) => a.place(p.x + ring[k][0], p.z + ring[k][1]));
    for (const a of fam) a.face(p);
    if (biscuit) biscuit.place(p.x - 0.6, p.z + 0.5);
    this.particles.burst('puff', p.x, 0.2, p.z, 6, { radius: 0.8 });
    yield* this.hearts(p, fam[0] ?? p);
    yield* fw(0.6);
    fam.forEach((a, k) => a.place([P.dana, P.teo, P.pip][k].x, [P.dana, P.teo, P.pip][k].z));
    if (biscuit) {
      biscuit.place(P.biscuit.x, P.biscuit.z);
      biscuit.behavior = { type: 'wander', radius: 0.7, pause: [1, 2.5] };
    }
    for (const a of fam) {
      a.face(p);
      a.play('wave_down');
    }
    setFlag('earth_family');
    log('story', 'Said goodbye at the shuttle field. Pip gave you one half of a pair of old handheld radios.');
    setObjective(OBJ_OFFICER);
    // the officer waves you over
    const off = this.actor('officer');
    if (off) {
      off.face(p);
      this.particles.burst('sparkles', off.x, 1.9, off.z, 6, { radius: 0.2, color: '#ffe2a8' });
    }
    this.restoreCamera();
    this.familyRunning = false;
  }

  // ───────────────────────────── (d) the plan ─────────────────────────────

  private *officer(): Co {
    if (!isFlag('earth_family')) {
      yield* say('officer', OFFICER_EARLY);
      return;
    }
    if (isFlag('earth_plan')) {
      yield* say('officer', OFFICER_AFTER);
      return;
    }
    const p = this.player!;
    const off = this.actor('officer');
    if (off) {
      yield* this.go(p, off.x - 1.1, off.z + 0.2, 4);
      p.face(off);
      off.face(p);
    }
    this.camera.follow = null;
    yield* camPan(P.officer.x - 0.5, P.officer.z + 1.4, 0.6);
    yield* camZoom(0.7, 0.5);
    yield* playBeat(getBeat('earth_officer_plan'));
    setFlag('earth_plan');
    log('story', 'Orders: The Phoenix to Nova Galactica, then the Delta Centauri for the first colonization tour.');
    // camera moment: The Phoenix on the pad
    if (off) off.face('right');
    yield* camPan(P.shuttle.x, P.shuttle.z + 2.4, 1.3);
    yield* camZoom(0.95, 0.6);
    this.engineGlow = 1.5;
    if (this.shuttle) this.particles.burst('smoke', this.shuttle.x - 2.8, 0.4, this.shuttle.z + 0.3, 8, { radius: 0.5 });
    sfxSafe('thrusters', { volume: 0.35 });
    yield* banner('The Phoenix', 'Pad 3  •  Lift at dusk');
    yield* fw(1.6);
    this.engineGlow = 0;
    setObjective(OBJ_BOARD);
    this.restoreCamera();
    yield* fw(0.4);
  }

  // ───────────────────────────── (e) boarding and takeoff ─────────────────────────────

  private *board(): Co {
    if (this.departing) return;
    if (!isFlag('earth_plan')) {
      yield* say(null, isFlag('earth_family') ? SHUTTLE_EARLY : SHUTTLE_NO_FAMILY);
      return;
    }
    const ok = yield* confirm('Board The Phoenix?', { yes: 'Board', no: 'Not yet', accent: '#ffb85c' });
    if (!ok) return;
    this.departing = true;
    yield* this.takeoff();
  }

  private *takeoff(): Co {
    const p = this.player!;
    const sh = this.shuttle;
    const cam = this.camera;
    setObjective(null);
    yield* this.go(p, P.hatch.x, P.hatch.z + 0.3, 3);
    p.face('up');
    sfxSafe('door_open');
    yield* fw(0.3);
    yield* fadeOut(0.4);
    p.hide();
    if (this.follower) this.follower.paused = true;
    for (const id of ['dana', 'teo', 'pip']) {
      const a = this.actor(id);
      if (a) {
        a.face('right');
        a.play('wave_down');
      }
    }
    cam.follow = null;
    cam.clamp = false;
    cam.lookAt(P.shuttle.x - 1, P.shuttle.z + 1.6, true);
    cam.pitch = 40;
    cam.zoomTo(0.9, 0);
    yield* fadeIn(0.6);
    yield* say(CAPE_CONTROL, 'Phoenix, Cape Control. Pad three is clear, winds calm. You are go for lift.');
    yield* say(MORENO_RADIO, 'Copy, Cape. Phoenix lifting. Passengers, hold on to something you like.');
    // ignition: rumble builds, the engines light, smoke rolls across the pad
    sfxSafe('thrusters');
    if (sh) {
      this.emitters.push(this.particles.emitter('smoke', { rate: 34, at: () => ({ x: sh.x - 2.4 + fxRandom() * 2, y: 0.2 + sh.hover * 0.2, z: sh.z + 0.4 }), radius: 1.2 }));
      this.emitters.push(this.particles.emitter('sparks', { rate: 70, at: () => ({ x: sh.x - 2.9, y: sh.hover + 0.5, z: sh.z + 0.25 }), radius: 0.3, color: '#ffb85c' }));
    }
    const baseX = sh ? sh.x : 0;
    yield* tween(dur(1.8), (k) => {
      this.engineGlow = 1 + k * 5;
      cam.shake(0.02 + k * 0.07, 0.2);
      if (sh) sh.place(baseX + Math.sin(k * 90) * 0.02, sh.z);
    }, ease.linear);
    // lift
    sfxSafe('takeoff');
    yield* flash('#ffe2a8', 0.12);
    if (sh) for (let k = 0; k < 5; k++) this.particles.burst('puff', sh.x - 4 + k * 2, 0.15, sh.z + 0.6, 6, { radius: 0.8 });
    sfxSafe('dog_bark');
    const pip = this.actor('pip');
    if (pip) {
      pip.play(null);
      pip.behavior = null;
      pip.walkTo(pip.x + 1.6, pip.z - 0.4);
    }
    const x0 = sh ? sh.x : 0, z0 = cam.z;
    yield* tween(dur(2.0), (k) => {
      if (sh) sh.hover = 3.2 * k;
      cam.shake(0.1 * (1 - k * 0.5), 0.2);
      cam.lookY = 0.6 + (sh ? sh.hover : 0) * 0.85;
      cam.pitch = 40 - 8 * k;
    }, ease.in);
    // climb away over the sea: the camera tilts up to follow it into the gold sky
    yield* tween(dur(2.6), (k) => {
      if (sh) {
        sh.hover = 3.2 + 15 * k * k;
        sh.place(x0 + 10 * k * k, sh.z);
      }
      cam.lookY = 0.6 + (sh ? Math.min(sh.hover, 9) : 0) * 0.85;
      cam.pitch = 32 - 10 * k;
      cam.zoomTo(0.9 + 0.35 * k, 0);
      cam.x = x0 - 1 + 4 * k;
      cam.z = z0;
      this.engineGlow = 6 * (1 - k);
    }, ease.in);
    for (const e of this.emitters) e.stop();
    yield* flash('#fff4e0', 0.3);
    const s = gs();
    s.story.chapter = 'phoenix';
    log('story', 'Lifted off from Cape Meridian aboard The Phoenix.');
    this.engine.goto('phoenix', undefined, { kind: 'fade', duration: 1.4, color: '#fff4e0' });
    yield* fw(2);
  }

  // ───────────────────────────── HUD ─────────────────────────────

  private targetPoint(): { x: number; y: number; z: number } | null {
    if (!isFlag('earth_grad') || this.departing) return null;
    if (!isFlag('earth_family')) {
      const a = this.actor('pip');
      return a ? { x: a.x, y: 1.9, z: a.z } : null;
    }
    if (!isFlag('earth_plan')) {
      const a = this.actor('officer');
      return a ? { x: a.x, y: 2.1, z: a.z } : null;
    }
    return { x: P.hatch.x, y: 2.6, z: P.hatch.z - 0.6 };
  }

  protected override hud(ui: UI): void {
    // crowd cheers floating over the stands
    if (this.cheerT > 0) {
      const a = Math.min(1, this.cheerT);
      this.guests.forEach((g, i) => {
        if ((i + Math.floor(this.t * 1.5)) % 2) return;
        const h = this.toUI(g.x, 2.1 + Math.sin(this.t * 3 + i) * 0.1, g.z);
        if (h) ui.text(CHEERS[i % CHEERS.length], h.x, h.y, { font: 'small', align: 'center', color: '#ffe2a8', alpha: a, shadow: true });
      });
    }
    // objective marker: a bouncing pin over the next person or place, an edge arrow when off-screen
    const tp = !this.inCutscene ? this.targetPoint() : null;
    if (tp) {
      const q = this.toUI(tp.x, tp.y, tp.z);
      if (q) {
        const m = 14;
        const on = q.x > m && q.x < ui.w - m && q.y > m && q.y < ui.h - m;
        const bob = Math.round(Math.abs(Math.sin(this.t * 4)) * 3);
        if (on) {
          ui.text('▼', q.x + 1, q.y - bob + 1, { font: 'body', align: 'center', color: '#3a2410', markup: false });
          ui.text('▼', q.x, q.y - bob, { font: 'body', align: 'center', color: '#ffb85c', markup: false });
        } else {
          const cx = Math.max(m, Math.min(ui.w - m, q.x)), cy = Math.max(m + 30, Math.min(ui.h - m, q.y));
          const glyph = q.x >= ui.w - m ? '▶' : q.x <= m ? '◀' : q.y <= m ? '▲' : '▼';
          ui.text(glyph, cx, cy - 4, { font: 'body', align: 'center', color: '#ffb85c', alpha: 0.6 + 0.4 * Math.sin(this.t * 5), markup: false });
        }
      }
    }
    super.hud(ui);
  }
}

// ───────────────────────────── install + debug ─────────────────────────────

export function install(engine: Engine): void {
  engine.register('earth', (e) => new EarthScene(e));
  engine.registerDebug('earth', {
    /** Warp to an Earth stage with the matching flags: 'ceremony' | 'courtyard' | 'field' | 'pad'. */
    to: (stage: Stage = 'ceremony') => {
      const order: Stage[] = ['ceremony', 'courtyard', 'field', 'pad'];
      const i = Math.max(0, order.indexOf(stage));
      setFlag('earth_grad', i >= 1);
      setFlag('earth_family', i >= 2);
      setFlag('earth_plan', i >= 3);
      if (i >= 2 && !hasItem('radio_half')) addItem('radio_half', 1, { silent: true });
      engine.scenes.warp('earth', { dev: true });
      return stage;
    },
    /** Finish Earth (all flags, the radio) and go to The Phoenix. */
    finish: () => {
      setFlag('earth_grad');
      setFlag('earth_family');
      setFlag('earth_plan');
      if (!hasItem('radio_half')) addItem('radio_half', 1, { silent: true });
      gs().player.outfit = 'cadet';
      emitChange();
      engine.scenes.warp('phoenix', { dev: true });
      return true;
    },
    /** Current Earth progress. */
    status: () => ({ stage: stageFromFlags(), outfit: gs().player.outfit, radio: hasItem('radio_half') }),
  });
}
