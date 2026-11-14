// Originality scan.   npx tsx tests/battle/originality.test.ts [--strict]
// Blocks BANNED_TERMS (src/contracts/battle.ts) in player-facing text: every string literal in src/**/*.ts and all
// battle data (names, descriptions, lore). Inside the battle folders the whole file text is scanned (identifiers and
// comments too). The contract's own list is skipped. Case-insensitive; a term must start a word ('gym' does not match
// 'energyMax'; 'catch' matches 'catches'). Hits outside the battle folders are listed as warnings; --strict fails on them.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNED_TERMS } from '../../src/contracts/battle';
import { allMoves, allSpecies, allTraits } from '../../src/systems/battle';
import { done, ok, section } from './harness';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const warnOutside = !process.argv.includes('--strict');
const STRICT_DIRS = ['src/systems/battle/', 'tests/battle/', 'tools/battle/'];
const SKIP = new Set(['src/contracts/battle.ts', 'tests/battle/originality.test.ts']);

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|md|json)$/.test(name)) out.push(p);
  }
}

function literals(src: string): string[] {
  const noBlock = src.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const noLine = noBlock.replace(/(^|\s)\/\/.*$/gm, '$1');
  return noLine.match(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g) ?? [];
}

const PATTERNS = BANNED_TERMS.map((t) => ({
  t,
  re: /^[a-zé]/.test(t) ? new RegExp(`(?<![a-zé])${t.replace(/[.*+?^${}()|[\]\!]/g, '\$&')}`, 'i') : null,
}));

function hits(text: string): string[] {
  const low = ` ${text.toLowerCase()} `;
  return PATTERNS.filter((p) => (p.re ? p.re.test(low) : low.includes(p.t))).map((p) => p.t);
}

section('battle data');
for (const m of allMoves()) ok(!hits(`${m.name} ${m.desc}`).length, `move ${m.id}: ${hits(`${m.name} ${m.desc}`).join(', ')}`);
for (const s of allSpecies()) {
  const txt = `${s.name} ${s.lore} ${s.id}`;
  ok(!hits(txt).length, `species ${s.id}: ${hits(txt).join(', ')}`);
}
for (const t of allTraits()) ok(!hits(`${t.name} ${t.desc}`).length, `trait ${t.id}`);

section('source text');
const files: string[] = [];
walk(join(ROOT, 'src'), files);
walk(join(ROOT, 'tests', 'battle'), files);
walk(join(ROOT, 'tools', 'battle'), files);
const outside: string[] = [];
for (const f of files) {
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  if (SKIP.has(rel)) continue;
  const src = readFileSync(f, 'utf8');
  const strict = STRICT_DIRS.some((d) => rel.startsWith(d));
  const texts = strict ? [src] : rel.endsWith('.ts') ? literals(src) : [];
  for (const t of texts) {
    const h = hits(t);
    if (!h.length) continue;
    const line = `${rel}: ${h.join(', ')} in ${JSON.stringify(t.length > 80 ? t.slice(0, 80) + '…' : t)}`;
    if (strict || !warnOutside) ok(false, line);
    else outside.push(line);
  }
}
if (outside.length) console.warn(`Outside the battle folders (${outside.length}):\n  ${outside.join('\n  ')}`);

done('battle originality');
