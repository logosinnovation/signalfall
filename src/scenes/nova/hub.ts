// Hub mode (nova { hub: true }, Phase 2+): the base after the crisis. Okafor's shop (openShop: fuel, components,
// rations, medkits), Gizmo's robot tips, Wren's comms board by restored worlds (with a Station X fragment played
// through pickComm + recordComm), Lin and Sato reacting to progress, and the shuttle on the pad back to the ship.

import { choose, say, sfx, type Co } from '@/engine';
import { pickComm } from '@/data/story';
import { gs, isFlag, setObjective, sfxSafe } from '@/game';
import { heardComms, recordComm } from '@/game/ext/ship';
import { shopStock } from '@/game/ext/shops';
import { openShop } from '@/ui';
import { ext, setExt } from './kit';
import { P } from './map';
import type { NovaScene } from './index';

function progress(): { restored: number; lh: number; tri: boolean } {
  const s = gs();
  return { restored: s.galaxy.restored.length, lh: s.story.lighthousesRestored.length, tri: isFlag('triangulated') };
}

export function setupHub(sc: NovaScene): void {
  sc.addInteractable({ id: 'shuttle', x: P.phoenix.x + 2.4, z: P.phoenix.z + 1.2, radius: 1.6, label: 'Shuttle to orbit', handler: () => toShip(sc) });
  setObjective('Resupply at {c:olive}Okafor{/c}\'s counter. The shuttle on the pad returns you to orbit.', { scene: 'nova', x: P.okaforHub.x, z: P.okaforHub.z });
}

export function* hubArrive(sc: NovaScene): Co {
  const pr = progress();
  sc.ui.banner('Nova Galactica', pr.tri ? 'Home base • The bearing is known' : `Home base • ${pr.restored} world${pr.restored === 1 ? '' : 's'} back on the network`, 3);
  sfxSafe('landing', { volume: 0.5 });
  sc.particles.burst('dust', P.phoenix.x, 0.2, P.phoenix.z + 0.6, 20, { radius: 2.4 });
  sc.pa.push('BASE PA', pr.restored > 1 ? 'Specialist on the pad. Welcome home. Okafor says the counter is open.' : 'Specialist on the pad. Welcome back to Nova Galactica.');
  yield 0.2;
}

function* toShip(sc: NovaScene): Co {
  const i = yield* choose('Take the shuttle back up to the Cruiser?', ['Lift off', 'Not yet']);
  if (i !== 0) return;
  sfxSafe('takeoff');
  sc.engine.goto('ship', { spawn: 'shuttle' }, 'fade');
  yield 1;
}

const STOCK = (): { id: string; price: number; qty?: number }[] => {
  const pr = progress();
  return [
    { id: 'fuel', price: 10, qty: 4 + Math.min(4, pr.restored) },
    { id: 'ration', price: 5 },
    { id: 'medkit', price: 14 },
    { id: 'alloy', price: 7 },
    { id: 'coolant', price: 10 },
    { id: 'capacitor', price: 9 },
    { id: 'biogel', price: 8 },
    ...(pr.restored >= 2 ? [{ id: 'lens', price: 12 }, { id: 'antenna', price: 14 }] : []),
    ...(pr.lh >= 1 ? [{ id: 'logic', price: 17 }] : []),
    { id: 'hull', price: 5, qty: 6 },
  ];
};

export function* hubOkafor(sc: NovaScene): Co {
  const pr = progress();
  const n = ext<number>('nova.okaforVisits', 0);
  setExt('nova.okaforVisits', n + 1);
  const hello = pr.tri ? 'You found where the silence comes from. I restocked the good shelf. Do not ask what the good shelf cost.'
    : pr.lh >= 1 ? 'A Lighthouse is talking again. I heard it on the mess radio. Lin cried into the soup. Do not tell her I said that.'
      : pr.restored >= 2 ? 'Stock counts are back to normal. Mostly. Supply ships are flying again. Mostly.'
        : 'Halcyon is back on the board. I counted it twice. Then I counted it a third time, for luck.';
  yield* say('okafor', n === 0 ? hello : 'Back again. Good. Shop is open. Same rules: pay, then flap.');
  yield* openShop(sc.engine, { title: 'Okafor\'s Supply Counter', stock: shopStock(gs(), 'okafor', STOCK()), sellRate: 0.5, keeper: 'okafor' });
}

export function* hubWren(sc: NovaScene): Co {
  const pr = progress();
  yield* say('wren', pr.restored <= 1
    ? ['Halcyon is green on my board. One light. I keep looking at it.', 'The rest are still dark. Static, mostly. Sometimes voices.']
    : [`${pr.restored} worlds green on the board now. I gave each one a little sticker.`, pr.lh >= 1 ? 'The Lighthouses carry further. I hear things under the static now. Patterns.' : 'Every light you turn on, the static gets a little quieter.']);
  const stage = pr.tri ? 3 : pr.lh >= 1 ? 2 : 1;
  const c = pickComm({ source: 'station_x', stage, heard: heardComms() }, () => sc.engine.rng.next());
  yield* say('wren', 'Here. This came in on the Station X band last night. Listen.');
  yield* sfx('static_burst');
  yield* say('comms', c.pages.slice(0, 3));
  recordComm(c.id);
  yield* say('wren', 'Logged to your ship\'s comms archive. Keep turning the lights on, Specialist.');
}

const TIPS = [
  'Robots learn by doing. Every fight and every reboot is experience. Level-ups refill integrity and energy.',
  'Your robot\'s abilities solve gates. When a path looks closed, ask what your unit can do about it.',
  'Partner Assist: when you are stuck, Juno\'s robot covers what yours cannot. Use it. That is what it is for.',
  'Components upgrade your robot at the ship\'s Robot Bay. Coolant for hot systems, capacitors for energy, logic cores for brains.',
  'Hushed machines are confused, not cruel. Knock them down gently and reboot them. They often join up afterwards.',
];

export function* hubGizmo(sc: NovaScene): Co {
  const n = ext<number>('nova.gizmoTip', 0);
  setExt('nova.gizmoTip', n + 1);
  yield* say('gizmo', n === 0 ? 'You came back! With your unit in one piece! Mostly one piece. Tip time:' : 'Tip number ' + (n + 1) + '. I have hundreds. Well, five. I repeat them.');
  yield* say('gizmo', TIPS[n % TIPS.length]!);
  sc.robot?.face(sc.actor('gizmo')!);
}

export function* hubLin(sc: NovaScene): Co {
  const pr = progress();
  yield* say('lin', pr.restored >= 2 ? 'Recipes are coming in by relay again. Someone sent a pepper that bites back. I love it.' : 'Halcyon sent dumplings. By relay. Well, the recipe. Sit. Eat. You are thin from flying.');
}

export function* hubSato(_sc: NovaScene): Co {
  const pr = progress();
  yield* say('sato', pr.tri ? 'The vines stopped leaning yesterday. All at once. As if whatever they listened to is now listening back.' : 'The vines still lean east. Less, though. A degree for every world you bring back. I have measured.');
}
