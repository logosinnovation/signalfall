// Re-exports for the portrait painters (keeps their imports short).
export { bayer, col, createImage, fbm, getPixel, hash2, mix, setPixel, valueNoise, type RGBA } from '../lib/index';
export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
