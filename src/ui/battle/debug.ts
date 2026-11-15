// Debug namespace window.__game.battle: open sample engagements anywhere and drive the real screen.
import type { Engine } from '../../engine';
import type { EngagementKind, EngagementResult, EngagementSetup, RobotUnit } from '../../contracts/battle';
import { gs } from '../../game';
import {
  activeE, activeP, createUnit, legalActions, resolveTurn, squadUnits, trainingSetup, type BattleAction,
} from '../../systems/battle';
import { activeEngagement, openEngagement } from './index';
import { syncVis } from './model';
import { bossSetup, prepSquad, type PrepOpts } from './debug2';

let lastResult: EngagementResult | null = null;
let n = 0;

function backdropHere(engine: Engine): string {
  const id = engine.scenes.id;
  if (id === 'ship' || id === 'shipcombat') return 'ship';
  if (id === 'nova') return 'nova';
  const sc = engine.current as unknown as { world?: { biome?: string }; biome?: string } | null;
  return sc?.world?.biome ?? sc?.biome ?? 'barren';
}

export interface OpenOpts { species?: string | string[]; seed?: number; integrityPct?: number; music?: string; /** Override setup.firstStrike (default: on when integrityPct < 1). */ firstStrike?: boolean }

export function sampleSetup(engine: Engine, kind: string = 'wild', level?: number, o: OpenOpts = {}): EngagementSetup {
  const seed = o.seed ?? 9001 + n++;
  const lead = squadUnits(gs())[0];
  const lv = Math.max(1, level ?? lead?.level ?? 3);
  const mk = (sp: string, i: number, l = lv): RobotUnit => createUnit(sp, l, seed + i * 17, { uid: `dbg_${sp}_${i}`, quirks: true, integrityPct: o.integrityPct });
  const list = (def: string[]) => (o.species ? (Array.isArray(o.species) ? o.species : [o.species]) : def);
  const base = { seed, backdrop: backdropHere(engine), canReboot: true, canWithdraw: true };
  const boss = bossSetup(kind, lv, seed, typeof o.species === 'string' ? o.species : undefined);
  if (boss) return boss;
  if (kind === 'training') return { ...trainingSetup(squadUnits(gs()), seed), ...(o.species ? { enemies: list([]).map((s, i) => mk(s, i)) } : {}) };
  if (kind === 'guardian') {
    return { ...base, kind: 'guardian' as EngagementKind, canWithdraw: false, canReboot: false, enemies: list(['sentinel']).map((s, i) => ({ ...mk(s, i, lv + 2), upgrades: ['guardian_core'] })), intro: 'The relay\'s Guardian wakes. Its optics burn magenta.' };
  }
  if (kind === 'boarding') {
    return { ...base, kind: 'boarding', backdrop: 'ship', canReboot: false, canWithdraw: false, enemies: list(['raider_hound', 'raider_rigger']).map((s, i) => mk(s, i)), commander: { name: 'Vex', sprite: 'enemy_raider' }, intro: 'Boarders in the corridor!' };
  }
  if (kind === 'tutorial') return { ...base, kind: 'tutorial', tutorial: true, enemies: list(['crawler']).map((s, i) => mk(s, i, 2)) };
  const enemies = list(['crawler']).map((s, i) => mk(s, i));
  // a dented lead reads as a field-ability first strike (same intro marker the planet uses)
  const dented = o.integrityPct !== undefined && o.integrityPct < 1;
  const fs = o.firstStrike !== undefined ? { firstStrike: o.firstStrike } : dented ? { intro: 'First strike! The lead robot starts dented.', firstStrike: true } : {};
  return { ...base, kind: 'wild', enemies, ...fs };
}

export function installBattleDebug(engine: Engine): void {
  const m = () => activeEngagement();
  engine.registerDebug('battle', {
    /** Start a sample engagement in the current scene (returns immediately; drive it with step/press/choose). */
    open: (kind?: string, level?: number, o?: OpenOpts) => {
      if (m()) return false;
      lastResult = null;
      const setup = sampleSetup(engine, kind, level, o);
      engine.run((function* () {
        lastResult = yield* openEngagement(engine, setup);
      })(), `battle-debug-${n}`);
      return true;
    },
    isOpen: () => !!m(),
    /** Ready the live squad (level, crew in the squad, full repair) before opening a sample. */
    prep: (o?: PrepOpts) => prepSquad(o),
    result: () => lastResult,
    state: () => {
      const x = m();
      if (!x) return null;
      const b = x.b, p = activeP(b), e = activeE(b);
      return {
        mode: x.mode, resultsT: x.resultsT, phase: b.phase, awaiting: x.awaiting, turn: b.turn, line: x.v.line, page: x.menu.page, banner: x.v.banner?.text ?? null, dt: x.v.dt, rate: x.v.rate,
        player: { uid: p.unit.uid, species: p.unit.species, level: p.unit.level, integrity: p.unit.integrity, max: p.maxIntegrity, energy: p.unit.energy, status: p.unit.status ?? null, moves: p.unit.moves },
        enemy: { uid: e.unit.uid, species: e.unit.species, level: e.unit.level, integrity: e.unit.integrity, max: e.maxIntegrity, status: e.unit.status ?? null },
        squad: b.player.map((f) => ({ uid: f.unit.uid, integrity: f.unit.integrity })),
        items: b.items, commandCd: b.commandCd, assistUsed: b.assistUsed, outcome: b.outcome,
        legal: legalActions(b),
      };
    },
    options: () => m()?.options() ?? null,
    choose: (i: number) => m()?.choose(i) ?? false,
    act: (a: BattleAction) => {
      const x = m();
      if (!x) return false;
      x.queued = a;
      return true;
    },
    auto: (on = true) => {
      const x = m();
      if (x) x.auto = on;
      return !!x;
    },
    /** Set the active robot's integrity on one side to a fraction of max (screenshots: reboot odds, finishers). */
    hp: (side: 'player' | 'enemy', pct: number) => {
      const x = m();
      if (!x) return false;
      const f = side === 'player' ? activeP(x.b) : activeE(x.b);
      f.unit.integrity = Math.max(1, Math.round(f.maxIntegrity * pct));
      const vis = side === 'player' ? x.v.p : x.v.e;
      syncVis(vis, f);
      vis.shown = vis.ghost = f.unit.integrity;
      return f.unit.integrity;
    },
    give: (item: string, count = 1) => {
      const x = m();
      if (!x) return false;
      x.b.items[item] = (x.b.items[item] ?? 0) + count;
      return x.b.items[item];
    },
    xp: (amount: number) => {
      const x = m();
      if (!x) return false;
      activeP(x.b).unit.xp += amount;
      return true;
    },
    /**
     * Rig the next Logic Core: find an rng state for which a reboot attempt this turn ends in the wanted outcome
     * (simulated on a copy of the engagement), and set it. Returns the rng value, or -1 when none was found.
     */
    rigReboot: (want: 'fail' | 'ok' = 'fail') => {
      const x = m();
      if (!x) return -1;
      const tag = want === 'fail' ? 'reboot_fail' : 'reboot_ok';
      for (let r = 1; r < 2000; r++) {
        const c = structuredClone(x.b);
        c.rng = r;
        if (resolveTurn(c, { kind: 'reboot' }).some((e) => e.t === tag)) {
          x.b.rng = r;
          return r;
        }
      }
      return -1;
    },
    /** Play a battleFx effect on one side's robot (screenshots of the fx scale); returns the scale used. */
    fx: (id: string, side: 'player' | 'enemy' = 'enemy', hold = false) => {
      const x = m();
      if (!x) return 0;
      const box = side === 'player' ? x.v.pBox : x.v.eBox;
      // hold: loop it until fxStop (screenshots arrive later than the one-shot lasts)
      x.v.fx.play(id, box.cx, box.cy, { flip: side === 'player', loop: hold ? -1 : 0 });
      return x.v.fx.fx[x.v.fx.fx.length - 1]?.sc ?? 0;
    },
    /** Results card clock (screenshots of the XP bar timeline). */
    resultsAt: (t: number) => {
      const x = m();
      if (!x || x.mode !== 'results') return false;
      x.resultsT = t;
      return true;
    },
    fxStop: (id: string) => {
      m()?.v.fx.stop(id);
      return true;
    },
    win: () => cheat('win'),
    lose: () => cheat('lose'),
  });
  function cheat(outcome: 'win' | 'lose'): boolean {
    const x = m();
    if (!x) return false;
    const side = outcome === 'win' ? x.b.enemy : x.b.player;
    for (const f of side) f.unit.integrity = 0;
    x.b.outcome = outcome;
    x.b.phase = 'over';
    x.b.pendingLearn = [];
    if (x.awaiting) x.queued = { kind: 'withdraw' };
    return true;
  }
}
