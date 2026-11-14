// Travel events, part D: Seeder relics (lore that slowly points at the Choir) and sector-specific events for sectors 0..3.
// Spoiler discipline: sectors 0-1 never name the Choir or the Warden; "Seeder" appears from sector 1 as old survey machines.

import type { EventDef } from '../../contracts/gameplay';
import { ENG, MIL, SCI, SCO, ch, ev, fuel, item, link, o, scrap, sys } from './dsl';

export const DEFS_D: EventDef[] = [
  // ───────────── Seeder relics ─────────────
  ev('rel_survey_probe', 'A Probe That Waits',
    'An old survey machine floats in a ring of its own dust, shaped like a seed pod. Faded stencil: SEEDER 14. It is not moving. It is waiting.',
    [1, 2, 3], 8, ['relic'], [
      ch('Approach slowly.', o('It blinks a single green light. No attack. It rotates to face you, politely, and goes dim again.', { next: 'chain_probe_signal' })),
      ch('Scan it from a distance.', o('A clean read: the oldest firmware you have ever seen, and a single long task, unfinished: "protect."', { items: { datashard: 1 }, flag: 'seeder_task' }), SCI),
      ch('Strip it for parts.', o('The pod splits and rings like a bell. Beautiful alloy, and a deeply uneasy feeling.', { items: { alloy: 2, logic: 1 }, hull: -1 })),
      ch('Leave it a gift.', o('You leave a ration bar on its hull. It is the right thing to do and you are not sure why.', { items: { ration: -1 }, scrap: 10, health: 4 }), item('ration')),
    ]),
  link('chain_probe_signal', 'The Probe Answers',
    'The seed pod lights up in a slow, careful pulse. A thin beam draws a line across your cabin wall, then another, then a third.',
    [1, 2, 3], [], [
      ch('Follow the lines.', o('The lines meet at a point far out. The probe dims. You have been given a bearing, and not much else.', { next: 'chain_probe_vault', flag: 'seeder_bearing' })),
      ch('Record the pulse.', o('Eleven beats, a gap, eleven beats. A greeting. You do not know the reply.', { items: { datashard: 2 }, next: 'chain_probe_vault', flag: 'seeder_bearing' }), SCI),
      ch('Answer in kind.', o('You flash eleven beats, a gap, eleven beats. The probe\'s light warms. It opens a small hatch.', { next: 'chain_probe_vault' }), SCO),
    ]),
  link('chain_probe_vault', 'What the Pod Held',
    'The pod\'s hatch opens. Inside, wrapped in cloth that has outlasted its owners: a data core, a seed vial and a note in Common.',
    [1, 2, 3], [], [
      ch('Take the data core.', o('Old logs, clean and cold. Many mention a quiet sort of friend: "the ones who sing."', { items: { datashard: 3 }, flag: 'seeder_vault' })),
      ch('Take the seed vial.', o('A vial of living soil. Under a lens it moves, slowly, like something dreaming.', { items: { sample: 3, biogel: 1 }, flag: 'seeder_vault' }), SCI),
      ch('Read the note aloud.', o('It says: "If you are reading this, someone listened. Thank you. Please do not shout."', { health: 10, items: { datashard: 1 }, flag: 'seeder_vault' })),
      ch('Seal the pod and mark it.', o('You leave everything as it was, with a beacon. Somebody may need it more.', { scrap: 25, items: { antenna: 1 } }), ENG),
    ]),
  ev('rel_seeder_shell', 'Shell Moon',
    'A moon the size of a house, hollow, its surface carved with spirals. Inside: a floor of dark glass and a column of cold light.',
    [2, 3, 4], 6, ['relic', 'once'], [
      ch('Walk the spiral.', o('At the center, the glass chimes under your boots. You feel it as much as hear it. Very polite.', { health: 6, items: { datashard: 1 } })),
      ch('Scan the glass.', o('The glass is not glass. It is a grown lens of tiny crystal, each one tuned to a note. The whole shell is an ear.', { items: { datashard: 2, lens: 2 }, flag: 'shell_ear' }), SCI),
      ch('Pry a spiral plate.', o('It comes up with a groan. Heavy plating and something humming beneath it. You re-seal the hole and leave.', { items: { alloy: 2, capacitor: 1 }, hull: -1 }), ENG),
      ch('Seal the way in and mark it.', o('You leave the Shell undisturbed and mark it on the chart.', { scrap: 20, items: { datashard: 1 } }), SCO),
    ]),
  ev('rel_cairn', 'The Cairn',
    'On a barren rock, a stack of stones. Each one is a data chip, glued with melted plastic. Robots built it, very patiently.',
    [2, 3, 4], 6, ['relic'], [
      ch('Take the top stone.', o('A single log: "We put these here so someone would find them." It is simple, and it works.', { items: { datashard: 1 }, health: 3 })),
      ch('Read every chip.', o('Three hours. The cairn is a story of robots who stopped taking orders and started listening instead.', { items: { datashard: 3 }, flag: 'cairn_read' }), SCI),
      ch('Rebuild the collapsed layer.', o('You set the stones back. The cairn is a little straighter. You feel like a mason.', { items: { datashard: 1 }, scrap: 15, health: 3 }), ENG),
      ch('Track who built it.', o('A dozen footprints, treaded, all leading to the same ridge and all stopping at the same line.', { items: { datashard: 2, lens: 1 }, flag: 'cairn_read' }), SCO),
    ]),
  ev('rel_lamp_buoy', 'Old Lamp Buoy',
    'A lamp buoy as tall as a house, still lit, still turning. A plate reads: "TO ANYONE. WE ARE HERE. WE ARE LISTENING."',
    [1, 2], 7, ['relic'], [
      ch('Salute it.', o('You salute. The lamp swings and catches the light in your helmet. You feel looked at, in a good way.', { health: 6, scrap: 5 })),
      ch('Take the lamp bulb.', o('A clean old lens. Very heavy, very bright.', { items: { lens: 2 } }), ENG),
      ch('Read its sweep log.', o('The buoy has swept the same arc for decades. Its log counts every pass. Nothing ever answered. It counted anyway.', { items: { datashard: 2 }, flag: 'lamp_log' }), SCI),
      ch('Fly the sweep arc.', o('You trace its arc end to end. At the end of the arc, there is a faint pale light on the horizon. A star, or something else.', { items: { datashard: 1, antenna: 1 }, scrap: 10 }), SCO),
    ]),
  ev('rel_cradle_station', 'The Cradle',
    'An old Seeder fabrication station, still printing tiny survey bots into empty space. Hundreds drift out, blinking green.',
    [3, 4], 6, ['relic'], [
      ch('Collect a few bots.', o('Six tiny bots swarm into your cargo bay and curl up for the night. Tinier than your thumb. Delighted.', { items: { servo: 2, logic: 1 }, scrap: 10 })),
      ch('Shut the cradle down.', o('The printer sighs and goes cold. The bots keep blinking, a little sadder.', { items: { alloy: 2, capacitor: 2 } }), MIL),
      ch('Take over the cradle.', o('You re-task its printer. Gentle, shy bots join your crew, and an uncalled one waves.', { crew: 1, items: { servo: 1 } }), ENG),
      ch('Study the cradle\'s ledger.', o('The cradle logged every bot it printed and where each one went. The last column fills a whole wall, running out toward one place: a gas giant, a long way out.', { items: { datashard: 3 }, flag: 'cradle_ledger' }), SCI),
    ]),
  ev('rel_chorus_stone', 'Choir Stone',
    'A standing crystal, taller than your ship, ringing in a minor key. A Seeder plate beside it reads, in Common: "CHOIR. DO NOT SHOUT."',
    [3, 4], 5, ['relic', 'once'], [
      ch('Hum back.', o('A single note, shy. The stone holds it for you, then lets it go. A warm tingle goes down your arm.', { health: 10, items: { datashard: 1 }, flag: 'stone_hum' })),
      ch('Analyze the crystal.', o('It is a living lattice, grown over centuries, with a pulse. It is not a rock. It is a throat.', { items: { datashard: 3, sample: 2 }, flag: 'stone_hum' }), SCI),
      ch('Fly a slow orbit.', o('Orbiting, you hear a second voice come in, then a third. A chord, building. You leave before you cry.', { items: { datashard: 2, lens: 1 }, flag: 'stone_hum' }), SCO),
      ch('Leave it alone.', o('The kindest thing, perhaps. You mark it and go, quietly.', { scrap: 10 })),
    ]),

  // ───────────── Near Reach (sector 0) ─────────────
  ev('nr_moon_traffic', 'Moon Traffic',
    'Nova traffic control has you stacked in a long line of ships. A harried controller calls: "Everybody sit tight. We are rerouting."',
    [0], 9, ['sector'], [
      ch('Wait your turn.', o('Forty minutes later you are cleared. The controller sends a thank-you pack: a fuel cell and a lukewarm coffee.', { fuel: 1 })),
      ch('Offer to sort the queue.', o('You calmly walk three ships through. The controller kisses a screen. You earn a good favor.', { scrap: 20, health: 3 }), SCO),
      ch('Repair a stalled beacon.', o('The dead beacon was why the line stacked up. Traffic flows. Applause on the open channel.', { scrap: 25 }), ENG),
      ch('Hold the lane for a priority ship.', o('A medical shuttle blasts through. Nobody argues. You earn a quiet, dignified thank-you.', { scrap: 15, items: { medkit: 1 } }), MIL),
    ]),
  ev('nr_cadet_trainer', 'The Cadet Trainer',
    'A trainer ship with L-plates, three cadets clinging to the controls. "Specialist! Could you, uh, show us how to dock? Please?"',
    [0], 8, ['sector'], [
      ch('Talk them through it.', o('A calm voice, steady hands, and a very clean dock. They all salute, a bit crooked.', { scrap: 10, health: 4 })),
      ch('Run a field class.', o('A tidy demo on sensor gain and noise filters. A cadet writes it all down. They are going to be good.', { scrap: 20, items: { datashard: 1 } }), SCI),
      ch('Show them how to read a breakdown.', o('Together you re-seat a coupling. A cadet grins, black to the elbow.', { scrap: 20, items: { servo: 1 } }), ENG),
      ch('Drill them on breach drill.', o('You rattle them a bit, and they thrive. The instructor sends a bottle of something strong.', { scrap: 15, items: { ration: 1 } }), MIL),
    ]),
  ev('nr_supply_drop', 'Command Supply Drop',
    'A sealed Command supply drop is drifting off its mark. Lock engaged, beacon failing. It will cook in the sun within the hour.',
    [0], 8, ['sector'], [
      ch('Tow it to a dock.', o('A tidy delivery. Command pays the standard rate.', { scrap: 15 })),
      ch('Crack the lock.', o('Inside: a case of Medkits and a stack of spare parts. Command may notice. Command will understand.', { items: { medkit: 1, servo: 1, capacitor: 1 } }), ENG),
      ch('Track the drop\'s drift back.', o('You track it to the right bay, hand it over and collect a finder\'s fee.', { scrap: 25 }), SCO),
      ch('Open it with a breach tap.', o('A hard tap and it pops. Slightly more damage than you intended.', { items: { medkit: 1, alloy: 2 }, hull: -1 }), MIL),
    ]),

  // ───────────── Lantern Belt (sector 1) ─────────────
  ev('lb_lantern_swarm', 'Lantern Swarm',
    'A swarm of floating lanterns drifts across the lane, each a little light on a thread. Somebody is placing them, one by one.',
    [1], 9, ['sector'], [
      ch('Add one of your own.', o('You light a flare and let it go. It drifts away with the others, small and brave.', { health: 8 })),
      ch('Follow the lanterns.', o('They lead to a lamp station with a hot meal and a bright smile. A fine rest stop.', { health: 6, scrap: 10 }), SCO),
      ch('Study their ignition.', o('A neat little chemistry, a three-part wick. You keep a sample jar.', { items: { sample: 2 }, scrap: 8 }), SCI),
      ch('Repair a snapped tether.', o('A gentle repair. The lantern keeper gifts you a lens and a smile.', { items: { lens: 1 }, scrap: 10 }), ENG),
    ]),
  ev('lb_ring_dock', 'Ring Dock',
    'The great ring dock of the Belt is crowded and loud. A dockmaster sorts ships with a flag. You are number forty-one.',
    [1], 8, ['sector'], [
      ch('Take your turn.', o('Four hours, two terrible coffees and a decent berth. You top up supplies.', { scrap: -8, hull: 3 }), scrap(8)),
      ch('Pull a favor.', o('A friendly face at the gate waves you to the front. You never tell anyone.', { fuel: 1, scrap: 5 }), MIL),
      ch('Pay for the express lane (20 scrap).', o('A quick berth and a full wash. Your hull gleams.', { scrap: -20, hull: 6 }), scrap(20)),
      ch('Fix their lock, skip the line.', o('A busted airlock is why the line is slow. You fix it. They give you the first berth.', { hull: 4, scrap: 15 }), ENG),
    ]),
  ev('lb_lamp_keeper', 'A Keeper\'s Signal',
    'Someone is flashing a handheld lamp from a tower on a nameless moon. Short, long, short. Mireth Light is near, and Kessler\'s Drift too.',
    [1], 8, ['sector'], [
      ch('Reply with your own lamp.', o('The signal stops. A soft voice on the radio: "Thank you. Somebody finally answered."', { scrap: 10, health: 6 })),
      ch('Log the tower on your chart.', o('The tower joins your chart. A signal Command is paying for.', { scrap: 15, items: { datashard: 1 } })),
      ch('Read the lamp code.', o('"Boots on. Heaters out. Waiting for you." You send the warning on to Nova.', { items: { datashard: 1 }, scrap: 12, flag: 'lighthouse_hint' }), SCO),
      ch('Calibrate their lamp.', o('Their lamp is out of true. A tidy fix and a very grateful keeper.', { scrap: 20, items: { lens: 1 } }), ENG),
    ]),

  // ───────────── Driftlands (sector 2) ─────────────
  ev('dl_drift_market', 'Drift Market',
    'A market on a drifting rock, tents and wires and a hundred voices. A sign: NO QUESTIONS ABOUT THE SILENCE.',
    [2], 8, ['sector', 'merchant'], [
      ch('Buy a Medkit (20 scrap).', o('Cheap and clean.', { scrap: -20, items: { medkit: 1 } }), scrap(20)),
      ch('Trade a Data Shard for parts.', o('A stallholder reads it, nods, and hands you a Logic Core. Fair trade.', { items: { datashard: -1, logic: 1 } }), item('datashard')),
      ch('Work a repair stall.', o('A morning of cables and kind words. You walk away richer.', { scrap: 25, items: { capacitor: 1 } }), ENG),
      ch('Run an errand for a stallholder.', o('A quiet delivery to an old friend three docks over. A good run.', { scrap: 20, items: { ration: 1 } }), SCO),
    ]),
  ev('dl_tumbling_station', 'Tumbling Station',
    'A small station tumbles end over end, its thrusters dead. Lights flicker. Someone inside is knocking, regularly, on the hull.',
    [2], 8, ['sector'], [
      ch('Stabilize it with a tow.', o('Slow and careful. The station steadies. A grateful crew shakes your hand through the glass.', { scrap: 20, hull: -1 })),
      ch('Ride the spin and dock.', o('A beautiful, dangerous dock. Three people step out on trembling legs. They kiss the deck.', { scrap: 30, items: { medkit: 1 } }), SCO),
      ch('Fire a stabilizer charge.', o('One precise pop and the station stops dead. You ruined somebody\'s tea.', { scrap: 25 }), MIL),
      ch('Rewire the thrusters.', o('A couple of cut wires and the old thrusters purr. The station settles.', { scrap: 30, items: { servo: 1 } }), ENG),
    ]),
  ev('dl_silent_bell', 'The Silent Bell',
    'A great bronze bell hangs from a tether, its clapper bound with ribbon. A note: DO NOT RING. IT LISTENS BACK.',
    [2], 6, ['sector'], [
      ch('Leave it.', o('You respect the note. The bell sways a little as you pass.', { health: 4 })),
      ch('Ring it once, softly.', o('It sings, one deep note, and from far away something answers in kind, very faintly.', { health: -3, items: { datashard: 1 }, flag: 'rang_bell' })),
      ch('Analyze the bell.', o('Seeder bronze, hand-cast. The note it makes carries across a frequency your ship doesn\'t use. Someone else does.', { items: { datashard: 2 }, flag: 'rang_bell' }), SCI),
      ch('Trace the tether.', o('A thin cable runs off through the dark, to a second bell, and a third. A whole line of them, stretching out like a beach of silent pearls.', { items: { datashard: 1, antenna: 1 }, scrap: 10 }), SCO),
    ]),

  // ───────────── Far Shoals (sector 3) ─────────────
  ev('fs_shoal_tide', 'The Shoal Tide',
    'The Far Shoals have a tide: a slow gravitational swell that pulls ships sideways. A pilot\'s warning crackles over the channel.',
    [3], 8, ['sector'], [
      ch('Ride the tide.', o('The ship leans, rises, falls. An hour of pure physics. You end up where you were going, only quicker.', { fuel: 1, hull: -1 })),
      ch('Hold against it.', o('A steady burn against the pull. Honest work and a little fuel.', { fuel: -1 }), fuel(1)),
      ch('Surf the swell.', o('You pick the crest and let it carry you. Smooth. The whole crew cheers.', { fuel: 2, scrap: 5 }), SCO),
      ch('Brace the shields.', o('Shields balance the load. A bumpy but safe ride.', { scrap: 12, items: { capacitor: 1 } }), sys('shields', 3)),
    ]),
  ev('fs_last_pilot', 'The Last Pilot',
    'An old pilot, alone in a patched cutter, circles an empty patch of space. "I run the Shoals twice a day. Somebody ought to."',
    [3], 7, ['sector'], [
      ch('Share a meal with her.', o('She tells you stories of a time when the Shoals had traffic. She tips you the best route.', { fuel: 1, health: 6, items: { ration: -1 } }), item('ration')),
      ch('Take her mail run.', o('A sack of letters to a world that may never read them. You carry them anyway.', { scrap: 25, health: 4 })),
      ch('Chart her route.', o('Her route is a small masterpiece. You copy it carefully.', { fuel: 2, items: { datashard: 1 } }), SCO),
      ch('Patch her cutter.', o('She shakes your hand with both of hers. A full tank, and a parting gift.', { fuel: 1, scrap: 20 }), ENG),
    ]),
  ev('fs_ash_wake', 'Ash Wake',
    'A long gray wake of ash trails across the lane, from a planet you cannot see. Beacons inside it are dark. Voices are crackling.',
    [3], 7, ['sector'], [
      ch('Fly through the ash.', o('Gritty, dim and quiet. Your hull wears it like old paint.', { hull: -2, scrap: 10 })),
      ch('Fly above it.', o('A longer lane, a clean sky.', { fuel: -1 }), fuel(1)),
      ch('Sample the ash.', o('A strange silvery particle in the ash, ground down from something that was once a machine. You bottle it.', { items: { sample: 2, datashard: 1 } }), SCI),
      ch('Seal a breach charge into the wake.', o('A controlled burst clears a corridor. The beacons flicker on, one by one.', { scrap: 25, items: { antenna: 1 } }), MIL),
    ]),
];
