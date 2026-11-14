// Tiny shared test harness (exit code 1 on any failure).

export const counts = { checks: 0, failures: 0 };
let group = '';
const shown = new Map<string, number>();

export function section(name: string): void {
  group = name;
}

export function ok(cond: boolean, msg: string): void {
  counts.checks++;
  if (!cond) {
    counts.failures++;
    const n = (shown.get(group) ?? 0) + 1;
    shown.set(group, n);
    if (n <= 12 || process.env.ALL) console.error(`FAIL [${group}] ${msg}`);
    else if (n === 13) console.error(`FAIL [${group}] ... more failures in this group suppressed`);
  }
}

export function eq<T>(a: T, b: T, msg: string): void {
  ok(a === b, `${msg} (got ${String(a)}, expected ${String(b)})`);
}

export function done(name: string): void {
  console.log(`${name}: ${counts.checks} checks, ${counts.failures} failures`);
  if (counts.failures > 0) process.exit(1);
}

/** Deterministic RNG for tests (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────────── Text rules shared by every text-bearing module ─────────────────────────────

import { readFileSync } from 'node:fs';

/** Named colors the engine's markup understands, read from src/engine/ui/markup.ts (NAMED_COLORS). */
export const NAMED_COLORS: ReadonlySet<string> = (() => {
  try {
    const src = readFileSync(new URL('../../src/engine/ui/markup.ts', import.meta.url), 'utf8');
    const block = /NAMED_COLORS[^=]*=\s*\{([\s\S]*?)\};/.exec(src)?.[1] ?? '';
    const names = [...block.matchAll(/([a-z]+):\s*'#/g)].map((m) => m[1]!);
    if (names.length > 5) return new Set(names);
  } catch {
    /* fall through */
  }
  return new Set(['cyan', 'teal', 'amber', 'gold', 'yellow', 'orange', 'violet', 'purple', 'olive', 'red', 'pink', 'magenta', 'green', 'blue', 'navy']);
})();

/** Characters the bitmap fonts can draw: ASCII 32-126 plus a short glyph list. We author ASCII only. */
export function isAscii(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 32 || c > 126) return false;
  }
  return true;
}

/** Markup tokens the engine understands. Anything else in braces is a typo. */
export function badTokens(s: string): string[] {
  const out: string[] = [];
  const re = /\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const t = m[1]!;
    if (t === 'player' || t === 'robot' || t === 'partner' || t === 'p' || t === 'wave' || t === '/wave' || t === 'shake' || t === '/shake' || t === '/c') continue;
    if (/^c:[a-z]+$/.test(t) && NAMED_COLORS.has(t.slice(2))) continue;
    if (/^c:#[0-9a-fA-F]{3,8}$/.test(t)) continue;
    out.push(m[0]);
  }
  // unbalanced color tags
  const opens = (s.match(/\{c:/g) ?? []).length;
  const closes = (s.match(/\{\/c\}/g) ?? []).length;
  if (opens !== closes) out.push('{c:} unbalanced');
  return out;
}

/** Words that would gender the player (strict list, for spoken beats, hints and banter). */
export const PLAYER_GENDER = /\b(son|daughter|brother|sister|sis|bro|sir|ma'am|madam|mister|boy|girl|guy|gal|man|woman|husband|wife|lady|gentleman)\b/i;
/** Lighter list for event prose, where NPCs are described freely. */
export const PLAYER_GENDER_LITE = /\b(sir|ma'am|madam|mister|lady|gentleman)\b/i;
/** Pronouns that must not appear in a line that talks about Juno (Juno is written as "they"). */
export const GENDERED_PRONOUN = /\b(he|him|his|himself|she|her|hers|herself)\b/i;

/** Franchise terms we must not use (originality rule). */
export const BANNED_TERMS = /\b(kestrel|federation|rebel fleet|pokemon|pokedex|professor|trainer battle|pikachu|starfleet|jedi|sith|tardis|spock|skynet|halo|zelda|mario|metroid|samus)\b/i;
