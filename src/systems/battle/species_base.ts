// Base enemy forms (tier 0): hushed machines (rebootable), wildlife and raider robots (not rebootable).
// Index numbers 5..16 are fixed. Mutation tiers (wave 2) will start after the last base index.
import type { SpeciesDef } from '../../contracts/battle';
import { learn, st } from './species_companion';

const ALL_SECTORS: SpeciesDef['sectors'] = [0, 1, 2, 3, 4];

export const BASE_SPECIES: readonly SpeciesDef[] = [
  {
    id: 'crawler', index: 5, name: 'Crawler', base: 'crawler', tier: 0, types: ['kinetic'],
    baseStats: st(45, 55, 50, 30, 35, 50), traits: ['plated'],
    learnset: learn('lunge', 1, 'scuttle', 4, 'grind_claw', 8, 'menace', 14, 'shockwave', 22, 'rime_spike', 30),
    sprite: { base: 'enemy_crawler', hushed: true }, rebootable: true, origin: 'hushed', biomes: 'any', sectors: ALL_SECTORS,
    lore: 'A maintenance crawler that still walks its old rounds, now for no one.',
    salvage: { servo: 1 }, xpYield: 56, rebootRate: 190,
  },
  {
    id: 'drone', index: 6, name: 'Survey Drone', base: 'drone', tier: 0, types: ['ion', 'signal'],
    baseStats: st(40, 30, 35, 55, 45, 65), traits: ['skyborne'],
    learnset: learn('beam_ping', 1, 'survey_pulse', 5, 'static_hum', 9, 'tail_spark', 15, 'screech', 21, 'harmonic_lance', 32),
    sprite: { base: 'enemy_drone', hushed: true }, rebootable: true, origin: 'hushed', biomes: 'any', sectors: ALL_SECTORS,
    lore: 'Its survey logs end the night the Hush arrived. It has been mapping the same valley ever since.',
    salvage: { antenna: 1 }, xpYield: 58, rebootRate: 170,
  },
  {
    id: 'sentinel', index: 7, name: 'Sentinel', base: 'sentinel', tier: 0, types: ['ion'],
    baseStats: st(50, 35, 60, 55, 55, 25), traits: ['grounded'],
    // immune to Ion, so it needs an attack of another type from the start or two of them can never settle a fight;
    // Turret Burst is offered again at 8 for robots rebooted before they knew it at level 1
    learnset: learn('sweep_beam', 1, 'turret_burst', 1, 'lockdown', 4, 'turret_burst', 8, 'weld_arc', 14, 'magnet_pull', 22, 'arc_welder', 34),
    sprite: { base: 'enemy_sentinel', hushed: true }, rebootable: true, origin: 'hushed', biomes: 'any', sectors: ALL_SECTORS,
    lore: 'A colony security turret. It still asks for clearance codes nobody remembers.',
    salvage: { capacitor: 1, lens: 1 }, xpYield: 64, rebootRate: 120,
  },
  {
    id: 'brute', index: 8, name: 'Loader Brute', base: 'brute', tier: 0, types: ['kinetic', 'thermal'],
    baseStats: st(70, 65, 60, 30, 35, 25), traits: ['sturdy'],
    learnset: learn('shove', 1, 'furnace_vent', 6, 'shockwave', 10, 'battle_stance', 16, 'incendiary_round', 22, 'mortar_strike', 34),
    sprite: { base: 'enemy_brute', hushed: true }, rebootable: true, origin: 'hushed', biomes: ['barren', 'desert', 'magma', 'terran', 'ice', 'toxic'], sectors: ALL_SECTORS,
    lore: 'A cargo loader with furnace-fed arms. It still stacks crates, then knocks them down.',
    salvage: { alloy: 2 }, xpYield: 70, rebootRate: 90,
  },
  {
    id: 'swarmling', index: 9, name: 'Swarmling', base: 'swarmling', tier: 0, types: ['kinetic'],
    baseStats: st(35, 50, 35, 30, 30, 70), traits: ['swarm_mind'],
    learnset: learn('nibble', 1, 'relay_chatter', 5, 'swarm_rush', 9, 'scuttle', 15, 'pounce', 21, 'barrage', 30),
    sprite: { base: 'enemy_swarmling', hushed: true }, rebootable: true, origin: 'hushed', biomes: 'any', sectors: ALL_SECTORS,
    lore: 'Micro-bots that think together. Rebooted, they argue among themselves in clicks.',
    salvage: { servo: 1 }, xpYield: 50, rebootRate: 200,
  },
  {
    id: 'seeder', index: 10, name: 'Seeder Surveyor', base: 'seeder', tier: 0, types: ['signal'],
    baseStats: st(70, 50, 70, 75, 75, 50), traits: ['ancient_core', 'hush_shroud'],
    learnset: learn('seed_pulse', 1, 'rime_spike', 1, 'crystal_lattice', 8, 'harmonic_lance', 16, 'static_hum', 22, 'flash_freeze', 30, 'cryo_cascade', 40),
    sprite: { base: 'enemy_seeder', hushed: true }, rebootable: true, origin: 'hushed', biomes: ['crystal', 'ice', 'barren', 'gas', 'ocean'], sectors: [2, 3, 4],
    lore: 'Older than every colony. It was built by someone else, for a survey that never ended.',
    salvage: { quantum: 1, lens: 1 }, xpYield: 110, rebootRate: 45,
  },
  {
    id: 'grazer', index: 11, name: 'Grazer', base: 'grazer', tier: 0, types: ['kinetic'],
    baseStats: st(70, 45, 50, 30, 40, 40), traits: ['regrowth'],
    learnset: learn('headbutt', 1, 'graze', 5, 'stampede', 10, 'menace', 18, 'frost_glide', 26, 'shockwave', 34),
    sprite: { base: 'enemy_grazer' }, rebootable: false, origin: 'wildlife', biomes: ['terran', 'jungle', 'ocean', 'desert', 'toxic'], sectors: ALL_SECTORS,
    lore: 'A placid herd animal. It only fights when something stands between it and the good moss.',
    salvage: { sample: 1 }, xpYield: 52, rebootRate: 0,
  },
  {
    id: 'stalker', index: 12, name: 'Stalker', base: 'stalker', tier: 0, types: ['kinetic', 'thermal'],
    baseStats: st(50, 70, 40, 30, 35, 70), traits: ['predator'],
    learnset: learn('rend', 1, 'menace', 4, 'pounce', 8, 'ember_bite', 13, 'stampede', 22, 'mortar_strike', 36),
    sprite: { base: 'enemy_stalker' }, rebootable: false, origin: 'wildlife', biomes: ['jungle', 'terran', 'magma', 'desert', 'toxic', 'barren'], sectors: ALL_SECTORS,
    lore: 'A territorial hunter with warm-blooded jaws. It learned that robots are loud, not dangerous.',
    salvage: { sample: 1 }, xpYield: 62, rebootRate: 0,
  },
  {
    id: 'glider', index: 13, name: 'Glider', base: 'glider', tier: 0, types: ['cryo', 'signal'],
    baseStats: st(45, 45, 40, 55, 45, 75), traits: ['skyborne'],
    learnset: learn('wing_cut', 1, 'screech', 5, 'frost_glide', 9, 'chaff_cloud', 16, 'flash_freeze', 24, 'harmonic_lance', 34),
    sprite: { base: 'enemy_glider' }, rebootable: false, origin: 'wildlife', biomes: ['gas', 'ocean', 'ice', 'crystal', 'terran', 'barren'], sectors: ALL_SECTORS,
    lore: 'Rides cold thermals for days without landing. Its cry carries for kilometres.',
    salvage: { sample: 1 }, xpYield: 56, rebootRate: 0,
  },
  {
    id: 'raider_rigger', index: 14, name: 'Rigger Bot', base: 'raider_rigger', tier: 0, types: ['kinetic', 'ion'],
    baseStats: st(55, 60, 55, 50, 45, 50), traits: ['scrap_fed'],
    learnset: learn('rivet_gun', 1, 'shock_baton', 1, 'smoke_screen', 6, 'scrap_cannon', 12, 'magnet_pull', 20, 'torque_slam', 30),
    sprite: { base: 'crew_sentinel', hue: 25, sat: 1.2, parts: ['armor_plates'] }, rebootable: false, origin: 'raider', biomes: 'any', sectors: ALL_SECTORS,
    lore: 'A scavenger-built gun platform, welded from three other robots. It does not like questions.',
    salvage: { servo: 1, capacitor: 1 }, xpYield: 66, rebootRate: 0,
  },
  {
    id: 'raider_hound', index: 15, name: 'Scrap Hound', base: 'raider_hound', tier: 0, types: ['thermal', 'kinetic'],
    baseStats: st(45, 70, 40, 45, 40, 80), traits: ['overclocked', 'scrap_fed'],
    learnset: learn('rivet_gun', 1, 'flare_shot', 1, 'pounce', 7, 'ember_bite', 12, 'jam_burst', 18, 'afterburn', 26),
    sprite: { base: 'crew_crawler', hue: 340, sat: 1.3, parts: ['armor_plates', 'vent_stacks'] }, rebootable: false, origin: 'raider', biomes: 'any', sectors: ALL_SECTORS,
    lore: 'A crawler stripped and overclocked to run down anyone carrying salvage.',
    salvage: { coolant: 1, servo: 1 }, xpYield: 64, rebootRate: 0,
  },
  {
    id: 'raider_bulwark', index: 16, name: 'Bulwark Rig', base: 'raider_bulwark', tier: 0, types: ['kinetic', 'signal'],
    baseStats: st(75, 60, 75, 40, 55, 30), traits: ['plated', 'scrap_fed'],
    learnset: learn('rivet_gun', 1, 'jam_burst', 1, 'smoke_screen', 6, 'scrap_cannon', 10, 'shield_wall', 16, 'hollow_point', 26),
    sprite: { base: 'crew_brute', hue: 20, sat: 0.9, bright: 0.9, parts: ['armor_plates'] }, rebootable: false, origin: 'raider', biomes: 'any', sectors: ALL_SECTORS,
    lore: 'A loader turned mobile fort. Raiders hide behind it and shout.',
    salvage: { alloy: 2 }, xpYield: 72, rebootRate: 0,
  },
];
