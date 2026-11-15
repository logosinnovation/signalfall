// "Signal lost": your squad (or you) went down. Reusable by planets, boarding and the finale:
//   yield* signalLost(engine, reason)   (run it inside a cutscene; it ends with a scene change)
// Freeze -> SIGNAL LOST static card -> CORA's line -> jingle -> applySignalLost (robots to the 50% floor, scrap -10%)
// -> the night passes -> the ship scene at the player's bunk with { signalLost } (ShipScene plays the wake beat:
// health 100%, a toast with the scrap lost). Design: docs/BATTLES.md "Signal lost".

import { fadeOut, jingle, say, sfx, type Co, type Engine, type Modal, type UI } from '../engine';
import { applySignalLost } from '../systems/battle';
import { gs, log, nextMorning } from './game';

export type SignalLostReason = 'squad' | 'hazard' | 'boarding' | 'finale';

/** What the ship scene receives (ShipParams.signalLost) to play the wake beat. */
export interface SignalLostWake {
  reason: SignalLostReason;
  scrapLost: number;
  /** World index (or -1) where it happened, for the wake line. */
  world: number;
}

const CORA_LINES: Record<SignalLostReason, string[]> = {
  squad: ['Your squad went quiet, so I brought everyone home. Robots first, then you. You were heavier.', 'Rest. I will keep the lights low.'],
  hazard: ['Your suit flatlined its warnings and then you did. I had the pod down before you hit the ground.', 'Next time, listen to the suit. It nags because it cares.'],
  boarding: ['The boarders stripped what they could carry and left. I sealed the doors behind them.', 'You did not lose the ship. That counts.'],
  finale: ['I pulled you out. Whatever is down there, it can wait for a rested Specialist.', 'Sleep. I will watch it.'],
};

const CARD_SUB: Record<SignalLostReason, string> = {
  squad: 'Squad powered down • CORA recovering', hazard: 'Vital signs critical • CORA recovering',
  boarding: 'Ship overrun • CORA recovering', finale: 'Link severed • CORA recovering',
};

let running = false;

/** True while a Signal-lost sequence runs (callers skip a second trigger). */
export function signalLostActive(): boolean {
  return running;
}

class StaticCard implements Modal {
  readonly id = 'signal_lost';
  readonly blocking = true;
  closed = false;
  private t = 0;
  constructor(private sub: string) {}
  update(dt: number): void {
    this.t += dt;
  }
  draw(ui: UI): void {
    const a = Math.min(1, this.t * 3);
    ui.rect(0, 0, ui.w, ui.h, '#05060b', 0.92 * a);
    // signal static: hashed bands and specks (render only)
    const f = Math.floor(this.t * 24);
    for (let i = 0; i < 46; i++) {
      const h = Math.imul(i * 2654435761 + f * 40503, 0x9e3779b1) >>> 0;
      const y = h % ui.h, w = 8 + ((h >>> 9) % 90), x = (h >>> 3) % ui.w;
      ui.rect(x, y, w, 1 + ((h >>> 17) & 1), i % 5 ? '#6fe6ff' : '#ff4fd8', 0.08 + ((h >>> 20) % 10) / 60);
    }
    const jit = (f % 7 === 0 ? 2 : 0) * (f % 2 ? 1 : -1);
    const cy = Math.round(ui.h / 2) - 14;
    ui.rect(0, cy - 10, ui.w, 44, '#0b1030', 0.85 * a);
    ui.rect(0, cy - 10, ui.w, 1, '#ff5a5f', a);
    ui.rect(0, cy + 33, ui.w, 1, '#ff5a5f', a);
    ui.text('SIGNAL LOST', ui.w / 2 + jit + 1, cy + 1, { font: 'big', color: '#ff4fd8', align: 'center', alpha: 0.5 * a });
    ui.text('SIGNAL LOST', ui.w / 2 + jit, cy, { font: 'big', color: '#ffe2e2', align: 'center', alpha: a });
    ui.text(this.sub, ui.w / 2, cy + 20, { font: 'small', color: '#9fb3d9', align: 'center', alpha: a });
  }
}

/** The whole sequence. Ends by sending the game to the ship (the calling scene's scripts stop there). */
export function* signalLost(engine: Engine, reason: SignalLostReason = 'squad'): Co {
  if (running) return;
  running = true;
  const fast = engine.fast;
  let card: StaticCard | null = null;
  try {
    const s = gs();
    const world = engine.scenes.id === 'planet' ? s.location.worldIndex ?? s.galaxy.current : s.galaxy.current;
    engine.ui.flash('#ff5a5f', 0.35);
    yield* sfx('static_burst');
    try {
      engine.audio.stopMusic(0.6);
    } catch {
      /* audio optional */
    }
    if (!fast) {
      card = new StaticCard(CARD_SUB[reason]);
      engine.ui.push(card);
      yield 1.6;
    }
    yield* jingle('signal_lost');
    yield* say('cora', CORA_LINES[reason]);
    const { scrapLost } = applySignalLost(s);
    s.stats.evacuations++;
    log('mission', `Signal lost (${reason}). CORA brought the squad home${scrapLost ? `; ${scrapLost} scrap lost in the recovery` : ''}.`);
    yield* fadeOut(fast ? 0.05 : 0.9);
    if (card) {
      card.closed = true;
      engine.ui.pop('signal_lost');
      card = null;
    }
    nextMorning();
    s.location = { scene: 'ship', spawn: 'bunk' };
    const wake: SignalLostWake = { reason, scrapLost, world: typeof world === 'number' ? world : -1 };
    running = false;
    engine.goto('ship', { signalLost: wake, spawn: 'bunk' }, 'fade');
    yield 1;
  } finally {
    running = false;
    if (card) {
      card.closed = true;
      engine.ui.pop('signal_lost');
    }
  }
}
