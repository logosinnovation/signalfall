// Shared view state passed between the engagement modules (modal, stage, hud, menus, beats).
import type { Engine, UI } from '../../engine';
import type { BattleState } from '../../systems/battle';
import type { FxLayer } from './fxplay';
import type { Layout } from './layout';
import type { Vis } from './model';
import type { Captain } from './captain';

export interface View {
  engine: Engine;
  b: BattleState;
  p: Vis;
  e: Vis;
  L: Layout;
  fx: FxLayer;
  /** Animation clock. */
  t: number;
  /** Text strip: full line, revealed chars, and whether it is a hint (menu description) rather than an event. */
  line: string;
  reveal: number;
  lineColor: string;
  /** Screen shake (px) and a whole-screen tint pulse. */
  quake: number;
  tint: { color: string; t: number; dur: number } | null;
  /** 0 = stage fully visible; 1 = covered (entry / exit wipe). */
  wipe: number;
  wipeDir: 1 | -1;
  /** Squad uids hidden from the chips this frame (none). */
  hudAlpha: number;
  /** Enemy count pips: index of active enemy, list of defeated flags. */
  hurry: boolean;
  /** Show the move/weakness info (Scan / Expose). */
  revealed: boolean;
  /** Last robot-box centres (fx placement). */
  pBox: { cx: number; cy: number; top: number; w: number; h: number };
  eBox: { cx: number; cy: number; top: number; w: number; h: number };
  /** Overlays (level-up panel, learn panel, reboot odds bar, results) drawn above the stage. */
  overlay: ((ui: UI, v: View) => void) | null;
  /** Resolve everything at once (engine fast mode). */
  instant: boolean;
  /** Frame time (s) and the beat rate: 1 normally, higher while confirm / dash is held (fast-forward). */
  dt: number;
  rate: number;
  /** A big centred banner (step-in, phase change, intro title): text, sub line, color, age and duration. */
  banner: { text: string; sub: string; color: string; t: number; dur: number } | null;
  /** Raider captain (boarding with a commander), set up on first use. */
  captain?: Captain | null;
}

export function boxOf(v: View, side: 'player' | 'enemy'): View['pBox'] {
  return side === 'player' ? v.pBox : v.eBox;
}
