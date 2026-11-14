// Spawning and running Nova's population: crew in varied suits, robots of many forms, chatting pairs, workers at
// their stations (sparks, scan pulses), greetings for the player's robot, and the alarm reaction (outdoor crew
// hurry to shelter with barks). Deterministic: Deck pickers, no Math.random.

import { say, type Actor } from '@/engine';
import { gs, isFlag, sfxSafe } from '@/game';
import { sayLine } from './kit';
import {
  ALARM_BARKS, BOTS, BOT_GREETINGS, CHATTER, CROWD, DEPARTURE_BARKS, Deck, HUB_BARKS, PAIRS, crowdLine, crowdSprite, dist, wanderOf,
} from './people';
import type { NovaScene } from './index';

interface Person {
  a: Actor;
  def: (typeof CROWD)[number];
  sheltered: boolean;
}

interface PeopleState {
  people: Person[];
  bots: Actor[];
  pairT: number;
  pairI: number;
  workT: number;
  greetT: number;
  barkT: number;
  alarmSeen: boolean;
  chatter: Deck<[string, string]>;
  alarmBarks: Deck<string>;
  moodBarks: Deck<string>;
  greet: Deck<string>;
}

const ST = new WeakMap<NovaScene, PeopleState>();

export function spawnPeople(sc: NovaScene): void {
  const people: Person[] = [];
  CROWD.forEach((def, i) => {
    if (def.skip?.includes(sc.mode)) return;
    const look = crowdSprite(def, i);
    const line = crowdLine(def.line);
    const a = sc.addNpc({
      id: def.id, sprite: look, x: def.x, z: def.z, facing: def.facing ?? 'down', radius: 0.3, behavior: def.sit ? { type: 'idle', facing: def.facing ?? 'down' } : wanderOf(def),
      talk: () => sayLine(line, look.character), talkLabel: 'Talk',
    });
    if (def.sit) a.play('sit_down');
    people.push({ a, def, sheltered: false });
  });
  const bots: Actor[] = [];
  for (const b of BOTS) {
    const a = sc.addNpc({
      id: b.id, sprite: b.sprite, x: b.x, z: b.z, radius: 0.3, speed: b.speed ?? 1.2,
      behavior: b.patrol ? { type: 'patrol', points: b.patrol, pause: 1.2 } : { type: 'wander', radius: b.r ?? 2, pause: [1, 3] },
      talk: () => say({ name: b.name, portrait: 'p_unknown', voice: 'high', color: '#6fe6ff' }, b.line), talkLabel: 'Ping',
    });
    bots.push(a);
  }
  ST.set(sc, {
    people, bots, pairT: 2, pairI: 0, workT: 0, greetT: 4, barkT: 6, alarmSeen: isFlag('alarm'),
    chatter: new Deck(CHATTER, 1), alarmBarks: new Deck(ALARM_BARKS, 2), moodBarks: new Deck(sc.mode === 'hub' ? HUB_BARKS : DEPARTURE_BARKS, 3), greet: new Deck(BOT_GREETINGS, 4),
  });
  if (isFlag('alarm') && sc.mode === 'prologue') for (const p of people) shelter(sc, p, true);
}

function shelter(sc: NovaScene, p: Person, instant: boolean): void {
  const s = p.def.shelter;
  if (!s || p.sheltered) return;
  p.sheltered = true;
  p.a.behavior = { type: 'idle', facing: 'up' };
  if (instant) p.a.place(s[0] + ((p.a.x * 7) % 1.6) - 0.8, s[1]);
  else p.a.walkTo(s[0] + ((p.a.x * 7) % 1.6) - 0.8, s[1], () => p.a.face('down'));
  void sc;
}

export function tickPeople(sc: NovaScene, dt: number): void {
  const st = ST.get(sc);
  const pl = sc.player;
  if (!st || !pl) return;
  // the alarm: the outdoor crowd hurries to shelter, shouting
  if (isFlag('alarm') && !st.alarmSeen && sc.mode === 'prologue') {
    st.alarmSeen = true;
    for (const p of st.people) shelter(sc, p, false);
  }
  // chatting pairs trade lines when the player is close
  st.pairT -= dt;
  if (st.pairT <= 0) {
    st.pairT = 5.5;
    const [ia, ib] = PAIRS[st.pairI++ % PAIRS.length]!;
    const a = sc.actor(ia), b = sc.actor(ib);
    if (a && b && !a.busy && !b.busy && dist(a, pl) < 8 && !isFlag('alarm')) {
      const [la, lb] = st.chatter.next();
      a.face(b);
      b.face(a);
      sc.barks.say(a, la, 2.6);
      sc.run((function* () {
        yield 2.4;
        sc.barks.say(b, lb, 2.8);
      })(), 'chatter');
    }
  }
  // workers: welding sparks, cooking steam, typing glow
  st.workT += dt;
  if (st.workT > 0.45) {
    st.workT = 0;
    for (const p of st.people) {
      const w = p.def.work;
      if (!w || dist(p.a, pl) > 12 || p.a.busy) continue;
      const fx = p.a.x, fz = p.a.z - 0.35;
      if (w === 'weld') {
        sc.particles.burst('sparks', fx, 0.7, fz, 4, { radius: 0.12, color: '#ffd27a', speed: 1.6 });
        if (dist(p.a, pl) < 5 && (sc.t * 3) % 2 < 0.5) sfxSafe('build', { volume: 0.2 });
      } else if (w === 'cook') sc.particles.burst('smoke', fx, 1.1, fz, 1, { radius: 0.2, color: '#f2f5fb' });
      else if (w === 'scan' || w === 'type') sc.particles.burst('sparkles', fx, 1.0, fz, 1, { radius: 0.15, color: '#6fe6ff' });
    }
  }
  // the robot gets greeted by base robots it passes
  st.greetT -= dt;
  const r = sc.robot;
  if (r && st.greetT <= 0) {
    for (const b of st.bots) {
      if (dist(b, r) < 2 && !sc.barks.has(b)) {
        sc.barks.say(b, st.greet.next(), 2.4, '#6fe6ff');
        sfxSafe('ui_move', { volume: 0.3 });
        st.greetT = 9;
        break;
      }
    }
  }
  // mood barks: alarm shouts in the prologue, good-luck lines at departure, welcome-backs in the hub
  st.barkT -= dt;
  if (st.barkT <= 0) {
    st.barkT = isFlag('alarm') && sc.mode === 'prologue' ? 2.2 : 7;
    const near = st.people.filter((p) => dist(p.a, pl) < 7 && !sc.barks.has(p.a));
    if (near.length && (sc.mode !== 'prologue' || isFlag('alarm'))) {
      const who = near[(gs().clock.minutes + st.pairI) % near.length]!;
      sc.barks.say(who.a, sc.mode === 'prologue' ? st.alarmBarks.next() : st.moodBarks.next(), 2.6, sc.mode === 'prologue' ? '#ff8a8f' : '#f2f5fb');
    }
  }
}
