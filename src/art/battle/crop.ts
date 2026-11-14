// Crop a composed sheet back to the union of its used pixels (symmetric about the anchor column).
import type { PixelImage } from '../../contracts/art';
import { alpha, createImage, getPixel, setPixel } from '../lib/index';

export interface Cropped { image: PixelImage; emissive: PixelImage; fw: number; fh: number; ax: number; ay: number }

export function cropCells(
  image: PixelImage, emissive: PixelImage, cols: number, rows: number, fw: number, fh: number, ax: number, ay: number,
): Cropped {
  let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
  for (let ci = 0; ci < cols * rows; ci++) {
    const ox = (ci % cols) * fw, oy = Math.floor(ci / cols) * fh;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      if (alpha(getPixel(image, ox + x, oy + y)) === 0) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < x0) return { image, emissive, fw, fh, ax, ay };
  const half = Math.max(ax - x0, x1 + 1 - ax) + 1;
  const cx0 = Math.round(ax - half), cw = Math.round(half * 2);
  const cy0 = Math.max(0, y0 - 1), ch = Math.max(Math.ceil(ay) + 1, y1 + 2) - cy0;
  const ni = createImage(cols * cw, rows * ch), ne = createImage(cols * cw, rows * ch);
  for (let ci = 0; ci < cols * rows; ci++) {
    const sx = (ci % cols) * fw, sy = Math.floor(ci / cols) * fh, dx = (ci % cols) * cw, dy = Math.floor(ci / cols) * ch;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const gx = cx0 + x, gy = cy0 + y;
      if (gx < 0 || gy < 0 || gx >= fw || gy >= fh) continue;
      const c = getPixel(image, sx + gx, sy + gy);
      if (alpha(c) === 0) continue;
      setPixel(ni, dx + x, dy + y, c);
      setPixel(ne, dx + x, dy + y, getPixel(emissive, sx + gx, sy + gy));
    }
  }
  return { image: ni, emissive: ne, fw: cw, fh: ch, ax: ax - cx0, ay: ay - cy0 };
}
