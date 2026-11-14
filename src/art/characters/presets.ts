// Named NPC looks as paper-doll configs. Scenes spawn them with art.character(NAMED_CHARACTERS.x)
// or by sprite id `npc_<name>` (registered in index.ts). Portraits in src/art/portraits use the
// same configs so sprite and portrait always match.

import type { CharacterOpts } from '../../contracts/art';

export type NamedCharacter =
  | 'castell' | 'kade' | 'moreno' | 'okafor' | 'wren' | 'strand' | 'juno' | 'juno_suit' | 'dana' | 'teo'
  | 'pip' | 'lin' | 'sato' | 'gizmo' | 'brandt' | 'tamsin' | 'guard' | 'crew_a' | 'crew_b' | 'crew_c'
  | 'crew_d' | 'colonist_a' | 'colonist_b' | 'cadet_a' | 'cadet_b';

export const NAMED_CHARACTERS: Readonly<Record<NamedCharacter, CharacterOpts>> = {
  /** Dr. Imani Castell: Robotics Corps lead, warm mentor. Engineer-orange accents on a lab coat. */
  castell: { skin: 2, hairStyle: 'bun', hairColor: '#2a1e1a', outfit: 'labcoat', outfitColor: '#c4531e', accentColor: '#ff8a3d', build: 'average', accessory: 'glasses' },
  /** Admiral Yusuf Kade: academy commandant, older, formal. */
  kade: { skin: 2, hairStyle: 'short', hairColor: '#cfcfd8', outfit: 'dress_uniform', outfitColor: '#26346a', accentColor: '#c42a3c', build: 'tall', accessory: 'beard' },
  /** Lt. Ana "Ace" Moreno: pilot of The Phoenix. */
  moreno: { skin: 1, hairStyle: 'ponytail', hairColor: '#24202e', outfit: 'pilot', outfitColor: '#6f7a4e', accentColor: '#c42a3c', build: 'average', accessory: 'none' },
  /** Quartermaster Bram Okafor: same look as the engine demo. */
  okafor: { skin: 3, hairStyle: 'buzz', hairColor: '#1b1410', outfit: 'officer', outfitColor: '#556b2f', accentColor: '#ffb85c', build: 'broad', accessory: 'beard' },
  /** Wren Vale: comms officer, never without the headset. */
  wren: { skin: 0, hairStyle: 'short', hairColor: '#8e3b22', outfit: 'jumpsuit', outfitColor: '#1f7f86', accentColor: '#c8f8ff', build: 'average', accessory: 'headset' },
  /** Col. Ruth Adebayo-Strand: Station X, stern and fair. */
  strand: { skin: 3, hairStyle: 'braids', hairColor: '#24202e', outfit: 'officer', outfitColor: '#2f3a1c', accentColor: '#d9822b', build: 'tall', accessory: 'none' },
  /** Juno Reyes: partner. Warm, reckless. */
  juno: { skin: 1, hairStyle: 'curly', hairColor: '#45291b', outfit: 'jumpsuit', outfitColor: '#3f5f9a', accentColor: '#ffb85c', build: 'average', accessory: 'none' },
  /** Juno in the moon-base suit (helmet off). */
  juno_suit: { skin: 1, hairStyle: 'curly', hairColor: '#45291b', outfit: 'suit', outfitColor: '#2fb7d6', accentColor: '#ffb85c', build: 'average', accessory: 'none' },
  /** Dana: Mom. */
  dana: { skin: 1, hairStyle: 'long', hairColor: '#6e4428', outfit: 'casual', outfitColor: '#b06a8a', accentColor: '#f2f5fb', build: 'average', accessory: 'none' },
  /** Teo: Dad. */
  teo: { skin: 1, hairStyle: 'short', hairColor: '#24202e', outfit: 'casual', outfitColor: '#4d6e5a', accentColor: '#dfe5ef', build: 'broad', accessory: 'glasses' },
  /** Pip: younger sibling (gender-neutral kid), keeper of the old radio. */
  pip: { skin: 1, hairStyle: 'curly', hairColor: '#6e4428', outfit: 'kid', outfitColor: '#e0a13a', accentColor: '#26346a', build: 'small', accessory: 'none' },
  /** Chef Lin: Nova Galactica mess hall. */
  lin: { skin: 0, hairStyle: 'short', hairColor: '#24202e', outfit: 'chef', outfitColor: '#1f7f86', accentColor: '#e0685a', build: 'broad', accessory: 'none' },
  /** Dr. Hiro Sato: hydroponics. */
  sato: { skin: 0, hairStyle: 'buzz', hairColor: '#8f8c99', outfit: 'labcoat', outfitColor: '#2f7d3a', accentColor: '#5fb34a', build: 'tall', accessory: 'glasses' },
  /** "Gizmo" Haddad: robotics tech. */
  gizmo: { skin: 2, hairStyle: 'mohawk', hairColor: '#24202e', outfit: 'jumpsuit', outfitColor: '#ff8a3d', accentColor: '#33333f', build: 'average', accessory: 'visor' },
  /** Mayor Ottilie Brandt: Halcyon colony leader. */
  brandt: { skin: 0, hairStyle: 'bun', hairColor: '#e6dfc8', outfit: 'colonist', outfitColor: '#9b8cc4', accentColor: '#c99a2e', build: 'average', accessory: 'glasses' },
  /** Tamsin: Halcyon colony kid who saw the robots "go quiet". */
  tamsin: { skin: 2, hairStyle: 'afro', hairColor: '#24202e', outfit: 'kid', outfitColor: '#2f7d3a', accentColor: '#ffb85c', build: 'small', accessory: 'none' },
  /** Station X guard. */
  guard: { skin: 1, hairStyle: 'buzz', hairColor: '#24202e', outfit: 'guard', outfitColor: '#3a3d48', accentColor: '#d9822b', build: 'broad', accessory: 'none' },
  /** Generic base crew. */
  crew_a: { skin: 2, hairStyle: 'ponytail', hairColor: '#24202e', outfit: 'jumpsuit', outfitColor: '#ff8a3d', accentColor: '#33333f', build: 'average', accessory: 'none' },
  crew_b: { skin: 0, hairStyle: 'short', hairColor: '#dcb35c', outfit: 'suit', outfitColor: '#9c6bff', accentColor: '#c8f8ff', build: 'average', accessory: 'none' },
  crew_c: { skin: 3, hairStyle: 'bald', hairColor: '#24202e', outfit: 'jumpsuit', outfitColor: '#7f9446', accentColor: '#2f3a1c', build: 'broad', accessory: 'headset' },
  crew_d: { skin: 1, hairStyle: 'long', hairColor: '#c9632a', outfit: 'suit_helmet', outfitColor: '#ff8a3d', accentColor: '#2fb7d6', build: 'average', accessory: 'none' },
  colonist_a: { skin: 1, hairStyle: 'short', hairColor: '#8e3b22', outfit: 'colonist', outfitColor: '#cbb48a', accentColor: '#2f7d3a', build: 'average', accessory: 'cap' },
  colonist_b: { skin: 3, hairStyle: 'braids', hairColor: '#24202e', outfit: 'colonist', outfitColor: '#7f9446', accentColor: '#e0685a', build: 'average', accessory: 'none' },
  cadet_a: { skin: 0, hairStyle: 'short', hairColor: '#6e4428', outfit: 'cadet', build: 'average', accessory: 'none' },
  cadet_b: { skin: 2, hairStyle: 'bun', hairColor: '#24202e', outfit: 'cadet', build: 'average', accessory: 'cap' },
};
