// Lines for the Warden engagement build-up, the retry from the checkpoint and the aftermath (player-facing text:
// our own vocabulary only, see docs/BATTLES.md).

import type { Role } from '../../contracts/state';

/** Your robot, as the eye rises: its guard routine wakes before its mind does. */
export const WARDEN_RISE_ROBOT: Record<Role, string> = {
  engineer: 'Specialist, that is not a robot. That is a whole foundry folded into one frame. And it is powering up its defenses.',
  scout: 'It is huge. No, bigger than that. Every sensor I have is pointing at it and none of them can find its edges.',
  scientist: 'Its shell is grown, not built. Lattice crystal over a seeder frame. The Choir is resonating inside it.',
  military: 'Contact, dead ahead. It is not talking. It is targeting. Its guard routine is awake, its mind is not.',
};

/** Juno reacts. */
export const WARDEN_RISE_PARTNER = [
  'It is not listening to us. It is running on reflex. Whatever thinks in there is asleep under all that armor.',
  'We have to get through the shell first. {player}, the squad is yours. I will cover what I can.',
];

/** Your role's angle: what you bring to the engagement (each role's Command). */
export const WARDEN_ROLE_ANGLE: Record<Role, string> = {
  engineer: 'I keep the squad standing. Field Repair every chance I get. It has to outlast us, and it will not.',
  scout: 'Scan first. Find where the song is thinnest in its armor, then everyone hits that spot.',
  scientist: 'Expose its shielding. If the crystal is resonating, I can tune it against itself.',
  military: 'Overcharge on my call. One clean shot through the shields when it opens up.',
};

/** The core floods the squad before the engagement (like a relay carrier). */
export const WARDEN_RECHARGE = 'The core\'s carrier washes over your squad: integrity and energy restored';

/** Short build-up when you come back to the checkpoint after Signal lost. */
export const WARDEN_RETRY: [string, string][] = [
  ['robot', 'It is still here. The shell is still awake. We know how it moves now, Specialist.'],
  ['partner', 'Second time. Same plan, sharper. Let\'s go.'],
];

/** After the win: the shell goes still and the mind underneath wakes. */
export const WARDEN_AFTER: [string, string][] = [
  ['partner', 'It stopped. The shell is down. But the light inside it... it is still on.'],
];

export const WARDEN_INTRO = 'The Warden unfolds above the dais. Its guard routine locks on; below it, the Choir holds one long note.';
export const WARDEN_INTRO_RETRY = 'The Warden\'s shell turns toward you again. The Choir\'s note has not ended.';
