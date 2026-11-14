// Station X: the briefing room. A tense walk in (the door seals behind you), "Sit." (chair, sit_down), the lights
// dim and the projector shows the outer worlds while Col. Adebayo-Strand briefs (briefing.ts); Juno Reyes bursts in
// with their robot; then "Get to your ship": the service lift to Hangar Nine (nova departure -> board -> ship).
// Stable ids for the autoplay: interactables `chair`, `hangar`; actors `strand`, `guard`, `juno` after the briefing.

import { banner, camFollow, camPan, disposeTree, say, shake, walkTo, type Co, type Engine, type UI } from '@/engine';
import type { PixelImage } from '@/contracts/art';
import { getBeat } from '@/data/story';
import { GameScene, isFlag, setFlag, setObjective, sfxSafe } from '@/game';
import { Beam, LightDirector, crewLook, playBeat } from '../nova/kit';
import { slide, type WorldKind } from '../nova/worlds';
import { CHAIRS, SEAT, SX, buildStationXMap } from './map';
import { briefing } from './briefing';

const ATTENDEES: [number, 'officer' | 'suit' | 'cadet' | 'jumpsuit'][] = [[0, 'officer'], [2, 'suit'], [4, 'cadet'], [6, 'jumpsuit'], [7, 'officer'], [11, 'suit'], [12, 'cadet'], [15, 'officer'], [17, 'jumpsuit']];

export class StationXScene extends GameScene {
  dir!: LightDirector;
  beam!: Beam;
  t = 0;
  /** Projector slide shown as a full overlay during the briefing (null = none). */
  slideKind: WorldKind | 'static' | 'network' | 'blank' | null = null;
  slideT = 0;
  private pics = new Map<string, PixelImage>();
  beamOn = 0;

  constructor(e: Engine) {
    super(e, 'stationx');
  }

  protected override setup(params: unknown): void {
    void params;
    const m = buildStationXMap();
    this.loadGameMap(m.def, { pressurized: true });
    this.dir = new LightDirector(this);
    for (const l of m.lights) this.dir.add(l);
    this.beam = new Beam(this.renderer.world, '#bfefff', 0.0, 0.0);
    const briefed = isFlag('briefed');
    this.spawnParty(briefed ? 'hangar' : 'start');
    ATTENDEES.forEach(([ci, outfit], i) => {
      const [x, z] = CHAIRS[ci]!;
      const a = this.addActor({ id: `att${ci}`, sprite: { character: crewLook(i + 11, outfit) }, x, z, facing: 'down', solid: true, radius: 0.3, behavior: { type: 'idle', facing: 'down' } });
      a.play('sit_down');
    });
    this.addNpc({ id: 'strand', sprite: 'npc_strand', x: SX.strand.x, z: SX.strand.z, facing: 'up', name: 'Col. Adebayo-Strand', nameColor: '#ffb85c', behavior: { type: 'idle', facing: 'up' }, talk: () => this.talkStrand() });
    this.addNpc({ id: 'guard', sprite: 'npc_guard', x: SX.guardDoor.x, z: SX.guardDoor.z, facing: 'left', name: 'Guard', behavior: { type: 'idle', facing: 'up' }, talk: () => this.talkGuard() });
    this.addNpc({ id: 'guard_lift', sprite: 'npc_guard', x: SX.guardLift.x, z: SX.guardLift.z, facing: 'left', name: 'Guard', behavior: { type: 'idle', facing: 'left' }, talk: () => say('guard', isFlag('briefed') ? 'Lift goes straight down to Hangar Nine. Orange lights all the way.' : 'Lift is for after the briefing, Specialist.') });
    this.addInteractable({ id: 'chair', x: SEAT.x, z: SEAT.z + 0.4, radius: 1.1, label: 'Sit down', enabled: () => !isFlag('seated'), handler: () => this.sit() });
    this.addInteractable({ id: 'hangar', x: SX.lift.x, z: SX.lift.z, radius: 1.4, label: 'Service lift: Hangar Nine', enabled: () => isFlag('briefed'), handler: () => this.toHangar() });
    if (!isFlag('seated')) {
      setObjective('Take a seat for the briefing', { scene: 'stationx', x: SEAT.x, z: SEAT.z });
      this.cutscene(this.enterRoom(), 'enter');
    } else if (!briefed) {
      this.cutscene(this.sitAndBrief(true), 'briefing');
    } else setObjective('Get to your ship: the {c:cyan}service lift{/c} to Hangar Nine', { scene: 'stationx', x: SX.lift.x, z: SX.lift.z });
  }

  protected override teardown(): void {
    this.dir.dispose();
    this.beam.group.removeFromParent();
    disposeTree(this.beam.group);
  }

  private *enterRoom(): Co {
    const p = this.player!;
    const fast = this.engine.fast;
    sfxSafe('airlock_cycle');
    yield* shake(0.06, 0.4);
    sfxSafe('door_close');
    yield* banner('Station X', 'Restricted • Briefing room', { wait: !fast });
    this.camera.follow = null;
    yield* camPan(SX.strand.x + 2, 8, fast ? 0 : 1.6);
    yield* say('guard', 'In you go, Specialist. Helmet off. Middle row, centre seat.');
    yield* playBeat(this, getBeat('stationx_sit').slice(0, 2));
    yield* camFollow(p, fast ? 0 : 0.6);
  }

  private *sit(): Co {
    yield* this.sitAndBrief(false);
  }

  private *sitAndBrief(resumed: boolean): Co {
    const p = this.player!;
    if (!resumed) yield* walkTo(p, SEAT.x, SEAT.z + 0.7, { timeout: this.engine.fast ? 0 : 4 });
    setFlag('seated');
    this.teleportPlayer(SEAT.x, SEAT.z, 'down');
    if (this.follower) this.follower.paused = true;
    this.robot?.place(SEAT.x + 1.0, SEAT.z - 0.1);
    setObjective(null);
    this.robot?.face('down');
    p.play('sit_down');
    sfxSafe('step_soft');
    yield* playBeat(this, getBeat('stationx_sit').slice(2));
    yield* briefing(this);
  }

  private *talkStrand(): Co {
    if (isFlag('briefed')) yield* playBeat(this, getBeat('stationx_strand_nudge'));
    else yield* say('strand', 'Sit down, Specialist. I only want to say this once.');
  }

  private *talkGuard(): Co {
    if (isFlag('briefed')) yield* playBeat(this, getBeat('stationx_send_off'));
    else yield* say('guard', 'Take a seat, Specialist. The Colonel starts when everyone sits.');
  }

  private *toHangar(): Co {
    sfxSafe('door_open');
    const p = this.player!;
    yield* walkTo(p, SX.lift.x, SX.lift.z + 0.4, { timeout: this.engine.fast ? 0 : 1.5 });
    sfxSafe('airlock_cycle');
    yield* shake(0.05, 0.6);
    this.engine.goto('nova', { spawn: 'hangar' }, 'fade');
    yield 1;
  }

  protected override tick(dt: number): void {
    this.t += dt;
    this.slideT += dt;
    const p = this.player;
    this.dir.update(dt, p?.x ?? 10, p?.z ?? 8);
    this.beam.set(SX.projector, { x: SX.screen.x, z: SX.screen.z - 0.2, y: 1.6 }, 0.9);
    this.beam.setOpacity(0.08 * this.beamOn, 0.25 * this.beamOn);
  }

  private pic(kind: string, w: number, h: number, frame: number): PixelImage {
    const key = `${kind}:${w}x${h}:${frame}`;
    let img = this.pics.get(key);
    if (!img) {
      img = slide(kind as WorldKind, w, h, this.engine.art, frame);
      this.pics.set(key, img);
    }
    return img;
  }

  protected override hud(ui: UI): void {
    super.hud(ui);
    if (!this.slideKind) return;
    // the projector picture, framed like the screen, above the dialogue box
    const w = Math.min(232, ui.w - 40), h = Math.round(w * 0.56);
    const x = Math.round(ui.w / 2 - w / 2), y = 14;
    const a = Math.min(1, this.slideT / 0.4);
    ui.rect(x - 3, y - 3, w + 6, h + 6, '#0b0e1f', 0.9 * a);
    ui.rect(x - 3, y - 3, w + 6, 1, '#6fe6ff', 0.8 * a);
    ui.image(this.pic(this.slideKind, w, h, this.slideKind === 'static' ? Math.floor(this.t * 12) % 3 : 0), x, y, { alpha: a });
  }
}

export function install(engine: Engine): void {
  engine.register('stationx', (e) => new StationXScene(e));
}
