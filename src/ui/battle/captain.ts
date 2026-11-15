// Raider captain (EngagementSetup.commander): portrait plate under the enemy panel, a taunt at the start and a line
// when their last robot goes down. Lines are picked from the engagement seed (no Math.random).
import { COLORS, type UI } from '../../engine';
import { BAD, drawSprite, fit } from '../kit';
import { say } from './beats';
import type { BGen } from './co';
import type { View } from './view';

export interface Captain { name: string; sprite: string; line: string; lineT: number; beaten: boolean }

const TAUNTS = [
  'Nice ship. It is mine now.',
  'Strip it to the frame, crew!',
  'Your hull is worth more than you are.',
  'Hand over the cargo and nobody gets scrapped.',
];
const BEATEN = [
  'Fall back! Back to the skiff!',
  'Fine. Keep your bucket. This is not over.',
  'Scrap it all... pull out!',
  'You will regret that. Everyone out!',
];
const WON = ['Load it up, crew.', 'Told you. Mine now.'];

const pick = (l: string[], seed: number): string => l[Math.abs(seed) % l.length]!;

export function captainOf(v: View): Captain | null {
  const c = v.b.setup.commander;
  if (!c) return null;
  v.captain ??= { name: c.name, sprite: c.sprite, line: '', lineT: 0, beaten: false };
  return v.captain;
}

function* speak(v: View, cap: Captain, line: string, hold: number): BGen {
  cap.line = line;
  cap.lineT = 0;
  yield* say(v, `${cap.name}: "${line}"`, hold);
}

/** Opening taunt (entry, before the intro line). */
export function* captainTaunt(v: View): BGen {
  const cap = captainOf(v);
  if (cap) yield* speak(v, cap, pick(TAUNTS, v.b.setup.seed), v.instant ? 0 : 0.8);
}

/** Closing line once the engagement is decided (their last robot down, or they took the ship). */
export function* captainClose(v: View): BGen {
  const cap = captainOf(v);
  if (!cap) return;
  const won = v.b.outcome === 'win';
  cap.beaten = won;
  yield* speak(v, cap, won ? pick(BEATEN, v.b.setup.seed + 1) : pick(WON, v.b.setup.seed + 2), v.instant ? 0 : 0.9);
}

/** Captain plate: sprite in a frame, name plate, speech bubble while a line is fresh. */
export function drawCaptain(ui: UI, v: View, engine: View['engine'], alpha: number): void {
  const cap = v.captain;
  if (!cap || alpha <= 0) return;
  const L = v.L;
  const box = 34, x = L.enemy.x + L.enemy.w - box, y = L.enemy.y + L.enemy.h + 30;
  ui.panel(x, y, box, box, { accent: cap.beaten ? COLORS.muted : BAD, alpha });
  const sh = safeSheet(engine, cap.sprite);
  const sc = sh ? Math.max(1, Math.floor((box - 4) / Math.max(sh.frameW, sh.frameH))) : 1;
  drawSprite(ui, engine, cap.sprite, x + 2, y, box - 4, sc);
  if (cap.beaten) ui.rect(x + 1, y + 1, box - 2, box - 2, '#05060f', 0.45);
  const name = `CAPT. ${cap.name.toUpperCase()}`;
  const nw = ui.font('small').measure(name) + 10;
  ui.rect(x + box - nw, y + box + 2, nw, 10, '#05060f', 0.8 * alpha);
  ui.text(name, x + box - 5, y + box + 3, { font: 'small', align: 'right', color: cap.beaten ? COLORS.muted : BAD, alpha });
  cap.lineT += v.dt;
  if (!cap.line || cap.lineT > 3.2) return;
  const bw = Math.min(170, x - L.w * 0.5 + 40);
  if (bw < 80) return;
  const text = fit(ui, cap.line, bw - 10, 'small');
  const bx = x - bw - 6, by = y + 8;
  ui.rect(bx, by, bw, 14, '#f2f4ff', 0.92 * alpha);
  ui.rect(bx + bw, by + 5, 5, 3, '#f2f4ff', 0.92 * alpha);
  ui.text(text, bx + 5, by + 3, { font: 'small', color: '#1a1d33', alpha });
}

function safeSheet(engine: View['engine'], id: string): { frameW: number; frameH: number } | null {
  try {
    return engine.art.sprite(id) ?? null;
  } catch {
    return null;
  }
}
