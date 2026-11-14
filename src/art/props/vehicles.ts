// Vehicles seen from the side: moon rover, The Phoenix shuttle, Galactic Cruiser Series 3.

import type { SpriteSheet } from '../../contracts/art';
import { PAL, createImage, setPixel, getPixel, alpha, bayer, rect, hline, vline, line, polygon, ellipse, circle, circleOutline, shadeSphere, type Color } from '../lib/index';
import { prop, mk, CARPET, type Img } from '../env/kit';
import { ST, CY, AM, OR, RD, INK, W, bolt } from './pk';

/** Fill a polygon into a fresh mask image (any opaque pixel = hull). */
function mask(w: number, h: number, pts: readonly (readonly [number, number])[]): Img {
  const m = createImage(w, h);
  polygon(m, pts, '#ffffff');
  return m;
}

/**
 * Shade a hull mask like a cylinder lit from above: per column, the top rows take the highlight and the
 * belly the shadow, with a little dither at the band edges. r runs darkest to lightest (5+ shades).
 */
function hullShade(img: Img, m: Img, r: readonly Color[], o: { leftLight?: number } = {}): void {
  const n = r.length;
  for (let x = 0; x < m.w; x++) {
    let y0 = -1, y1 = -1;
    for (let y = 0; y < m.h; y++) if (alpha(getPixel(m, x, y)) > 0) { if (y0 < 0) y0 = y; y1 = y; }
    if (y0 < 0) continue;
    const span = y1 - y0 + 1;
    for (let y = y0; y <= y1; y++) {
      let t = (y - y0 + 0.5) / span + (o.leftLight ?? 0) * (1 - x / m.w) * -0.12;
      const bands = [0.1, 0.3, 0.58, 0.84];
      let i = n - 1;
      for (let k = 0; k < bands.length; k++) {
        if (t < bands[k]! + (bayer(x, y, 4) - 0.5) * 0.06) { i = n - 1 - k; break; }
        i = n - 2 - k;
      }
      t = 0;
      setPixel(img, x, y, r[Math.max(0, Math.min(n - 1, i))]!);
    }
  }
}

// ---------------------------------------------------------------- moon rover

function rover(): SpriteSheet {
  return prop('prop_rover', 44, 28, ({ img, em }) => {
    // wheels behind the body: chunky ink tyres with tread notches and steel hubs
    const wheel = (cx: number): void => {
      circle(img, cx, 19, 6, INK[2]!);
      circle(img, cx, 19, 5, INK[3]!);
      for (let a = 0; a < 360; a += 45) { const r = (a * Math.PI) / 180; setPixel(img, Math.round(cx + Math.cos(r) * 5.5), Math.round(19 + Math.sin(r) * 5.5), INK[4]!); }
      circle(img, cx, 19, 2.4, ST[2]!); setPixel(img, cx - 1, 18, ST[5]!); setPixel(img, cx, 19, ST[0]!);
      for (let a = 200; a < 270; a += 12) { const r = (a * Math.PI) / 180; setPixel(img, Math.round(cx + Math.cos(r) * 5), Math.round(19 + Math.sin(r) * 5), INK[4]!); }
    };
    // chassis tub: white composite shell, orange stripe, navy belly
    const body = mask(42, 26, [[3, 16], [4, 10], [12, 8], [30, 8], [38, 11], [40, 16], [36, 18], [6, 18]]);
    hullShade(img, body, W);
    polygon(img, [[4, 14], [39, 14], [39, 15], [4, 16]], OR[3]!);
    hline(img, 4, 39, 14, OR[4]!);
    hline(img, 6, 36, 17, INK[3]!);
    wheel(9); wheel(32);
    // open cab: seat, roll bar and dash
    rect(img, 15, 4, 5, 5, ST[2]!); hline(img, 15, 19, 4, ST[4]!); vline(img, 15, 4, 8, ST[3]!);
    line(img, 14, 9, 14, 2, ST[3]!); line(img, 14, 2, 24, 2, ST[3]!); line(img, 24, 2, 25, 9, ST[1]!);
    rect(img, 22, 6, 4, 3, ST[1]!); setPixel(img, 23, 7, CY[3]!); setPixel(em, 23, 7, CY[3]!);
    // rear dish and antenna
    line(img, 6, 8, 6, 2, ST[3]!); ellipse(img, 6, 2, 3, 1.4, ST[4]!);
    // lights: headlamp (emissive) and tail lamp
    rect(img, 38, 11, 2, 3, '#fff6dc'); rect(em, 38, 11, 2, 3, '#ffe9a0');
    setPixel(img, 4, 12, RD[3]!); setPixel(em, 4, 12, RD[3]!);
    bolt(img, 11, 10, W[4]!, W[1]!); bolt(img, 27, 10, W[4]!, W[1]!);
  }, { anchorX: 21, pad: 1 });
}

// ---------------------------------------------------------------- The Phoenix (shuttle)

function phoenix(): SpriteSheet {
  const WD = 104, HT = 46;
  return prop('prop_shuttle_phoenix', WD + 2, HT + 2, ({ img, em }, f) => {
    const flick = f % 2;
    // landing gear (behind the hull): two struts with pads, one forward, one aft
    for (const x of [28, 72]) { vline(img, x, 30, 40, ST[2]!); vline(img, x + 1, 30, 40, ST[1]!); rect(img, x - 4, 41, 10, 3, ST[2]!); hline(img, x - 4, x + 5, 41, ST[4]!); hline(img, x - 4, x + 5, 43, ST[0]!); }
    line(img, 30, 31, 36, 37, ST[1]!); line(img, 70, 31, 64, 37, ST[1]!);
    // ventral wing root: dark sweep under the hull
    polygon(img, [[22, 28], [66, 28], [52, 35], [14, 35]], PAL.steel[1]!);
    polygon(img, [[22, 28], [66, 28], [64, 30], [20, 30]], ST[3]!);
    // main fuselage: long body, bulbous nose, tapering tail
    const hull = mask(WD, HT, [[8, 12], [20, 8], [58, 7], [78, 10], [93, 19], [96, 25], [86, 30], [60, 31], [12, 31], [6, 27], [5, 17]]);
    hullShade(img, hull, W);
    // navy belly band and an orange livery stripe following the lower hull
    for (let x = 6; x < 90; x++) { for (let y = 26; y <= 31; y++) if (alpha(getPixel(hull, x, y)) > 0 && y >= 27 - (x > 72 ? (x - 72) / 5 : 0)) setPixel(img, x, y, y === 27 ? INK[4]! : y > 29 ? INK[2]! : INK[3]!); }
    for (let x = 12; x < 82; x++) { setPixel(img, x, 24, OR[3]!); setPixel(img, x, 25, OR[2]!); }
    hline(img, 12, 81, 23, OR[4]!);
    // panel seams and a cargo hatch on the belly
    for (const x of [24, 42, 60]) { vline(img, x, 10, 22, ST[2]!); vline(img, x + 1, 10, 22, ST[4]!); }
    rect(img, 30, 14, 10, 8, ST[3]!); rect(img, 31, 15, 8, 6, ST[2]!); hline(img, 30, 39, 14, ST[5]!); hline(img, 31, 38, 21, ST[1]!); vline(img, 34, 15, 20, ST[1]!);
    // cockpit canopy: dark glass with an emissive cyan reflection
    polygon(img, [[72, 11], [84, 12], [91, 19], [74, 19]], INK[1]!);
    polygon(img, [[74, 13], [83, 13], [88, 18], [75, 18]], CY[1]!);
    polygon(em, [[74, 13], [83, 13], [88, 18], [75, 18]], CY[1]!);
    line(img, 75, 14, 82, 14, CY[4]!); line(em, 75, 14, 82, 14, CY[3]!);
    line(img, 76, 16, 80, 16, CY[3]!);
    vline(img, 79, 12, 18, ST[3]!);
    // passenger portholes along the hull (warm light inside)
    for (let x = 46; x < 70; x += 6) { circle(img, x, 17, 1.7, AM[3]!); setPixel(img, x, 16, AM[4]!); circle(em, x, 17, 1.4, AM[3]!); }
    // tail fin and the flame emblem
    polygon(img, [[8, 12], [6, 0], [20, 3], [22, 9]], W[3]!);
    polygon(img, [[8, 12], [6, 0], [10, 1], [12, 10]], W[4]!);
    hline(img, 12, 20, 6, W[2]!);
    polygon(img, [[14, 3], [18, 3], [19, 6], [16, 8], [13, 6]], OR[2]!);
    polygon(img, [[15, 4], [17, 4], [18, 6], [16, 7]], AM[3]!); setPixel(img, 16, 5, AM[4]!);
    line(img, 8, 12, 6, 1, W[4]!);
    // twin engine nozzles with emissive exhaust
    for (const y of [15, 23]) {
      polygon(img, [[0, y - 3], [6, y - 2], [6, y + 3], [0, y + 4]], ST[1]!);
      vline(img, 0, y - 3, y + 4, ST[0]!); hline(img, 1, 5, y - 2, ST[3]!);
      rect(img, 0, y - 1, 2, 4, CY[3]!); rect(em, 0, y - 1, 2, 4, CY[4]!);
      setPixel(em, 0, y, '#ffffff'); setPixel(img, 0, y, '#ffffff');
    }
    // nose probe, antenna and a wing-tip beacon
    line(img, 96, 25, 100, 26, ST[3]!); setPixel(img, 101, 26, ST[4]!);
    vline(img, 46, 3, 7, ST[3]!); setPixel(img, 46, 2, RD[3]!); if (flick === 0) setPixel(em, 46, 2, RD[3]!);
    setPixel(img, 20, 33, OR[3]!); setPixel(em, 20, 33, OR[3]!);
  }, { frames: 2, fps: 2, anchorX: 52, outline: 'selective', pad: 1 });
}

// ---------------------------------------------------------------- Galactic Cruiser Series 3

function cruiser(): SpriteSheet {
  const CREAM = mk(['#6f6252', '#a08f78', '#cfbfa4', '#e8dcc4', '#f6eeda', '#fffaee'] as const);
  const WD = 136, HT = 58;
  return prop('prop_cruiser', WD + 2, HT + 2, ({ img, em }, f) => {
    const pulse = f % 2;
    // dorsal fin with a comms mast, ventral keel pod
    polygon(img, [[34, 20], [40, 4], [56, 4], [60, 20]], CARPET[3]!);
    polygon(img, [[34, 20], [40, 4], [44, 4], [44, 20]], CARPET[4]!);
    line(img, 48, 4, 48, 0, ST[4]!); setPixel(img, 48, 0, RD[3]!); if (pulse) setPixel(em, 48, 0, RD[3]!);
    polygon(img, [[50, 40], [92, 40], [86, 52], [58, 52]], CARPET[1]!);
    polygon(img, [[50, 40], [92, 40], [90, 43], [52, 43]], CARPET[3]!);
    // rear engine nacelle (large, warm brass collar, cyan core)
    polygon(img, [[0, 22], [18, 18], [26, 22], [26, 36], [18, 40], [0, 36]], ST[2]!);
    const nac = mask(WD, HT, [[2, 22], [20, 19], [28, 23], [28, 35], [20, 39], [2, 36]]);
    hullShade(img, nac, ST);
    polygon(img, [[0, 24], [4, 24], [4, 34], [0, 34]], ST[0]!);
    rect(img, 0, 26, 3, 6, CY[3]!); rect(em, 0, 26, 3, 6, pulse ? CY[4]! : CY[3]!); setPixel(img, 0, 28, '#ffffff'); setPixel(img, 0, 29, '#ffffff');
    for (let x = 8; x < 24; x += 5) { vline(img, x, 21, 37, AM[3]!); vline(img, x + 1, 21, 37, AM[1]!); }
    // main hull: a long teardrop, cream above, teal waterline stripe, shaded belly
    const hull = mask(WD, HT, [[24, 24], [38, 17], [70, 13], [104, 16], [126, 24], [132, 30], [124, 38], [100, 44], [64, 46], [34, 42], [24, 36]]);
    hullShade(img, hull, CREAM);
    // teal livery band and brass pin-stripe
    for (let x = 26; x < 130; x++) {
      for (let y = 30; y <= 36; y++) {
        if (alpha(getPixel(hull, x, y)) === 0) continue;
        setPixel(img, x, y, y === 30 ? CARPET[5]! : y < 34 ? CARPET[3]! : y === 34 ? CARPET[2]! : CARPET[1]!);
      }
      if (alpha(getPixel(hull, x, 37)) > 0) setPixel(img, x, 37, AM[3]!);
    }
    // forward observation dome (glass, warm light inside)
    shadeSphere(img, 112, 19, 9, 6, [CARPET[0]!, CARPET[1]!, CARPET[2]!, CARPET[4]!, CARPET[5]!], { minIndex: 1, ambient: 0.3 });
    for (let k = 0; k < 4; k++) { setPixel(img, 106 + k, 15 + (k > 1 ? 1 : 0), '#ffffff'); }
    rect(em, 108, 20, 8, 3, AM[3]!); rect(img, 108, 20, 8, 3, AM[3]!); rect(img, 110, 20, 4, 2, AM[4]!);
    // two decks of porthole windows, all warm and emissive
    for (let x = 36; x < 100; x += 5) {
      for (const y of [22, 27]) {
        if (x > 96) continue;
        rect(img, x, y, 3, 3, AM[3]!); rect(img, x, y, 3, 1, AM[4]!); rect(em, x, y, 3, 3, (x + y + pulse) % 7 === 0 ? AM[2]! : AM[3]!);
        hline(img, x, x + 2, y + 3, CREAM[0]!);
      }
    }
    // ship's registry stripe and hatch
    rect(img, 62, 38, 9, 5, CARPET[0]!); rect(img, 63, 39, 7, 3, CARPET[2]!); hline(img, 63, 69, 39, CARPET[4]!);
    // navigation lights
    setPixel(img, 130, 30, RD[3]!); setPixel(em, 130, 30, RD[3]!);
    setPixel(img, 34, 42, '#5fb34a'); setPixel(em, 34, 42, '#5fb34a');
    circleOutline(img, 132, 40, 0, ST[3]!);
  }, { frames: 2, fps: 1.5, anchorX: 68, outline: 'selective', pad: 1 });
}

export function installVehicles(define: (id: string, f: () => SpriteSheet) => void): void {
  define('prop_rover', rover);
  define('prop_shuttle_phoenix', phoenix);
  define('prop_cruiser', cruiser);
}

