// Ship life: non-blocking subtitle barks (CORA's room comments, crew chatter), the rescued crew robots who staff
// their stations (state.ship.crew[].station), and Juno + their robot hanging out aboard (pickBanter). None of the
// NPCs are solid, so nobody can ever block a doorway. Missing sprites fall back; nothing throws.

import { COLORS, say, type Actor, type Behavior, type Co, type UI } from '@/engine';
import { hasSprite } from '@/art';
import { ROLE_COLOR, type ShipSystemId } from '@/contracts/state';
import { gs, partnerLook, partnerRole, robotLook, sfxSafe } from '@/game';
import { bump } from '@/game/ext/ship';
import { pickBanter, type BanterContext } from '@/data/story';
import { SYSTEM_NAME, STATION_BONUS } from '@/systems/upgrades';
import { P, STATION_POST } from './map';
import type { ShipScene } from './scene';

// ───────────────────────────── barks (subtitles) ─────────────────────────────

interface Bark {
  who: string;
  color: string;
  text: string;
  t: number;
  dur: number;
}

/** Non-blocking subtitles at the bottom of the screen; one at a time, queued. */
export class Barks {
  private q: Bark[] = [];
  private cur: Bark | null = null;

  push(who: string, text: string, color = '#6fe6ff', dur?: number): void {
    if (this.q.some((b) => b.text === text) || this.cur?.text === text) return;
    if (this.q.length > 3) this.q.shift();
    this.q.push({ who, color, text, t: 0, dur: dur ?? Math.min(7, 2.6 + text.length * 0.045) });
  }

  clear(): void {
    this.q = [];
    this.cur = null;
  }

  get busy(): boolean {
    return !!this.cur || this.q.length > 0;
  }

  update(dt: number): void {
    if (!this.cur && this.q.length) {
      this.cur = this.q.shift()!;
      sfxSafe('radio_chatter', { volume: 0.25, pitch: 1.4 });
    }
    if (this.cur) {
      this.cur.t += dt;
      if (this.cur.t >= this.cur.dur) this.cur = null;
    }
  }

  draw(ui: UI): void {
    const b = this.cur;
    if (!b) return;
    const a = Math.min(1, b.t / 0.2, (b.dur - b.t) / 0.4);
    const w = Math.min(ui.w - 40, 380);
    const l = ui.layout(b.text, 'body', w - 16, COLORS.text);
    const h = 20 + l.lines * 11;
    const x = Math.round((ui.w - w) / 2);
    const y = ui.h - h - 46;
    ui.rect(x, y, w, h, '#05070f', 0.72 * a);
    ui.rect(x, y, 2, h, b.color, a);
    ui.text(b.who.toUpperCase(), x + 8, y + 5, { font: 'small', color: b.color, alpha: a });
    const shown = Math.floor(b.t * 60);
    const text = shown >= b.text.length ? b.text : b.text.slice(0, shown);
    const l2 = ui.layout(text, 'body', w - 16, COLORS.text);
    ui.drawLayout(l2, x + 8, y + 15, { font: 'body', alpha: a });
  }
}

// ───────────────────────────── crew robots ─────────────────────────────

const HOVER: Record<string, number> = { crew_drone: 0.5, crew_seeder: 0.3 };
const FALLBACK = 'crew_crawler';

const CREW_LINES: Record<ShipSystemId | 'off', string[]> = {
  shields: ['Emitter steady. I like it when things bounce off us.', 'Two bars, one layer. I count them all day.'],
  engines: ['Engines warm. They purr if you ask nicely.', 'I listen to the core. It is a good listener back.'],
  weapons: ['Breech clean. Hopefully for nothing.', 'Weapons ready. I prefer them bored.'],
  sensors: ['Sensors sweeping. Lots of dark out there. Some of it is waiting for us.', 'I see far. Thank you for letting me.'],
  bay: ['Bay stocked. If anyone gets hurt, I am here.', 'Biogel smells like mint. Nobody else thinks so.'],
  off: ['I am off duty. I am learning to do nothing. It is difficult.', 'Is there a station for me? I would like a station.'],
};

export function crewSprite(sprite: string): string {
  try {
    return hasSprite(sprite) ? sprite : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

/** Where each rescued crew robot stands: two per station side by side, the off-duty ones along the corridor. */
export function crewPosts(): { id: string; x: number; z: number; station: ShipSystemId | null }[] {
  const perStation: Record<string, number> = {};
  return gs().ship.crew.map((c, i) => {
    const st = c.station;
    if (st && STATION_POST[st]) {
      const k = (perStation[st] = (perStation[st] ?? 0) + 1) - 1;
      return { id: c.id, x: STATION_POST[st]!.x + (k ? 0.9 : 0), z: STATION_POST[st]!.z - (k ? 0.3 : 0), station: st };
    }
    return { id: c.id, x: 6 + ((i * 5) % 18), z: 6.8 + (i % 2) * 0.8, station: null };
  });
}

function crewBehavior(p: { x: number; z: number; station: ShipSystemId | null }): Behavior {
  return p.station ? { type: 'idle', facing: 'up' } : { type: 'wander', radius: 2.5, pause: [2, 5], home: { x: p.x, z: p.z } };
}

/** Spawn every rescued crew robot at its post. */
export function spawnCrew(sc: ShipScene): Actor[] {
  const s = gs();
  const posts = crewPosts();
  return s.ship.crew.map((c, i) => {
    const p = posts[i]!;
    const sprite = crewSprite(c.sprite);
    const a = sc.addNpc({
      id: `crew_${c.id}`, sprite, x: p.x, z: p.z, solid: false, radius: 0.28, hover: HOVER[sprite], name: c.name, nameColor: '#a6e07a',
      behavior: crewBehavior(p),
      talkLabel: 'Talk', talkRadius: 1.3,
      talk: () => crewTalk(sc, c.id),
    });
    a.nameplate = c.name;
    return a;
  });
}

/** After a roster change: every crew robot walks to its new post. */
export function recrew(sc: ShipScene): void {
  for (const p of crewPosts()) {
    const a = sc.actor(`crew_${p.id}`);
    if (!a) continue;
    a.behavior = { type: 'idle', facing: 'up' };
    a.walkTo(p.x, p.z, () => {
      a.behavior = crewBehavior(p);
      if (p.station) a.face('up');
    });
  }
}

function* crewTalk(sc: ShipScene, id: string): Co {
  const c = gs().ship.crew.find((m) => m.id === id);
  if (!c) return;
  const lines = CREW_LINES[c.station ?? 'off'];
  const n = bump(`crew_${id}`);
  sfxSafe('robot_beep_scout', { pitch: 0.8 + (id.length % 5) * 0.08 });
  const where = c.station ? `${SYSTEM_NAME[c.station]} station. ${STATION_BONUS[c.station]}` : 'Off duty.';
  yield* sc.talkAs({ name: c.name, voice: 'robot', color: '#a6e07a' }, [lines[n % lines.length]!, where]);
  yield* sc.offerRoster(c.station);
}

// ───────────────────────────── Juno + their robot ─────────────────────────────

/** Where Juno hangs out today (galley, bridge, engines), a deterministic pick by day. */
export function junoPost(): { x: number; z: number } {
  const s = gs();
  const i = (s.clock.day + (s.galaxy.current % 3)) % P.juno.length;
  return P.juno[i]!;
}

/** Overnight: Juno and their robot move to today's post (the morning beat can say where they are). */
export function moveJuno(pair: { juno: Actor; bot: Actor | null } | null): void {
  if (!pair) return;
  const at = junoPost();
  pair.juno.place(at.x, at.z);
  pair.juno.behavior = { type: 'wander', radius: 1.2, pause: [3, 7], home: at };
  if (pair.bot) {
    const b = { x: at.x + 1.1, z: at.z + 0.5 };
    pair.bot.place(b.x, b.z);
    pair.bot.behavior = { type: 'wander', radius: 1.6, pause: [2, 5], home: b };
  }
}

export function spawnJuno(sc: ShipScene): { juno: Actor; bot: Actor | null } | null {
  const s = gs();
  const pr = partnerRole();
  if (!s.partner.assigned || !pr) return null;
  const at = junoPost();
  const juno = sc.addNpc({
    id: 'juno', sprite: { character: partnerLook() }, x: at.x, z: at.z, solid: false, radius: 0.3,
    name: (s.partner.name || 'Juno').split(' ')[0], nameColor: '#ffb85c',
    behavior: { type: 'wander', radius: 1.2, pause: [3, 7], home: at }, xray: true,
    talkLabel: 'Talk', talk: () => junoTalk(sc),
  });
  const look = robotLook(pr, true);
  const bot = sc.addNpc({
    id: 'partner_robot', sprite: look.sprite, x: at.x + 1.1, z: at.z + 0.5, solid: false, radius: 0.28, hover: look.hover,
    mode: look.flying ? 'fly' : look.hover > 0 ? 'hover' : 'walk', name: s.partner.robotName || undefined, nameColor: ROLE_COLOR[pr],
    behavior: { type: 'wander', radius: 1.6, pause: [2, 5], home: { x: at.x + 1.1, z: at.z + 0.5 } }, xray: true,
    talkLabel: 'Talk', talk: () => partnerBotTalk(),
  });
  return { juno, bot };
}

function* junoTalk(sc: ShipScene): Co {
  const s = gs();
  const pr = partnerRole();
  const night = s.clock.minutes >= 20 * 60 || s.clock.minutes < 6 * 60;
  const ctxs: BanterContext[] = night ? ['night', 'ship'] : ['ship', 'idle'];
  const n = bump('juno');
  const ctx = ctxs[n % ctxs.length]!;
  const line = pickBanter(pr, ctx, Math.floor(n / ctxs.length));
  yield* sc.sayLine(line.s, line.t);
  if (n % 3 === 2 && s.story.phase >= 2) yield* sc.sayLine('partner', 'Pick a world, Captain. I will bring snacks.');
}

function* partnerBotTalk(): Co {
  const pr = partnerRole();
  const n = bump('partner_robot');
  const line = pickBanter(pr, n % 2 ? 'ship' : 'idle', n);
  sfxSafe(`robot_beep_${pr ?? 'engineer'}` as 'robot_beep_engineer');
  if (line.s === 'partner_robot') yield* say('partner_robot', line.t);
  else yield* say('partner_robot', 'Systems nominal. Your robot polished the Bay again. I am not jealous.');
}
