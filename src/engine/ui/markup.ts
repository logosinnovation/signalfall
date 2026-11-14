// Text markup: {c:cyan}…{/c} (named colors or #hex), {wave}…{/wave}, {shake}…{/shake}, {p} / {p:0.6} pauses,
// {br} line break, and {key} substitutions for any key the engine's text vars provide ({player} {robot} {partner}
// {role}...; unknown keys stay literal).
// Unknown tags are printed literally so mistakes are visible, never fatal.

import type { BitmapFont } from './font';

export const NAMED_COLORS: Record<string, string> = {
  white: '#f2f5fb', grey: '#a9b4c9', gray: '#a9b4c9', dim: '#7a849c', ink: '#141420',
  cyan: '#6fe6ff', teal: '#2fb7d6', amber: '#ffb85c', gold: '#ffe2a8', yellow: '#ffe2a8', orange: '#ff8a3d',
  violet: '#9c6bff', purple: '#9c6bff', olive: '#b8c77a', red: '#ff5a5f', pink: '#ffb3b3', magenta: '#ff4fd8',
  green: '#a6e07a', blue: '#7aa8ff', navy: '#1b2448',
  engineer: '#ff8a3d', scout: '#9c6bff', scientist: '#6fe6ff', military: '#b8c77a',
};

export function resolveColor(c: string): string {
  if (c.startsWith('#')) return c;
  return NAMED_COLORS[c.toLowerCase()] ?? '#ff4fd8';
}

export interface RichGlyph {
  ch: string;
  x: number;
  line: number;
  color: string;
  wave: boolean;
  shake: boolean;
  /** Reveal order. */
  i: number;
  /** Seconds to pause after this glyph is revealed. */
  pause: number;
}

export interface RichLayout {
  glyphs: RichGlyph[];
  lines: number;
  lineWidths: number[];
  width: number;
  /** Pause before the first glyph. */
  leadPause: number;
}

const VAR_RE = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
/** Markup tags that are never text variables. */
const RESERVED = new Set(['c', 'wave', 'shake', 'p', 'br']);

/**
 * Replace {key} with any value the provider returns ({player} {robot} {partner} {role} {partnerRobot}...).
 * Unknown keys and markup tags ({wave}, {br}, {p}...) stay as-is.
 */
export function substitute(text: string, vars: (key: string) => string | undefined): string {
  if (text.indexOf('{') < 0) return text;
  return text.replace(VAR_RE, (m, k: string) => {
    if (RESERVED.has(k)) return m;
    const v = vars(k);
    return v === undefined || v === null ? m : String(v);
  });
}

/** Remove markup tags (for measuring/plain contexts). */
export function stripMarkup(text: string): string {
  return text.replace(/\{\/?(c(:[^}]*)?|wave|shake|p(:[^}]*)?|br)\}/g, (m) => (m === '{br}' ? '\n' : ''));
}

interface Tok {
  ch: string;
  color: string;
  wave: boolean;
  shake: boolean;
  pause: number;
}

function tokenize(text: string, color: string, plain = false): { toks: Tok[]; lead: number } {
  const toks: Tok[] = [];
  const colors: string[] = [color];
  let wave = 0, shake = 0, lead = 0;
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (ch === '{' && !plain) {
      const end = text.indexOf('}', i);
      if (end > i) {
        const tag = text.slice(i + 1, end);
        let handled = true;
        if (tag.startsWith('c:')) colors.push(resolveColor(tag.slice(2).trim()));
        else if (tag === '/c') {
          if (colors.length > 1) colors.pop();
        } else if (tag === 'wave') wave++;
        else if (tag === '/wave') wave = Math.max(0, wave - 1);
        else if (tag === 'shake') shake++;
        else if (tag === '/shake') shake = Math.max(0, shake - 1);
        else if (tag === 'p' || tag.startsWith('p:')) {
          const sec = tag === 'p' ? 0.35 : parseFloat(tag.slice(2)) || 0.35;
          if (toks.length) toks[toks.length - 1].pause += sec;
          else lead += sec;
        } else if (tag === 'br') toks.push({ ch: '\n', color: colors[colors.length - 1], wave: false, shake: false, pause: 0 });
        else handled = false;
        if (handled) {
          i = end + 1;
          continue;
        }
      }
    }
    // surrogate-safe char
    const cp = text.codePointAt(i)!;
    const s = String.fromCodePoint(cp);
    toks.push({ ch: s, color: colors[colors.length - 1], wave: wave > 0, shake: shake > 0, pause: 0 });
    i += s.length;
  }
  return { toks, lead };
}

/** Lay out marked-up text with word wrap. maxWidth <= 0 disables wrapping. */
export function layoutRich(text: string, font: BitmapFont, maxWidth: number, color: string, plain = false): RichLayout {
  const { toks, lead } = tokenize(text, color, plain);
  const glyphs: RichGlyph[] = [];
  const lineWidths: number[] = [0];
  let line = 0, x = 0, idx = 0;
  const newLine = () => {
    lineWidths[line] = Math.max(0, x - font.spacing * font.scale);
    line++;
    lineWidths[line] = 0;
    x = 0;
  };
  let i = 0;
  while (i < toks.length) {
    const t = toks[i];
    if (t.ch === '\n') {
      newLine();
      i++;
      continue;
    }
    if (t.ch === ' ') {
      if (x > 0) {
        glyphs.push({ ch: ' ', x, line, color: t.color, wave: t.wave, shake: t.shake, i: idx++, pause: t.pause });
        x += font.advance(' ');
      } else if (t.pause && glyphs.length) glyphs[glyphs.length - 1].pause += t.pause;
      i++;
      continue;
    }
    // word
    let j = i, w = 0;
    while (j < toks.length && toks[j].ch !== ' ' && toks[j].ch !== '\n') w += font.advance(toks[j++].ch);
    if (maxWidth > 0 && x > 0 && x + w - font.spacing * font.scale > maxWidth) {
      // drop the trailing space of the previous line
      if (glyphs.length && glyphs[glyphs.length - 1].ch === ' ' && glyphs[glyphs.length - 1].line === line) x -= font.advance(' ');
      newLine();
    }
    for (let k = i; k < j; k++) {
      const tk = toks[k];
      const adv = font.advance(tk.ch);
      if (maxWidth > 0 && x > 0 && x + adv - font.spacing * font.scale > maxWidth && w > maxWidth) newLine();
      glyphs.push({ ch: tk.ch, x, line, color: tk.color, wave: tk.wave, shake: tk.shake, i: idx++, pause: tk.pause });
      x += adv;
    }
    i = j;
  }
  lineWidths[line] = Math.max(0, x - font.spacing * font.scale);
  return { glyphs, lines: line + 1, lineWidths, width: Math.max(...lineWidths), leadPause: lead };
}
