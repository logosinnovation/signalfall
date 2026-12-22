// The named robot's moves when it levels up outside an engagement (relay and gate XP). Same rule as in battle
// (systems/battle/rewards.ts): a new move goes into a free slot; with four known, the player picks one to forget or
// keeps the old ones. Moves waiting for that answer stay in the save (state.ext 'robot.learn') until it is given.

import { choose, type Co, type Engine, type WorldScene } from '../../engine';
import type { GameState } from '../../contracts/state';
import { move, movesLearnedAt, species, unitFromLead } from '../../systems/battle';
import { forgettable, MAX_MOVES } from '../../systems/chips';

const WAITING = 'robot.learn';
/** Set once a save can no longer be missing moves (see recoverMoves). */
const COMPLETE = 'robot.movesComplete';
/** The old field XP stopped at this level, so no move above it was ever skipped. */
const OLD_FIELD_CAP = 10;

/** Moves the robot is ready to learn once the player names one to forget, oldest first. */
export function waitingMoves(state: GameState): string[] {
  const v = state.ext[WAITING];
  return Array.isArray(v) ? (v as string[]) : [];
}

/** Learn into a free slot (true), or wait for the player's choice. */
function teach(state: GameState, id: string): boolean {
  const known = state.robot.moves!;
  if (known.includes(id)) return false;
  if (known.length < MAX_MOVES) {
    known.push(id);
    return true;
  }
  if (!waitingMoves(state).includes(id)) state.ext[WAITING] = [...waitingMoves(state), id];
  return false;
}

/** The robot has just reached `level`: teach what its species learns there. Returns the moves learned at once. */
export function learnAtLevel(state: GameState, level: number): string[] {
  return movesLearnedAt(unitFromLead(state).species, level).filter((id) => teach(state, id));
}

/** Write down the moves the robot knows now. Until its first engagement the save leaves them to be worked out from its level. */
export function fixMoves(state: GameState): void {
  state.robot.moves = unitFromLead(state).moves;
}

/**
 * Saves made before 2026-12-22 may lack moves: field XP raised levels up to 10 without teaching anything. Nothing in
 * the save tells a skipped move from one the player turned down, so each unknown one is offered once more.
 */
export function recoverMoves(state: GameState): void {
  if (state.ext[COMPLETE]) return;
  state.ext[COMPLETE] = true;
  if (!state.robot.role || !state.robot.moves?.length) return;
  for (const l of species(unitFromLead(state).species).learnset) {
    if (l.level > 1 && l.level <= Math.min(state.robot.level, OLD_FIELD_CAP)) teach(state, l.move);
  }
}

/** Answer the oldest waiting move: replace move `forget` (an index into robot.moves), or keep the old moves (-1). */
export function answerMove(state: GameState, forget: number): string {
  const [id, ...rest] = waitingMoves(state);
  if (rest.length) state.ext[WAITING] = rest;
  else delete state.ext[WAITING];
  const known = state.robot.moves!;
  const name = state.robot.name || 'Your robot';
  if (!id || known.includes(id)) return '';
  if (!forgettable(known)[forget]) return `${name} did not learn ${move(id).name}.`;
  const old = move(known[forget]!).name;
  known[forget] = id;
  return `${name} forgot ${old} and learned ${move(id).name}!`;
}

/** The automatic answer in fast mode, as the battle's autoplay gives it: drop the weakest move if the new one is stronger. */
function autoForget(known: readonly string[], id: string): number {
  const worth = (m: string): number => (move(m).category === 'status' ? 50 : move(m).power);
  const free = forgettable(known);
  let worst = -1;
  known.forEach((m, i) => {
    if (move(m).cost > 0 && free[i] && (worst < 0 || worth(m) < worth(known[worst]!))) worst = i;
  });
  return worst >= 0 && worth(id) > worth(known[worst]!) ? worst : -1;
}

const describe = (id: string): string => `${move(id).name} (${move(id).type.toUpperCase()}, POW ${move(id).power || '-'}, EN ${move(id).cost})`;

function* ask(engine: Engine, state: () => GameState): Co {
  const s = state();
  const id = waitingMoves(s)[0]!;
  const known = s.robot.moves!;
  const slots = known.map((_, i) => i).filter((i) => forgettable(known)[i]);
  const i = yield* choose(
    `{robot} can learn {c:cyan}${describe(id)}{/c}. ${move(id).desc} Forget which move?`,
    [...slots.map((k) => describe(known[k]!)), 'Keep old moves'],
    { speaker: null, cancel: slots.length },
  );
  if (i < 0) return; // the scene changed under the question: ask again in the next one
  engine.ui.toast(answerMove(s, slots[i] ?? -1), 'i_star', 3.4);
}

const asking = new WeakSet<Engine>();

/** Ask about every waiting move, one question at a time, whenever the player is in control on foot. */
export function askMoves(engine: Engine, state: () => GameState): void {
  if (asking.has(engine) || !waitingMoves(state()).length) return;
  asking.add(engine);
  const free = (): WorldScene | null => {
    const w = engine.current as WorldScene | null;
    return w && 'cutscene' in w && w.player && w.controlActive ? w : null;
  };
  engine.run(
    (function* (): Co {
      try {
        while (waitingMoves(state()).length) {
          if (engine.fast) {
            answerMove(state(), autoForget(state().robot.moves!, waitingMoves(state())[0]!));
            continue;
          }
          yield { until: () => !!free() || engine.fast };
          if (engine.fast || !waitingMoves(state()).length) continue;
          const t = free()!.cutscene(ask(engine, state), 'learn_move');
          yield { until: () => t.done };
        }
      } finally {
        asking.delete(engine);
      }
    })(),
    'learn-moves',
  );
}
