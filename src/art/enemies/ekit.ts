// Shared helpers for the enemy / crew / Warden sprites (enemies art agent).
// Builds on src/art/robots/kit.ts (Canvas + parallel emissive mask, put/ink/finish).
//
// Machines are authored once with ramp-SLOT keys and rendered twice:
//   hushed  — drained grey-violet shell, drained trim, magenta optics, static-glitch idle frames;
//   crew    — the same design in its working colours with friendly cyan / green optics.
// Slot letters shared by every machine:
//   0-4 shell (dark → light)   p q r s trim (dark → light)   a b c d mechanical darks
//   k cavity / vent            E F X optics (dim, mid, hot)   W white-hot (wind-up flare only)

import type { PixelImage, SpriteSheet } from '../../contracts/art';
import {
  type AnimFrames, type Color, type FormShadeOpts, type PlotMode, type RGBA, PAL, RampSet, alpha, buildSheet, cloneImage,
  col, createImage, ellipse, getPixel, hash2, line, mixOk, opaqueBounds, plot, setPixel, shadeSphere, shiftColor,
} from '../lib/index';
import { type Canvas, type Frame, type Ink, anim, fx, hurtFrames, ink, mirror } from '../robots/kit';

export { type Canvas, type Frame, type Ink, anim, canvas, dot, finish, fx, hurtFrames, ink, mirror, over, put, rev } from '../robots/kit';

// ---------------------------------------------------------------- palettes

/** The Hush shell: grey drained toward violet. Kept darker than the regolith floor so outlines + magenta read. */
export const HUSH_SHELL = ['#1a1422', '#2f2639', '#463b53', '#62566f', '#857a91'] as const;
/** Hushed mechanical darks (joints, treads, vents). */
export const HUSH_MECH = ['#120e19', '#251d30', '#3c3249', '#5d5270'] as const;
/** Crew mechanical darks: clean gunmetal. */
export const GUNMETAL = ['#13141d', '#2c3142', '#4a5168', '#737c94'] as const;
/** Magenta optics of the Hush: dim, mid, hot. */
export const HUSH_OPTIC = [PAL.magenta[2], PAL.magenta[3], PAL.magenta[4]] as const;
export const OPTIC_CYAN = [PAL.cyan[2], PAL.cyan[3], PAL.cyan[4]] as const;
export const OPTIC_GREEN = ['#4fc25a', '#8ff07a', '#d6ffc0'] as const;
/** Full ramps the optics belong to (for RampSet stepping). */
export const OPTIC_GREEN_RAMP = ['#0f2817', '#1f4d2b', '#4fc25a', '#8ff07a', '#d6ffc0'] as const;

export interface MPal {
  shell: readonly Color[]; // 5
  trim: readonly Color[];  // 4
  mech: readonly Color[];  // 4
  optic: readonly Color[]; // 3 (dim, mid, hot)
  /** Optional extra slot colours (letters → colours) for a machine's unique material. */
  extra?: Record<string, Color>;
  extraRamps?: readonly (readonly Color[])[];
  /** Optional hushed shell override (e.g. the Seeders drain to pale ash instead of dark slate). */
  hushShell?: readonly Color[];
  /** Extra slot letters that glow (e.g. bioluminescent tips). */
  extraGlow?: readonly string[];
}

/** Drain a ramp toward the hush shell (keeps a whisper of the original hue). */
export function drain(r: readonly Color[], t = 0.72): RGBA[] {
  return r.map((c, i) => {
    const j = Math.round((i / Math.max(1, r.length - 1)) * (HUSH_SHELL.length - 1));
    return mixOk(c, HUSH_SHELL[j]!, t);
  });
}

/** The hushed version of a machine's working palette. */
export function hushOf(p: MPal): MPal {
  const extra: Record<string, Color> = {};
  for (const [k, v] of Object.entries(p.extra ?? {})) extra[k] = mixOk(v, HUSH_SHELL[2]!, 0.7);
  const extraRamps = (p.extraRamps ?? []).map((r) => drain(r, 0.7));
  const shell = p.hushShell ?? HUSH_SHELL;
  const trim = p.hushShell ? p.trim.map((c, i) => mixOk(c, shell[Math.min(shell.length - 1, i + 1)]!, 0.72)) : drain(p.trim);
  return { shell, trim, mech: HUSH_MECH, optic: HUSH_OPTIC, extra, extraRamps };
}

export const GLOW = ['E', 'F', 'X', 'W'];

export function keyOf(p: MPal): Record<string, Color> {
  const k: Record<string, Color> = {
    '0': p.shell[0]!, '1': p.shell[1]!, '2': p.shell[2]!, '3': p.shell[3]!, '4': p.shell[4]!,
    p: p.trim[0]!, q: p.trim[1]!, r: p.trim[2]!, s: p.trim[3]!,
    a: p.mech[0]!, b: p.mech[1]!, c: p.mech[2]!, d: p.mech[3]!,
    k: p.mech[0]!,
    E: p.optic[0]!, F: p.optic[1]!, X: p.optic[2]!, W: '#ffffff',
  };
  if (p.extra) Object.assign(k, p.extra);
  return k;
}

export function rampsOf(p: MPal): RampSet {
  const rs = new RampSet([p.shell, p.trim, p.mech, ...(p.extraRamps ?? [])]);
  rs.add([shiftColor(p.optic[0]!, -2), shiftColor(p.optic[0]!, -1), ...p.optic]);
  rs.add(PAL.magenta); rs.add(PAL.cyan); rs.add(OPTIC_GREEN_RAMP); rs.add(PAL.red); rs.add(PAL.amber);
  return rs;
}

/** Same key, every non-glow slot one shade darker (far legs / far arm). */
export function farKey(key: Record<string, Color>, rs: RampSet): Record<string, Color> {
  const f: Record<string, Color> = {};
  for (const k of Object.keys(key)) f[k] = GLOW.includes(k) || k === 'M' || k === 'N' ? key[k]! : rs.step(key[k]!, -1);
  return f;
}

/** Inks for one palette: near, far, and a "hot" variant where the optics read white-hot (wind-up). */
export interface Inks { K: Ink; KF: Ink; KH: Ink; key: Record<string, Color>; rs: RampSet; pal: MPal }
export function inksOf(p: MPal): Inks {
  const key = keyOf(p);
  const rs = rampsOf(p);
  const hot = { ...key, E: p.optic[2]!, F: '#ffffff', X: '#ffffff' };
  const g = [...GLOW, ...(p.extraGlow ?? [])];
  return { K: ink(key, g), KF: ink(farKey(key, rs), g), KH: ink(hot, g), key, rs, pal: p };
}

// ---------------------------------------------------------------- canvas drawing (img + mask in step)

/** Line in one key letter (glow letters write the mask, others clear it). */
export function ln(cv: Canvas, x0: number, y0: number, x1: number, y1: number, ch: string, k: Ink): void {
  line(cv.img, x0, y0, x1, y1, k.key[ch]!);
  line(cv.em, x0, y0, x1, y1, k.emKey[ch] ?? 0);
}

/** Polyline through points. */
export function poly(cv: Canvas, pts: readonly (readonly [number, number])[], ch: string, k: Ink): void {
  for (let i = 1; i < pts.length; i++) ln(cv, pts[i - 1]![0], pts[i - 1]![1], pts[i]![0], pts[i]![1], ch, k);
}

/** Pixel in one key letter. */
export function px(cv: Canvas, x: number, y: number, ch: string, k: Ink): void {
  plot(cv.img, x, y, k.key[ch]!);
  plot(cv.em, x, y, k.emKey[ch] ?? 0);
}

/** Pixel only where already opaque (detail on a form). */
export function pxc(cv: Canvas, x: number, y: number, ch: string, k: Ink): void {
  if (alpha(getPixel(cv.img, x | 0, y | 0)) === 0) return;
  px(cv, x, y, ch, k);
}

/** Horizontal run, optionally clipped to the existing form. */
export function run(cv: Canvas, x0: number, x1: number, y: number, ch: string, k: Ink, clip = false): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) (clip ? pxc : px)(cv, x, y, ch, k);
}

/** Lit-from-upper-left dome/ellipsoid in a ramp (slot 0 left for the outline). Clears the mask under it. */
export function sphere(cv: Canvas, cx: number, cy: number, rx: number, ry: number, r: readonly Color[], o: FormShadeOpts = {}): void {
  shadeSphere(cv.img, cx, cy, rx, ry, r, { minIndex: 1, ambient: 0.22, ...o });
  shadeSphere(cv.em, cx, cy, rx, ry, [0, 0, 0, 0, 0, 0], { mode: o.mode });
}

/** Fill an ellipse with one letter. */
export function oval(cv: Canvas, cx: number, cy: number, rx: number, ry: number, ch: string, k: Ink, mode: PlotMode = 'normal'): void {
  ellipse(cv.img, cx, cy, rx, ry, k.key[ch]!, mode);
  ellipse(cv.em, cx, cy, rx, ry, k.emKey[ch] ?? 0, mode === 'clip' ? 'normal' : mode);
}

/** Shell ramp of an Inks (5 shades) for sphere(). */
export function shellOf(I: Inks): readonly Color[] { return I.pal.shell; }

// ---------------------------------------------------------------- frame transforms

function remapGlow(f: Frame, fn: (c: RGBA) => RGBA | null): Frame {
  const img = cloneImage(f.img), em = cloneImage(f.em);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const e = getPixel(f.em, x, y);
    if (alpha(e) === 0) continue;
    const n = fn(getPixel(f.img, x, y));
    if (n === null) { setPixel(em, x, y, 0); continue; }
    setPixel(img, x, y, n);
    setPixel(em, x, y, n);
  }
  return { img, em };
}

/** Optics dimmed `steps` shades down their ramp (still glowing: an ember). */
export function ember(f: Frame, rs: RampSet, steps = 2): Frame {
  return remapGlow(f, (c) => rs.step(c, -steps));
}

/** Optics fully dead: dark glass, no glow. */
export function dead(f: Frame, rs: RampSet): Frame {
  const img = cloneImage(f.img), em = createImage(f.em.w, f.em.h);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (alpha(getPixel(f.em, x, y)) === 0) continue;
    const c = getPixel(f.img, x, y);
    setPixel(img, x, y, rs.step(c, -4));
  }
  return { img, em };
}

/**
 * Static glitch (the Hush flicker): two scanline bands slip sideways in opposite directions,
 * a short magenta static streak crosses the body and a few pixels of snow land on it.
 * Deterministic from `seed`.
 */
export function glitch(f: Frame, seed: number): Frame {
  const b = opaqueBounds(f.img);
  if (!b) return f;
  const img = cloneImage(f.img), em = cloneImage(f.em);
  const W = img.w;
  const slip = (y: number, dx: number): void => {
    if (y < 0 || y >= img.h) return;
    for (let x = 0; x < W; x++) {
      const sx = x - dx;
      const inside = sx >= 0 && sx < W;
      setPixel(img, x, y, inside ? getPixel(f.img, sx, y) : 0);
      setPixel(em, x, y, inside ? getPixel(f.em, sx, y) : 0);
    }
  };
  const h = b.h;
  const y1 = b.y + Math.max(1, Math.floor(h * (0.22 + 0.15 * hash2(1, 2, seed))));
  const n1 = h >= 14 ? 2 : 1;
  for (let i = 0; i < n1; i++) slip(y1 + i, 1);
  const y2 = b.y + Math.floor(h * (0.58 + 0.15 * hash2(3, 4, seed)));
  slip(y2, -1);
  if (h >= 20) slip(y2 + 1, -1);

  // static streak: a magenta line through the body, poking 1 px past the silhouette
  const sy = b.y + Math.floor(h * (0.4 + 0.2 * hash2(5, 6, seed)));
  const len = Math.max(3, Math.floor(b.w * 0.45));
  const sx0 = b.x + Math.floor((b.w - len) * hash2(7, 8, seed)) - 1;
  const hot = col(PAL.magenta[3]), pale = col(PAL.magenta[4]);
  for (let i = 0; i < len + 1; i++) {
    const x = sx0 + i;
    if (x < 0 || x >= W || sy < 0 || sy >= img.h) continue;
    const onBody = alpha(getPixel(img, x, sy)) > 0;
    if (!onBody && i > 0 && i < len) continue; // only the ends may poke out
    const c = i % 3 === 1 ? pale : hot;
    setPixel(img, x, sy, c); setPixel(em, x, sy, c);
  }
  // snow
  const n = Math.max(2, Math.floor((b.w * b.h) / 70));
  let placed = 0;
  for (let t = 0; t < 40 && placed < n; t++) {
    const x = b.x + Math.floor(hash2(t, 11, seed) * b.w);
    const y = b.y + Math.floor(hash2(t, 13, seed) * b.h);
    if (alpha(getPixel(img, x, y)) === 0) continue;
    const c = t % 2 ? col(HUSH_SHELL[4]) : pale;
    setPixel(img, x, y, c);
    if (t % 2 === 0) setPixel(em, x, y, c);
    placed++;
  }
  return { img, em };
}

// ---------------------------------------------------------------- FX stamps (drawn after the outline)

export const GLINT_S = ['.X.', 'XWX', '.X.'];
export const GLINT_B = ['..X..', '..F..', 'XFWFX', '..F..', '..X..'];
export const SPARKS_A = ['X...F', '..W..', '.F.X.', 'F....'];
export const SPARKS_B = ['.F..X', 'X....', '...W.', '.X..F'];
export const SMOKE_A = ['.gs.', 'gssg', '.gg.'];
export const SMOKE_B = ['..s.', '.sg.', 'g...'];

export function glowKey(p: MPal): Record<string, Color> {
  return { W: '#ffffff', X: p.optic[2]!, F: p.optic[1]! };
}
export const SPARK_KEY: Record<string, Color> = { W: '#ffffff', X: PAL.amber[4], F: PAL.amber[3] };
export const SMOKE_KEY: Record<string, Color> = { g: HUSH_MECH[3], s: HUSH_SHELL[4] };
export const HURT_RED = '#ff5a5f';

/** White flash of a whole frame (death pop). */
export function flash(f: Frame, rs: RampSet): Frame {
  const img = cloneImage(f.img);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const c = getPixel(f.img, x, y);
    if (alpha(c) === 0) continue;
    setPixel(img, x, y, mixOk(rs.step(c, 2), '#ffffff', 0.55));
  }
  return { img, em: f.em };
}

// ---------------------------------------------------------------- sheet assembly

export type Dir3 = 'down' | 'up' | 'right';
export const DIRS3: readonly Dir3[] = ['down', 'up', 'right'];

export interface MachineSpec<P> {
  w: number; h: number;
  anchorX: number; anchorY: number;
  hover?: number;
  render(d: Dir3, p: P, I: Inks): Frame;
  idle: P[]; idleFps: number;
  move: P[]; moveFps: number;
  /** Wind-up (warn) → strike → recover. The first 1-2 poses must read as a warning. */
  attack?: P[]; attackFps?: number;
  /** Directions that get attack_<dir> rows (attack = attack_down always). */
  attackDirs?: readonly Dir3[];
  /** Die sequence poses after the flash frame (sag ..., slump). The last pose is the disabled slump. */
  die?: P[];
  /** Where sparks burst on the die frames (frame coords, top-left of a 5×4 stamp). */
  sparkAt?: [number, number];
  /** Which idle frame index is replaced by the static-glitch frame (hushed only). */
  glitchAt?: number;
  /** Extra animations rendered from the inks (e.g. sentinel sweep). */
  extra?(I: Inks, hushed: boolean): Record<string, AnimFrames>;
}

/** Hushed machine: every gameplay row. Crew: idle + move only, working colours. */
export function buildMachine<P>(id: string, spec: MachineSpec<P>, pal: MPal, mode: 'hushed' | 'crew'): SpriteSheet {
  const hushed = mode === 'hushed';
  const I = inksOf(hushed ? hushOf(pal) : pal);
  const anims: Record<string, AnimFrames> = {};
  const seedBase = hash32(id);
  for (const d of DIRS3) {
    let idle = spec.idle.map((p) => spec.render(d, p, I));
    if (hushed) {
      const gi = Math.min(idle.length - 1, spec.glitchAt ?? 2);
      idle = idle.map((f, i) => (i === gi ? glitch(f, seedBase + DIRS3.indexOf(d) * 7) : f));
    }
    anims[`idle_${d}`] = anim(idle, spec.idleFps);
    anims[`move_${d}`] = anim(spec.move.map((p) => spec.render(d, p, I)), spec.moveFps);
  }
  if (hushed) {
    const base = spec.render('down', spec.idle[0]!, I);
    if (spec.attack) {
      const dirs = spec.attackDirs ?? ['down'];
      const atk = (d: Dir3): AnimFrames => anim(spec.attack!.map((p) => spec.render(d, p, I)), spec.attackFps ?? 8, false);
      anims['attack'] = atk('down');
      for (const d of dirs) if (d !== 'down') anims[`attack_${d}`] = atk(d);
    }
    anims['hurt'] = anim(hurtFrames(base, I.rs, HURT_RED), 14, false);
    const seq = spec.die ?? [spec.idle[0]!];
    const slump = spec.render('down', seq[seq.length - 1]!, I);
    anims['die'] = anim(dieFrames(base, seq.map((p) => spec.render('down', p, I)), I, spec.sparkAt ?? [Math.floor(spec.w / 2) - 2, Math.floor(spec.h / 2) - 2]), 7, false);
    anims['disabled'] = anim(disabledFrames(slump, I), 2);
    if (spec.extra) Object.assign(anims, spec.extra(I, true));
  } else if (spec.extra) {
    Object.assign(anims, spec.extra(I, false));
  }
  const o: { anchorX: number; anchorY: number; hover?: number } = { anchorX: spec.anchorX, anchorY: spec.anchorY };
  if (spec.hover !== undefined) o.hover = spec.hover;
  return buildSheet(id, anims, o);
}

/**
 * Wildlife / living things: idle + move per direction, attack (+ attack_<dir>), hurt, and a die
 * sequence rendered from the `die` poses (no sparks; the glow fades out on the last frame).
 */
export function buildCreature<P>(id: string, spec: MachineSpec<P>, pal: MPal): SpriteSheet {
  const I = inksOf(pal);
  const anims: Record<string, AnimFrames> = {};
  for (const d of DIRS3) {
    anims[`idle_${d}`] = anim(spec.idle.map((p) => spec.render(d, p, I)), spec.idleFps);
    anims[`move_${d}`] = anim(spec.move.map((p) => spec.render(d, p, I)), spec.moveFps);
  }
  const base = spec.render('down', spec.idle[0]!, I);
  if (spec.attack) {
    const atk = (d: Dir3): AnimFrames => anim(spec.attack!.map((p) => spec.render(d, p, I)), spec.attackFps ?? 8, false);
    anims['attack'] = atk('down');
    for (const d of spec.attackDirs ?? ['down']) if (d !== 'down') anims[`attack_${d}`] = atk(d);
  }
  anims['hurt'] = anim(hurtFrames(base, I.rs, HURT_RED), 14, false);
  const seq = (spec.die ?? [spec.idle[0]!]).map((p) => spec.render('down', p, I));
  const last = seq.length - 1;
  anims['die'] = anim(seq.map((f, i) => (i === last ? dead(f, I.rs) : i === last - 1 ? ember(f, I.rs, 1) : f)), 6, false);
  if (spec.extra) Object.assign(anims, spec.extra(I, false));
  const o: { anchorX: number; anchorY: number; hover?: number } = { anchorX: spec.anchorX, anchorY: spec.anchorY };
  if (spec.hover !== undefined) o.hover = spec.hover;
  return buildSheet(id, anims, o);
}

/** Death of a machine: flash + spark burst, sag (sparks), slump + smoke, slump with dead optics. */
export function dieFrames(base: Frame, seq: Frame[], I: Inks, at: [number, number]): Frame[] {
  const [sx, sy] = at;
  const out: Frame[] = [];
  out.push(fx(flash(base, I.rs), SPARKS_A, sx, sy, SPARK_KEY));
  const mids = seq.slice(0, -1);
  const slump = seq[seq.length - 1]!;
  if (mids.length) out.push(fx(ember(mids[0]!, I.rs, 1), SPARKS_B, sx, sy + 1, SPARK_KEY));
  else out.push(fx(ember(slump, I.rs, 1), SPARKS_B, sx, sy + 1, SPARK_KEY));
  out.push(fx(fx(ember(slump, I.rs, 2), SMOKE_A, sx, sy, SMOKE_KEY, false), ['W'], sx + 3, sy + 4, SPARK_KEY));
  out.push(fx(dead(slump, I.rs), SMOKE_B, sx + 1, sy - 1, SMOKE_KEY, false));
  return out;
}

/** Powered-down slump: optics a faint ember that breathes (reboot target), 4 frames at 2 fps. */
export function disabledFrames(slump: Frame, I: Inks): Frame[] {
  const a = ember(slump, I.rs, 2), b = ember(slump, I.rs, 3);
  const c = dead(slump, I.rs);
  return [a, b, c, b];
}

export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 100000;
}

export function mirrorAll(fs: Frame[]): Frame[] { return fs.map(mirror); }

/** Convenience used by the hand-built (non-machine) sheets. */
export function frames(fs: Frame[], fps: number, loop = true): AnimFrames { return anim(fs, fps, loop); }

export type { PixelImage };
