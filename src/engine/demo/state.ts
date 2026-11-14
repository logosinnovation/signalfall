// Demo-only state (the real game state lives in src/game).

import type { CharacterOpts } from '../../contracts/art';

export const demoState = {
  name: 'Avery',
  health: 70,
  talkedToOkafor: false,
  hangarVisits: 0,
};

export const PLAYER_SUIT: CharacterOpts = {
  skin: 1, hairStyle: 'curly', hairColor: '#3b2a20', outfit: 'suit', outfitColor: '#e7ebf5', accentColor: '#ff8a3d',
};
export const PLAYER_HELMET: CharacterOpts = { ...PLAYER_SUIT, outfit: 'suit_helmet' };
