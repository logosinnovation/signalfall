// Halcyon, the closest colony (assigned mission): Brandt, Tamsin, the colonists, the relay restore, Command grants Free Navigation.

import { C, L, N, ask } from '../types';
import type { Beat, Line } from '../types';

const descent: Beat = [
  C('music', 'planet_terran'),
  C('sfx', 'landing'),
  N('Halcyon. Rolling gold-green hills, a wide river, a white colony dome far off. A road of shining solar panels.'),
  L('partner', 'Look at all that grass. I would take my boots off if the Colonel was not watching.', 'happy'),
  L('robot', 'Landing zone secure. No hostiles in sensor range. Relay signature detected on the ridge, but silent.', 'neutral'),
  L('partner', 'No people either. That is the part I do not love.', 'worried'),
];

const brandtIntro: Beat = [
  N('A tall figure in a mayor\'s sash hurries across the field. Behind them, a crowd of colonists hangs back, watching you.'),
  L('brandt', ['Specialist! Thank the sky. I am Ottilie Brandt, mayor of Halcyon.', 'I have been waving at the sky for eleven days.'], 'worried'),
  L('brandt', 'Two thousand people. Three hundred robots. All of the robots stopped on one night, and all of the radios with them.', 'worried'),
  L('brandt', ['The relay is on the ridge beyond the broken bridge.', 'The robots near it are not themselves. Please be careful with them.'], 'worried'),
  ask('How do you answer?', 'brandt', [
    ['We will fix it, Mayor.', [L('brandt', 'Oh, I believe you. That is not a courtesy. It is the first hopeful thing in eleven days.', 'happy')]],
    ['What happened, exactly?', [L('brandt', ['They stopped, and they looked up. All of them. And then they started to walk toward the ridge.', 'Tamsin saw it from the window. Ask Tamsin.'], 'worried')]],
    ['Tell me about the robots.', [L('brandt', 'Gardeners, loaders, kitchen helpers. Not one of them has ever hurt a soul. They are the reason Halcyon grows.', 'sad')]],
  ], 'brandt_q'),
  L('brandt', 'I will wait here. If you need anything, tell me. We have soup.', 'happy'),
];

const tamsin: Beat = [
  N('A small kid in oversized boots tugs at your sleeve. They are holding a jar with a beetle in it.'),
  L('tamsin', 'Are you the ones who are going to fix the robots?', 'excited'),
  L('tamsin', ['I am Tamsin. I saw it. I was up past bedtime. I do not tell Mom.', 'They all stopped at once. They looked up, like somebody called their names.'], 'whisper'),
  ask('What do you say?', 'tamsin', [
    ['Did they say anything?', [L('tamsin', 'No words. A hum. Like when you hum with your mouth closed, and your whole head vibrates.', 'whisper')]],
    ['Which way did they look?', [L('tamsin', 'That way. Past the river. Past the hill. Way out. Where the big star comes up.', 'neutral')]],
    ['I will bring them back.', [L('tamsin', 'Okay. But be nice to them. They are scared. I think.', 'sad')]],
  ], 'tamsin_q'),
  L('tamsin', 'Take Gerald. He is a good beetle. He is brave. He will make you brave.', 'happy'),
];

const mid: Beat = [
  N('Past the bridge, the ridge road curls up through tall grass. A harvester robot stands motionless by a toppled swing set. Its eyes glow magenta.'),
  L('partner', 'That one is not attacking. It is standing guard over a swing set.', 'worried'),
  L('robot', 'Scan: hushed unit. Weapon systems inactive. Behavior: protective. Target: the swing set.', 'neutral'),
  L('partner', 'It thinks the swing set needs protecting. From what?', 'worried'),
  L('robot', 'Unknown. It is facing east. So is every unit I can see.', 'neutral'),
  L('partner', 'East. Right. Okay. That is a very specific direction for a robot who is confused.', 'worried'),
];

const restore: Beat = [
  C('sfx', 'relay_lock'),
  C('jingle', 'relay_restored'),
  N('The relay hums. Its crown lights up in one long ring of amber, then blue. Across the valley, every colony light turns on at once.'),
  L('wren', ['...Halcyon relay, this is Nova Galactica. Do you read? Do you read?', 'Oh, my stars. We read you. Clear as a bell.'], 'excited'),
  L('brandt', 'It is talking! Look. It is talking.', 'happy'),
  L('brandt', 'Dust. Just dust. Everyone ignore me.', 'happy'),
  L('tamsin', 'It is not dust. Mayor Brandt is crying and pretending it is dust!', 'happy'),
  L('partner', 'You hear that? That is what two thousand voices sound like when they come back.', 'happy'),
  L('robot', 'Status: relay online. Hushed units standing down. I note that I am proud of us.', 'proud'),
];

const afterRestore: Beat = [
  L('brandt', ['Halcyon thanks you. Properly.', 'Whenever you pass, there is a seat at every table. We have a lot of tables.'], 'happy'),
  L('brandt', 'The market is open. Trade whatever you like. The colony owes you its whole harvest, if you want it.', 'happy'),
  L('tamsin', 'Gerald says goodbye. He says you are the best Specialist. Do not tell the others.', 'happy'),
];

const commandGrants: Beat = [
  C('music', 'ship'),
  L('strand', ['Specialist {player}. Halcyon relay confirmed. Two thousand voices on the line.', 'You did exactly what I asked. Better, in fact.'], 'proud'),
  L('strand', 'Command has voted. I voted yes. Free Navigation is yours.', 'neutral'),
  L('strand', ['The Outer Reach is open. Restore relays. Reboot robots. Learn what the Hush is.', 'And find the five {c:cyan}Lighthouse worlds{/c}. Old towers that can carry a signal further than any other.'], 'neutral'),
  L('strand', 'Restore three of them. When all three speak, we should be able to triangulate where the Hush begins.', 'neutral'),
  L('strand', ['You do not need my permission anymore. But you have my trust.', 'Strand out.'], 'proud'),
  L('cora', 'Jump drive unlocked. The galaxy map is ready. I will go anywhere, Captain.', 'happy'),
  L('partner', 'Anywhere? Even somewhere with a beach?', 'excited'),
  L('cora', 'Especially somewhere with a beach, Specialist Reyes. I am not made of stone.', 'dry'),
];

/** Colonist one-liners for Halcyon's market square. */
export const HALCYON_COLONISTS: Line[] = [
  L('crew', 'My robot stood in the doorway all night. I went to bed. It was still there. Still is.', 'worried', 'Colonist'),
  L('crew', 'I miss the sound of the radio. I did not know how much until it stopped.', 'sad', 'Baker'),
  L('crew', 'The river is fine. The wheat is fine. It is only the quiet that is not fine.', 'worried', 'Farmer'),
  L('crew', 'Thank you for coming. I made you pie. It is a little burnt. I was nervous.', 'happy', 'Cook'),
  L('crew', 'The robots help with the harvest, you know. I am not sure how we will do it without them.', 'worried', 'Farmer'),
  L('crew', 'My kid says the robots are only sleeping. I hope she is right.', 'sad', 'Colonist'),
];

export const HALCYON_BEATS: Readonly<Record<string, Beat>> = {
  halcyon_descent: descent,
  halcyon_brandt_intro: brandtIntro,
  halcyon_tamsin: tamsin,
  halcyon_mid: mid,
  halcyon_restore: restore,
  halcyon_after_restore: afterRestore,
  halcyon_command_grants: commandGrants,
};
