// The finale's two crossings via src/systems/gates (no combat controller): gate one your own team opens, gate two
// only your partner can (Partner Assist [R]). Interact, R or an ability key beside a gate solves it; solved gates
// persist in state.ext['finale.gates'] and the act flow continues in Acts.afterGate.

import type { Co } from '../../engine';
import { ABILITIES, GATE_LABEL, type GateSite } from '../../contracts/gameplay';
import {
  addGateBlockers, applySolvedGate, canSolve, constructScrap, gateDoer, payGateScrap, performGateSolution, pickGateSolution, sequenceFor,
} from '../../systems/gates';
import { ROBOT_SLOTS, PLAYER_SKILLS } from '../../systems/combat/defs';
import { addRobotXp, gs, log } from '../../game';
import { setFinaleStage, solvedGates } from './state';
import * as Acts from './acts';
import type { FinaleScene } from './scene';

interface GateRt {
  site: GateSite;
  solved: boolean;
  it: string | null;
}

export class FinaleGates {
  readonly list: GateRt[] = [];

  constructor(private sc: FinaleScene, done: Record<string, string>) {
    for (const site of sc.layout.gates) {
      const ab = done[site.id];
      if (ab) {
        applySolvedGate(sc, site, ab);
        this.list.push({ site, solved: true, it: null });
        continue;
      }
      addGateBlockers(sc, site);
      const g: GateRt = { site, solved: false, it: `gate:${site.id}` };
      sc.addInteractable({ id: g.it!, x: site.use.x, z: site.use.z, radius: 1.8, label: GATE_LABEL[site.type], handler: () => {
        this.solve(g, false);
      } });
      this.list.push(g);
    }
    this.refresh();
  }

  private get partnerFirst(): string {
    return (gs().partner.name || 'Juno').split(' ')[0]!;
  }

  refresh(): void {
    const lvl = gs().robot.level;
    for (const g of this.list) {
      if (g.solved || !g.it) continue;
      const it = this.sc.interactables.get(g.it);
      if (!it) continue;
      const cs = canSolve(g.site, this.sc.role, this.sc.partnerRole, lvl);
      if (cs.own) it.def.label = `${GATE_LABEL[g.site.type]}: ${ABILITIES.find((a) => a.id === cs.own)?.name ?? cs.own}`;
      else if (cs.assist) it.def.label = `Partner Assist [R]: ${this.partnerFirst} • ${ABILITIES.find((a) => a.id === cs.assist)?.name ?? cs.assist}`;
      else it.def.label = `${GATE_LABEL[g.site.type]}: ask your robot [H]`;
    }
  }

  nearest(maxD = 3.2): GateRt | null {
    const p = this.sc.player;
    if (!p) return null;
    let best: GateRt | null = null, bd = maxD;
    for (const g of this.list) {
      const d = Math.hypot(g.site.use.x - p.x, g.site.use.z - p.z);
      if (!g.solved && d < bd) [best, bd] = [g, d];
    }
    return best;
  }

  solve(g: GateRt, assist: boolean, ability?: string): boolean {
    const sc = this.sc;
    if (g.solved || sc.inCutscene) return false;
    const s = gs();
    const pick = pickGateSolution(g.site, sc.role, sc.partnerRole, s.robot.level, { assist, ability });
    if (!pick) {
      sc.ui.toast('Nobody on the team can open this yet. Ask your robot [H].', 'i_lock');
      return false;
    }
    if (pick.ability === 'construct') {
      const cost = pick.byPartner ? 3 : constructScrap(s);
      sc.ui.toast(payGateScrap(s, cost).paid ? `Construct: -${cost} scrap` : 'Low on scrap: built from salvage', 'i_scrap');
    }
    const doer = gateDoer({ player: sc.player!, robot: sc.robot!, partner: sc.juno, partnerRobot: sc.partnerBot }, pick.ability, pick.byPartner);
    if (pick.byPartner) sc.ui.toast(`${this.partnerFirst}: "I've got this one."`, `i_role_${sc.partnerRole}`);
    g.solved = true;
    if (g.it) sc.removeInteractable(g.it);
    g.it = null;
    const def = ABILITIES.find((a) => a.id === pick.ability);
    sc.cutscene((function* (): Co {
      try {
        yield* performGateSolution(sc, g.site, pick.ability, doer);
      } finally {
        solvedGates()[g.site.id] = pick.ability;
        addRobotXp(15);
        log('mission', `Cantor's Deep: opened the ${GATE_LABEL[g.site.type].toLowerCase()} (${def?.name ?? pick.ability}).`);
        sc.run(Acts.afterGate(sc, g.site.id, pick.byPartner), `after:${g.site.id}`);
      }
    })(), `gate:${g.site.id}`);
    return true;
  }

  /** R (Partner Assist) or an ability key beside an unsolved gate. */
  keys(): void {
    const sc = this.sc, inp = sc.input;
    if (!sc.controlActive) return;
    const g = this.nearest();
    if (!g) return;
    if (inp.pressed('assist') && canSolve(g.site, sc.role, sc.partnerRole, gs().robot.level).assist) {
      inp.consume('assist');
      this.solve(g, true);
      return;
    }
    const rr = gs().robot.role ?? sc.role;
    const keys: [Parameters<typeof inp.pressed>[0], string | undefined][] = [
      ['ability1', ROBOT_SLOTS[rr][0]], ['ability2', ROBOT_SLOTS[rr][1]], ['ability3', ROBOT_SLOTS[rr][2]], ['ability4', ROBOT_SLOTS[rr][3]],
      ['skillA', PLAYER_SKILLS[sc.role][0]], ['skillB', PLAYER_SKILLS[sc.role][1]],
    ];
    for (const [k, id] of keys) {
      if (!id || !inp.pressed(k) || !sequenceFor(id, g.site.type)) continue;
      const def = ABILITIES.find((a) => a.id === id);
      if (def && def.owner === 'robot' && def.unlockLevel > gs().robot.level) continue;
      inp.consume(k);
      this.solve(g, false, id);
      return;
    }
  }

  /** Debug: every unsolved gate, instantly. */
  solveAll(): void {
    for (const g of this.list) {
      if (g.solved) continue;
      const cs = canSolve(g.site, this.sc.role, this.sc.partnerRole, gs().robot.level);
      const ab = cs.own ?? cs.assist ?? 'construct';
      applySolvedGate(this.sc, g.site, ab);
      g.solved = true;
      if (g.it) this.sc.removeInteractable(g.it);
      g.it = null;
      solvedGates()[g.site.id] = ab;
    }
    setFinaleStage(3);
    this.sc.setActObjective();
  }
}
