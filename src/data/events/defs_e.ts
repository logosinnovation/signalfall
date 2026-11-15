// Travel events, part E: alien boarders (docs/BATTLES.md "Boarding"). Something living gets aboard; one choice can
// end in an engagement in the corridors (board(), the travel scene runs it with alien boarders at the sector's
// level), a role choice finds a clever way out. The first choice of each event never fights (autoplay picks it).

import type { EventDef } from '../../contracts/gameplay';
import { ENG, MIL, SCI, SCO, board, ch, ev, o } from './dsl';

export const DEFS_E: EventDef[] = [
  ev('brd_hold_scratching', 'Scratching in the Hold',
    'Two hours after the last cargo transfer, something starts scratching inside a sealed crate in the hold. Then the crate is open, and the scratching is in the walls.',
    [0, 1, 2], 6, ['derelict', 'boarders'], [
      ch('Vent the hold to space.', o('A roar of air, a thump against the outer door, then quiet. The crate is gone too. So is a hull plate it chewed loose.', { hull: -1 })),
      ch('Go down with your robots.', board('The lights in the hold flicker. Something low and quick turns toward the noise of your boots.', { items: { sample: 1 } })),
      ch('Seal the crate inside a cargo drone.', o('You wall the crate up in a cargo drone and fly it out on a long tether. Whatever is inside gets a new home. You keep the drone.', { scrap: 12, items: { servo: 1 } }), ENG),
      ch('Follow its trail through the ducts.', o('Claw marks lead to a nest of shredded insulation and three warm eggs. You move the nest out the airlock, gently.', { items: { sample: 2 }, scrap: 10 }), SCO),
      ch('Lure it out with a warm tray.', o('It comes out for the heat: a scaly thing the size of a cat, all eyes. It curls up on the tray and lets you carry it to the airlock pod.', { items: { sample: 2, datashard: 1 }, flag: 'hold_critter_freed' }), SCI),
    ]),
  ev('brd_hull_mites', 'Hull Mites',
    'A soft ticking runs along the outer hull. Under the lamps, hundreds of shiny mites are chewing through the plating, and a few have found the seals.',
    [1, 2, 3], 6, ['anomaly', 'boarders'], [
      ch('Burn them off on a hot pass.', o('You skim close to the star until the hull glows. The mites let go. The paint does too.', { hull: -2, scrap: 6 })),
      ch('Clear the inner seals by hand.', board('You pop the first seal and the ticking stops. Then the big one behind it moves.', { scrap: 8 })),
      ch('Run current through the plating.', o('One sharp jolt and the hull goes quiet. The mites drift off in a glittering cloud. You keep the shells: good alloy.', { items: { alloy: 2 }, scrap: 12 }), ENG),
      ch('Sweep the hull with the squad.', board('Your squad sweeps the hull plate by plate. Near the airlock the brood stops running and turns to face you.', { scrap: 15, items: { alloy: 1 } }), MIL),
    ]),
  ev('brd_warm_pod', 'The Warm Pod',
    'An escape pod tumbles past, still warm, life signs faint. You pull it into the airlock. The window is fogged from the inside, and the fog moves.',
    [1, 2, 3], 5, ['distress', 'boarders'], [
      ch('Push it back out, sealed.', o('You let it drift. Half an hour later the life signs stop, or move somewhere your sensors cannot follow.', { health: -2, scrap: 5 })),
      ch('Open the hatch.', board('The hatch swings up. There is no pilot. There is a nest, and it is very awake.', { items: { biogel: 1 } })),
      ch('Scan it before you open it.', o('The scan shows a gliding thing asleep on the pilot\'s seat. You seal the pod, fit it with a beacon and send it toward the nearest moon.', { items: { datashard: 2, sample: 1 } }), SCI),
      ch('Open only the cargo locker.', o('You cut in from the side and lift out the pilot\'s kit without waking whatever sleeps in the seat.', { scrap: 18, items: { biogel: 1 } }), ENG),
    ]),
  ev('brd_vent_hum', 'Something in the Vents',
    'During the night watch, the air vents start to hum in a rhythm. CORA cannot see anything on the cameras, but the temperature in the ducts is rising.',
    [1, 2, 3], 5, ['nebula', 'boarders'], [
      ch('Seal the ducts and wait.', o('You shut the vents and sleep badly. By morning the hum has moved on, out through an intake you will be patching for a week.', { hull: -1, health: 2 })),
      ch('Flush it toward the airlock.', board('You drive it toward the airlock with the fans on full. It does not like the airlock. It turns around.', { items: { sample: 1 } })),
      ch('Track it with a motion sensor.', o('It is a long, soft thing that lives on heat. You open a warm path to the outer vent, and it takes it, humming.', { items: { sample: 1, datashard: 1 }, scrap: 8 }), SCO),
      ch('Wall it into one duct.', o('Three quick bulkhead moves and it is boxed into the coolant line, then gently flushed outside. Clean work.', { scrap: 16, items: { capacitor: 1 } }), MIL),
    ]),
];
