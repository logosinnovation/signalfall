// Shop stock that lasts. A shop's limited goods come back only after the ship has made a jump, so closing and
// reopening the counter (or saving and loading) shows what is left.

import type { GameState } from '../../contracts/state';

const KEY = 'shops.left';

interface Goods {
  id: string;
  /** Units for sale (absent: unlimited). */
  qty?: number;
}

interface Left {
  /** stats.jumps when these goods were put out. */
  jump: number;
  /** Shop id -> its limited goods. The shop screen counts qty down in place, so the save always holds what is left. */
  goods: Record<string, Goods[]>;
}

/** The stock to open `shop` with: `fresh`, with every limited line as the player last left it. */
export function shopStock<T extends Goods>(state: GameState, shop: string, fresh: readonly T[]): T[] {
  let left = state.ext[KEY] as Left | undefined;
  if (!left || left.jump !== state.stats.jumps) state.ext[KEY] = left = { jump: state.stats.jumps, goods: {} };
  const kept = (left.goods[shop] ??= []);
  return fresh.map((line) => {
    if (line.qty === undefined) return line;
    let k = kept.find((x) => x.id === line.id);
    if (!k) kept.push((k = { ...line }));
    return k as T;
  });
}
