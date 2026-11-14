// Ending content: the comms montage (voices from the worlds you restored, by name) and the credits roll drawing.

import type { PixelImage } from '../../contracts/art';
import type { UI } from '../../engine';
import { CREDITS, CREDITS_TITLE } from '../../data/story';
import { getStoryline, getWorld, LIGHTHOUSES, WORLD } from '../../systems/galaxy';

export interface MontageCard {
  world: number;
  place: string;
  who: string;
  text: string;
}

/** Up to six voices: Lighthouses and colonies you restored first, Nova and the Reach to fill a short list. */
export function montageCards(restored: readonly number[], ending: 'silence' | 'share'): MontageCard[] {
  const ordered = [...restored.filter((i) => i === WORLD.HALCYON), ...restored.filter((i) => LIGHTHOUSES.includes(i)), ...restored.filter((i) => i !== WORLD.HALCYON && !LIGHTHOUSES.includes(i))];
  const out: MontageCard[] = [];
  for (const i of ordered) {
    if (i <= 0 || i >= 499 || out.some((c) => c.world === i)) continue;
    const w = getWorld(i);
    if (!w) continue;
    const st = getStoryline(w);
    out.push({ world: i, place: w.name, who: st.speaker.name, text: st.lines.thanks });
    if (out.length >= 5) break;
  }
  if (out.length < 3) {
    out.push({ world: WORLD.NOVA, place: 'Nova Galactica', who: 'Chef Lin', text: 'Soup for everyone who can hear me. Which is, apparently, everyone. I need a bigger pot.' });
    out.push({ world: 180, place: getWorld(180)?.name ?? 'The Driftlands', who: 'Relay chatter', text: 'Is this on? It is on! Mom, it is on! Everybody say hello to the whole galaxy!' });
  }
  out.push({
    world: WORLD.CANTOR,
    place: "Cantor's Deep",
    who: ending === 'share' ? 'The Choir' : 'The quiet',
    text: ending === 'share' ? '...a chord, low and kind, rolling under every channel at once. Nobody talks over it. Nobody wants to.' : '...nothing. Only wind across the platforms, where a song used to be.',
  });
  return out;
}

/** Draw one montage card (bottom third), sliding in with `a` 0..1. */
export function drawCard(ui: UI, c: MontageCard, a: number, accent: string): void {
  const w = Math.min(420, ui.w - 32);
  const x = Math.round((ui.w - w) / 2);
  const y = Math.round(ui.h - 92 + (1 - a) * 18);
  ui.panel(x, y, w, 68, { accent, alpha: a });
  ui.text(`{c:${accent}}${c.place.toUpperCase()}{/c}  •  ${c.who}`, x + 12, y + 9, { font: 'small', alpha: a, markup: true });
  ui.text(c.text, x + 12, y + 24, { font: 'body', maxWidth: w - 24, alpha: a, color: '#f2f5fb' });
}

/** Total height of the roll in px (title + sections). */
export function rollHeight(): number {
  let h = 140;
  for (const s of CREDITS) h += (s.heading ? 16 : 0) + s.lines.length * 14 + 22;
  return h;
}

/** Credits roll: logo, then sections scrolling up; `y` is the scroll offset in px. */
export function drawRoll(ui: UI, y: number, logo: PixelImage | null, t: number, accent: string): void {
  ui.rect(0, 0, ui.w, ui.h, '#04050c');
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 97) % 640) / 640, sy = ((i * 61 + Math.floor(t * 6) * (i % 3)) % 360) / 360;
    ui.rect(Math.round(sx * ui.w), Math.round(sy * ui.h), 1, 1, i % 7 === 0 ? '#ffe2a8' : '#5a6380', 0.6);
  }
  const cx = Math.round(ui.w / 2);
  let yy = Math.round(ui.h - y);
  if (logo) {
    const sc = Math.max(1, Math.min(3, Math.floor((ui.w * 0.6) / logo.w)));
    if (yy > -logo.h * sc && yy < ui.h) ui.image(logo, Math.round(cx - (logo.w * sc) / 2), yy, { scale: sc });
    yy += logo.h * sc + 30;
  } else {
    ui.text(CREDITS_TITLE, cx, yy, { font: 'big', align: 'center', color: accent, shadow: true });
    yy += 50;
  }
  yy += 60;
  for (const s of CREDITS) {
    if (s.heading) {
      if (yy > -20 && yy < ui.h + 10) ui.text(s.heading.toUpperCase(), cx, yy, { font: 'small', align: 'center', color: accent, shadow: true });
      yy += 16;
    }
    for (const l of s.lines) {
      if (yy > -20 && yy < ui.h + 10) ui.text(l, cx, yy, { font: 'body', align: 'center', color: '#f2f5fb', shadow: true });
      yy += 14;
    }
    yy += 22;
  }
}
