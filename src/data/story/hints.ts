// Robot "Ask" hints (press H). One set per ROBOT role (which is also the player's role). Gate hints follow GATE_SOLUTIONS:
// they name what this robot can do, what the player can do, and when to use Partner Assist ({partner} is Juno).
// Voices: Engineer practical, Scout eager, Scientist curious, Military dry and protective. Each line fits one dialogue page.

import type { GateType } from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';
import type { ByRole } from './types';

export type HintContext =
  | `gate_${GateType}`
  | 'engage' | 'field' | 'low_health' | 'low_integrity' | 'low_energy'
  | 'relay' | 'tuning' | 'guardian' | 'explore' | 'fragment' | 'reboot' | 'role_objective'
  | 'hazard' | 'hushed' | 'idle' | 'lost' | 'ship' | 'galaxy';

export const HINT_CONTEXTS: readonly HintContext[] = [
  'gate_chasm', 'gate_water', 'gate_rubble', 'gate_door', 'gate_hazard', 'gate_dark', 'gate_power', 'gate_storm',
  'engage', 'field', 'low_health', 'low_integrity', 'low_energy', 'relay', 'tuning', 'guardian', 'explore', 'fragment',
  'reboot', 'role_objective', 'hazard', 'hushed', 'idle', 'lost', 'ship', 'galaxy',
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
    engage: ['A robot ahead. Walk into it to engage. One move each, turn by turn. Watch its types.', 'Field tricks first: Turret lands a first strike, Barricade boxes one in. Then engage.'],
    field: ['Away from gates my keys act on robots. Repair patches the squad. Fortify pins them in place.'],
    low_health: ['Your health is low. Use a Ration or a Medkit. Only the ship bunk restores you fully.'],
    low_integrity: ['My integrity is low. Healing Bay, Biogel or Alloy Plate. I would prefer not to be scrap.'],
    low_energy: ['Energy is for moves in an engagement. It refills when it ends. The basic move costs nothing.'],
    relay: ['The relay is up ahead. Interact with the tower, then tune the waveform.'],
    tuning: ['Match the waveform. Turn both dials. Slow and steady. Your Engineer skills make it easier.'],
    guardian: ['Relay Guardian. No Withdraw here. The tower tops us up first. Then hit its weak type.'],
    explore: ['Nothing in the way. Try the side regions: caches, colonists, humming crystals.'],
    fragment: ['A humming crystal. A Choir Fragment. Hack it open, gently. Do not hit it with the wrench.'],
    reboot: ['Bring a hushed robot under a third of its integrity, then use a Logic Core. Reboot. Done.'],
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
    engage: ['A robot! Walk into it and we engage. Pick a move, I do it, they answer. Turn by turn!', 'Dart it first for a first strike! Or Cloak and sneak right past. Your call. Dart it.'],
    field: ['Away from gates my keys work on robots! Tether holds one, Recon scans them, Decoy lures them!'],
    low_health: ['Your health is low! Ration or Medkit. And a bunk, when we are home.'],
    low_integrity: ['I am a little cracked. Healing Bay, please. I am very fragile. I mean, I am very brave.'],
    low_energy: ['Low on energy! Moves cost energy, the basic one is free. It all refills after an engagement!'],
    relay: ['The relay is there! Tower, interact, tune. I will keep watch from above.'],
    tuning: ['Match the waveform! Two dials! I will cheer. Quietly.'],
    guardian: ['Relay Guardian! No Withdraw from this one. The tower charges us first. Find its weak type!'],
    explore: ['Nothing in the way! Pulse Scan to find secrets. Follow the tracks. There are always tracks.'],
    fragment: ['A humming crystal! Choir Fragment! Pulse Scan will find them from afar. Oh, it sings!'],
    reboot: ['Hushed robot! Wear it down below a third, then a Logic Core. Reboot! It comes home with us!'],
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
    engage: ['A robot. Touch it to engage. Read its types first: the right type does double. Overload!', 'Analyze it before contact: species, level, types. Stasis holds it if you would rather pass.'],
    field: ['Away from gates my keys work on robots: Experiment shorts one out, Stasis holds them still.'],
    low_health: ['Your health is low. A Ration or a Medkit. The bunk aboard fixes the rest.'],
    low_integrity: ['My integrity is low. Biogel would help. I am delighted by Biogel. It is very smooth.'],
    low_energy: ['Energy only matters in an engagement. It refills after. The basic move never runs dry.'],
    relay: ['The relay. Interact with the tower. Tune the waveform. I will take notes.'],
    tuning: ['Match the waveform. Two dials. Your Scientist skills make it easier. Beautiful math.'],
    guardian: ['The relay Guardian. No Withdraw. The tower restores us first. Expose its weakness, then press.'],
    explore: ['Nothing in the way. The side regions have samples, caches and humming crystals. Please. Look.'],
    fragment: ['A Choir Fragment! Analyze it! Oh, the lattice is not a mineral. It is a thread of something alive.'],
    reboot: ['A hushed robot. Under a third of its integrity, then a Logic Core. Frozen or Shorted helps.'],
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
    engage: ['Contact. Walk into it and we engage. One move each. I hit hard. Pick the right type.', 'Cannon it first: a first strike before contact. Or Demolish at its feet and walk past.'],
    field: ['Away from gates my keys work on robots. Cannon for a first strike. Shield Bubble to pass.'],
    low_health: ['Your health is low. Ration or Medkit. A bunk later. Do not be a hero.'],
    low_integrity: ['My integrity is low. Healing Bay, Biogel, Alloy Plate. I am heavy. Do not make me carry that alone.'],
    low_energy: ['Energy low. Heavy moves drain it fast. The basic move is free. It refills after we win.'],
    relay: ['The relay. Reach it. Tune it. I will secure the perimeter.'],
    tuning: ['Match the waveform. Two dials. Steady hands. I will hold the door.'],
    guardian: ['Relay Guardian. No Withdraw. The tower charges us first. Then we finish it. Properly.'],
    explore: ['Nothing in the way. Clear the side regions for caches, colonists and humming crystals.'],
    fragment: ['A humming crystal. Choir Fragment. Handle it softly. I will cover you.'],
    reboot: ['A hushed unit. Bring it under a third, then a Logic Core. Do not salvage what can be saved.'],
    role_objective: ['Secure the Frontier. Protect five colonies. Every cleared threat counts. I keep the tally.'],
    hazard: ['Environmental hazard. Get a Fabricator suit mod. Armor Weave if you plan to stand your ground.'],
    hushed: ['Hushed units are guarding. They are not enemies. Engage, Reboot, bring them home. I insist.'],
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
