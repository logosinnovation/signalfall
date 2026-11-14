// Nova Galactica: a busy moon base. Modes: 'prologue' (arrival, suit issue, roam, 18:00 alarm, walk to Station X),
// 'departure' (after the briefing: Hangar Nine and the Galactic Cruiser boarding) and 'hub' (Phase 2+: Okafor's
// shop, Gizmo's tips, Wren's comms board, the drop pod back to the ship). The mode comes from state, so Continue
// and dev warps land in the right one. Split: map.ts (layout), kit.ts (lights, cutaway buildings, barks, PA),
// people.ts + crowd.ts (population), story.ts (arrival, suit, talks), alarm.ts, depart.ts (boarding + hub).

import { type Engine, type UI } from '@/engine';
import { GameScene, gs, isFlag, setFlag, syncHelmet } from '@/game';
import { Barks, Cutaway, LightDirector, PaTicker, hasSprite } from './kit';
import { buildNovaMap, type NovaMap, type NovaMode } from './map';
import { spawnPeople, tickPeople } from './crowd';
import { arrival, setupCast } from './story';
import { ALARM_MINUTES, alarmHud, applyAlarm, tickAlarm, tickClock } from './alarm';
import { departureArrive, setupDeparture } from './depart';
import { hubArrive, setupHub } from './hub';
import { registerNovaDebug } from './debug';

export { ALARM_MINUTES };

export interface NovaParams {
  arrival?: boolean;
  hub?: boolean;
  spawn?: string;
  boarding?: boolean;
  resume?: boolean;
  dev?: boolean;
}

export class NovaScene extends GameScene {
  mode: NovaMode = 'prologue';
  nm!: NovaMap;
  dir!: LightDirector;
  cut!: Cutaway;
  readonly barks = new Barks();
  pa!: PaTicker;
  params: NovaParams = {};
  /** Seconds since the scene started (cosmetic animation clock). */
  t = 0;
  clockAcc = 0;
  alarmT = 0;
  /** Per-frame hooks added by the mode modules. */
  readonly ticks: ((dt: number) => void)[] = [];
  readonly huds: ((ui: UI) => void)[] = [];
  readonly cleanups: (() => void)[] = [];

  constructor(e: Engine) {
    super(e, 'nova');
  }

  protected override setup(params: unknown): void {
    const p = (this.params = (params ?? {}) as NovaParams);
    const s = gs();
    this.mode = p.hub || s.story.phase >= 2 ? 'hub' : isFlag('briefed') ? 'departure' : 'prologue';
    this.nm = buildNovaMap({ mode: this.mode, deltaCentauri: this.mode !== 'hub', hasSprite: (id) => hasSprite(this, id) });
    this.loadGameMap(this.nm.def);
    this.pa = new PaTicker(this);
    this.dir = new LightDirector(this);
    for (const l of this.nm.lights) this.dir.add(l);
    this.cut = new Cutaway(this, this.nm.built);
    this.cut.onEnter = (b) => this.ui.banner(b.spec.label, b.spec.sub ?? 'Nova Galactica', 2.2);
    // doors: the jetway is always open; the airlock opens with the suit; Hangar Nine after the briefing
    this.openDoor('jetway');
    if (isFlag('suit_issued') || this.mode !== 'prologue') this.openDoor('airlock');
    if (this.mode !== 'prologue') this.openDoor('hangar_w');
    else this.cut.setLocked('hangar', 0, true);
    if (!isFlag('alarm') && this.mode === 'prologue') this.patchTiles(this.nm.gate, { walk: false });
    const at = p.spawn ?? (this.mode === 'hub' ? 'pad' : this.mode === 'departure' ? 'hangar' : isFlag('suit_issued') ? 'airlock' : 'start');
    this.spawnParty(at);
    this.cut.openers = () => this.actors.filter((a) => a !== this.player);
    this.hudOpts = { clock: true, resources: this.mode === 'hub' };
    spawnPeople(this);
    setupCast(this);
    if (this.mode === 'prologue') {
      if (!isFlag('suit_issued')) this.cutscene(arrival(this, !!p.arrival || !isFlag('nova_banner')), 'arrival');
      if (isFlag('alarm')) applyAlarm(this, false);
    } else if (this.mode === 'departure') {
      setupDeparture(this);
      this.cutscene(departureArrive(this), 'departure');
    } else {
      setupHub(this);
      this.cutscene(hubArrive(this), 'hub');
    }
    syncHelmet(this.engine);
  }

  /** Make a locked door's cells walkable and let its leaves slide. */
  openDoor(id: string): void {
    const cells = this.nm.doors.get(id);
    if (!cells) return;
    this.patchTiles(cells, { walk: true, kind: 'floor', top: 0, mat: 'metal' });
    for (const b of this.nm.built)
      b.spec.doors.forEach((d, i) => {
        if (d.id === id) this.cut.setLocked(b.spec.id, i, false);
      });
  }

  protected override teardown(): void {
    for (const c of this.cleanups) c();
    this.cleanups.length = 0;
    this.ticks.length = 0;
    this.huds.length = 0;
    this.barks.clear();
    this.dir.dispose();
  }

  protected override tick(dt: number): void {
    this.t += dt;
    if (this.mode === 'prologue') tickClock(this, dt);
    tickAlarm(this, dt);
    this.cut.update(dt);
    const f = this.player ?? { x: 20, z: 20 };
    this.dir.update(dt, f.x, f.z);
    this.barks.update(dt);
    this.pa.update(dt);
    tickPeople(this, dt);
    for (const fn of this.ticks) fn(dt);
  }

  protected override hud(ui: UI): void {
    alarmHud(this, ui);
    this.barks.draw(ui, this);
    super.hud(ui);
    for (const fn of this.huds) fn(ui);
    this.pa.draw(ui, this.inCutscene ? 8 : 34);
  }

  /** Small helper for modules: set a flag once, true the first time. */
  once(key: string): boolean {
    if (isFlag(key)) return false;
    setFlag(key);
    return true;
  }
}

export function install(engine: Engine): void {
  engine.register('nova', (e) => new NovaScene(e));
  registerNovaDebug(engine);
}
