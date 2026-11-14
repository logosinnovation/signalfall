// The ending { ending: 'silence' | 'share', skipTo?: 'credits' }. One long cinematic, phase by phase:
//   core (the choice made real at the dais) -> network (the relay net lights world by world) -> montage (voices
//   from the worlds you restored) -> epilogue (your role) -> Pip's radio -> credits -> The End -> title.
// Writes the final state on entry and saves, so Continue resumes post-game free roam aboard the ship.

import {
  WorldScene, camPan, camZoom, fadeIn, fadeOut, flash, jingle, music, sfx, shake, tween, ease, type Actor, type Co, type Engine, type UI,
} from '../../engine';
import { epilogueBeat, getBeat, pipFinalBeat } from '../../data/story';
import { emitChange, gs, log, save, setFlag, spawnPartner, spawnPlayer, spawnRobot } from '../../game';
import { buildFinaleMap, SPOTS } from '../finale/map';
import { ChoirFx } from '../finale/fx';
import { playFinaleBeat, CHOIR_COLOR } from '../finale/lines';
import { CANTOR, canonicalFinaleState, finaleStateReady, partnerRoleOf, pickGates, playerRole } from '../finale/state';
import { NetworkView } from './network';
import { drawCard, drawRoll, montageCards, rollHeight, type MontageCard } from './roll';

export type EndingKind = 'silence' | 'share';
export type EndingPhase = 'core' | 'network' | 'montage' | 'epilogue' | 'pip' | 'credits' | 'end';

export interface EndingParams {
  ending?: EndingKind;
  skipTo?: 'credits';
}

/** The state after the game: ending, completion flag, post-game location (the ship), saved. */
export function writeFinalState(kind: EndingKind): void {
  const s = gs();
  s.story.ending = kind;
  setFlag('finale_reached');
  setFlag('game_complete');
  setFlag(`ending_${kind}`);
  s.story.chapter = 'postgame';
  s.story.objective = 'The sky is open. Go wherever you like.';
  s.story.objectiveTarget = null;
  s.galaxy.current = CANTOR;
  if (!s.galaxy.visited.includes(CANTOR)) s.galaxy.visited.push(CANTOR);
  s.location = { scene: 'ship', spawn: 'bridge' };
  log('story', kind === 'share' ? 'The sky is shared. Humans and the Choir both keep their voice.' : 'The lattice is silent. Every channel in the Reach is open again.');
  save('autosave');
}

export class EndingScene extends WorldScene {
  kind: EndingKind = 'silence';
  phase: EndingPhase = 'core';
  fx: ChoirFx | null = null;
  warden: Actor | null = null;
  net: NetworkView | null = null;
  netT = 0;
  overlay = 0;
  cards: MontageCard[] = [];
  card: MontageCard | null = null;
  cardA = 0;
  rollY = 0;
  endA = 0;
  t = 0;
  /** Debug: jump to the credits at the next phase boundary. */
  skip = false;

  constructor(e: Engine) {
    super(e, 'ending');
  }

  protected override setup(params: unknown): void {
    const p = (params ?? {}) as EndingParams;
    if (!finaleStateReady()) canonicalFinaleState();
    const s = gs();
    this.kind = p.ending === 'share' || p.ending === 'silence' ? p.ending : s.story.ending ?? 'silence';
    writeFinalState(this.kind);
    emitChange();
    const role = playerRole();
    const g = pickGates(role, partnerRoleOf(role), s.robot.level);
    const art = this.engine.art;
    const pick = (id: string, fb: string): string => (art.sprite(id) ? id : fb);
    const L = buildFinaleMap(g.own, g.assist, { lattice: pick('prop_choir_lattice', 'prop_crystal_big'), bloom: pick('prop_choir_bloom', 'prop_crystal_light'), crystal: pick('prop_crystal', 'prop_crystal_small') });
    const tiles = L.map.tiles.map((r) => r.replace(/[CGWXRDKS]/g, ':'));
    this.loadMap({ ...L.map, tiles, music: null, ambience: 'crystal_hum' });
    spawnPlayer(this, { x: SPOTS.core.x, z: SPOTS.core.z - 2.5 }, 'up');
    spawnRobot(this);
    if (s.partner.assigned) spawnPartner(this);
    if (this.follower) this.follower.snap();
    this.fx = new ChoirFx(this, L.art);
    this.fx.lightning = true;
    this.warden = this.addActor({ id: 'warden', sprite: 'npc_warden', x: SPOTS.warden.x, z: SPOTS.warden.z, hover: 1.8 - Math.min(0, this.map.heightAt(SPOTS.warden.x, SPOTS.warden.z)), solid: false, facing: 'down', xray: false });
    this.camera.follow = null;
    this.camera.lookAt(SPOTS.dais.x, SPOTS.dais.z - 2.2, true);
    this.ui.objective = null;
    this.cards = montageCards(s.galaxy.restored, this.kind);
    this.net = new NetworkView(new Set(s.galaxy.restored), this.kind, this.engine.fast ? 0.2 : 9);
    this.cutscene(p.skipTo === 'credits' ? this.tail(true) : this.main(), 'ending');
  }

  private T(sec: number): number {
    return this.engine.fast ? 0.01 : sec;
  }

  private *main(): Co {
    yield* this.core();
    yield* this.tail(false);
  }

  private *tail(direct: boolean): Co {
    if (!direct && !this.skip) yield* this.network();
    if (!direct && !this.skip) yield* this.montage();
    if (!direct && !this.skip) yield* this.epilogue();
    if (!direct && !this.skip) yield* this.pip();
    yield* this.credits();
    yield* this.theEnd();
  }

  // ── the core: the choice made real ──
  private *core(): Co {
    this.phase = 'core';
    yield* fadeIn(this.T(1.2));
    yield* camZoom(1.4, this.T(1.4));
    const r = this.robot, w = this.warden!;
    if (this.kind === 'share' && r) r.glowTint(CHOIR_COLOR, 1);
    const self = this;
    yield* playFinaleBeat(getBeat(this.kind === 'share' ? 'ending_share' : 'ending_silence'), {
      cue: (name, arg) => {
        if (name === 'sfx' && arg === 'explosion_big' && self.kind === 'silence') {
          sfx('explosion_big');
          self.fx?.strike(SPOTS.jammer.x, SPOTS.jammer.z, true);
          self.run(self.fx!.silence(), 'silence');
          return (function* (): Co {
            yield* flash('#ffffff', self.T(0.5));
            yield* shake(0.25, self.T(1));
          })();
        }
        if (name === 'sfx' && arg === 'relay_lock' && self.kind === 'share') {
          sfx('relay_lock');
          w.play('calm');
          self.run(self.fx!.bloom(), 'bloom');
          if (r) self.particles.burst('sparkles', r.x, r.y + 0.8, r.z, 30, { radius: 0.6, color: CHOIR_COLOR });
          return flash('#9ff4ff', self.T(0.4));
        }
        return undefined;
      },
      onLine: (l) => {
        if (l.s === 'warden') w.play(this.kind === 'share' ? 'calm' : 'speak', { then: this.kind === 'share' ? undefined : 'auto' });
        if (l.s === 'robot' && r) r.play('ability', { then: 'auto' });
      },
    });
    if (this.kind === 'silence') {
      const h0 = w.hover;
      yield* tween(this.T(3), (t) => {
        w.hover = h0 - 4.5 * t;
      }, ease.in);
      w.hide();
    }
    yield* camPan(SPOTS.dais.x, SPOTS.dais.z - 6, this.T(2.5));
    yield* fadeOut(this.T(1));
    r?.glowTint('#ffffff', 0);
  }

  // ── the relay network lights up ──
  private *network(): Co {
    this.phase = 'network';
    this.netT = 0;
    music('ending');
    yield* fadeIn(this.T(0.6));
    yield* tween(this.T(0.8), (t) => (this.overlay = t));
    this.overlay = 1;
    sfx('relay_lock');
    jingle('relay_restored');
    yield { until: () => this.skip || this.netT >= (this.net?.duration ?? 0) + (this.engine.fast ? 0 : 1.5) };
  }

  // ── voices from the worlds you restored ──
  private *montage(): Co {
    this.phase = 'montage';
    for (const c of this.cards) {
      if (this.skip) break;
      this.card = c;
      if (this.net) {
        this.net.focus = c.world;
        this.net.focusLabel = c.place;
      }
      sfx('radio_chatter', { volume: 0.5 });
      yield* tween(this.T(0.35), (t) => (this.cardA = t), ease.out);
      yield this.T(3.6);
      yield* tween(this.T(0.3), (t) => (this.cardA = 1 - t));
    }
    this.card = null;
    if (this.net) this.net.focus = -1;
  }

  private *epilogue(): Co {
    this.phase = 'epilogue';
    yield* playFinaleBeat(epilogueBeat(gs().player.role, gs().story.roleObjective.done));
  }

  private *pip(): Co {
    yield* fadeOut(this.T(0.8));
    this.phase = 'pip';
    yield* fadeIn(this.T(0.8));
    yield* playFinaleBeat(pipFinalBeat(this.kind));
    yield this.T(1.2);
    yield* fadeOut(this.T(1.2));
  }

  // ── credits, The End, back to the title ──
  private *credits(): Co {
    this.phase = 'credits';
    this.rollY = 0;
    music('credits');
    yield* fadeIn(this.T(1));
    const total = rollHeight() + this.ui.h * 0.5;
    yield { until: () => this.engine.fast || this.rollY >= total };
  }

  private *theEnd(): Co {
    this.phase = 'end';
    yield* tween(this.T(2), (t) => (this.endA = t));
    yield { until: () => this.engine.fast || this.t > 0 && (this.input.pressed('confirm') || this.input.pressed('cancel') || this.endA >= 1 && this.endHold > 7) };
    yield* fadeOut(this.T(2));
    this.engine.goto('title', undefined, 'fade');
    yield 1;
  }

  private endHold = 0;

  protected override tick(dt: number): void {
    this.t += dt;
    this.fx?.update(dt);
    if (this.phase === 'network' || this.phase === 'montage' || this.phase === 'epilogue') this.netT += dt;
    if (this.phase === 'credits') {
      const fast = this.input.down('confirm') || this.input.down('fire');
      this.rollY += dt * (fast ? 90 : 24);
    }
    if (this.phase === 'end' && this.endA >= 1) this.endHold += dt;
  }

  protected override hud(ui: UI): void {
    ui.objective = null;
    const ph = this.phase;
    if (ph === 'network' || ph === 'montage' || ph === 'epilogue') {
      const a = ph === 'epilogue' ? 0.55 : this.overlay;
      this.net?.draw(ui, this.netT, a);
      const n = this.net?.litCount(this.netT) ?? 0;
      if (ph !== 'epilogue') {
        ui.text('THE RELAY NETWORK', ui.w / 2, 12, { font: 'small', align: 'center', color: '#6fe6ff', shadow: true, alpha: this.overlay });
        ui.text(`${n} of 500 worlds on the net`, ui.w / 2, 24, { font: 'small', align: 'center', color: '#a9b4c9', shadow: true, alpha: this.overlay });
      }
      if (this.card) drawCard(ui, this.card, this.cardA, this.kind === 'share' ? '#6fe6ff' : '#ffe2a8');
    } else if (ph === 'pip') this.drawPip(ui);
    else if (ph === 'credits') drawRoll(ui, this.rollY, this.engine.art.logo(), this.t, this.kind === 'share' ? '#6fe6ff' : '#ffb85c');
    else if (ph === 'end') {
      ui.rect(0, 0, ui.w, ui.h, '#04050c');
      ui.text('The End', ui.w / 2, ui.h / 2 - 16, { font: 'big', align: 'center', color: '#f2f5fb', shadow: true, alpha: this.endA });
      ui.text(this.kind === 'share' ? 'Two voices, one sky.' : 'Some silences are heavy.', ui.w / 2, ui.h / 2 + 14, { font: 'small', align: 'center', color: '#a9b4c9', alpha: this.endA });
      const st = gs().stats, pt = Math.floor(gs().playtimeSec / 60);
      const journey = `${gs().galaxy.restored.length} worlds restored  •  ${st.robotsRebooted} robots rebooted  •  ${st.jumps} jumps  •  ${Math.floor(pt / 60)}h ${String(pt % 60).padStart(2, '0')}m`;
      ui.text(journey, ui.w / 2, ui.h / 2 + 44, { font: 'small', align: 'center', color: '#7a849c', alpha: this.endA * 0.9 });
      if (this.endA >= 1) ui.text(`${this.engine.input.glyph('confirm')}  Title`, ui.w / 2, ui.h - 24, { font: 'small', align: 'center', color: '#7a849c', alpha: 0.6 + 0.4 * Math.sin(this.t * 3) });
    }
  }

  /** Night sky from the porch back home: Earth hanging close, one radio crackling. */
  private drawPip(ui: UI): void {
    ui.rect(0, 0, ui.w, ui.h, '#06081a');
    for (let i = 0; i < 70; i++) ui.rect((i * 89) % ui.w, (i * 47) % Math.round(ui.h * 0.7), 1, 1, i % 5 ? '#5a6380' : '#ffe2a8', 0.4 + 0.3 * Math.sin(this.t * 2 + i));
    const sh = this.engine.art.sprite('sky_earth');
    if (sh) ui.image(sh.image, Math.round(ui.w / 2 - sh.frameW), 14, { scale: 2, sx: 0, sy: 0, sw: sh.frameW, sh: sh.frameH });
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
    const cx = Math.round(ui.w / 2);
    ui.icon('i_relay', cx - 16, ui.h - 138, 2, 1);
    for (let k = 1; k <= 3; k++) ui.frame(cx - 16 - k * 8, ui.h - 138 - k * 8, 32 + k * 16, 32 + k * 16, this.kind === 'share' ? '#6fe6ff' : '#ffe2a8', pulse / k);
  }

  protected override teardown(): void {
    this.fx?.dispose();
    this.fx = null;
  }
}
