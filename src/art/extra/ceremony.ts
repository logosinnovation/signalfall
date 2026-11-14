// prop_mortarboard (a thrown graduation cap) and prop_confetti (a looping burst of falling paper bits).
// Both are meant to be used as flying actors, anchored at their centre.

import type { SpriteSheet } from '../../contracts/art';
import { hash2, hline, line, plot, polygon } from '../lib/index';
import { prop, NAVY } from '../env/kit';
import { AM, CY, GN, RD, ST } from './xkit';

const GOLD = ['#6e5a26', '#957a32', '#bd9c43', '#dcbb5c', '#efd88a', '#faf0b8'] as const;

/** A mortarboard tumbling in the air: the board turns edge-on and back while the gold tassel swings. 4 frames. */
export function mortarboard(): SpriteSheet {
  const W = 14, H = 12;
  return prop('prop_mortarboard', W, H, ({ img }, f) => {
    // board width goes full, 3/4, thin, 3/4 as it turns; the skullcap is a small dark band under it
    const hw = [6, 5, 2, 5][f % 4]!, tilt = [1, 0, 0, -1][f % 4]!;
    polygon(img, [[5, 6], [9, 6], [9, 9], [5, 9]], NAVY[0]!);
    hline(img, 5, 9, 7, NAVY[1]!);
    polygon(img, [[7 - hw, 5 + tilt], [7, 2], [7 + hw, 5 - tilt], [7, 8]], NAVY[3]!);
    polygon(img, [[7 - hw, 5 + tilt], [7, 2], [7, 5]], NAVY[4]!);
    line(img, 7 - hw, 5 + tilt, 7, 8, NAVY[1]!); line(img, 7, 8, 7 + hw, 5 - tilt, NAVY[0]!);
    line(img, 7 - hw, 6 + tilt, 7, 9, NAVY[0]!); line(img, 7, 9, 7 + hw, 6 - tilt, NAVY[0]!);
    line(img, 7 - hw, 5 + tilt, 7, 2, NAVY[5]!);
    plot(img, 7, 5, GOLD[4]!); // button
    // tassel hanging off one corner, swinging
    const sw = [1, 0, -1, 0][f % 4]!;
    line(img, 7, 5, 7 + hw - 1, 6 + (f % 2), GOLD[3]!);
    const tx = 7 + hw - 1;
    plot(img, tx + sw, 8 + (f % 2), GOLD[2]!); plot(img, tx + sw, 9 + (f % 2), GOLD[3]!); plot(img, tx + sw, 10 + (f % 2), GOLD[1]!);
      }, { frames: 4, fps: 7, anchorX: 7, anchorY: 6, pad: 1 });
}

/** Confetti: 28x28, eight frames of paper bits fluttering down and spinning. No outline; every bit glows faintly. */
export function confetti(): SpriteSheet {
  const W = 28, H = 28, N = 8;
  const COL = [RD[3]!, AM[3]!, CY[3]!, GN[3]!, '#f2f5fb', '#ff8ad8', GOLD[4]!, '#8296d6'] as const;
  return prop('prop_confetti', W, H, ({ img, em }, f) => {
    for (let k = 0; k < 22; k++) {
      const x0 = hash2(k, 1, 77) * (W - 4) + 1, ph = hash2(k, 2, 77), sp = 0.6 + hash2(k, 3, 77) * 0.5;
      const t = (f / N + ph) % 1;
      const y = Math.floor(((t * sp * 1.6) % 1) * (H - 2)) + 1;
      const x = Math.round(x0 + Math.sin((t + ph) * Math.PI * 4) * 2);
      if (x < 1 || x > W - 3) continue;
      const c = COL[Math.floor(hash2(k, 4, 77) * COL.length)]!;
      const flat = (f + k) % 3 === 0;
      plot(img, x, y, c); plot(em, x, y, c);
      if (!flat) { plot(img, x + 1, y + (k % 2 ? 1 : 0), ST[5]! === c ? c : c); plot(em, x + 1, y + (k % 2 ? 1 : 0), c); }
    }
  }, { frames: N, fps: 8, anchorX: 14, anchorY: 14, outline: 'none' });
}
export type { SpriteSheet };
