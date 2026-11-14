// Prologue on Earth: graduation at Cape Meridian, the goodbye at the shuttle field, the officer's plan.

import { C, L, N, ask } from '../types';
import type { Beat } from '../types';

const graduation: Beat = [
  C('music', 'earth'),
  N('Cape Meridian. The academy courtyard glows gold in the late sun.'),
  L('kade', ['Graduates of the Space Force Academy.{p} Look at the person beside you.', 'Those are the people who will come looking if you ever get lost.']),
  L('kade', 'Some of you will fly. Some will build. Some will listen. All of you will be needed.'),
  L('kade', ['The outer worlds are asking for hands, and for patience.', 'You have both. I checked.'], 'dry'),
  L('kade', 'When I call your name, step forward and take what you have earned.'),
  C('pause', 0.6),
  L('kade', 'Specialist {c:amber}{player}{/c}.', 'proud'),
  C('sfx', 'applause'),
  ask('How do you take it?', undefined, [
    ['Salute, crisp and correct.', [N('You snap the salute. Admiral Kade returns it a hair slower, which is how you know he means it.')]],
    ['Salute, and grin.', [N('You cannot help the grin. Kade pretends not to see it. His moustache says otherwise.')]],
    ['Salute, then wave at the crowd.', [N('Somewhere in the stands a very small person cheers the loudest. You know exactly who.')]],
  ], 'grad_salute'),
  L('kade', ['Congratulations, Specialist.', 'Go make Earth proud. Then come home and tell us how.']),
  C('sfx', 'crowd_cheer'),
];

const goodbye: Beat = [
  C('music', 'earth'),
  N('The shuttle field. Heat shimmers over the pad. Your family found you before you found them.'),
  L('dana', ['There you are! Look at you.', 'That uniform fits like it was waiting for you.'], 'happy'),
  L('teo', ['Your mother cried through the whole ceremony. I held the camera.', 'I also cried. Do not tell anyone.'], 'sad'),
  L('pip', 'I am not crying. It is windy.', 'sad'),
  C('sfx', 'dog_bark'),
  N('Biscuit crashes into your knees and shoves a wet nose into your hand. He has opinions about goodbyes.'),
  ask('Who first?', undefined, [
    ['Hug Mom.', [
      L('dana', ['Eat. Sleep. Wear a hat.', 'Out there, somebody has to remind you.'], 'happy'),
      L('dana', 'I am so proud I could pop. Do not let me pop on the shuttle field.', 'happy'),
    ]],
    ['Hug Dad.', [
      L('teo', ['Be brave. Be kind. Be home for the holidays.', 'In that order, but the last one counts double.'], 'happy'),
      L('teo', 'I packed you spare gloves. Yes, I know. Space. They are nice gloves.', 'dry'),
    ]],
    ['Kneel down to Pip.', [
      L('pip', ['Is it true there is no up out there?', 'Because I made a list of questions. It has numbers.'], 'excited'),
      L('pip', 'Never mind. You will see for yourself. Then you can tell me.', 'happy'),
    ]],
    ['Scratch Biscuit.', [
      N('Biscuit leans on you with his entire weight. The universe can wait. He cannot.'),
      L('teo', 'He will sit by the door for a week. We will tell him you are doing great things.', 'sad'),
    ]],
  ], 'goodbye_first'),
  L('pip', ['Wait. Wait, I have something.', 'Hold out your hand.'], 'excited'),
  N('Pip presses a scuffed yellow handheld radio into your palm. A twin dangles from Pip\'s own belt.'),
  L('pip', ['It is one of two. Dad found them in the garage.', 'Mine works. I tested it. It makes a really good crackle.'], 'happy'),
  L('pip', 'Call me when you get there. Promise.', 'whisper'),
  ask('Your answer?', 'pip', [
    ['I promise.', [L('pip', 'Okay. Good. Okay.', 'happy')]],
    ['Every night, if I can.', [L('pip', 'Every night is too many. But I will take it.', 'happy')]],
    ['Pip. I swear on Biscuit.', [C('sfx', 'dog_bark'), L('pip', 'Biscuit says that is binding.', 'excited')]],
  ], 'pip_promise'),
  C('give', 'radio_half'),
  C('sfx', 'pickup_rare'),
  L('dana', 'Go. Before I change my mind and chain you to the car.', 'sad'),
  L('teo', 'We will be right here. Same field. Same wind.', 'sad'),
  N('The old radio is warm from Pip\'s pocket. You clip it to your belt, where you can reach it.'),
];

const officerPlan: Beat = [
  L('officer', 'Specialist {player}. Orders, delivered in person, because the Admiral likes ceremony.'),
  L('officer', ['A shuttle called {c:amber}The Phoenix{/c} lifts at dusk.', 'It carries you to the moon base, {c:cyan}Nova Galactica{/c}.'], 'neutral'),
  L('officer', ['From Nova, you board the intergalactic ship {c:cyan}Delta Centauri{/c}.', 'Your first colonization tour. Months of travel. Good coffee, I hear.'], 'happy'),
  ask('Any questions?', 'officer', [
    ['What is the Delta Centauri like?', [L('officer', 'Big. Quiet. Long hallways. You will get lost twice and then fall in love with it.', 'happy')]],
    ['What will I be doing?', [L('officer', ['Whatever the colonies need.', 'The tour has one rule: show up, listen, help.'])]],
    ['Ready to go.', [L('officer', 'Good. Walk to the shuttle pad. Do not run. Admirals notice running.', 'dry')]],
  ], 'plan_question'),
  L('officer', 'Your robot will be waiting on the Phoenix. Dr. Castell likes to make an entrance. Good luck.'),
];

export const EARTH_BEATS: Readonly<Record<string, Beat>> = {
  earth_graduation: graduation,
  earth_family_goodbye: goodbye,
  earth_officer_plan: officerPlan,
};

/** Background lines for the Earth courtyard and field (one per NPC, repeatable). */
export const EARTH_CROWD: Beat = [
  L('crew', 'Third row, second from the end. That is mine. I did not sleep. I am so proud.', 'happy', 'Proud Cousin'),
  L('crew', 'Free punch at the tent. I would grab one before the cadets do.', 'dry', 'Cadet'),
  L('crew', 'My grandmother saw the moon landing on TV. Now I am going to the outer worlds. She is unbearable.', 'happy', 'Graduate'),
  L('guard', 'Shuttle pad is that way. Gentle walk. Keep your cap on.', 'dry'),
  L('crew', 'Is it true the Phoenix has a window the size of a door? I would pay money for that.', 'excited', 'Cadet'),
  L('crew', 'You get a robot! Tell it I said hi.', 'happy', 'Little Sibling'),
];
