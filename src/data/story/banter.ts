// Juno's field banter, keyed by JUNO's role (the complement of the player's role). Juno is "they" (never gendered).
// Speaker 'partner' = Juno, 'partner_robot' = Juno's robot (named by the game layer; never hard-code its name here).
// The scene plays at most one line per trigger with a cooldown; `ctx` says when a line fits.

import type { Role } from '../../contracts/state';
import type { ByRole, SpeakerId } from './types';

export type BanterContext =
  | 'idle' | 'combat_start' | 'combat_win' | 'hurt' | 'gate' | 'relay' | 'ship' | 'low_health' | 'reboot' | 'hushed' | 'night';

export interface BanterLine {
  ctx: BanterContext;
  s: Extract<SpeakerId, 'partner' | 'partner_robot'>;
  t: string;
}

const P = (ctx: BanterContext, t: string): BanterLine => ({ ctx, s: 'partner', t });
const R = (ctx: BanterContext, t: string): BanterLine => ({ ctx, s: 'partner_robot', t });

export const BANTER: ByRole<BanterLine[]> = {
  // Juno the Engineer (player is the Scout)
  engineer: [
    P('idle', 'Sometimes I fix a thing just to hear it purr. Do not tell the thing.'),
    P('idle', 'I brought a spare wrench. And a spare spare wrench. For emergencies and anger.'),
    P('combat_start', 'Company! Get behind something sturdy. I will build something sturdier.'),
    P('combat_win', 'Nobody dented, nobody dead. My favorite kind of day.'),
    P('hurt', 'That is going to need a patch. And probably a nap.'),
    P('gate', 'A gap? Give me a second and a little scrap. I will make a bridge so nice you will want to move in.'),
    P('relay', 'Hands off the relay, I am going to give it a little love. It deserves a tune-up.'),
    P('ship', 'The galley hums at the third harmonic. I love it. I keep humming back.'),
    P('low_health', 'You look a bit gray. Eat something. Or lie down. Or both. In that order.'),
    P('reboot', 'Hush off, little robot. There you go. Do not look so embarrassed.'),
    P('hushed', 'They are all facing east. I did not notice until you pointed it out. Now I cannot stop.'),
    P('night', 'Night, Specialist. I am going to fix the bunk next to yours. It squeaks.'),
    R('combat_start', 'Hostile contact. Recommend: sturdy things and swearing.'),
    R('idle', 'Wrench inventory: three. Wrench confidence: high.'),
  ],
  // Juno the Scout (player is the Engineer)
  scout: [
    P('idle', 'I counted forty-two clouds. Then a bird ate one. Forty-one. Heartbreaking.'),
    P('idle', 'Race you to the next ridge! No? Okay. I will wait. Briefly.'),
    P('combat_start', 'Company! I will go high. You go low. Whoever gets hit first buys the snacks.'),
    P('combat_win', 'Clean. Fast. Elegant. I would like it noted that I did not trip.'),
    P('hurt', 'Ow. Okay. That one is going on the list of rude things.'),
    P('gate', 'A gap! We have a robot who can fly across. And a rope. Do you trust me with the rope?'),
    P('relay', 'I will keep an eye on the horizon. You tune. Do not look at me. I am very focused.'),
    P('ship', 'The ship smells like toast. Is that normal? I am going to say it is normal.'),
    P('low_health', 'You are limping. I am going to say that out loud so you cannot pretend I did not notice.'),
    P('reboot', 'Easy, easy. You are okay. Look around. You are on a very nice planet.'),
    P('hushed', 'Every one of them faces the same way. I flew a lap. They do not even blink.'),
    P('night', 'Goodnight, Specialist. I am going to read about gliders until I fall asleep.'),
    R('combat_start', 'Hostile contact! Wings out! I am a little bit nervous!'),
    R('idle', 'Flight battery: eighty-eight percent. Joy: one hundred.'),
  ],
  // Juno the Scientist (player is the Military Contractor)
  scientist: [
    P('idle', 'I have eleven questions about this moss. I will pick the best one by lunch.'),
    P('idle', 'If you see anything weird, tell me. Weird is just data with a bad haircut.'),
    P('combat_start', 'Company. Stay back, I need three seconds to find a weak point. I will count.'),
    P('combat_win', 'Excellent. Textbook. I am going to write this up and not mention the screaming.'),
    P('hurt', 'Okay, I have a bruise. Interesting color. I will describe it later.'),
    P('gate', 'A gap. Let me think. Bio-foam, or ice, or a very carefully worded request.'),
    P('relay', 'The relay hums at seventy hertz. I could listen all day. I will not. Probably.'),
    P('ship', 'I set up a tiny lab in the galley. CORA has not objected. She has not agreed either.'),
    P('low_health', 'Your pulse is up and your color is down. I can brew something. It will taste awful. It will work.'),
    P('reboot', 'It woke up! Hello, little one. Do you remember anything? Do not worry, I will ask gently.'),
    P('hushed', 'Hushed does not mean hostile. I keep saying it. Nobody laughs at my jokes, but I keep saying it.'),
    P('night', 'Night. I am going to stay up and sort samples. They are very bad at sleeping.'),
    R('combat_start', 'Hostile contact. Recommend: running, and also learning something.'),
    R('idle', 'Sample inventory: eleven. Sample emotional support: four.'),
  ],
  // Juno the Military Contractor (player is the Scientist)
  military: [
    P('idle', 'I do not hit things. I resolve them. With force. Politely.'),
    P('idle', 'My robot has the shoulder cannon. I have the opinions. We make a good team.'),
    P('combat_start', 'Company! Stay behind me. I will make a very loud argument.'),
    P('combat_win', 'And that, friends, is why I go first. Clean up, please. I will take the credit.'),
    P('hurt', 'Ow. That one hurt. I did not like it. Hitting it back is going to be personal.'),
    P('gate', 'A gap? Pylon. Cannon. Boom. Bridge. Please do not stand under the boom.'),
    P('relay', 'I will keep the perimeter. You tune. If anything moves, I will make it stop moving.'),
    P('ship', 'The ship hums when I sit in the third chair. I think she likes me. I think she is weird.'),
    P('low_health', 'You look rough. Eat. Sleep. Stop doing the heroic thing. That is my job.'),
    P('reboot', 'Easy there, big one. You are fine. Everybody has a bad day. Today was yours.'),
    P('hushed', 'They are not attacking. They are guarding. I know guards. These ones are very sad guards.'),
    P('night', 'Night, Specialist. I will take the first watch. Do not argue. It is my favorite kind of rest.'),
    R('combat_start', 'Hostile contact. Cannon charged. Pleased to engage.'),
    R('idle', 'Armor integrity: ninety-six percent. Dignity: ninety-one.'),
  ],
};

/** Lines of one context for a Juno role. */
export function banterFor(role: Role, ctx: BanterContext): BanterLine[] {
  return BANTER[role].filter((b) => b.ctx === ctx);
}

/** Pick one line (seeded by an index so scenes stay deterministic). Falls back to any idle line, never throws. */
export function pickBanter(role: Role | null, ctx: BanterContext, n = 0): BanterLine {
  const list = role ? banterFor(role, ctx) : [];
  const pool = list.length ? list : role ? banterFor(role, 'idle') : [];
  if (pool.length === 0) return { ctx, s: 'partner', t: 'Right behind you.' };
  return pool[((n % pool.length) + pool.length) % pool.length]!;
}
