// Ship-owned extension helpers (state.ext keys 'ship.*'). Other owners may call these to feed the ship's
// Comms console: recordComm(id) when a comm fragment plays (Station X, planets, travel), recordShard(id) when a
// data shard is read. Everything is JSON in state.ext and survives save/load. Never throws.

import { getComm, getShard } from '../../data/story';
import { gs } from '../game';

export const EXT_COMMS = 'ship.commsHeard';
export const EXT_SHARDS = 'ship.shards';
export const EXT_SHARD_HELD = 'ship.shardItemsDecoded';
export const EXT_TALK = 'ship.talkCount';

function list(key: string): string[] {
  const v = gs().ext[key];
  return Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as string[]) : [];
}

/** Ids from any owner's ext arrays whose key ends with the given suffixes (planet.commsHeard, travel.comms...). */
function gather(suffixes: string[], valid: (id: string) => boolean): string[] {
  const out = new Set<string>();
  for (const [k, v] of Object.entries(gs().ext)) {
    if (!Array.isArray(v)) continue;
    if (!suffixes.some((s) => k.toLowerCase().endsWith(s))) continue;
    for (const id of v) if (typeof id === 'string' && valid(id)) out.add(id);
  }
  return [...out];
}

/** Record that a comm fragment was heard (any source). */
export function recordComm(id: string): void {
  if (!getComm(id)) return;
  const l = list(EXT_COMMS);
  if (!l.includes(id)) gs().ext[EXT_COMMS] = [...l, id];
}

/** Every comm fragment heard so far (ship console + other owners' records), in the order recorded. */
export function heardComms(): string[] {
  const mine = list(EXT_COMMS).filter((id) => !!getComm(id));
  const other = gather(['commsheard', '.comms', 'heardcomms'], (id) => !!getComm(id));
  return [...new Set([...mine, ...other])];
}

/** Record that a data shard was read. */
export function recordShard(id: string): void {
  if (!getShard(id)) return;
  const l = list(EXT_SHARDS);
  if (!l.includes(id)) gs().ext[EXT_SHARDS] = [...l, id];
}

/** Every data shard read so far (ship archive + other owners' records). */
export function readShards(): string[] {
  const mine = list(EXT_SHARDS).filter((id) => !!getShard(id));
  const other = gather(['.shards', 'shardsread', 'readshards'], (id) => !!getShard(id));
  return [...new Set([...mine, ...other])];
}

/** Data Shard items held that the Comms console has not decoded yet (selling shards lowers the decoded count). */
export function undecodedShardItems(): number {
  const s = gs();
  const held = s.inventory.datashard ?? 0;
  const dec = Math.min(held, Number(s.ext[EXT_SHARD_HELD] ?? 0) || 0);
  s.ext[EXT_SHARD_HELD] = dec;
  return held - dec;
}

export function markShardItemsDecoded(n: number): void {
  const s = gs();
  const held = s.inventory.datashard ?? 0;
  s.ext[EXT_SHARD_HELD] = Math.min(held, (Number(s.ext[EXT_SHARD_HELD] ?? 0) || 0) + n);
}

/** A per-key counter (deterministic line rotation for NPC talk). Returns the value before the increment. */
export function bump(key: string): number {
  const s = gs();
  const bag = (s.ext[EXT_TALK] && typeof s.ext[EXT_TALK] === 'object' ? s.ext[EXT_TALK] : {}) as Record<string, number>;
  const n = bag[key] ?? 0;
  bag[key] = n + 1;
  s.ext[EXT_TALK] = bag;
  return n;
}
