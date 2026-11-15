// Results XP bar timeline: fill to the top of each level crossed, hold a flash, roll over, then fill into the new level.
import { xpForLevel } from '../../systems/battle';

export interface XpFrame {
  /** Level the bar currently shows. */
  lv: number;
  /** Bar value / max within that level. */
  cur: number;
  max: number;
  /** 0..1 flash strength while the bar sits full at a level-up. */
  flash: number;
  /** XP counted so far (the "+N XP" label). */
  shown: number;
  /** At least one level-up has landed. */
  levelled: boolean;
}

const START = 0.3, FILL = 1.4, HOLD = 0.55, MIN_SEG = 0.32;

/** Where the bar is at time t (s since the card opened) for a robot that went from (level, xp) to finalLevel. */
export function xpFrame(was: { level: number; xp: number }, gained: number, finalLevel: number, t: number): XpFrame {
  const end = was.xp + gained;
  let clock = t - START;
  let lv = was.level, from = was.xp;
  for (;;) {
    const lo = xpForLevel(lv), hi = xpForLevel(lv + 1);
    const last = lv >= finalLevel;
    const to = last ? Math.max(from, Math.min(end, hi > lo ? hi : end)) : hi;
    const dur = gained > 0 ? Math.max(MIN_SEG, (FILL * (to - from)) / gained) : 0;
    const max = Math.max(1, hi - lo);
    if (clock < dur || last) {
      const k = dur > 0 ? Math.max(0, Math.min(1, clock / dur)) : 1;
      const v = from + (to - from) * k;
      return { lv, cur: v - lo, max, flash: 0, shown: Math.round(v - was.xp), levelled: lv > was.level };
    }
    clock -= dur;
    if (clock < HOLD) {
      // bar full, flashing, LEVEL UP! lands now
      return { lv, cur: max, max, flash: 1 - clock / HOLD, shown: Math.round(hi - was.xp), levelled: true };
    }
    clock -= HOLD;
    lv++;
    from = hi;
  }
}
