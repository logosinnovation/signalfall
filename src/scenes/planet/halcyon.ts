// Halcyon (world 1): the authored tutorial. The shuttle drops onto the meadow, Mayor Brandt hurries over, Tamsin
// has seen everything. Contextual key hints walk the player through moving, talking, a gate their own role opens
// (the chasm), a gate only Juno can open (Partner Assist), a first engagement (the tutorial: moves, Reboot with a
// Logic Core), the tuning mini-game and the relay Guardian (level 6). Restoring the relay ends Phase 1 (the climax applies the state). Tutorial cutscenes
// never wait on gameplay input, so the scripted playthrough can pump them.

import { banner, camFollow, say, walkTo, type Actor, type Co, type UI } from '../../engine';
import type { GateSite } from '../../contracts/gameplay';
import { getBeat, getHint } from '../../data/story';
import { gs, isFlag, setFlag } from '../../game';
import { playBeat } from './beats';
import { topUpKit } from './engage';
import type { PlanetScene } from './scene';

type Step = 'move' | 'follow' | 'gate_own' | 'gate_assist' | 'fight' | 'relay' | 'guardian' | 'done';

export class Halcyon {
  brandt: Actor | null = null;
  tamsin: Actor | null = null;
  step: Step = 'move';
  private moved = 0;
  private lastP: { x: number; z: number } | null = null;
  private seen = new Set<string>();
  private hintT = 0;
  private t = 0;

  constructor(private sc: PlanetScene) {
    const L = sc.layout.landing;
    const b = sc.walkableNear(L.x + 3.6, L.z + 2.2, true) ?? { x: L.x + 3, z: L.z + 2 };
    this.brandt = sc.addNpc({
      id: 'brandt', sprite: 'npc_brandt', x: b.x, z: b.z, name: 'Mayor Brandt', nameColor: '#ffe2a8',
      behavior: { type: 'idle', facing: 'left' }, talk: () => this.talkBrandt(),
    });
    const t = sc.walkableNear(L.x - 3.4, L.z + 2.6, true) ?? { x: L.x - 3, z: L.z + 2 };
    this.tamsin = sc.addNpc({
      id: 'tamsin', sprite: 'npc_tamsin', x: t.x, z: t.z, name: 'Tamsin', nameColor: '#a6e07a',
      behavior: { type: 'wander', radius: 1.1, pause: [1, 3] }, talk: () => this.talkTamsin(),
    });
    if (sc.restored) this.step = 'done';
    else if (isFlag('halcyon_landed')) this.step = 'follow';
  }

  private get gate0(): GateSite | undefined {
    return this.sc.layout.gates[0];
  }
  private get gate1(): GateSite | undefined {
    return this.sc.layout.gates[1];
  }

  /** First landing: the shuttle, the descent beat, Brandt hurrying over. */
  *landing(): Co {
    const sc = this.sc;
    const b = this.brandt;
    const L = sc.layout.landing;
    // Brandt waits a little way down the road (reachable from the pad) until the shuttle is down
    const bx = b?.x ?? L.x, bz = b?.z ?? L.z;
    const start = this.approachFrom(bx, bz);
    if (b && start) b.place(start.x, start.z);
    yield* sc.shuttleArrival();
    setFlag('halcyon_landed');
    yield* playBeat(getBeat('halcyon_descent'));
    if (b) {
      if (!sc.engine.fast) yield* sc.look((b.x + bx) / 2, (b.z + bz) / 2, 0.6);
      yield* walkTo(b, bx, bz, { timeout: sc.engine.fast ? 0.05 : 3.5, run: true });
      if (Math.hypot(b.x - bx, b.z - bz) > 0.6) b.place(bx, bz);
      if (sc.player) b.face(sc.player);
    }
    yield* playBeat(getBeat('halcyon_brandt_intro'));
    // the quartermaster's kit: the supplies the first engagements are tuned for
    topUpKit();
    yield* say('partner', 'Before I forget: the quartermaster packed us a kit. Three Logic Cores, three Biogel. Cores are for Reboots, gel patches robots.');
    sc.ui.toast('Kit: 3 Logic Cores • 3 Biogel', 'i_crew', 4);
    if (sc.player) yield* camFollow(sc.player, 0.6);
    yield* banner('Halcyon', `${sc.world.designation} • Terran colony • Near Reach`);
    sc.setMissionObjective();
    this.step = 'move';
  }

  private *talkBrandt(): Co {
    if (this.sc.restored) {
      yield* say('brandt', ['Halcyon thanks you. Properly.', 'The market is open whenever you pass. We saved you the good soup.']);
      return;
    }
    if (!isFlag('halcyon_brandt_again')) {
      setFlag('halcyon_brandt_again');
      yield* say('brandt', 'The relay is up on the ridge, past the broken bridge. My people are scared, Specialist. So am I, a little.');
    } else yield* say('brandt', 'I will wait here. If you need anything, tell me. We have soup.');
  }

  private *talkTamsin(): Co {
    if (this.sc.restored) {
      yield* say('tamsin', 'You fixed it! Gerald did a little dance. Beetles can dance. I saw it.');
      return;
    }
    if (!isFlag('halcyon_tamsin')) {
      setFlag('halcyon_tamsin');
      yield* playBeat(getBeat('halcyon_tamsin'));
    } else yield* say('tamsin', 'Be nice to the robots. They looked up like somebody called their names.');
  }

  /** A walkable point 4-7 units from (x, z) that can walk to it (Brandt's approach). */
  private approachFrom(x: number, z: number): { x: number; z: number } | null {
    const sc = this.sc;
    for (const [dx, dz] of [[0, 6], [4, 5], [-4, 5], [6, 0], [-6, 0], [0, -6], [5, -4], [-5, -4]] as const) {
      const p = sc.walkableNear(x + dx, z + dz);
      if (!p) continue;
      const path = sc.collision.findPath(p.x, p.z, x, z, { r: 0.3, maxNodes: 1500 });
      if (path && path.length <= 12) return p;
    }
    return null;
  }

  /** After a gate opens (tutorial lines; never waits on input). */
  *afterGate(site: GateSite, byPartner: boolean): Co {
    const sc = this.sc;
    if (site === this.gate0) {
      yield* say('robot', gs().robot.role === 'scout' ? 'Across! I love that part.' : 'Crossing secured. Nice work, Specialist.');
      sc.ui.toast('Robot abilities: 1-4 • Your skills: Q / F', 'i_star', 4.5);
      this.step = 'gate_assist';
    } else if (site === this.gate1) {
      yield* say('partner', byPartner ? 'Told you. Teamwork. Write that down somewhere.' : 'Look at you. Nice.');
      sc.ui.toast(`In an engagement, ${sc.partnerFirst}'s robot can step in once: Partner Assist`, `i_role_${sc.partnerRole}`, 4.5);
      this.step = 'fight';
    }
  }

  /** After a won engagement (first time: a short tutorial toast). */
  onEngaged(rebooted: boolean): void {
    if (this.step === 'fight') this.step = 'follow';
    if (this.seen.has('engaged')) return;
    this.seen.add('engaged');
    this.sc.ui.toast(rebooted ? 'Rebooted robots join your crew; with room, they join your squad too' : 'Robots that are not rebooted are salvaged for parts', 'i_crew', 5);
  }

  *beforeTuning(): Co {
    yield* say('partner', 'Okay, {player}. Dial it in. Match the amber wave with yours, and hold it.');
  }

  *beforeGuardian(): Co {
    this.step = 'guardian';
    yield* say('partner', ['That thing has been sitting on the relay this whole time. Big, slow, and in our way.', 'No backing out of this one, {player}. The tower will top your squad up first. Go!']);
  }

  tick(dt: number): void {
    const sc = this.sc;
    this.t += dt;
    const p = sc.player;
    if (!p || sc.restored) {
      this.step = sc.restored ? 'done' : this.step;
      return;
    }
    if (this.lastP) this.moved += Math.hypot(p.x - this.lastP.x, p.z - this.lastP.z);
    this.lastP = { x: p.x, z: p.z };
    if (this.step === 'move' && this.moved > 5) this.step = 'follow';
    if (!sc.controlActive) return;
    const once = (k: string, co: () => Co): void => {
      // once per save, not per landing: a Signal lost and a fresh landing never replay the tutorial lines
      const flag = `halcyon_said_${k}`;
      if (this.seen.has(k) || isFlag(flag)) return;
      this.seen.add(k);
      setFlag(flag);
      sc.cutscene(co(), `halcyon:${k}`);
    };
    const g0 = this.gate0, g1 = this.gate1;
    if (g0 && !sc.gateSolved(g0.id) && Math.hypot(g0.use.x - p.x, g0.use.z - p.z) < 6) {
      this.step = 'gate_own';
      once('gate0', () => this.gateIntro(g0, false));
    } else if (g1 && !sc.gateSolved(g1.id) && Math.hypot(g1.use.x - p.x, g1.use.z - p.z) < 6) {
      this.step = 'gate_assist';
      once('gate1', () => this.gateIntro(g1, true));
    }
    const foe = sc.units?.live.find((u) => Math.hypot(u.actors[0]!.x - p.x, u.actors[0]!.z - p.z) < 8);
    if (foe) once('fight', () => this.fightIntro(foe.actors[0]!));
    if (g0 && sc.gateSolved(g0.id) && !this.seen.has('mid')) {
      const d0 = Math.hypot(g0.far.x - p.x, g0.far.z - p.z);
      if (d0 > 4) once('mid', () => playBeat(getBeat('halcyon_mid')));
    }
    const R = sc.layout.relay;
    if (sc.climaxRunning) this.step = 'guardian';
    else if (Math.hypot(R.interact.x - p.x, R.interact.z - p.z) < 7) this.step = 'relay';
    this.hintT += dt;
  }

  private *gateIntro(g: GateSite, assist: boolean): Co {
    const sc = this.sc;
    yield* sc.look(g.use.x, g.use.z, 0.7);
    if (!assist) {
      yield* say('robot', getHint(gs().robot.role ?? sc.role, 'gate_chasm', 0));
    } else {
      yield* say('partner', 'This one is not in your kit, {player}. It is in mine. Press R and let me work.');
    }
    if (sc.player) yield* camFollow(sc.player, 0.5);
  }

  private *fightIntro(a: Actor): Co {
    const sc = this.sc;
    yield* sc.look(a.x, a.z, 0.7);
    yield* say('robot', getHint(gs().robot.role ?? sc.role, 'hushed', 0));
    yield* say('partner', 'Walk up to it when you are ready. We engage on our terms: one move at a time.');
    if (sc.player) yield* camFollow(sc.player, 0.5);
    this.step = 'fight';
  }

  /** Contextual key hints (bottom centre) while the tutorial runs. */
  hud(ui: UI): void {
    const sc = this.sc;
    if (sc.inCutscene || this.step === 'done' || ui.blocking) return;
    // the field-key tooltip / line owns the bottom centre while it is up (narrow screens lift it to this row)
    if (sc.field.tipShown() || (ui.w - 280 < 330 && sc.field.unitsClose())) return;
    const g = (a: Parameters<UI['input']['glyph']>[0]): string => ui.input.glyph(a);
    let text = '';
    switch (this.step) {
      case 'move': text = 'Move: WASD / arrows / left stick   •   Talk: walk up to someone and press ' + g('interact'); break;
      case 'follow': text = `Follow the objective to the relay   •   Ask your robot for a hint: ${g('ask')}`; break;
      case 'gate_own': text = `Stand at the gate marker and press ${g('interact')}: your robot can open this one`; break;
      case 'gate_assist': text = `Some gates need ${sc.partnerFirst}: press ${g('assist')} (Partner Assist) at the marker`; break;
      case 'fight': text = `Walk into a robot (or press ${g('interact')}) to engage   •   ${g('ability1')}-${g('ability4')}, ${g('skillA')}, ${g('skillB')}: field abilities on it first`; break;
      case 'relay': text = `Use the relay console (${g('interact')}) to tune the carrier`; break;
      default: return;
    }
    const w = Math.min(ui.w - 20, ui.measure(text, 'small') + 20);
    const x = Math.round(ui.w / 2 - w / 2), y = ui.h - 78; // clear of the field strip and a two-line tooltip
    const a = 0.75 + 0.25 * Math.sin(this.t * 2.4);
    ui.panel(x, y, w, 16, { accent: sc.accent, alpha: 0.92 });
    ui.text(text, ui.w / 2, y + 4, { font: 'small', color: '#f2f5fb', align: 'center', alpha: a });
  }
}
