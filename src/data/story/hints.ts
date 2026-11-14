// Robot "Ask" hints (press H). One set per ROBOT role (which is also the player's role). Gate hints follow GATE_SOLUTIONS:
// they name what this robot can do, what the player can do, and when to use Partner Assist ({partner} is Juno).
// Voices: Engineer practical, Scout eager, Scientist curious, Military dry and protective. Each line fits one dialogue page.

import type { GateType } from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';
import type { ByRole } from './types';

export type HintContext =
  | `gate_${GateType}`
  | 'combat' | 'low_health' | 'low_integrity' | 'low_energy'
  | 'relay' | 'tuning' | 'reboot_defense' | 'explore' | 'fragment' | 'rescue' | 'role_objective'
  | 'hazard' | 'hushed' | 'idle' | 'lost' | 'ship' | 'galaxy';

export const HINT_CONTEXTS: readonly HintContext[] = [
  'gate_chasm', 'gate_water', 'gate_rubble', 'gate_door', 'gate_hazard', 'gate_dark', 'gate_power', 'gate_storm',
  'combat', 'low_health', 'low_integrity', 'low_energy', 'relay', 'tuning', 'reboot_defense', 'explore', 'fragment',
  'rescue', 'role_objective', 'hazard', 'hushed', 'idle', 'lost', 'ship', 'galaxy',
];

export const HINTS: ByRole<Record<HintContext, string[]>> = {
  engineer: {
    gate_chasm: ['A chasm. I can Construct a bridge at the glowing build site. Three scrap. Practical.'],
    gate_water: ['Deep water. I will Construct a pontoon at the build site. Three scrap, one minute.'],
    gate_rubble: ['Rubble. I cannot lift it. You can Dismantle it, slowly. Or ask {partner} for a Vent Route.'],
    gate_door: ['Locked door. You Hack it. Stand at the terminal and press interact.'],
    gate_hazard: ['Hot floor. I will Construct a platform over it. Stay behind me. Do not look down.'],
    gate_dark: ['Dark zone. I have no light. Partner Assist: ask {partner} to send their robot ahead on Recon.'],
    gate_power: ['Power is out. Patch the panel yourself. Two seconds of work. I will watch the door.'],
    gate_storm: ['Storm front. I can Construct a windbreak. Stand behind it. Do not argue with the wind.'],
    combat: ['Enemy ahead. Barricade for cover, then answer from behind it. I will hold the line.', 'Their wind-up flash means a hit is coming. Dash through it.'],
    low_health: ['Your health is low. Use a Ration or a Medkit. Only the ship bunk restores you fully.'],
    low_integrity: ['My integrity is low. Healing Bay, Biogel or Alloy Plate. I would prefer not to be scrap.'],
    low_energy: ['Energy low. Abilities recharge slowly. Give me a minute, or use a Capacitor.'],
    relay: ['The relay is up ahead. Interact with the tower, then tune the waveform.'],
    tuning: ['Match the waveform. Turn both dials. Slow and steady. Your Engineer skills make it easier.'],
    reboot_defense: ['Reboot Defense. Hold about forty-five seconds. I will build a turret if you ask nicely.'],
    explore: ['Nothing in the way. Try the side regions: caches, colonists, humming crystals.'],
    fragment: ['A humming crystal. A Choir Fragment. Hack it open, gently. Do not hit it with the wrench.'],
    rescue: ['A powered-down hushed unit. Reboot is free for Engineers. Instant. Do it.'],
    role_objective: ['Rebuild the Lattice: restore relays to full strength. Each one counts. Finish what you start.'],
    hazard: ['Environmental hazard. A Fabricator suit mod will help: Thermal, Insulation, Rebreather, Rad Shield.'],
    hushed: ['Hushed units guard, they do not hate. Do not break them. Fix them.'],
    idle: ['Standing by. Always standing by.', 'I have a spare wrench. In case.'],
    lost: ['Open the map. Your objective marker is on it. I checked twice.'],
    ship: ['Healing Bay, Fabricator, bunk. In that order. I recommend the bunk.'],
    galaxy: ['Fuel is one cell per jump. Restored worlds trade. Scrap is for building. Plan accordingly.'],
  },
  scout: {
    gate_chasm: ['A gap! I can Tether across and anchor a line. You zip over. My favorite thing!'],
    gate_water: ['Water! Tether works over water too. Anchor, zip, splash-free. Mostly splash-free.'],
    gate_rubble: ['Rubble. I cannot move it. But you can squeeze through a Vent Route. Look for the grate!'],
    gate_door: ['Locked door. Track a keycard! I see footprints leading to it. Follow the tracks!'],
    gate_hazard: ['Hot floor. I cannot cross it. Ask {partner} to Construct a platform. Partner Assist!'],
    gate_dark: ['Dark zone! Recon! I fly ahead and light up the map. Count to ten. Wait. Count to six.'],
    gate_power: ['Power is out. Not my department. Ask {partner} for a Patch. Partner Assist!'],
    gate_storm: ['Storm. I would blow away. Ask {partner}: windbreak. Partner Assist! Please!'],
    combat: ['Enemy! Pulse Scan to see more. Cloak if you need to hide. I will Dart from above!', 'Dash away from the wind-up flash. Then fly back in. Quick!'],
    low_health: ['Your health is low! Ration or Medkit. And a bunk, when we are home.'],
    low_integrity: ['I am a little cracked. Healing Bay, please. I am very fragile. I mean, I am very brave.'],
    low_energy: ['Flight battery low! Land and recharge. I am very bad at being tired.'],
    relay: ['The relay is there! Tower, interact, tune. I will keep watch from above.'],
    tuning: ['Match the waveform! Two dials! I will cheer. Quietly.'],
    reboot_defense: ['Reboot Defense! Forty-five seconds of hold-out. I will keep them away from the relay.'],
    explore: ['Nothing in the way! Pulse Scan to find secrets. Follow the tracks. There are always tracks.'],
    fragment: ['A humming crystal! Choir Fragment! Pulse Scan will find them from afar. Oh, it sings!'],
    rescue: ['A powered-down hushed unit! Reboot to rescue. It is so small. Please be gentle.'],
    role_objective: ['Find Pathfinder-1! Clues are on four worlds. Follow the buoys! Follow the tracks! Follow me!'],
    hazard: ['Environmental hazard! A suit mod from the Fabricator will help. Take care of your suit!'],
    hushed: ['Hushed units are scared, not mean. Cloak past them, or calm them with a reboot.'],
    idle: ['Ready! Always ready! Where are we going?', 'I counted the clouds. Forty-one. Forty-two.'],
    lost: ['Open the map! Your objective is marked! I can fly ahead and look if you like!'],
    ship: ['Bunk! Bay! Bridge! I will race you!'],
    galaxy: ['So many worlds! Fuel is one cell per jump. Jump to a restored world for a safe landing!'],
  },
  scientist: {
    gate_chasm: ['A chasm. Experiment: bio-foam bridge. Thirty-five energy. It smells faintly of mint.'],
    gate_water: ['Deep water. Weather: freeze it to ice. Walk across before it thaws. Fascinating, really.'],
    gate_rubble: ['Rubble. A catalyst will dissolve it. Experiment, please. Do not inhale the vapor.'],
    gate_door: ['Locked door. I have no key. {partner} has a Breach Charge. Partner Assist, if you please.'],
    gate_hazard: ['Hot floor. Weather: cool the lava into rock. Give it a few seconds to settle.'],
    gate_dark: ['Dark zone. Your Scanner Light handles that. Walk forward. I will observe.'],
    gate_power: ['Power offline. Experiment: a bio-battery for the dead machine. It will hum. Do not be alarmed.'],
    gate_storm: ['Storm front. Weather: calm it. Then we move. My circuits dislike storms. Hurry.'],
    combat: ['Analyze the enemy for a weak point. Twenty-five percent bonus damage. My Stasis Field helps later.', 'I have no weapon. I do have excellent timing.'],
    low_health: ['Your health is low. Synthesize a Medkit from two Samples, or use a Ration.'],
    low_integrity: ['My integrity is low. Biogel would help. I am delighted by Biogel. It is very smooth.'],
    low_energy: ['Energy low. Ration Synth will keep us fed. Weather costs a lot. I will be quick.'],
    relay: ['The relay. Interact with the tower. Tune the waveform. I will take notes.'],
    tuning: ['Match the waveform. Two dials. Your Scientist skills make it easier. Beautiful math.'],
    reboot_defense: ['Reboot Defense. Hold out for forty-five seconds. Stasis Field slows the arrivals.'],
    explore: ['Nothing in the way. The side regions have samples, caches and humming crystals. Please. Look.'],
    fragment: ['A Choir Fragment! Analyze it! Oh, the lattice is not a mineral. It is a thread of something alive.'],
    rescue: ['A powered-down hushed unit. Reboot to rescue it. I am extremely curious about its memory.'],
    role_objective: ['Understand the Hush: scan five Fragments or Hush samples. Every scan is a clue.'],
    hazard: ['Environmental hazard. You take half damage from it, but a suit mod is still wise.'],
    hushed: ['Hushed units are protective. I would like to understand why. Gently, Specialist.'],
    idle: ['Recording ambient data. Please ignore me.', 'Did you know a cloud has a smell? Mine says: wet gravel.'],
    lost: ['Open the map. Your objective is marked. I am marking the interesting bits too.'],
    ship: ['The Healing Bay uses my favorite compound. The bunk is warm. Both are excellent.'],
    galaxy: ['Fuel is one cell per jump. Scan neighbors to reveal them. Dark worlds hold surprises.'],
  },
  military: {
    gate_chasm: ['A chasm. Topple that pylon across the gap. Demolish. Stand clear. It will be loud.'],
    gate_water: ['Deep water. I will sink. Ask {partner}: Weather, freeze it. Partner Assist.'],
    gate_rubble: ['Rubble. Demolish. Or your Breach Charge. Both loud. Both fine.'],
    gate_door: ['Locked door. Breach Charge. Step back. It will be loud.'],
    gate_hazard: ['Hot floor. I cannot cross it. {partner}\'s Weather can cool it. Partner Assist.'],
    gate_dark: ["Dark zone. Partner Assist: {partner}'s Scanner Light. Stay close. I will walk point."],
    gate_power: ['Power out. {partner}\'s Experiment can charge a bio-battery. Partner Assist.'],
    gate_storm: ['Storm. {partner}\'s Weather will calm it. Or my Shield Bubble, at level three.'],
    combat: ['Contact. Overcharge for a heavy hit. I will cover your flank. Stay behind me.', 'Wind-up flash. Dash. Then Overcharge. You know the drill.'],
    low_health: ['Your health is low. Ration or Medkit. A bunk later. Do not be a hero.'],
    low_integrity: ['My integrity is low. Healing Bay, Biogel, Alloy Plate. I am heavy. Do not make me carry that alone.'],
    low_energy: ['Energy low. Cannon and Demolish drain fast. I will conserve. Do not ask me to be quiet.'],
    relay: ['The relay. Reach it. Tune it. I will secure the perimeter.'],
    tuning: ['Match the waveform. Two dials. Steady hands. I will hold the door.'],
    reboot_defense: ['Reboot Defense. Forty-five seconds. I hold the line. You tune.'],
    explore: ['Nothing in the way. Clear the side regions for caches, colonists and humming crystals.'],
    fragment: ['A humming crystal. Choir Fragment. Handle it softly. I will cover you.'],
    rescue: ['A powered-down hushed unit. Reboot it. Do not salvage what can be saved.'],
    role_objective: ['Secure the Frontier. Protect five colonies. Every cleared threat counts. I keep the tally.'],
    hazard: ['Environmental hazard. Get a Fabricator suit mod. Armor Weave if you plan to stand your ground.'],
    hushed: ['Hushed units are guarding. They are not enemies. Dash past. Or stand down. I recommend standing.'],
    idle: ['Perimeter secure. Standing by.', 'I am not being sarcastic. Mostly.'],
    lost: ['Open the map. Your objective is marked. I will walk point.'],
    ship: ['Bay, Fabricator, bunk. In that order. Rest is a tactical asset.'],
    galaxy: ['Fuel is one cell per jump. Mind your reserves. A ship without fuel is a very large rock.'],
  },
};

/** Get a hint line. `n` picks among variants (wraps). Never throws: unknown role or context gives a calm generic line. */
export function getHint(role: Role | null, ctx: HintContext, n = 0): string {
  const set = role ? HINTS[role] : undefined;
  const list = set?.[ctx];
  if (!list || list.length === 0) return 'Standing by. Press H again if you need me.';
  return list[((n % list.length) + list.length) % list.length]!;
}

/** The hint context for a gate type. */
export function gateContext(g: GateType): HintContext {
  return `gate_${g}` as HintContext;
}
