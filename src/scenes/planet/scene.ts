// The planet mission scene { world }: the core gameplay loop. Lands the party (shuttle cutscene), builds the
// generated or authored layout, runs field combat and banks its rewards, gates (own ability or Partner Assist),
// zones, points of interest, colonists, Lighthouse keepers, trade at restored colonies, the relay climax (SIGNAL
// TUNING -> REBOOT DEFENSE -> RESTORED) and leaving by the landing beacon. Halcyon (world 1) runs the tutorial.

import {
  banner, camFollow, camPan, choose, fadeOut, say, sfx, walkTo, type Actor, type Co, type Engine, type Interactable, type UI,
} from '../../engine';
import { ABILITIES, GATE_LABEL, type GateSite, type Hazard, type WorldInfo } from '../../contracts/gameplay';
import { PARTNER_ROLE, ROLE_COLOR, type CrewMember, type Role } from '../../contracts/state';
import { SECTOR_NAMES } from '../../contracts/gameplay';
import {
  attachCombat, addGateBlockers, applySolvedGate, canSolve, constructScrap, performGateSolution, sequenceFor, ROBOT_SLOTS, PLAYER_SKILLS,
  type CombatController, type EnemyHandle,
} from '../../systems/combat';
import { getStoryline, LIGHTHOUSES, WORLD } from '../../systems/galaxy';
import type { Storyline } from '../../systems/galaxy';
import { regionAt, type PlanetLayout, type PlanetPoi } from '../../systems/planetgen';
import { gateContext, getHint, lighthouseBeat, pickBanter, type BanterContext, type HintContext } from '../../data/story';
import {
  GameScene, addRobotXp, autosave, gs, isFlag, log, partnerRole, setObjective, textVars,
} from '../../game';
import { KEEPERS, layoutFor, lighthouseSpot, worldInfo, type KeeperDef } from './layouts';
import {
  bankLedger, isRestored, isTaken, ledger, ledgerAdd, ledgerCount, loseLedger, markTaken, worldMission, type WorldMission,
} from './mission';
import { dollSpeaker, EVAC_LINES, GATE_WAIT, HALCYON_EARLY_LEAVE, playBeat } from './beats';
import { Shuttle } from './shuttle';
import { RelayFx } from './relayfx';
import { Zones } from './zones';
import { Defense } from './defense';
import { relayInteract, finishDefense } from './climax';
import { setupPois } from './pois';
import { Halcyon } from './halcyon';

export interface PlanetParams {
  world?: number;
  resume?: boolean;
  dev?: boolean;
}

/** Prompt verbs per gate sequence. */
const VERB: Record<string, string> = {
  bridge: 'Build a bridge', pontoon: 'Build a pontoon', platform: 'Build a platform', windbreak: 'Build a windbreak',
  fortify: 'Raise a shield wall', zip: 'Tether across', freeze: 'Freeze the water', cool: 'Cool the lava',
  calm: 'Calm the storm', foam: 'Foam bridge', catalyst: 'Dissolve the rubble', battery: 'Rig a bio-battery',
  blast: 'Demolish', topple: 'Topple the pylon', dismantle: 'Dismantle (slow)', vent: 'Crawl through the vent',
  hack: 'Hack the door', track: 'Follow the tracks', breach: 'Breach charge', recon: 'Recon flight',
  light: 'Scanner light', patch: 'Patch the power', bubble: 'Shield bubble',
};

interface GateRt {
  site: GateSite;
  solved: boolean;
  it: Interactable | null;
}

export class PlanetScene extends GameScene {
  worldIndex = WORLD.HALCYON as number;
  world!: WorldInfo;
  layout!: PlanetLayout;
  mission!: WorldMission;
  storyline!: Storyline;
  role: Role = 'engineer';
  partnerRole: Role = 'scout';
  combat: CombatController | null = null;
  relayFx!: RelayFx;
  shuttle: Shuttle | null = null;
  zones: Zones | null = null;
  defense: Defense | null = null;
  halcyon: Halcyon | null = null;
  keeper: KeeperDef | null = null;
  keeperActor: Actor | null = null;
  /** Relay restored on this world (now or before). */
  restored = false;
  /** The world was already restored when we landed (peaceful colony). */
  peaceful = false;
  climaxRunning = false;
  evacuating = false;
  leaving = false;
  gates: GateRt[] = [];
  relayIt: Interactable | null = null;
  colonistActors: Actor[] = [];
  readonly nestGroups = new Map<string, EnemyHandle[]>();
  /** Things to stop on teardown. */
  readonly disposers: (() => void)[] = [];
  private offs: (() => void)[] = [];
  private askN = 0;
  private banterT = 55;
  private banterN = 0;
  private lastAggro = false;
  private midPlayed = false;
  private t = 0;

  constructor(e: Engine) {
    super(e, 'planet');
  }

  get isHalcyon(): boolean {
    return this.worldIndex === WORLD.HALCYON;
  }
  get isLighthouse(): boolean {
    return LIGHTHOUSES.includes(this.worldIndex);
  }
  get juno(): Actor | null {
    return this.partner?.juno ?? null;
  }
  get partnerBot(): Actor | null {
    return this.partner?.robot ?? null;
  }
  get partnerFirst(): string {
    return (gs().partner.name || 'Juno').split(' ')[0]!;
  }

  // ───────────────────────────── setup ─────────────────────────────
  protected override setup(params: unknown): void {
    const p = (params ?? {}) as PlanetParams;
    const s = gs();
    const idx = p.world ?? s.location.worldIndex ?? s.galaxy.current ?? WORLD.HALCYON;
    this.worldIndex = idx > 0 && idx < 500 ? idx : WORLD.HALCYON;
    this.world = worldInfo(this.worldIndex);
    this.role = s.player.role ?? 'engineer';
    this.partnerRole = partnerRole() ?? PARTNER_ROLE[this.role];
    this.layout = layoutFor(this.worldIndex, this.role);
    this.mission = worldMission(this.worldIndex);
    this.storyline = getStoryline(this.world);
    this.restored = isRestored(this.worldIndex);
    this.peaceful = this.restored;
    ledger(this.worldIndex); // bank any stray ledger from another world

    // map: removable POI props (caches, fragments) are added dynamically by pois.ts
    const removable = new Set(this.layout.pois.filter((q) => q.kind === 'cache' || q.kind === 'fragment').map((q) => q.id));
    const map = { ...this.layout.map, props: (this.layout.map.props ?? []).filter((pr) => !pr.id || !removable.has(pr.id)) };
    this.loadGameMap(map);

    this.spawnParty('landing', { facing: 'down' });
    s.location = { scene: 'planet', spawn: 'landing', worldIndex: this.worldIndex };
    if (!s.galaxy.visited.includes(this.worldIndex)) s.galaxy.visited.push(this.worldIndex);
    this.mission.landings++;

    // the shuttle sits on the north half of the pad
    const L = this.layout.landing;
    this.shuttle = new Shuttle(this, L.x, L.z - 1.2, 0);
    this.collision.addBox({ minX: L.x - 1.5, maxX: L.x + 1.5, minZ: L.z - 1.85, maxZ: L.z - 0.55, h: 1.6 });

    this.relayFx = new RelayFx(this, this.layout);
    if (this.restored) {
      this.relayFx.lightBase();
      this.relayFx.startPulse();
      this.run(this.relayFx.beamUp(), 'beam');
    }

    // combat
    const pl = this.player!, rb = this.robot!;
    this.combat = attachCombat(this, {
      state: s, player: pl, robot: rb, partner: this.juno ?? undefined, partnerRobot: this.partnerBot ?? undefined,
      role: this.role, partnerRole: this.partnerRole, landingZone: { x: L.x, z: L.z },
    });
    if (this.partner) this.partnerPaused = true; // combat's partner brains drive Juno and their robot
    if (!this.restored) this.spawnEnemies();

    this.setupGates();
    this.setupKeeper();
    setupPois(this);
    this.zones = new Zones(this, this.layout, (id) => this.gateSolved(id), () => this.restored, this.role);
    this.listen();

    // relay + beacon (stable ids: autoplay fires them from anywhere)
    const R = this.layout.relay;
    this.relayIt = this.addInteractable({ id: 'relay', x: R.interact.x, z: R.interact.z, radius: 1.6, label: this.restored ? 'Relay console' : 'Restore the relay', handler: () => relayInteract(this) });
    const beacon = this.layout.pois.find((q) => q.kind === 'beacon') ?? { x: L.x + 2.4, z: L.z + 2.4 };
    this.addInteractable({ id: 'shuttle', x: beacon.x, z: beacon.z, radius: 1.7, label: 'Landing beacon: return to the ship', handler: () => this.leave() });

    if (this.isHalcyon) this.halcyon = new Halcyon(this);
    this.setMissionObjective();
    this.hudOpts = { resources: true };

    // entry
    if (p.resume) {
      this.cutscene(this.resumeEntry(), 'resume');
    } else if (this.halcyon && !isFlag('halcyon_landed')) {
      this.cutscene(this.halcyon.landing(), 'landing');
    } else {
      this.cutscene(this.landing(), 'landing');
    }
  }

  setMissionObjective(): void {
    const R = this.layout.relay;
    if (this.relayIt) this.relayIt.def.label = this.restored ? 'Relay console' : this.defense ? 'Relay rebooting: defend it' : 'Restore the relay';
    if (this.defense && !this.restored) setObjective('Defend the {c:cyan}relay{/c} while it reboots', { scene: 'planet', x: R.x, z: R.z });
    else if (!this.restored) setObjective(`Restore the {c:cyan}${this.world.name} relay{/c}`, { scene: 'planet', x: R.x, z: R.z });
    else {
      const b = this.layout.pois.find((q) => q.kind === 'beacon') ?? this.layout.landing;
      setObjective(this.peaceful ? `Visit ${this.world.name} • the beacon returns you to the ship` : 'Return to the {c:amber}landing beacon{/c}', { scene: 'planet', x: b.x, z: b.z });
    }
  }

  private spawnEnemies(): void {
    const c = this.combat!;
    const d = this.world.difficulty;
    const hpMul = 0.85 + 0.15 * (d - 1), dmgMul = 0.8 + 0.12 * (d - 1);
    for (const e of this.layout.enemies) {
      const h = c.spawnEnemy(e.id, e.x, e.z, { group: e.group, hpMul, dmgMul });
      if (e.group.startsWith('nest')) {
        const arr = this.nestGroups.get(e.group) ?? [];
        arr.push(h);
        this.nestGroups.set(e.group, arr);
      }
    }
  }

  // ───────────────────────────── entry cutscenes ─────────────────────────────
  /** Hide the party, drop the shuttle in, and let everyone step out. */
  *shuttleArrival(): Co {
    const party = [this.player, this.robot, this.juno, this.partnerBot].filter((a): a is Actor => !!a);
    for (const a of party) a.hide();
    const sh = this.shuttle!;
    sh.obj.position.y = 9;
    this.camera.lookAt(sh.x, sh.z + 1, true);
    yield 0.3;
    yield* sh.land(this.engine.fast ? 0.05 : 2.4);
    yield 0.35;
    sfx('door_open');
    for (const a of party) {
      a.show();
      this.particles.burst('puff', a.x, 0.3, a.z, 6, { radius: 0.4 });
    }
    this.snapParty();
    if (this.player) {
      yield* walkTo(this.player, this.player.x, this.player.z + 1.4, { timeout: 1.5 });
      yield* camFollow(this.player, 0.5);
    }
  }

  private *landing(): Co {
    yield* this.shuttleArrival();
    const w = this.world;
    yield* banner(w.name, `${w.designation} • ${w.biome[0]!.toUpperCase()}${w.biome.slice(1)} • ${SECTOR_NAMES[w.sector]}`);
    if (this.peaceful) {
      yield* say('robot', `${w.name} relay is steady. The colony is talking. Nobody here needs rescuing today.`);
      return;
    }
    if (this.keeper && this.mission.landings <= 1) {
      yield* playBeat(lighthouseBeat(this.keeper.key, 'arrival'), { speakers: this.keeperSpeakers() });
    } else if (this.mission.landings <= 1) {
      yield* say('comms', [`...${w.name} relay to... *static* ...anyone...`, this.storyline.hook]);
      yield* say('robot', getHint(this.role, 'relay', this.worldIndex));
    } else {
      yield* say('partner', pickBanter(this.partnerRole, 'idle', this.worldIndex + this.mission.landings).t);
    }
  }

  private *resumeEntry(): Co {
    yield 0.2;
    yield* banner(this.world.name, this.restored ? 'Relay online' : 'Mission in progress');
  }

  // ───────────────────────────── gates ─────────────────────────────
  gateSolved(id: string): boolean {
    return this.gates.find((g) => g.site.id === id)?.solved ?? true;
  }

  private setupGates(): void {
    for (const site of this.layout.gates) {
      const done = this.mission.gates[site.id];
      if (done) {
        applySolvedGate(this, site, done);
        this.gates.push({ site, solved: true, it: null });
        continue;
      }
      addGateBlockers(this, site);
      const g: GateRt = { site, solved: false, it: null };
      g.it = this.addInteractable({
        id: `gate:${site.id}`, x: site.use.x, z: site.use.z, radius: 1.8, label: GATE_LABEL[site.type], lock: false,
        handler: () => {
          this.solveGate(g, false);
        },
      });
      this.gates.push(g);
    }
    this.refreshGateLabels();
  }

  /** Label names the available solution: your ability, or Partner Assist [R]. */
  refreshGateLabels(): void {
    const lvl = gs().robot.level;
    for (const g of this.gates) {
      if (g.solved || !g.it) continue;
      const cs = canSolve(g.site, this.role, this.partnerRole, lvl);
      if (cs.own) {
        const a = ABILITIES.find((x) => x.id === cs.own);
        const seq = sequenceFor(cs.own, g.site.type);
        g.it.def.label = `${seq ? VERB[seq] ?? a?.name : a?.name} [${a?.name ?? cs.own}]`;
      } else if (cs.assist) {
        const seq = sequenceFor(cs.assist, g.site.type);
        g.it.def.label = `Partner Assist [R]: ${this.partnerFirst} • ${seq ? VERB[seq] ?? cs.assist : cs.assist}`;
      } else g.it.def.label = `${GATE_LABEL[g.site.type]}: ask your robot [H]`;
      g.it.def.enabled = !this.inCutscene;
    }
  }

  nearestGate(maxD = 3.4): GateRt | null {
    const p = this.player;
    if (!p) return null;
    let best: GateRt | null = null, bd = maxD;
    for (const g of this.gates) {
      if (g.solved) continue;
      const d = Math.hypot(g.site.use.x - p.x, g.site.use.z - p.z);
      if (d < bd) {
        bd = d;
        best = g;
      }
    }
    return best;
  }

  /** Solve a gate: the player's own solution, or the partner's (assist or when the player has none). */
  solveGate(g: GateRt, assist: boolean, abilityOverride?: string): boolean {
    if (g.solved || this.inCutscene) return false;
    const cs = canSolve(g.site, this.role, this.partnerRole, gs().robot.level);
    let ability: string | undefined;
    let byPartner = false;
    if (abilityOverride) ability = abilityOverride;
    else if (!assist && cs.own) ability = cs.own;
    else if (cs.assist) {
      ability = cs.assist;
      byPartner = true;
    } else if (cs.own) ability = cs.own;
    if (!ability) {
      this.ui.toast(GATE_WAIT, 'i_lock');
      return false;
    }
    const def = ABILITIES.find((a) => a.id === ability);
    if (!byPartner && def?.owner === 'robot' && this.combat && !this.combat.tryUseAbility(ability, { ignoreCooldown: true, silent: true })) {
      // a gate never blocks the mission: a drained robot burns reserve power instead
      const s = gs();
      s.robot.energy = 0;
      this.ui.toast(`${s.robot.name || 'Your robot'}: low energy, running ${def.name} on reserve power`, def.icon);
      sfx('ui_error');
    }
    if (ability === 'construct') {
      const s = gs();
      const cost = byPartner ? 3 : constructScrap(s); // Mastered Construct builds for 1 less scrap
      if (s.ship.scrap >= cost) {
        s.ship.scrap -= cost;
        this.ui.toast(`Construct: -${cost} scrap`, 'i_scrap');
      } else this.ui.toast('Low on scrap: built from salvage', 'i_scrap');
    }
    const doer = byPartner
      ? def?.owner === 'robot' ? this.partnerBot ?? this.robot! : this.juno ?? this.player!
      : def?.owner === 'robot' ? this.robot! : this.player!;
    if (byPartner) this.ui.toast(`${this.partnerFirst}: "I've got this one."`, `i_role_${this.partnerRole}`);
    g.solved = true;
    if (g.it) this.removeInteractable(g.it.id);
    g.it = null;
    const self = this;
    this.cutscene(
      (function* (): Co {
        try {
          yield* performGateSolution(self, g.site, ability, doer);
        } finally {
          self.mission.gates[g.site.id] = ability;
          addRobotXp(12);
          log('mission', `${self.world.name}: opened the ${GATE_LABEL[g.site.type].toLowerCase()} (${def?.name ?? ability}).`);
          self.engine.events.emit('planet:gate', { id: g.site.id, type: g.site.type, ability, assist: byPartner });
        }
        if (self.halcyon) yield* self.halcyon.afterGate(g.site, byPartner);
        else if (!self.engine.fast) self.banter('gate');
      })(),
      `gate:${g.site.id}`,
    );
    return true;
  }

  /** Every unsolved gate, instantly (debug). */
  solveAllGates(): number {
    let n = 0;
    for (const g of this.gates) {
      if (g.solved) continue;
      const cs = canSolve(g.site, this.role, this.partnerRole, gs().robot.level);
      const ab = cs.own ?? cs.assist ?? 'construct';
      applySolvedGate(this, g.site, ab);
      g.solved = true;
      if (g.it) this.removeInteractable(g.it.id);
      g.it = null;
      this.mission.gates[g.site.id] = ab;
      n++;
    }
    return n;
  }

  /** Ability keys and R pressed next to an unsolved gate open it (before combat sees the press). */
  private gateKeys(): void {
    if (!this.controlActive) return;
    const g = this.nearestGate(3.2);
    if (!g) return;
    const inp = this.input;
    if (inp.pressed('assist')) {
      const cs = canSolve(g.site, this.role, this.partnerRole, gs().robot.level);
      if (cs.assist) {
        inp.consume('assist');
        this.solveGate(g, true);
        return;
      }
    }
    const robotRole = gs().robot.role ?? this.role;
    const keys: [Parameters<typeof inp.pressed>[0], string | undefined][] = [
      ['ability1', ROBOT_SLOTS[robotRole][0]], ['ability2', ROBOT_SLOTS[robotRole][1]], ['ability3', ROBOT_SLOTS[robotRole][2]], ['ability4', ROBOT_SLOTS[robotRole][3]],
      ['skillA', PLAYER_SKILLS[this.role][0]], ['skillB', PLAYER_SKILLS[this.role][1]],
    ];
    for (const [k, id] of keys) {
      if (!id || !inp.pressed(k)) continue;
      if (!sequenceFor(id, g.site.type)) continue;
      const def = ABILITIES.find((a) => a.id === id);
      if (def && def.owner === 'robot' && def.unlockLevel > gs().robot.level) continue;
      inp.consume(k);
      this.solveGate(g, false, id);
      return;
    }
  }

  // ───────────────────────────── keeper ─────────────────────────────
  keeperSpeakers(): Record<string, ReturnType<typeof dollSpeaker>> {
    const k = this.keeper;
    if (!k) return {};
    return { [k.name]: dollSpeaker(k.name, { ...k.look, outfit: 'colonist' }, k.voice, k.pitch, '#ffe2a8') };
  }

  private setupKeeper(): void {
    const k = KEEPERS[this.worldIndex];
    if (!k) return;
    this.keeper = k;
    const L = this.layout.landing;
    const spot = this.walkableNear(L.x + 3.2, L.z + 0.6, true) ?? { x: L.x + 2, z: L.z + 2 };
    this.keeperActor = this.addNpc({
      id: `keeper_${k.key}`, sprite: { character: { ...k.look, outfit: 'colonist' } }, x: spot.x, z: spot.z,
      name: k.name, nameColor: '#ffe2a8', behavior: { type: 'wander', radius: 0.8, pause: [2, 4] },
      talk: () => this.talkKeeper(),
    });
    // the tower's lamp: lit once the relay is restored
    const ls = lighthouseSpot(this.layout);
    if (ls && this.restored) this.lightLamp(ls, k);
  }

  lightLamp(ls: { x: number; z: number }, k: KeeperDef): void {
    this.addProp({ type: 'box', x: ls.x, z: ls.z, w: 0.75, d: 0.75, h: 0.6, y: 4.5, tex: k.lamp, glow: 2.6, cast: false, collide: false });
    const l = this.renderer.allocLight(ls.x, 4.8, ls.z, k.lamp, 6, 12);
    if (l) this.disposers.push(() => this.renderer.releaseLight(l));
  }

  private *talkKeeper(): Co {
    const k = this.keeper!;
    const sp = this.keeperSpeakers()[k.name]!;
    if (this.restored) yield* say(sp, k.key === 'ashfall' ? 'The beam reaches the dark now. Go carefully out there. Come back and tell me about it.' : `The lamp is singing again. Thank you, Specialist. ${k.short} owes you a hot drink.`);
    else yield* say(sp, k.key === 'mireth' ? 'Up the stair, past the robots facing east. The relay is at the top.' : 'The relay is past the gates. I will keep the lamp warm for you.');
  }

  /**
   * Nearest open floor tile centre to (x, z). With `offPath`, tiles on or beside the critical path (and its
   * one-tile necks) are skipped first, so a standing NPC never plugs the way forward.
   */
  walkableNear(x: number, z: number, offPath = false): { x: number; z: number } | null {
    const path = this.layout.path;
    // distance to the critical path's segments (its points can be several tiles apart)
    const segD = (px: number, pz: number, a: { x: number; z: number }, b: { x: number; z: number }): number => {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2)) : 0;
      return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t));
    };
    const L = this.layout.landing;
    const clear = (px: number, pz: number): boolean =>
      Math.hypot(px - L.x, pz - L.z) > 2.2 && path.every((q, i) => segD(px, pz, q, path[i + 1] ?? q) >= 1.6);
    for (let pass = offPath ? 0 : 1; pass < 2; pass++)
      for (let r = 0; r <= (pass === 0 ? 6 : 4); r++)
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const px = Math.floor(x + dx) + 0.5, pz = Math.floor(z + dz) + 0.5;
            const t = this.map.tileAt(px, pz);
            if (!t || !t.walk || t.kind !== 'floor' || this.collision.blockedAt(px, pz, 0.35)) continue;
            if (pass === 0) {
              if (!clear(px, pz)) continue;
              const lay = this.layout;
              if ((lay.regionGrid[Math.floor(pz) * lay.cols + Math.floor(px)] ?? -1) !== L.region) continue;
              if (!this.collision.findPath(L.x, L.z + 1.4, px, pz, { r: 0.3, maxNodes: 4000 })) continue;
            }
            return { x: px, z: pz };
          }
    return null;
  }

  // ───────────────────────────── combat events ─────────────────────────────
  private listen(): void {
    const ev = this.engine.events;
    const on = <T>(name: string, fn: (p: T) => void): void => {
      this.offs.push(ev.on<T>(name, fn));
    };
    on<{ amount: number }>('combat:xp', (p) => addRobotXp(Math.max(0, Math.round(p.amount))));
    on<{ loot: Record<string, number>; scrap: number; fled?: boolean }>('combat:salvaged', (p) => {
      ledgerAdd(this.worldIndex, p.loot, p.scrap);
      // a raider or animal that ran off dropped its loot: that is not a salvaged robot
      if (!p.fled) gs().stats.robotsSalvaged++;
      const n = Object.values(p.loot ?? {}).reduce((a, b) => a + b, 0);
      if (n > 0 || p.scrap) this.ui.toast(`${p.fled ? 'Dropped' : 'Salvaged'}: ${n} part${n === 1 ? '' : 's'}${p.scrap ? ` + ${p.scrap} scrap` : ''} (unbanked)`, 'i_scrap');
    });
    on<{ enemy: string; crew: CrewMember; x: number; z: number }>('combat:rebooted', (p) => {
      const s = gs();
      const crew: CrewMember = { ...p.crew, sprite: `crew_${p.enemy}` };
      s.ship.crew.push(crew);
      s.stats.robotsRebooted++;
      this.ui.toast(`${crew.name} joins the crew`, 'i_crew');
      log('mission', `Rebooted ${crew.name} on ${this.world.name}; it joined the crew.`);
      if (!this.engine.fast) this.banter('reboot');
    });
    on<{ enemy: string }>('combat:disabled', () => {
      gs().stats.enemiesDisabled++;
      this.halcyon?.onDisabled();
    });
    on<{ x: number; z: number }>('combat:downed', () => this.evac());
    on<{ aggro: boolean }>('combat:aggro', (p) => {
      try {
        this.audio.setIntensity(p.aggro ? 1 : 0);
      } catch {
        /* audio optional */
      }
      if (p.aggro && !this.lastAggro && !this.engine.fast && !this.inCutscene) this.banter('combat_start');
      if (!p.aggro && this.lastAggro && !this.engine.fast && !this.defense) this.banter('combat_win');
      this.lastAggro = p.aggro;
    });
  }

  /** Juno / their robot: one short line as a toast (never blocks play). */
  banter(ctx: BanterContext): void {
    const b = pickBanter(this.partnerRole, ctx, this.banterN++ + this.worldIndex);
    const who = b.s === 'partner' ? this.partnerFirst : gs().partner.robotName || 'Partner bot';
    const vars = textVars();
    const text = b.t.replace(/\{(player|robot|partner)\}/g, (_, k: string) => vars[k] ?? k).replace(/\{[^}]*\}/g, '');
    this.ui.toast(`${who}: "${text}"`, `i_role_${this.partnerRole}`, 4.2);
    this.banterT = 60 + (this.banterN % 3) * 15;
  }

  // ───────────────────────────── evac ─────────────────────────────
  evac(): void {
    if (this.evacuating || this.leaving) return;
    this.evacuating = true;
    this.defense = null;
    this.climaxRunning = false;
    this.cutscene(this.evacCo(), 'evac');
  }

  private *evacCo(): Co {
    const s = gs();
    const p = this.player!, r = this.robot!;
    this.ui.flash('#ff5a5f', 0.4);
    p.play('ko', { then: 'hold' });
    this.combat?.clearEnemies();
    yield 0.6;
    yield* say('robot', EVAC_LINES[this.role]);
    // the robot drags you back to the shuttle
    const L = this.layout.landing;
    if (this.follower) this.follower.paused = true;
    yield* walkTo(r, p.x + 0.6, p.z, { timeout: 1.2 });
    const drag = this.run(
      (function* (): Co {
        for (;;) {
          p.place(r.x - 0.55, r.z + 0.1);
          yield null;
        }
      })(),
      'drag',
    );
    yield* walkTo(r, L.x + 0.8, L.z + 1.2, { timeout: this.engine.fast ? 0.1 : 3.5 });
    drag.cancel();
    yield* fadeOut(this.engine.fast ? 0.05 : 0.8);
    const lost = loseLedger(this.worldIndex);
    s.robot.integrity = Math.max(0, s.robot.integrity - 20);
    s.stats.evacuations++;
    this.combat?.revive(30);
    s.player.health = Math.max(s.player.health, 30);
    log('mission', `Evacuated from ${this.world.name}.${lost ? ` Lost ${lost} unbanked salvage stack${lost === 1 ? '' : 's'}.` : ''}`);
    if (lost) this.ui.toast(`Unbanked salvage lost (${lost})`, 'i_alert');
    this.engine.goto('ship', { evac: this.worldIndex }, 'fade');
    yield 1;
  }

  // ───────────────────────────── leaving ─────────────────────────────
  *leave(): Co {
    if (this.leaving || this.evacuating) return;
    if (this.defense) {
      yield* say('robot', 'Not now. The relay is mid-reboot. If we leave, it all falls quiet again.');
      return;
    }
    if (!this.restored && this.isHalcyon && gs().story.phase <= 1) yield* say('robot', HALCYON_EARLY_LEAVE);
    const n = ledgerCount(this.worldIndex);
    const prompt = n ? `Return to the ship? Your salvage (${n}) is banked aboard.` : 'Return to the ship?';
    const i = yield* choose(prompt, ['Lift off', 'Stay a while']);
    if (i !== 0) return;
    this.leaving = true;
    bankLedger();
    if (this.player) yield* walkTo(this.player, this.shuttle!.x, this.shuttle!.z + 1.4, { timeout: this.engine.fast ? 0.1 : 2 });
    for (const a of [this.player, this.robot, this.juno, this.partnerBot]) if (a) a.hide();
    sfx('door_close');
    yield 0.2;
    if (this.shuttle) yield* this.shuttle.liftOff(this.engine.fast ? 0.05 : 1.8);
    log('mission', `Left ${this.world.name}${this.restored ? ' (relay online)' : ''}.`);
    this.engine.goto('ship', { returned: this.worldIndex }, 'fade');
    yield 1;
  }

  // ───────────────────────────── ask [H] ─────────────────────────────
  private askContext(): HintContext {
    const s = gs();
    const g = this.nearestGate(6);
    if (g) return gateContext(g.site.type);
    if (this.defense) return 'reboot_defense';
    if (this.zones?.hazard) return 'hazard';
    if (s.player.health < 35) return 'low_health';
    if (s.robot.integrity < 30) return 'low_integrity';
    if (s.robot.energy < 25) return 'low_energy';
    if (this.combat?.aggro) return 'combat';
    const p = this.player!;
    const R = this.layout.relay;
    if (!this.restored && Math.hypot(R.x - p.x, R.z - p.z) < 9) return 'relay';
    const frag = this.layout.pois.find((q) => q.kind === 'fragment' && !isTaken(this.worldIndex, q.id));
    if (frag && Math.hypot(frag.x - p.x, frag.z - p.z) < 10) return 'fragment';
    if (this.combat?.enemies.some((e) => e.state === 'disabled')) return 'rescue';
    if (this.restored) return 'explore';
    return this.askN % 3 === 2 ? 'role_objective' : 'explore';
  }

  private *ask(): Co {
    const ctx = this.askContext();
    const line = getHint(gs().robot.role ?? this.role, ctx, this.askN++);
    this.robot?.play('ability', { then: 'auto' });
    sfx(`robot_beep_${gs().robot.role ?? this.role}` as 'robot_beep_engineer');
    yield* say('robot', line);
    if (ctx === 'explore' && !this.restored) {
      const R = this.layout.relay;
      const p = this.player!;
      const dx = R.x - p.x, dz = R.z - p.z;
      const dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : dz > 0 ? 'south' : 'north';
      yield* say('robot', `Relay bearing: ${dir}, about ${Math.round(Math.hypot(dx, dz))} meters.`);
    }
  }

  // ───────────────────────────── tick / hud ─────────────────────────────
  protected override tick(dt: number): void {
    this.t += dt;
    // safety net: whatever a cutscene did to the camera, free play always follows the player
    if (this.controlActive && this.player && !this.camera.follow && !this.leaving && !this.evacuating) this.camera.follow = this.player;
    this.gateKeys();
    if (this.controlActive && this.input.pressed('ask')) {
      this.input.consume('ask');
      this.cutscene(this.ask(), 'ask');
    }
    this.combat?.update(dt);
    this.refreshGateLabels();
    this.zones?.update(dt, (h: Hazard, d: number) => this.combat?.hazardTick(h, d) ?? 0);
    if (this.defense) {
      this.defense.update(dt);
      if (this.defense.done && !this.inCutscene) {
        const d = this.defense;
        this.defense = null;
        this.cutscene(finishDefense(this, d), 'restored');
      }
    }
    this.halcyon?.tick(dt);
    // lighthouse mid beat: the first time the party is past the first gate
    if (this.keeper && !this.midPlayed && !this.restored && this.controlActive && this.player) {
      const reg = regionAt(this.layout, this.player.x, this.player.z);
      const stage = reg >= 0 ? this.layout.regions[reg]?.stage ?? 0 : 0;
      if (stage >= 1) {
        this.midPlayed = true;
        const flagKey = `world_${this.worldIndex}_mid`;
        if (!isFlag(flagKey)) {
          gs().story.flags[flagKey] = true;
          this.cutscene(playBeat(lighthouseBeat(this.keeper.key, 'mid'), { speakers: this.keeperSpeakers() }), 'mid');
        }
      }
    }
    // idle banter
    if (this.controlActive && !this.combat?.aggro && !this.engine.fast) {
      this.banterT -= dt;
      if (this.banterT <= 0) this.banter(this.zones?.dark ? 'night' : this.restored ? 'relay' : 'idle');
    }
  }

  protected override hud(ui: UI): void {
    this.zones?.draw(ui);
    if (!this.inCutscene) {
      // display-only: hazard ticks leave fractional health/integrity; show whole numbers (restored right after)
      const v = gs().player, r = gs().robot;
      const h = v.health, it = r.integrity, en = r.energy;
      v.health = h > 0 ? Math.max(1, Math.round(h)) : 0;
      r.integrity = Math.round(it);
      r.energy = Math.round(en);
      try {
        super.hud(ui);
      } finally {
        v.health = h;
        r.integrity = it;
        r.energy = en;
      }
    }
    this.combat?.drawUI(ui);
    if (this.defense) this.defense.draw(ui);
    if (!this.inCutscene) {
      const n = ledgerCount(this.worldIndex);
      if (n > 0) {
        const txt = `Unbanked salvage: ${n}`;
        const w = ui.measure(txt, 'small') + 34;
        const x = ui.w - w - 8;
        ui.panel(x, ui.h - 50, w, 16, { accent: '#ffb85c' });
        ui.icon('i_scrap', x + 4, ui.h - 48);
        ui.text(txt, ui.w - 14, ui.h - 46, { font: 'small', color: '#ffe2a8', align: 'right' });
      }
    }
    this.halcyon?.hud(ui);
  }

  protected override teardown(): void {
    for (const off of this.offs) off();
    this.offs = [];
    try {
      this.audio.setIntensity(0);
    } catch {
      /* audio optional */
    }
    this.combat?.dispose();
    this.combat = null;
    this.zones?.dispose();
    this.relayFx?.dispose();
    this.shuttle?.dispose();
    for (const d of this.disposers) d();
    this.disposers.length = 0;
    this.defense = null;
  }

  /** Autosave helper after big moments (only outside cutscenes it matters). */
  save(): void {
    autosave();
  }

  /** POI helpers shared with pois.ts. */
  poi(kind: PlanetPoi['kind']): PlanetPoi[] {
    return this.layout.pois.filter((q) => q.kind === kind);
  }

  /** Role colour for UI accents. */
  get accent(): string {
    return ROLE_COLOR[this.role];
  }

  /** Hand the camera back to the player after a camera moment. */
  *refocus(sec = 0.5): Co {
    if (this.player) yield* camFollow(this.player, this.engine.fast ? 0 : sec);
  }

  /** Pan to a point and back (camera moment). */
  *look(x: number, z: number, sec = 0.9): Co {
    yield* camPan(x, z, this.engine.fast ? 0.01 : sec);
  }
}
