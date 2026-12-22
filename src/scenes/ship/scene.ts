// The Galactic Cruiser Series 3: the safe place. A cozy cutaway (map.ts) with every room alive: Bridge (helm ->
// galaxy, the viewscreen shows the world below or Nova's hangar while docked), Quarters (bunk: sleep, heal, save),
// Robot Healing Bay (the robot docks in the cradle), Fabricator (the robot works the bench), Comms, Cargo, crew
// stations (Engines, Shields, Weapons, Sensors), and the Shuttle Bay drop pod (descend per docs/FLOW.md).
// Arrival states: first boarding (docked), { arrived }, { returned }, { evac }, { signalLost } (wake in the bunk), { spawn }, { resume }.

import {
  camFollow, camPan, camZoom, choose, say, shake, tween, walkTo,
  type Co, type Engine, type SaveSlot, type SpeakerRef, type UI,
} from '@/engine';
import type { Biome } from '@/contracts/gameplay';
import { SUIT_MODS } from '@/contracts/gameplay';
import type { JingleId, MusicId, SfxId } from '@/contracts/audio';
import type { ShipSystemId } from '@/contracts/state';
import {
  GameScene, autosave, emitChange, gs, isFlag, jingleSafe, log, nextMorning, save, setFlag, setHealth, setObjective, sfxSafe, slotInfo,
  type SignalLostWake,
} from '@/game';
import { restoreUnit, squadUnits, trainingSetup, unitFromCrew, unitFromLead, writeCrew, writeLead } from '@/systems/battle';
import { openEngagement } from '@/ui/battle';
import { CORA_QUIPS, getBeat, getComm, getShard, pickComm, runBeat, type Beat } from '@/data/story';
import { getWorld, sectorOf } from '@/systems/galaxy';
import { recordComm, recordShard, heardComms, bump } from '@/game/ext/ship';
import { healCrew } from '@/systems/shipcombat';
import { SYSTEM_NAME } from '@/systems/upgrades';
import { installShipArt, viewscreenSprite } from './art';
import { buildMap, P, ROOMS, roomAt, type RoomDef } from './map';
import { Barks, moveJuno, recrew, spawnCrew, spawnJuno } from './npcs';
import { runPanel, type ShipPanel } from './ui/panel';
import { BayPanel, type BayFx } from './ui/bay';
import { FabPanel, type FabFx } from './ui/fab';
import { CommsPanel, EXT_SCAN_DAY, seqRng, storyStage, worldName } from './ui/comms';
import { CargoPanel, CrewPanel } from './ui/crew';

export interface ShipParams {
  boarding?: boolean;
  arrived?: boolean;
  returned?: number;
  evac?: number;
  /** Signal lost: wake in the bunk (src/game/signal.ts). */
  signalLost?: SignalLostWake;
  spawn?: string;
  resume?: boolean;
  dev?: boolean;
  noAutosave?: boolean;
}

const EXT_ROOMS = 'ship.roomsSeen';
const EXT_CREW_SEEN = 'ship.crewSeen';
const QUIP_EVERY = 55;

const BIOME_WORD: Record<Biome, string> = {
  terran: 'Temperate', ocean: 'Ocean', ice: 'Ice', magma: 'Magma', gas: 'Gas giant', desert: 'Desert', jungle: 'Jungle',
  barren: 'Barren', toxic: 'Toxic swamp', crystal: 'Crystal',
};
const BIOME_SKY: Record<Biome, [string, string]> = {
  terran: ['#3a8fb0', '#2f7d3a'], ocean: ['#2fb7d6', '#1a5f9e'], ice: ['#f6fcff', '#6c92bc'], magma: ['#ff6a2a', '#3a1410'],
  gas: ['#e8c48a', '#8a5a2a'], desert: ['#eed6a4', '#9b7250'], jungle: ['#46913f', '#1f6d2c'], barren: ['#a5a2b3', '#454257'],
  toxic: ['#b8d84a', '#3a4a1a'], crystal: ['#c8f8ff', '#6a3fb5'],
};

/** A night in the bunk repairs every robot aboard (engagement integrity, energy, status). */
function repairAllRobots(): void {
  const s = gs();
  try {
    const lead = unitFromLead(s);
    restoreUnit(lead);
    writeLead(s, lead);
    for (const c of s.ship.crew) {
      const u = unitFromCrew(c);
      restoreUnit(u);
      writeCrew(c, u);
    }
  } catch (e) {
    console.warn('[ship] robot repair failed', e);
  }
}

function audio(fn: () => void): void {
  try {
    fn();
  } catch {
    /* audio is optional */
  }
}

/** CORA's glowing wall console by the stern airlock (the cyan panel box in map.ts). */
const CORA_PANEL = { x: 0.55, z: 7.5 } as const;

export class ShipScene extends GameScene {
  readonly barks = new Barks();
  private night = { a: 0, text: '', sub: '' };
  private room: RoomDef | null = null;
  private roomT = 0;
  private quipT = 0;
  private docked = false;
  private params: ShipParams = {};
  /** The robot is away from the player's side (cradle, bench, pod) while a station is open. */
  private robotAway = false;
  private junoPair: ReturnType<typeof spawnJuno> = null;

  constructor(e: Engine) {
    super(e, 'ship');
  }

  // ───────────────────────────── setup ─────────────────────────────

  private offSquad: (() => void) | null = null;

  protected override teardown(): void {
    this.offSquad?.();
    this.offSquad = null;
  }

  protected override setup(params: unknown): void {
    installShipArt();
    this.offSquad?.();
    this.offSquad = this.engine.events.on('squad:changed', () => {
      try {
        recrew(this);
      } catch (e) {
        console.warn('[ship] recrew failed', e);
      }
    });
    const p = (this.params = (params ?? {}) as ShipParams);
    const s = gs();
    this.docked = !isFlag('first_sleep');
    const nightTime = s.clock.minutes >= 20 * 60 || s.clock.minutes < 6 * 60;
    const w = this.docked ? null : safeWorld(s.galaxy.current);
    const biome: Biome = w?.biome ?? 'terran';
    // docked (first boarding) or home over world 0: the viewscreen shows Nova Galactica's hangar
    const view = this.docked || s.galaxy.current === 0
      ? viewscreenSprite({ kind: 'dock', seed: 7 })
      : viewscreenSprite({ kind: 'world', biome, seed: w?.seed ?? s.galaxy.current, ringed: biome === 'gas' || (w?.seed ?? 0) % 7 === 3 });
    const [c1, c2] = BIOME_SKY[biome];
    const sky = this.docked
      ? { top: '#02030a', mid: '#05071a', bottom: '#0b1030', stars: 260, bodies: [{ kind: 'earth' as const, x: 0.82, y: 0.16, size: 0.22 }, { kind: 'moon' as const, x: 0.12, y: 0.08, size: 0.12 }] }
      : { top: '#02030a', mid: '#060820', bottom: '#0c1234', stars: 320, bodies: [{ kind: (biome === 'gas' ? 'ringed' : 'planet') as 'ringed' | 'planet', x: 0.8, y: 0.18, size: 0.3, color: c1, color2: c2 }] };
    this.loadGameMap(buildMap({ viewSprite: view, sky, night: nightTime }), { pressurized: true });

    const at = p.spawn
      ?? (p.boarding ? 'airlock' : p.arrived ? 'bridge' : p.returned !== undefined ? 'shuttle' : p.evac !== undefined || p.signalLost ? 'bunk' : undefined)
      ?? (p.resume && s.location.scene === 'ship' ? s.location.spawn : undefined)
      ?? (this.docked ? 'airlock' : 'start');
    this.spawnParty(at, { partner: false });
    this.junoPair = spawnJuno(this);
    spawnCrew(this);
    this.hudOpts = { resources: true, clock: true, clockLabel: this.docked ? 'NOVA TIME' : `DAY ${s.clock.day}` };

    // stations (ids helm, bunk, robot_bay, fabricator, comms are stable: autoplay uses them)
    this.addInteractable({ id: 'helm', x: P.helm.x, z: P.helm.z, radius: 1.3, label: 'Helm', handler: () => this.helm() });
    this.addInteractable({ id: 'bunk', x: P.bunk.x, z: P.bunk.z, radius: 1.3, label: 'Sleep', handler: () => this.bunk() });
    this.addInteractable({ id: 'robot_bay', x: P.bay.x, z: P.bay.z, radius: 1.3, label: 'Robot Healing Bay', handler: () => this.robotBay() });
    this.addInteractable({ id: 'fabricator', x: P.fab.x, z: P.fab.z, radius: 1.3, label: 'Fabricator', handler: () => this.fabricator() });
    this.addInteractable({ id: 'comms', x: P.comms.x, z: P.comms.z, radius: 1.3, label: 'Comms', handler: () => this.commsConsole() });
    this.addInteractable({ id: 'shuttle', x: P.shuttle.x, z: P.shuttle.z, radius: 1.4, label: this.docked ? 'Drop pod' : 'Descend', handler: () => this.descend() });
    this.addInteractable({ id: 'cargo', x: P.cargo.x, z: P.cargo.z, radius: 1.2, label: 'Cargo', handler: () => this.cargo() });
    this.addInteractable({ id: 'duty_board', x: P.duty.x, z: P.duty.z + 0.6, radius: 1.2, label: 'Crew Roster', handler: () => this.roster(null) });
    this.addInteractable({ id: 'galley', x: P.galley.x, z: P.galley.z - 0.6, radius: 1.0, label: 'Kettle', handler: () => this.galley() });
    this.addInteractable({ id: 'airlock', x: P.airlock.x, z: P.airlock.z, radius: 1.0, label: 'Airlock', handler: () => this.airlock() });
    for (const st of ['engines', 'shields', 'weapons', 'sensors'] as const) {
      const pt = P[st];
      this.addInteractable({ id: `station_${st}`, x: pt.x, z: pt.z, radius: 1.2, label: `${SYSTEM_NAME[st]} station`, handler: () => this.station(st) });
    }

    // arrival states
    if (!isFlag('cora_met')) this.cutscene(this.firstBoarding(), 'cora');
    else if (p.signalLost) this.cutscene(this.signalWake(p.signalLost), 'signal_lost');
    else if (p.evac !== undefined) this.cutscene(this.evacWake(p.evac), 'evac');
    else if (p.returned !== undefined) this.cutscene(this.welcomeBack(p.returned), 'returned');
    else if (p.arrived) this.cutscene(this.arrival(), 'arrived');
    else {
      this.ui.banner('Galactic Cruiser Series 3', this.whereText(), 3);
      this.defaultObjective();
    }
    this.room = roomAt(this.player?.x ?? 0, this.player?.z ?? 0);
    this.markRoom(this.room, true);
  }

  private whereText(): string {
    const s = gs();
    return this.docked ? 'Docked at Nova Galactica' : `In orbit over ${worldName(s.galaxy.current)}`;
  }

  private defaultObjective(): void {
    const s = gs();
    if (!isFlag('first_sleep')) setObjective('Sleep in your bunk ({c:amber}Quarters{/c})');
    else if (s.story.phase <= 1 && !s.galaxy.restored.includes(1)) {
      if (s.galaxy.current === 1) setObjective('Descend to {c:cyan}Halcyon{/c} from the {c:amber}Shuttle Bay{/c}');
      else setObjective('Take the helm and return to {c:cyan}Halcyon{/c}');
    } else if (s.galaxy.current === 499 && s.story.phase >= 3) setObjective('Descend to {c:cyan}Cantor\'s Deep{/c}');
    else if (s.story.phase >= 2) setObjective('Take the helm and choose your next world');
    else if (!s.story.objective || /^Descend to/.test(s.story.objective)) {
      // Under Orders with Halcyon done: never leave a stale "descend" order from the last world
      setObjective('Take the helm and follow your orders to the next relay');
    }
  }

  // ───────────────────────────── shared helpers (npcs.ts uses these) ─────────────────────────────

  /** say() with an inline speaker (crew robots). */
  *talkAs(sp: SpeakerRef, lines: string | string[]): Co {
    yield* say(sp, lines);
  }

  *sayLine(s: string | null, t: string | string[]): Co {
    yield* say(s as SpeakerRef, t);
  }

  /** After talking to a crew robot: offer the roster. */
  *offerRoster(station: ShipSystemId | null): Co {
    const i = yield* choose(null, ['Change stations', 'Carry on']);
    if (i === 0) yield* this.roster(station);
  }

  /** Play an authored beat (cues: music, sfx, jingle, pause, fade). */
  *beat(b: Beat | string): Co {
    const beat = typeof b === 'string' ? getBeat(b) : b;
    const e = this.engine;
    yield* runBeat(beat, {
      say: (l) => say(l.name ? { name: l.name, portrait: 'p_crew_a', voice: 'default' } : (l.s as SpeakerRef), l.t),
      choose: (prompt, options, opts) => choose(prompt, options, { speaker: opts?.speaker }),
      cue: (name, arg) => {
        if (name === 'music' && typeof arg === 'string') audio(() => e.audio.playMusic(arg as MusicId, { fade: 1 }));
        else if (name === 'sfx' && typeof arg === 'string') audio(() => e.audio.sfx(arg as SfxId));
        else if (name === 'jingle' && typeof arg === 'string') audio(() => e.audio.jingle(arg as JingleId));
        else if (name === 'pause' && typeof arg === 'number' && !e.fast) return (function* (): Co { yield Math.min(2, arg); })();
        else if (name === 'fade') return this.nightDown(typeof arg === 'number' ? arg : 1);
        return undefined;
      },
      onChoice: (key, index) => {
        gs().story.flags[key] = index;
      },
    });
  }

  private *nightDown(sec = 1.2): Co {
    this.ui.hudVisible = false;
    const a0 = this.night.a;
    yield* tween(this.engine.fast ? 0 : sec, (t) => (this.night.a = a0 + (1 - a0) * t));
    this.night.a = 1;
  }

  private *nightUp(sec = 1.2): Co {
    yield* tween(this.engine.fast ? 0 : sec, (t) => (this.night.a = 1 - t));
    this.night.a = 0;
    this.ui.hudVisible = true;
  }

  // ───────────────────────────── arrival states ─────────────────────────────

  private *firstBoarding(): Co {
    const s = gs();
    const pl = this.player!;
    this.night.a = 1;
    this.night.text = '';
    yield 0.3;
    sfxSafe('airlock_cycle');
    yield* this.nightUp(0.9);
    // a slow look down the length of the ship, then the viewscreen
    yield* camZoom(1.12, 0.01);
    yield* camPan(P.airlock.x + 4, 7.2, 0.01);
    this.ui.banner('Galactic Cruiser Series 3', 'Docked at Nova Galactica', 3.5);
    yield* camPan(P.helm.x, 5.5, 3.2);
    yield* camZoom(0.82, 1.0);
    yield 0.6;
    yield* camZoom(1, 0.8);
    // CORA speaks from her panel on the stern wall by the airlock: pan back from the bow to frame the player and that
    // console together (their midpoint, a touch wider), the player turned toward it; free follow resumes afterwards.
    const stand = { x: P.airlock.x + 2.4, z: P.airlock.z };
    yield* camPan((stand.x + CORA_PANEL.x) / 2 + 0.6, (stand.z + CORA_PANEL.z) / 2 - 0.3, this.engine.fast ? 0.01 : 1.6);
    yield* walkTo(pl, stand.x, stand.z, { timeout: this.engine.fast ? 0.05 : 2 });
    pl.face('left');
    yield* camZoom(1.1, this.engine.fast ? 0.01 : 0.6); // distance x zoom: >1 pulls back
    yield* this.beat('cora_boarding');
    if (s.partner.assigned) yield* this.beat('juno_ship_arrival');
    yield* camZoom(1, this.engine.fast ? 0.01 : 0.6);
    yield* camFollow(pl, this.engine.fast ? 0 : 0.6);
    setFlag('cora_met');
    log('story', 'Boarded the Galactic Cruiser Series 3 and met CORA.');
    setObjective('Sleep in your bunk ({c:amber}Quarters{/c})');
  }

  private *arrival(): Co {
    const s = gs();
    const w = safeWorld(s.galaxy.current);
    const name = worldName(s.galaxy.current);
    this.ui.banner(name, `In orbit • ${w ? BIOME_WORD[w.biome] : 'Unknown'}`, 3.5);
    // the viewscreen first
    if (this.player) {
      yield* camPan(P.helm.x + 0.5, 3.5, 0.01);
      yield* camZoom(0.8, 0.01);
      sfxSafe('thrusters', { volume: 0.5 });
      yield* shake(0.08, 0.5);
      yield* camZoom(1, 1.4);
      yield* camFollow(this.player, 0.6);
    }
    const lines: string[] = [];
    if (s.galaxy.current === 0) lines.push('Home port. Nova Galactica has the hangar lit for us. The pod will take you down.');
    else if (w) {
      const pop = w.population.humans + w.population.robots;
      lines.push(`In orbit over {c:cyan}${name}{/c}. ${BIOME_WORD[w.biome]} world. ${pop > 0 ? `${pop.toLocaleString('en-US')} souls and machines below.` : 'Nobody home, as far as I can tell.'}`);
      if (s.galaxy.restored.includes(s.galaxy.current)) lines.push('Its relay is already broadcasting. It sounds very pleased with itself.');
      else if (w.lighthouse) lines.push('This is one of the Lighthouses. Its relay is old and very loud. Or it was.');
      const mod = SUIT_MODS.find((m) => m.hazard === w.hazard);
      if (mod && !s.player.suit.mods.includes(mod.id)) lines.push(`Surface reads ${w.hazard}. ${/^[AEIOU]/i.test(mod.name) ? 'An' : 'A'} ${mod.name} would help. The Fabricator can make one.`);
    }
    if (lines.length) yield* say('cora', lines);
    if (s.ship.fuel <= 1 && s.galaxy.current !== 0) yield* this.beat('cora_low_fuel');
    yield* this.greetNewCrew();
    if (s.galaxy.current === 499) setObjective('Descend to {c:cyan}Cantor\'s Deep{/c} from the {c:amber}Shuttle Bay{/c}');
    else setObjective(`Descend to {c:cyan}${name}{/c} from the {c:amber}Shuttle Bay{/c}, or take the helm`);
  }

  private *welcomeBack(world: number): Co {
    const s = gs();
    const name = worldName(world);
    this.ui.banner('Galactic Cruiser Series 3', `In orbit over ${name}`, 3);
    sfxSafe('landing', { volume: 0.6 });
    yield* shake(0.06, 0.4);
    yield 0.4;
    if (s.galaxy.restored.includes(world)) yield* say('cora', [`Welcome back. The relay on ${name} is broadcasting. I can hear it from here.`, 'It is a nice sound. I am keeping a copy.']);
    else yield* say('cora', 'Welcome back. Pod stowed. The relay down there is still dark, if you want another try.');
    if (s.robot.integrity < s.robot.integrityMax * 0.5) yield* say('robot', 'My integrity is low. The Healing Bay has biogel. Just saying.');
    yield* this.greetNewCrew();
    this.defaultObjective();
  }

  private *evacWake(world: number): Co {
    const s = gs();
    this.night.a = 1;
    this.night.text = 'Back aboard';
    this.night.sub = worldName(world);
    this.ui.hudVisible = false;
    this.player?.play('ko', { then: 'hold' });
    yield this.engine.fast ? 0 : 1.4;
    sfxSafe('wake');
    yield* this.nightUp(1.6);
    this.player?.play(null);
    yield* say('cora', ['You are aboard. Your robot carried you to the pod and would not let go of your sleeve.', 'Please do not make that a habit.']);
    yield* say('robot', s.robot.integrity < s.robot.integrityMax * 0.5 ? 'I am a bit dented. The Healing Bay can fix that. You first, though.' : 'You are safe. That is the only number I care about.');
    yield* this.greetNewCrew();
    setObjective(`Rest in your bunk, then repair {robot} in the {c:violet}Healing Bay{/c}`);
  }

  /** Signal lost: CORA brought everyone home; wake in the bunk (health 100%, robots at the floor, scrap lost). */
  private *signalWake(w: SignalLostWake): Co {
    const s = gs();
    this.night.a = 1;
    this.night.text = 'Signal lost';
    this.night.sub = w.world > 0 ? `Recovered from ${worldName(w.world)} • Day ${s.clock.day}` : `Day ${s.clock.day}`;
    this.ui.hudVisible = false;
    if (this.player) this.teleportPlayer(P.sleepAt.x, P.sleepAt.z, 'down');
    this.snapParty();
    this.player?.play('ko', { then: 'hold' });
    yield this.engine.fast ? 0 : 1.6;
    sfxSafe('wake');
    yield* this.nightUp(1.6);
    this.player?.play(null);
    this.ui.hudVisible = true;
    this.particles.burst('sparkles', P.sleepAt.x, 0.8, P.sleepAt.z, 10, { radius: 0.6, color: '#6fe6ff' });
    if (w.scrapLost > 0) this.ui.toast(`Recovery cost: -${w.scrapLost} scrap`, 'i_scrap', 5);
    yield* say('cora', [
      'Good morning. You are in your bunk, and everyone came home.',
      'Your robots are at half integrity. The Robot Bay can do the rest, or a proper night of sleep.',
    ]);
    yield* say('robot', w.reason === 'hazard' ? 'You stopped answering. Please do not do that again.' : 'We will be ready next time. I have been running the fight back in my head.');
    yield* this.greetNewCrew();
    setObjective('Repair your robots in the {c:violet}Robot Bay{/c}, or sleep in your {c:amber}bunk{/c}');
  }

  private *greetNewCrew(): Co {
    const s = gs();
    const seen = Number(s.ext[EXT_CREW_SEEN] ?? 0) || 0;
    s.ext[EXT_CREW_SEEN] = s.ship.crew.length;
    const fresh = s.ship.crew.slice(seen);
    if (!fresh.length || seen > s.ship.crew.length) return;
    const names = fresh.map((c) => c.name).join(', ');
    jingleSafe('discovery');
    yield* say('cora', [`New crew aboard: ${names}.`, 'Assign stations at the duty board in the corridor. Crew at a station make it stronger.']);
  }

  // ───────────────────────────── stations ─────────────────────────────

  private *helm(): Co {
    if (!isFlag('first_sleep')) {
      yield* say('cora', 'We are docked until the Halcyon jump tonight. Sleep first; I will fly while you dream.');
      return;
    }
    sfxSafe('ui_open');
    if (this.player) {
      this.player.face('right');
      yield* camZoom(0.85, 0.5);
    }
    sfxSafe('jump_charge', { volume: 0.4 });
    this.engine.goto('galaxy', undefined, 'fade');
    yield 1;
  }

  private *bunk(): Co {
    if (isFlag('first_sleep')) {
      const i = yield* choose('Your bunk. Sleep until morning?', ['Sleep', 'Sleep and save to a slot', 'Not yet']);
      if (i === 2) return;
      let slot: SaveSlot | null = null;
      if (i === 1) slot = yield* this.pickSlot();
      yield* this.sleepNight(slot);
    } else yield* this.sleepNight(null);
  }

  /** Which slot this night is saved to (null: none). A damaged slot asks first; one from a newer version is refused. */
  private *pickSlot(): Co<SaveSlot | null> {
    const slots: SaveSlot[] = ['slot1', 'slot2', 'slot3'];
    for (;;) {
      const labels = slots.map((sl, i) => {
        const { state, file } = slotInfo(sl);
        return `Slot ${i + 1} (${{ empty: 'empty', newer: 'newer version', unreadable: 'damaged', ok: `Day ${file?.state.clock.day ?? '?'}` }[state]})`;
      });
      const k = yield* choose('Save to which slot?', [...labels, 'Cancel']);
      const slot = slots[k];
      if (!slot) return null;
      const { state } = slotInfo(slot);
      if (state === 'newer') yield* say(null, `Slot ${k + 1} belongs to a newer version of the game. It cannot be used here.`);
      else if (state !== 'unreadable') return slot;
      else if ((yield* choose(`Slot ${k + 1} holds a damaged save. Overwrite it?`, ['Choose another slot', 'Overwrite'], { cancel: 0 })) === 1) return slot;
    }
  }

  /** The night: heal to 100, next morning, autosave (+ an optional slot). The first night is the jump to Halcyon. */
  *sleepNight(slot: SaveSlot | null): Co {
    const s = gs();
    const first = !isFlag('first_sleep');
    const pl = this.player;
    if (pl) yield* walkTo(pl, P.sleepAt.x, P.sleepAt.z, { timeout: this.engine.fast ? 0.05 : 2 });
    this.night.text = first ? 'The jump to Halcyon' : 'Night aboard the Galactic Cruiser Series 3';
    this.night.sub = '';
    if (first) yield* this.beat('cora_sleep');
    else {
      yield* say('cora', 'Lights down. Goodnight, Specialist.');
      sfxSafe('sleep');
    }
    if (this.night.a < 1) yield* this.nightDown(1.2);
    // overnight
    setHealth(100);
    nextMorning();
    s.robot.energy = s.robot.energyMax;
    repairAllRobots();
    healCrew(s, 8 * 60); // wounds from ship fights
    let patched = 0;
    if (!first) {
      const staffed = s.ship.crew.filter((c) => c.station).length;
      patched = Math.min(staffed, s.ship.hullMax - s.ship.hull);
      s.ship.hull += patched;
    }
    if (first) {
      setFlag('first_sleep');
      s.galaxy.current = 1;
      if (!s.galaxy.visited.includes(1)) s.galaxy.visited.push(1);
      s.stats.jumps++;
      s.stats.worldsVisited++;
      s.story.chapter = 'halcyon';
      this.docked = false;
      log('story', 'Slept through the overnight trip. Woke in orbit over Halcyon.');
    }
    this.night.sub = `Day ${s.clock.day}`;
    s.location = { scene: 'ship', spawn: 'bunk' };
    this.teleportPlayer(P.sleepAt.x, P.sleepAt.z, 'down');
    this.snapParty();
    moveJuno(this.junoPair);
    if (first) {
      // swap the viewscreen from the hangar to Halcyon while the lights are down
      this.swapViewscreen();
      this.hudOpts.clockLabel = `DAY ${s.clock.day}`;
    }
    yield this.engine.fast ? 0 : 2.2;
    sfxSafe('wake');
    yield* this.nightUp(1.2);
    if (autosave()) this.ui.toast('Saved', 'i_save');
    if (slot && save(slot)) {
      this.ui.toast(`Saved to ${slot.replace('slot', 'slot ')}`, 'i_save');
      jingleSafe('save');
    }
    sfxSafe('heal');
    this.particles.burst('sparkles', P.sleepAt.x, 0.8, P.sleepAt.z, 14, { radius: 0.6, color: '#a6e07a' });
    if (first) {
      yield* this.beat('cora_wake');
      setObjective('Descend to {c:cyan}Halcyon{/c} from the {c:amber}Shuttle Bay{/c}');
    } else {
      yield* say('cora', `Good morning. Day ${s.clock.day}. Health at one hundred percent.${patched ? ` The crew patched ${patched} hull overnight.` : ''}`);
      this.defaultObjective();
    }
  }

  private swapViewscreen(): void {
    try {
      const s = gs();
      const w = safeWorld(s.galaxy.current);
      const biome = w?.biome ?? 'terran';
      const id = viewscreenSprite({ kind: 'world', biome, seed: w?.seed ?? s.galaxy.current, ringed: biome === 'gas' || (w?.seed ?? 0) % 7 === 3 });
      this.addProp({ type: 'billboard', id: 'view_live', x: 31.5, z: 1.2, y: 0.26, sprite: id, dynamic: true });
    } catch (e) {
      console.warn('[ship] viewscreen swap failed', e);
    }
  }

  /** Walk the robot to a spot (the follower pauses). */
  private *robotTo(x: number, z: number, face: 'up' | 'down' | 'left' | 'right' = 'up'): Co {
    const r = this.robot;
    if (!r) return;
    if (this.follower) this.follower.paused = true;
    this.robotAway = true;
    yield* walkTo(r, x, z, { timeout: this.engine.fast ? 0.05 : 2.5 });
    if (Math.hypot(r.x - x, r.z - z) > 0.6) r.place(x, z);
    r.face(face);
  }

  private releaseRobot(): void {
    const r = this.robot;
    if (r) r.play(null);
    if (this.follower) this.follower.paused = false;
    this.robotAway = false;
  }

  private *robotBay(tab = 0): Co {
    const s = gs();
    const r = this.robot;
    yield* this.robotTo(P.cradle.x, P.cradle.z + 0.25, 'down');
    if (r) {
      sfxSafe('robot_powerdown', { volume: 0.5 });
      r.flash('#6fe6ff', 0.4);
    }
    const em = this.particles.emitter('sparkles', { rate: 5, at: { x: P.cradle.x, y: 0.6, z: P.cradle.z + 0.2 }, radius: 0.5, color: '#6fe6ff' });
    if (!isFlag('ship_bay_seen')) {
      setFlag('ship_bay_seen');
      yield* say('cora', ['The cradle reads your robot down to the last bolt.', 'Biogel and alloy repair it. Components upgrade it. The robot gets a say, too.']);
    }
    const fx = (k: BayFx) => {
      if (!r) return;
      if (k === 'repair') {
        r.flash('#a6e07a', 0.5);
        this.particles.burst('sparkles', r.x, 0.8, r.z, 16, { radius: 0.5, color: '#a6e07a' });
        sfxSafe('heal');
      } else if (k === 'upgrade') {
        r.flash('#ffffff', 0.4);
        r.play('ability', { restart: true, then: 'auto' });
        this.particles.burst('sparks', r.x, 0.9, r.z, 22, { radius: 0.5, color: '#ffb85c' });
        this.camera.shake(0.05, 0.25);
        jingleSafe('item_get');
      }
    };
    let t = tab;
    for (let guard = 0; guard < 50; guard++) {
      const panel = new BayPanel(fx, t, this.engine);
      const req = yield* runPanel(this.ui, panel);
      t = panel.tab;
      if (req !== 'sim') break;
      yield* this.trainingSim();
    }
    em.stop();
    if (r) {
      sfxSafe('robot_reboot', { volume: 0.5 });
      sfxSafe(`robot_beep_${s.robot.role ?? 'engineer'}` as SfxId);
    }
    this.releaseRobot();
  }

  /** Training Sim: a repeatable engagement near the squad's level; XP kept, nothing else lost (items, Index). */
  private *trainingSim(): Co {
    const s = gs();
    const n = (Number(s.ext['ship.simRuns']) || 0) + 1;
    s.ext['ship.simRuns'] = n;
    const inv = { ...s.inventory };
    const seen = [...s.index.seen];
    try {
      const setup = trainingSetup(squadUnits(s), (s.galaxy.seed ^ (n * 0x9e3779b1)) >>> 0);
      const res = yield* openEngagement(this.engine, setup, {});
      s.inventory = inv;
      s.index.seen = seen;
      const xp = Object.values(res.xp).reduce((a, b) => a + b, 0);
      this.ui.toast(res.outcome === 'win' ? `Sim cleared: +${xp} XP` : 'Sim ended. Nothing was lost.', 'i_star', 3);
    } catch (e) {
      s.inventory = inv;
      s.index.seen = seen;
      console.warn('[ship] training sim failed', e);
    }
  }

  private *fabricator(tab = 0): Co {
    const r = this.robot;
    yield* this.robotTo(P.fabRobot.x, P.fabRobot.z, 'left');
    if (!isFlag('ship_fab_seen')) {
      setFlag('ship_fab_seen');
      yield* say('cora', ['The Fabricator. Scrap and components in, ship parts out.', 'Your robot does the fiddly bits. It is very proud of its welds.']);
    }
    // the robot works the bench while the panel is open
    const work = this.run((function* (sc: ShipScene): Co {
      for (let n = 0; ; n++) {
        yield 1.1;
        if (!r) continue;
        r.play('ability', { restart: true, then: 'auto' });
        if (n % 2 === 0) sc.particles.burst('sparks', 16.9, 1.0, 2.2, 5, { radius: 0.2, color: '#ffd9a0' });
      }
    })(this), 'fab_work');
    const fx = (k: FabFx) => {
      if (k === 'fabricate' || k === 'weapon') {
        r?.play('ability', { restart: true, then: 'auto' });
        this.particles.burst('sparks', 16.6, 1.1, 2.1, 26, { radius: 0.5, color: '#ffb85c' });
        this.camera.shake(0.06, 0.25);
        jingleSafe('item_get');
      } else if (k === 'sell') {
        this.particles.burst('puff', 16.6, 0.8, 2.3, 10, { radius: 0.4 });
      } else if (k === 'paint') {
        this.refreshLook(true);
        emitChange();
        if (this.player) this.particles.burst('sparkles', this.player.x, 1, this.player.z, 18, { radius: 0.5, color: gs().player.suit.color });
      }
    };
    yield* runPanel(this.ui, new FabPanel(fx, tab));
    work.cancel();
    this.releaseRobot();
  }

  private *commsConsole(tab = 0): Co {
    if (this.player) this.player.face('up');
    sfxSafe('radio_chatter', { volume: 0.4 });
    let t = tab;
    for (let guard = 0; guard < 20; guard++) {
      const panel = new CommsPanel(t);
      const req = yield* runPanel(this.ui, panel);
      t = panel.tab;
      if (!req) return;
      if (req === 'scan') yield* this.sweep();
      else if (req.startsWith('play:')) yield* this.playComm(req.slice(5));
      else if (req.startsWith('shard:')) yield* this.readShard(req.slice(6));
    }
  }

  private *sweep(): Co {
    const s = gs();
    s.ext[EXT_SCAN_DAY] = s.clock.day;
    sfxSafe('scan');
    sfxSafe('relay_tune', { volume: 0.5 });
    yield this.engine.fast ? 0 : 0.8;
    let sector: 0 | 1 | 2 | 3 | 4 = 0;
    try {
      sector = sectorOf(s.galaxy.current) as 0 | 1 | 2 | 3 | 4;
    } catch {
      sector = 0;
    }
    const heard = heardComms();
    const c = pickComm({ source: 'console', stage: storyStage(), sector, heard }, seqRng(s.clock.day * 131 + heard.length * 7 + 3));
    if (!c || heard.includes(c.id)) {
      yield* say('cora', 'Only static on the long band today. I will sweep again tomorrow.');
      return;
    }
    recordComm(c.id);
    yield* say('cora', 'Something on the long band. Playing it now.');
    yield* this.playComm(c.id);
  }

  private *playComm(id: string): Co {
    const c = getComm(id);
    if (!c) return;
    recordComm(id); // replays from other owners' logs land in the ship's own list too (idempotent)
    sfxSafe('static_burst');
    this.ui.flash('#ff4fd8', 0.15);
    yield* say('comms', c.pages);
    sfxSafe('static_burst', { volume: 0.5 });
  }

  private *readShard(id: string): Co {
    const sh = getShard(id);
    if (!sh) return;
    recordShard(id);
    sfxSafe('ui_confirm');
    yield* say({ name: sh.title, portrait: 'p_unknown', voice: 'radio', color: '#ffe2a8' }, sh.pages);
  }

  private *cargo(): Co {
    sfxSafe('door_open', { volume: 0.4 });
    yield* runPanel(this.ui, new CargoPanel());
  }

  *roster(focus: ShipSystemId | null): Co {
    yield* runPanel(this.ui, new CrewPanel(() => recrew(this), focus));
  }

  private *station(st: ShipSystemId): Co {
    const s = gs();
    const sys = s.ship.systems[st];
    const crew = s.ship.crew.filter((c) => c.station === st).map((c) => c.name);
    sfxSafe('ui_open');
    const lines = [`${SYSTEM_NAME[st]}: level ${sys.level}, ${sys.power} bar${sys.power === 1 ? '' : 's'} of power${sys.damage ? `, ${sys.damage} damaged` : ''}.`];
    lines.push(crew.length ? `Crewed by ${crew.join(' and ')}.` : 'Nobody at this station. A crew robot here would help in a fight.');
    yield* say('cora', lines);
    const i = yield* choose(null, ['Crew roster', 'Upgrade at the Fabricator', 'Done']);
    if (i === 0) yield* this.roster(st);
    else if (i === 1) yield* say('cora', 'The Fabricator is in the north wing, between Comms and the Healing Bay.');
  }

  private *galley(): Co {
    const n = bump('kettle');
    sfxSafe('pickup', { volume: 0.5 });
    const lines = [
      'You make a cup of something hot. The kettle clicks off exactly when it should.',
      'Tea again. The mug says NOVA GALACTICA: WE ARE OVER THE MOON.',
      'You lean on the counter and watch the stars drift past the window for a while.',
    ];
    yield* say(null, lines[n % lines.length]!);
    if (n === 0) yield* say('cora', 'That kettle is the only thing aboard that does exactly what it is told. I envy it.');
  }

  private *airlock(): Co {
    if (this.docked) yield* say('cora', 'Nova Galactica is outside. Command would like you aboard tonight. So would I.');
    else yield* say('cora', 'That is the airlock. Outside is vacuum. I would use the drop pod.');
  }

  /** Shuttle Bay: world 0 -> nova { hub }, 499 -> finale, else planet { world }. */
  *descend(confirm = true): Co {
    const s = gs();
    if (!isFlag('first_sleep')) {
      yield* say('cora', 'The pod stays clamped while we are docked. Tonight we jump to Halcyon. Bunk first, Specialist.');
      return;
    }
    const world = s.galaxy.current;
    const name = worldName(world);
    if (confirm) {
      const i = yield* choose(`Take the drop pod down to ${name}?`, ['Descend', 'Not yet']);
      if (i !== 0) return;
    }
    const pl = this.player;
    if (pl) {
      yield* walkTo(pl, P.podDoor.x, P.podDoor.z - 0.4, { timeout: this.engine.fast ? 0.05 : 2 });
      sfxSafe('door_open');
      yield this.engine.fast ? 0 : 0.3;
      pl.hide();
      this.robot?.hide();
      sfxSafe('door_close');
    }
    log('mission', `Took the drop pod down to ${name}.`);
    sfxSafe('takeoff');
    yield* shake(0.18, 0.8);
    this.particles.burst('smoke', P.podDoor.x, 0.4, P.podDoor.z + 0.8, 18, { radius: 0.8 });
    yield this.engine.fast ? 0 : 0.6;
    this.goDown(world);
    yield 1;
  }

  goDown(world: number): void {
    if (world === 0) this.engine.goto('nova', { hub: true }, 'fade');
    // Cantor's Deep: the finale scene; if it is not registered (yet), the planet scene still lands there
    else if (world === 499 && this.engine.scenes.has('finale')) this.engine.goto('finale', {}, 'fade');
    else this.engine.goto('planet', { world }, 'fade');
  }

  // ───────────────────────────── per tick ─────────────────────────────

  protected override tick(dt: number): void {
    this.barks.update(dt);
    this.roomT += dt;
    const pl = this.player;
    if (!pl) return;
    if (this.robotAway && !this.inCutscene && this.follower?.paused) this.releaseRobot();
    const r = roomAt(pl.x, pl.z);
    if (r && r.id !== this.room?.id) {
      this.room = r;
      this.roomT = 0;
      this.markRoom(r, false);
    }
    if (!this.inCutscene && !this.engine.ui.blocking && isFlag('cora_met')) {
      this.quipT += dt;
      if (this.quipT > QUIP_EVERY && !this.barks.busy) {
        this.quipT = 0;
        const q = CORA_QUIPS[bump('cora_quip') % Math.max(1, CORA_QUIPS.length)];
        if (q) this.barks.push('CORA', String(Array.isArray(q.t) ? q.t[0] : q.t));
      }
    }
  }

  private markRoom(r: RoomDef | null, silent: boolean): void {
    if (!r) return;
    const s = gs();
    const seen = Array.isArray(s.ext[EXT_ROOMS]) ? (s.ext[EXT_ROOMS] as string[]) : [];
    if (seen.includes(r.id)) return;
    s.ext[EXT_ROOMS] = [...seen, r.id];
    if (!silent && isFlag('cora_met')) this.barks.push('CORA', r.cora);
  }

  override drawUI(ui: UI): void {
    super.drawUI(ui);
    if (!this.inCutscene && !ui.blocking && !this.engine.dialogue.open) {
      this.barks.draw(ui);
      // room tag under the clock
      if (this.room && this.night.a <= 0) {
        const a = Math.min(1, this.roomT / 0.3) * (this.roomT < 3 ? 1 : Math.max(0.35, 1 - (this.roomT - 3) / 1.5));
        ui.text(this.room.name.toUpperCase(), ui.w / 2, 34, { font: 'small', align: 'center', color: '#ffe2a8', alpha: a, shadow: true });
      }
    }
    if (this.night.a > 0) {
      ui.rect(0, 0, ui.w, ui.h, '#03040a', Math.min(1, this.night.a));
      if (this.night.a > 0.6 && this.night.text) {
        const a = (this.night.a - 0.6) / 0.4;
        ui.text(this.night.text, ui.w / 2, ui.h / 2 - 10, { font: 'body', align: 'center', color: '#ffe2a8', alpha: a });
        if (this.night.sub) ui.text(this.night.sub, ui.w / 2, ui.h / 2 + 6, { font: 'small', align: 'center', color: '#7a849c', alpha: a });
      }
    }
  }

  // ───────────────────────────── debug ─────────────────────────────

  /** Open a station panel directly (tests). */
  openStation(which: 'bay' | 'fab' | 'comms' | 'crew' | 'cargo', tab = 0): void {
    const co = which === 'bay' ? this.robotBay(tab) : which === 'fab' ? this.fabricator(tab) : which === 'comms' ? this.commsConsole(tab) : which === 'crew' ? this.roster(null) : this.cargo();
    this.cutscene(co, `debug_${which}`);
  }

  info(): Record<string, unknown> {
    const s = gs();
    return {
      docked: this.docked, world: s.galaxy.current, worldName: worldName(s.galaxy.current), room: this.room?.id ?? null,
      player: this.player ? { x: +this.player.x.toFixed(2), z: +this.player.z.toFixed(2) } : null,
      robot: this.robot ? { x: +this.robot.x.toFixed(2), z: +this.robot.z.toFixed(2) } : null,
      health: s.player.health, day: s.clock.day, scrap: s.ship.scrap, fuel: s.ship.fuel, hull: `${s.ship.hull}/${s.ship.hullMax}`,
      robotLv: s.robot.level, integrity: `${s.robot.integrity}/${s.robot.integrityMax}`, energy: `${s.robot.energy}/${s.robot.energyMax}`,
      upgrades: [...s.robot.upgrades], systems: Object.fromEntries(Object.entries(s.ship.systems).map(([k, v]) => [k, v.level])),
      reactor: s.ship.reactor, weapons: [...s.ship.weapons], suit: { color: s.player.suit.color, mods: [...s.player.suit.mods] },
      crew: s.ship.crew.map((c) => `${c.name}:${c.station ?? 'off'}`), modal: this.ui.top()?.id ?? null,
      rooms: ROOMS.length, interactables: [...this.interactables.keys()],
    };
  }
}

function safeWorld(i: number) {
  try {
    return getWorld(i) ?? null;
  } catch {
    return null;
  }
}

export type { ShipPanel };
