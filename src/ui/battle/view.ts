// Shared view state passed between the engagement modules (modal, stage, hud, menus, beats).
import type { Engine, UI } from '../../engine';
import type { BattleState } from '../../systems/battle';
import type { FxLayer } from './fxplay';
import type { Layout } from './layout';
import type { Vis } from './model';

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
  /** Commander portrait line for raider crews. */
  instant: boolean;
}

export function boxOf(v: View, side: 'player' | 'enemy'): View['pBox'] {
  return side === 'player' ? v.pBox : v.eBox;
}
