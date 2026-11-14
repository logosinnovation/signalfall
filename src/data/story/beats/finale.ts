// The triangulation reveal, the jump into The Quiet, the finale in Cantor's Deep, both endings, Pip's final radio message.

import { C, L, N, ask } from '../types';
import type { Beat, ByRole } from '../types';

const triangulation: Beat = [
  C('music', 'ship'),
  L('cora', 'Three Lighthouse beams are in the air. Plotting their bearings now. One moment. I will not rush it.', 'neutral'),
  C('pause', 1.2),
  N('On the bridge screen, three thin lines cross the galaxy map. They bend, tilt and slide together, and meet in one shining point.'),
  L('cora', ['The lines converge. Source of the Hush located.', '{c:cyan}Cantor\'s Deep{/c}, in The Quiet. A gas giant at the far east of the Reach.'], 'neutral'),
  L('wren', ['Specialist, I have the same plot on my board. Three lighthouses. One point.', 'The robots all faced it. The birds sang to it. It was never random.'], 'worried'),
  L('strand', ['I have the plot. I also have a memo I was not shown until yesterday.', 'Command knew something about Cantor, and filed it, and I am going to find out who. After.'], 'angry'),
  L('strand', ['Until now, the lanes into The Quiet have been uncharted. They are open to you.', 'That is where the Hush begins. It is also where we may end it.'], 'neutral'),
  L('partner', 'Okay. A gas giant in the dark. Nobody has come back from there. I am not saying no. I am saying: snacks.', 'worried'),
  ask('Are we going?', 'cora', [
    ['Plot the course.', [L('cora', 'Course plotted. Fuel permitting, it is a long way. I like the stars on the way. I will not tell you which ones.', 'dry')]],
    ['Not yet. We have work to do.', [L('cora', 'The lane will not run away. It has waited a long time. It can wait for a restocked ship.', 'dry')]],
  ], 'triangulation_go'),
  L('strand', 'Whatever you decide, Specialist: you have my trust. I do not hand it out like Lin hands out soup.', 'proud'),
];

const triangulationRobot: ByRole<Beat> = {
  engineer: [L('robot', 'Lattice schematic updated. Three nodes confirmed. One more point, and I can draw the whole thing.', 'happy')],
  scout: [L('robot', 'I see it! I mean, I see the line! I mean, I am very, very ready to fly toward it!', 'excited')],
  scientist: [L('robot', 'Fascinating. The convergence point has a signature like a heartbeat. I am extremely, scientifically scared.', 'happy')],
  military: [L('robot', 'Convergence point acquired. Hostile intent unconfirmed. Recommend caution, Specialist. And snacks.', 'dry')],
};

const quietJump: Beat = [
  C('music', 'galaxy'),
  L('cora', ['Entering The Quiet. Comm channels will drop in three, two, one.', 'I would like it noted that I will miss them.'], 'dry'),
  C('sfx', 'static_burst'),
  C('pause', 1),
  L('cora', '...kkh... ...still here. I am still here. Whatever you hear, I am still here.', 'static'),
  L('partner', 'That is the loudest silence I have ever heard.', 'scared'),
  L('robot', 'I am here too, Specialist. Always.', 'neutral'),
];

const cantorArrival: Beat = [
  C('music', 'finale'),
  C('sfx', 'landing'),
  N('Cantor\'s Deep. A gas giant the color of old brass, wrapped in silver rings. Platforms drift through its upper deck like boats on a slow sea.'),
  N('And the sound. Not from your speakers. From somewhere inside you. A chord, huge and kind, turning gently under everything.'),
  L('robot', ['Detecting a lattice of voices, spread across the whole planet. Thousands. Maybe millions.', 'It is singing. Specialist, it is singing to us.'], 'excited'),
  L('partner', 'Okay. I take it back. That is the most beautiful thing I have ever heard, and I am terrified.', 'scared'),
  L('guard', '...intruder... detected...', 'static', 'Warden Node'),
  N('Pale towers rise from the platforms. Their eyes light magenta. Hushed Seeders, Warden-nodes, turn slowly toward you.'),
];

const cantorFragments: Record<'none' | 'some' | 'enough', Beat> = {
  none: [
    L('robot', 'I am carrying no Choir Fragments. I do not know the whole of their language. I can only listen.', 'sad'),
  ],
  some: [
    L('robot', 'I carry a few Choir Fragments. I can hear pieces of the song. I cannot yet carry the melody.', 'neutral'),
  ],
  enough: [
    L('robot', 'I carry three Choir Fragments. The song is in me. I could speak it, if you asked.', 'proud'),
  ],
};

const wardenApproach: Beat = [
  N('At the heart of the lattice, a column of pale light descends into the gas. Your robot\'s eyes flicker. For a moment, they are not its own.'),
  C('robot_possessed'),
  L('warden', ['...small one...{p} ...we hear you...', '...you are... very loud...'], 'static'),
  L('robot', 'Specialist, I am still here. Something is speaking through me. It is not hurting me. It is... asking.', 'scared'),
  L('warden', ['We are the Warden. We were made to keep watch.', 'We were made by the ones before you. The ones who came first.'], 'static'),
  L('warden', ['We found a choir. It sings in radio. It is the only voice of its kind in all the sky.', 'We guarded it. We do not know how to do anything else.'], 'static'),
  L('warden', ['Then you came. With your signals. Every colony, every relay, every call.', 'Each one drowned it a little. It was growing quiet. It was dying.'], 'static'),
  L('warden', ['So we raised a lattice. We hushed every machine we could reach.', 'Not to harm. To keep them safe. To make the sky quiet enough for it to sing.'], 'static'),
  L('partner', 'You hushed a hundred thousand people to protect a song.', 'angry'),
  L('warden', 'We did not know how else to ask. We only had one word. {c:magenta}Quiet{/c}.', 'sad'),
  L('robot', 'It is telling the truth, Specialist. I can feel it. It does not want to hurt anyone. It is afraid.', 'sad'),
];

const choiceBeforeWarden: Beat = [
  L('warden', ['There are two ways forward.', 'You may break the lattice. Or you may teach us another word.'], 'static'),
];

const silenceBranch: Beat = [
  L('player', 'I am sorry. I have to do it. People are waiting.', 'sad'),
  L('warden', 'We understand. We feared this. We will not fight you.', 'sad'),
  C('ending', 'silence'),
];

const shareBranch: Beat = [
  L('player', 'There is another way. You do not need to be alone, and neither do they.', 'proud'),
  L('warden', 'A shared band. You carry the voices. We... did not think it possible.', 'static'),
  C('ending', 'share'),
];

const choiceBoth: Beat = [
  ...choiceBeforeWarden,
  ask('The Warden waits. What do you do?', 'warden', [
    ['Silence the Lattice.', silenceBranch],
    ['Share the Sky.', shareBranch],
  ], 'finale_choice'),
];

const lockedShareBranch: Beat = [
  L('warden', ['You carry too few of the voices. We cannot hear the song in you.', 'Come back, small one, when you have listened longer.'], 'sad'),
  L('robot', 'I would love to speak for them. I only have part of the melody. Perhaps we can find the rest.', 'sad'),
  C('ending', 'cancel'),
];

const choiceLocked: Beat = [
  ...choiceBeforeWarden,
  ask('The Warden waits. What do you do?', 'warden', [
    ['Silence the Lattice.', silenceBranch],
    ['Share the Sky. (needs 3 Choir Fragments)', lockedShareBranch],
  ], 'finale_choice_locked'),
];

const endingSilence: Beat = [
  C('music', 'ending'),
  N('You break the jammer core. It takes one hand, one breath, one very small click.'),
  C('sfx', 'explosion_big'),
  N('The lattice shudders. A great silence falls over the platforms. Then, from every corner of the Reach at once, the radios come back.'),
  L('wren', ['...Nova Galactica to every outer world. Do you read? Do you read?', 'We hear you! We hear every one of you!'], 'excited'),
  L('strand', 'Specialist. All lines are live. One hundred thousand voices on the net. I do not have the words.', 'proud'),
  L('partner', 'Everyone is talking at once. It is awful. It is perfect.', 'happy'),
  N('Below, the great chord thins. A single note. A breath. Then nothing at all.'),
  L('warden', '...thank you... for hearing us... ...goodbye...', 'sad'),
  L('robot', 'The Choir has gone quiet. I do not know if it is sleeping. I think I will carry its last note for a long time.', 'sad'),
  L('player', 'It is quiet. Too quiet.', 'sad'),
  L('cora', 'Some silences are heavy. This one will be. Let us go home, Captain.', 'neutral'),
];

const endingShare: Beat = [
  C('music', 'ending'),
  N('Your robot lifts its head. For the first time, it speaks in the voice of a thousand voices at once.'),
  L('robot', ['I carry the song. I carry the call. I carry the quiet.', 'Let me teach them how to listen.'], 'proud'),
  C('sfx', 'relay_lock'),
  N('A new band opens across the sky: narrow, patient, a little blue. The lattice relaxes. Its pale towers bow, one by one.'),
  L('warden', ['...we hear you. Small ones. We hear you.', 'We will not hush you. We will sing with you. Gently.'], 'happy'),
  L('wren', 'Nova to everyone: we hear you. And, oh, my stars. We hear them. We hear the sky.', 'excited'),
  L('strand', 'Specialist. I have just heard a planet sing. I will never be able to sit in this chair the same way again.', 'proud'),
  L('partner', 'You did it. You made the whole galaxy sing. I am going to cry in the snack drawer.', 'happy'),
  L('robot', 'Two voices, one sky. Fascinating. I will be thinking about this for the rest of my life.', 'happy'),
  L('player', 'We were never meant to shout. We were meant to listen.', 'happy'),
  L('cora', 'Thank you, Captain. I would like to say something clever. I have nothing. It is a lovely sound.', 'happy'),
];

const pipSilence: Beat = [
  C('music', 'ending'),
  N('In the quiet after the broadcast, one old handheld radio crackles on your belt.'),
  C('sfx', 'radio_chatter'),
  L('pip', 'Hello? Is this thing... hello? Can you hear me? I can hear you breathe.', 'whisper'),
  L('pip', ['It is very quiet here too. Mom says the sky went quiet and then loud again.', 'I knew it was you. I told everyone. They did not believe me.'], 'happy'),
  L('pip', 'You said you would call when you got there. Are you there?', 'whisper'),
  L('player', 'I am here. I made it. I am so sorry it took so long.', 'sad'),
  L('pip', ['Dad says you can stay as long as you need. Biscuit says come home.', 'He said that with his whole face. I translated.'], 'happy'),
  C('sfx', 'dog_bark'),
  L('pip', 'I love you. Even if you are far away. Especially then. Goodnight, whenever it is where you are.', 'happy'),
];

const pipShare: Beat = [
  C('music', 'ending'),
  N('In the singing sky, one old handheld radio crackles on your belt. Then it sings.'),
  C('sfx', 'radio_chatter'),
  L('pip', 'Hello? Hello? Can you hear me? The radio is making music! It sounds like a whale in a bathtub!', 'excited'),
  L('pip', ['Mom ran outside and Dad dropped the toast. Biscuit is howling on key.', 'Everyone is on the roof. The whole street is on the roof.'], 'excited'),
  L('pip', 'You said you would call when you got there. Is this the call? Is this the call?', 'whisper'),
  L('player', 'This is the call, Pip. I am here. It sings, and I am home.', 'happy'),
  L('pip', ['I knew it. I told everyone. They did not believe me, and now they do.', 'Come home soon, okay? But take your time. The sky is not going anywhere.'], 'happy'),
  C('sfx', 'dog_bark'),
  L('pip', 'I love you. Even if you are far away. Especially then. Goodnight, whenever it is where you are.', 'happy'),
];

export const FINALE_BEATS: Readonly<Record<string, Beat>> = {
  triangulation: triangulation,
  triangulation_robot_engineer: triangulationRobot.engineer,
  triangulation_robot_scout: triangulationRobot.scout,
  triangulation_robot_scientist: triangulationRobot.scientist,
  triangulation_robot_military: triangulationRobot.military,
  quiet_jump: quietJump,
  cantor_arrival: cantorArrival,
  cantor_fragments_none: cantorFragments.none,
  cantor_fragments_some: cantorFragments.some,
  cantor_fragments_enough: cantorFragments.enough,
  finale_warden: wardenApproach,
  finale_choice: choiceBoth,
  finale_choice_locked: choiceLocked,
  ending_silence: endingSilence,
  ending_share: endingShare,
  pip_final_silence: pipSilence,
  pip_final_share: pipShare,
};
