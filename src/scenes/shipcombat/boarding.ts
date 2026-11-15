// Boarding aboard the cruiser during a ship fight (docs/BATTLES.md "Boarding"). The scene ticks the breach rules
// (src/systems/shipcombat/breach.ts); when boarders land it stops the simulation, runs this flow on its own scheduler
// (so the engagement modal's freeze holds it too) and either resumes the fight or hands over to Signal lost.

import type { Co, Engine, UI } from '@/engine';
import type { GameState } from '../../contracts/state';
import { log, signalLost } from '@/game';
import { boardingSetup } from '../../systems/battle';
import { type BreachState, BREACH_TUNE, boardingLevel, boardingSalvage, endBreach, hashStr } from '../../systems/shipcombat/index';
import { getGalaxy } from '../../systems/galaxy';
import { openEngagement } from '../../ui/battle';

export interface BoardingHost {
  engine: Engine;
  state: GameState;
  br: BreachState;
  sector: number;
  seed: number;
  banner(text: string, color: string): void;
}

/** Sector of the fight: the jump's destination when known, else the world the ship is at. */
export function fightSector(state: GameState, given: unknown): number {
  if (typeof given === 'number' && Number.isFinite(given)) return Math.max(0, Math.min(4, Math.floor(given)));
  try {
    return getGalaxy(state.galaxy.seed)[state.galaxy.current]?.sector ?? 0;
  } catch {
    return 0;
  }
}

/** Boarders landed: the engagement aboard. Returns 'win' (fight resumes) or 'lose' (Signal lost took over). */
export function* boardingFlow(h: BoardingHost): Co<'win' | 'lose'> {
  const { engine, br } = h;
  const source = br.source ?? 'raider';
  const fast = engine.fast;
  try {
    engine.audio.sfx('hull_breach');
    engine.audio.setMuffle(0);
  } catch {
    /* audio optional */
  }
  engine.ui.flash('#ff5a5f', 0.3);
  h.banner(source === 'raider' ? 'Raiders are aboard!' : source === 'seeder' ? 'Hushed machines are aboard!' : 'Something is aboard!', '#ff5a5f');
  if (!fast) yield 1.1;
  const level = boardingLevel(h.sector, h.seed + br.count);
  const setup = boardingSetup(source, level, ((hashStr('ship-breach') ^ h.seed) + br.count * 7919) >>> 0);
  const res = yield* openEngagement(engine, setup, { worldIndex: h.state.galaxy.current });
  if (res.outcome !== 'lose') {
    const scrap = boardingSalvage(h.sector, h.seed + br.count);
    h.state.ship.scrap += scrap;
    log('note', `Boarders repelled during a ship fight; ${scrap} scrap salvaged from their gear.`);
    endBreach(br);
    h.banner(`Boarders repelled  +${scrap} scrap`, '#a6e07a');
    return 'win';
  }
  yield* signalLost(engine, 'boarding');
  return 'lose';
}

/** The warning strip while pods are inbound (drawn over the HUD). */
export function drawBreachWarning(ui: UI, br: BreachState, time: number): void {
  if (br.phase !== 'warning') return;
  const pulse = 0.55 + 0.45 * Math.sin(time * 10);
  const y = 40, h = 18;
  ui.rect(0, y, ui.w, h, '#2a0610', 0.78);
  ui.rect(0, y, ui.w, 1, '#ff5a5f', pulse);
  ui.rect(0, y + h - 1, ui.w, 1, '#ff5a5f', pulse);
  const who = br.source === 'seeder' ? 'HUSHED SWARM PODS' : br.source === 'alien' ? 'SOMETHING' : 'BOARDING PODS';
  const t = Math.max(0, br.warnT).toFixed(1);
  ui.text(`${who} INBOUND ${t}s  -  RAISE YOUR SHIELDS TO REPEL THEM`, ui.w / 2, y + 5, { font: 'small', color: '#ffe2e2', align: 'center', alpha: 0.7 + 0.3 * pulse });
  void BREACH_TUNE;
}
