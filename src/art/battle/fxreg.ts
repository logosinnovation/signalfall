// FX registry (kept separate so effect files can register without import cycles).
import type { PixelImage } from '../../contracts/art';

export interface BattleFx { frames: PixelImage[]; fps: number; ax: number; ay: number }
export const BUILDERS: Record<string, () => BattleFx> = {};
export function registerFx(id: string, b: () => BattleFx): void { BUILDERS[id] = b; }
