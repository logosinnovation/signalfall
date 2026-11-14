// The finale scene: Cantor's Deep. Three acts on one authored map:
//   (a) landing + the outer lattice (warden nodes, seeders, swarmlings) with field combat,
//   (b) two crossings: one your team opens, one only your partner can (managed gates -> performGateSolution),
//   (c) the core: the Warden speaks through your robot, and the choice. The choice hands off to 'ending'.
// Progress persists in state.ext['finale.*'], so Continue / re-entry resumes at the right act.

import type { Actor, Engine, UI } from '../../engine';
import { PARTNER_ROLE, type Role } from '../../contracts/state';
import { attachCombat, addGateBlockers, applySolvedGate, canSolve, type CombatController } from '../../systems/combat';
import { GameScene, addRobotXp, gs, isFlag, setFlag, setObjective } from '../../game';
import { Shuttle } from '../planet/shuttle';
import { buildFinaleMap, LATTICE_ENEMIES, SPOTS, type FinaleLayout } from './map';
import { ChoirFx } from './fx';
import {
  CANTOR, canonicalFinaleState, finaleStage, finaleStateReady, gameComplete, partnerRoleOf, pickGates, playerRole, setFinaleStage, solvedGates,
} from './state';
import * as Acts from './acts';

export interface FinaleParams {
  resume?: boolean;
  dev?: boolean;
  /** Debug: start at the core. */
  core?: boolean;
}

export class FinaleScene extends GameScene {
  role: Role = 'engineer';
  partnerRole: Role = 'scout';
  layout!: FinaleLayout;
  combat: CombatController | null = null;
  fx: ChoirFx | null = null;
  shuttle: Shuttle | null = null;
  warden: Actor | null = null;
  revisit = false;
  /** The choice made at the core ('cancel' = not yet). */
  pending: 'silence' | 'share' | null = null;
  leaving = false;
  wardenBusy = false;
  t = 0;
  askN = 0;
  private offs: (() => void)[] = [];

  constructor(e: Engine) {
    super(e, 'finale');
  }

  get juno(): Actor | null {
    return this.partner?.juno ?? null;
  }
  get partnerBot(): Actor | null {
    return this.partner?.robot ?? null;
  }

  protected override setup(params: unknown): void {
    const p = (params ?? {}) as FinaleParams;
    if (!finaleStateReady()) canonicalFinaleState();
    const s = gs();
    setFlag('finale_reached');
    this.revisit = gameComplete();
    this.role = playerRole();
    this.partnerRole = partnerRoleOf(this.role) ?? PARTNER_ROLE[this.role];
    const gates = pickGates(this.role, this.partnerRole, s.robot.level);
    const art = this.engine.art;
    const pick = (id: string, fb: string): string => (art.sprite(id) ? id : fb);
    this.layout = buildFinaleMap(gates.own, gates.assist, {
      lattice: pick('prop_choir_lattice', 'prop_crystal_big'),
      bloom: pick('prop_choir_bloom', 'prop_crystal_light'),
      crystal: pick('prop_crystal', 'prop_crystal_small'),
    });
    this.loadGameMap(this.layout.map);
    if (p.core) setFinaleStage(3);
    const stage = this.revisit ? 4 : finaleStage();
    const atCore = stage >= 3 && !this.revisit;
    this.spawnParty(atCore ? 'core' : 'landing', { facing: 'up' });
    s.location = { scene: 'finale', spawn: atCore ? 'core' : 'landing', worldIndex: CANTOR };
    s.galaxy.current = CANTOR;
    if (!s.galaxy.visited.includes(CANTOR)) s.galaxy.visited.push(CANTOR);

    this.shuttle = new Shuttle(this, SPOTS.pad.x, SPOTS.pad.z - 1.2, 0);
    this.collision.addBox({ minX: SPOTS.pad.x - 1.5, maxX: SPOTS.pad.x + 1.5, minZ: SPOTS.pad.z - 1.85, maxZ: SPOTS.pad.z - 0.55, h: 1.6 });
    this.fx = new ChoirFx(this, this.layout.art);
    if (this.revisit) this.fx.setMood(s.story.ending === 'share' ? 2 : 1);

    // the Warden: a vast eye rising out of the clouds behind the dais
    this.warden = this.addActor({ id: 'warden', sprite: 'npc_warden', x: SPOTS.warden.x, z: SPOTS.warden.z, hover: 1.8 - Math.min(0, this.map.heightAt(SPOTS.warden.x, SPOTS.warden.z)), solid: false, facing: 'down', xray: false });
    if (this.revisit && s.story.ending === 'share') this.warden.play('calm');
    if (this.revisit && s.story.ending !== 'share') this.warden.hide();

    // combat + managed gates
    const solved = solvedGates();
    const done = this.layout.gates.filter((g) => this.revisit || solved[g.id]).map((g) => g.id);
    this.combat = attachCombat(this, {
      state: s, player: this.player!, robot: this.robot!, partner: this.juno ?? undefined, partnerRobot: this.partnerBot ?? undefined,
      role: this.role, partnerRole: this.partnerRole, gates: this.layout.gates, solvedGates: done, landingZone: SPOTS.landing,
    });
    if (this.partner) this.partnerPaused = true;
    for (const g of this.layout.gates) {
      if (done.includes(g.id)) applySolvedGate(this, g, solved[g.id] ?? this.answerFor(g.id));
      else addGateBlockers(this, g);
    }
    if (!this.revisit && stage < 1) for (const e of LATTICE_ENEMIES) this.combat.spawnEnemy(e.id, e.x, e.z, { group: e.group, hpMul: 1.15, dmgMul: 1.05 });
    this.listen();

    this.addInteractable({ id: 'beacon', x: SPOTS.beacon.x, z: SPOTS.beacon.z, radius: 1.7, label: 'Landing beacon: return to the ship', handler: () => Acts.beacon(this) });
    this.addInteractable({ id: 'warden', x: SPOTS.dais.x, z: SPOTS.dais.z + 2.6, radius: 2.2, label: 'Speak with the Warden', handler: () => Acts.talkWarden(this) });
    this.addTrigger({ id: 'core_enter', rect: [5, 4, 31, 19.5], onEnter: () => {
      if (!this.revisit && finaleStage() === 3 && !this.inCutscene) this.cutscene(Acts.wardenScene(this), 'warden');
    } });
    this.addTrigger({ id: 'gate2_near', rect: [13, 23.5, 23, 27], once: true, onEnter: () => {
      if (!this.revisit && finaleStage() === 2) this.cutscene(Acts.partnerGateIntro(this), 'gate2_intro');
    } });
    this.hudOpts = { resources: true };
    this.setActObjective();

    if (this.revisit) this.cutscene(Acts.revisitEntry(this), 'revisit');
    else if (p.core) this.cutscene(Acts.coreEntry(this), 'core');
    else if (p.resume || stage > 0) this.cutscene(Acts.resumeEntry(this), 'resume');
    else this.cutscene(Acts.landing(this), 'landing');
  }

  /** The ability that solves a gate for this team (own first, then the partner's). */
  answerFor(id: string): string {
    const g = this.layout.gates.find((q) => q.id === id)!;
    const cs = canSolve(g, this.role, this.partnerRole, gs().robot.level);
    return cs.own ?? cs.assist ?? 'construct';
  }

  setActObjective(): void {
    const st = finaleStage();
    const [g1, g2] = this.layout.gates;
    if (this.revisit) setObjective("Cantor's Deep is at peace • the beacon returns you to the ship", { scene: 'finale', x: SPOTS.beacon.x, z: SPOTS.beacon.z });
    else if (st < 1) setObjective('Silence the {c:magenta}warden nodes{/c} on the outer lattice', { scene: 'finale', x: SPOTS.lattice.x, z: SPOTS.lattice.z });
    else if (st < 2) setObjective('Cross toward the {c:cyan}core{/c}', { scene: 'finale', x: g1.use.x, z: g1.use.z });
    else if (st < 3) setObjective(`Open the way with {partner}: Partner Assist [R]`, { scene: 'finale', x: g2.use.x, z: g2.use.z });
    else if (st < 4) setObjective('Reach the {c:magenta}core{/c} of the lattice', { scene: 'finale', x: SPOTS.core.x, z: SPOTS.core.z });
    else setObjective('Speak with the {c:magenta}Warden{/c} • or return to the ship by the beacon', { scene: 'finale', x: SPOTS.dais.x, z: SPOTS.dais.z + 2.6 });
  }

  private listen(): void {
    const ev = this.engine.events;
    const on = <T>(name: string, fn: (p: T) => void): void => {
      this.offs.push(ev.on<T>(name, fn));
    };
    on<{ amount: number }>('combat:xp', (q) => addRobotXp(Math.max(0, Math.round(q.amount))));
    on<{ enemy: string }>('combat:disabled', () => {
      gs().stats.enemiesDisabled++;
    });
    on<{ scrap: number; fled?: boolean }>('combat:salvaged', (q) => {
      if (!q.fled) gs().stats.robotsSalvaged++;
      if (q.scrap) gs().ship.scrap += q.scrap;
    });
    on<{ crew: { id: string; name: string } & Record<string, unknown>; enemy: string }>('combat:rebooted', (q) => {
      const s = gs();
      s.ship.crew.push({ ...(q.crew as unknown as (typeof s.ship.crew)[number]), sprite: `crew_${q.enemy}` });
      s.stats.robotsRebooted++;
      this.ui.toast(`${q.crew.name} joins the crew`, 'i_crew');
    });
    on<{ x: number; z: number }>('combat:downed', () => {
      if (!this.leaving) this.cutscene(Acts.downed(this), 'downed');
    });
    on<{ aggro: boolean }>('combat:aggro', (q) => {
      try {
        this.audio.setIntensity(q.aggro ? 1 : 0);
      } catch {
        /* audio optional */
      }
    });
    on<{ id: string; ability: string; assist: boolean }>('combat:gate', (q) => {
      solvedGates()[q.id] = q.ability;
      addRobotXp(15);
      this.run(Acts.afterGate(this, q.id, q.assist), `after:${q.id}`);
    });
  }

  /** Every lattice node down and nothing hostile left in act one. */
  latticeClear(): boolean {
    const c = this.combat;
    if (!c) return true;
    const nodes = c.enemies.filter((e) => e.id === 'warden_node');
    return nodes.every((e) => e.state === 'disabled' || e.state === 'rebooting' || e.state === 'leaving' || e.state === 'gone') && !c.aggro;
  }

  protected override tick(dt: number): void {
    this.t += dt;
    if (this.controlActive && this.player && !this.camera.follow && !this.leaving) this.camera.follow = this.player;
    if (this.controlActive && this.input.pressed('ask')) {
      this.input.consume('ask');
      this.cutscene(Acts.ask(this), 'ask');
    }
    this.combat?.update(dt);
    this.fx?.update(dt);
    if (!this.revisit && finaleStage() === 0 && this.controlActive && this.t > 1 && this.latticeClear()) {
      setFinaleStage(1);
      this.cutscene(Acts.latticeCleared(this), 'lattice_clear');
    }
    if (this.warden && !this.wardenBusy && !this.revisit && this.warden.visible) this.warden.face('down');
  }

  protected override hud(ui: UI): void {
    super.hud(ui);
    this.combat?.drawUI(ui);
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
    this.fx?.dispose();
    this.fx = null;
    this.shuttle?.dispose();
    this.shuttle = null;
  }
}

export function isFinaleDone(): boolean {
  return isFlag('game_complete');
}
