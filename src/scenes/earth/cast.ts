// Earth cast looks: the graduating class (dress uniforms at the ceremony, cadet blues afterwards), the families in
// the stands, the field officer. Paper-doll options only; every look is deterministic.

import type { CharacterOpts, HairStyle, SkinTone } from '@/contracts/art';

interface Base {
  skin: SkinTone;
  hair: HairStyle;
  color: string;
  build?: CharacterOpts['build'];
  accessory?: CharacterOpts['accessory'];
}

const CLASS: Base[] = [
  { skin: 0, hair: 'ponytail', color: '#8e3b22' },
  { skin: 2, hair: 'buzz', color: '#1e1a24', build: 'broad' },
  { skin: 3, hair: 'afro', color: '#1e1a24' },
  { skin: 1, hair: 'short', color: '#dcb35c', accessory: 'glasses' },
  { skin: 2, hair: 'braids', color: '#3b2a20' },
  { skin: 0, hair: 'bun', color: '#6e4428' },
  { skin: 3, hair: 'short', color: '#1e1a24', build: 'tall' },
  { skin: 1, hair: 'curly', color: '#c4531e' },
  { skin: 2, hair: 'long', color: '#1e1a24' },
  { skin: 1, hair: 'mohawk', color: '#2fb7d6' },
];

/** A classmate look by index; `dress` for the ceremony, cadet blues afterwards. */
export function classmateLook(i: number, dress: boolean): CharacterOpts {
  const b = CLASS[((i % CLASS.length) + CLASS.length) % CLASS.length];
  return {
    skin: b.skin, hairStyle: b.hair, hairColor: b.color,
    outfit: dress ? 'dress_uniform' : 'cadet', outfitColor: '#26346a', accentColor: '#ffb85c',
    build: b.build ?? 'average', accessory: dress && i % 3 === 0 ? 'cap' : b.accessory ?? 'none',
  };
}

const GUESTS: CharacterOpts[] = [
  { skin: 1, hairStyle: 'bun', hairColor: '#cfcfd8', outfit: 'casual', outfitColor: '#8a6fb5', accentColor: '#ffe2a8', build: 'average', accessory: 'glasses' },
  { skin: 3, hairStyle: 'short', hairColor: '#1e1a24', outfit: 'casual', outfitColor: '#2f7d3a', accentColor: '#ffe2a8', build: 'broad', accessory: 'beard' },
  { skin: 0, hairStyle: 'long', hairColor: '#dcb35c', outfit: 'casual', outfitColor: '#c42a3c', accentColor: '#ffe2a8', build: 'average', accessory: 'none' },
  { skin: 2, hairStyle: 'curly', hairColor: '#3b2a20', outfit: 'kid', outfitColor: '#2fb7d6', accentColor: '#ffe2a8', build: 'small', accessory: 'none' },
  { skin: 2, hairStyle: 'afro', hairColor: '#3b2a20', outfit: 'casual', outfitColor: '#d9822b', accentColor: '#ffe2a8', build: 'tall', accessory: 'none' },
  { skin: 1, hairStyle: 'ponytail', hairColor: '#6e4428', outfit: 'casual', outfitColor: '#3f5f9a', accentColor: '#ffe2a8', build: 'average', accessory: 'none' },
];

export function guestLook(i: number): CharacterOpts {
  return GUESTS[((i % GUESTS.length) + GUESTS.length) % GUESTS.length];
}

export const OFFICER_LOOK: CharacterOpts = {
  skin: 2, hairStyle: 'short', hairColor: '#24202e', outfit: 'officer', outfitColor: '#26346a', accentColor: '#ffb85c', build: 'average', accessory: 'cap',
};

export const HONOR_GUARD: CharacterOpts = {
  skin: 1, hairStyle: 'buzz', hairColor: '#3b2a20', outfit: 'dress_uniform', outfitColor: '#26346a', accentColor: '#ffb85c', build: 'tall', accessory: 'cap',
};

export const GATE_GUARD: CharacterOpts = {
  skin: 3, hairStyle: 'short', hairColor: '#1e1a24', outfit: 'officer', outfitColor: '#3a4258', accentColor: '#6fe6ff', build: 'broad', accessory: 'cap',
};
