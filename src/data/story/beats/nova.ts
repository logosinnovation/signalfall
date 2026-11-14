// Nova Galactica: Okafor's suit issue, Wren and the static, Lin, Sato, Gizmo, the crowd, the 18:00 alarm.
// Nobody here has been cleared to say the outer worlds went silent. They hint. The player is told at Station X.

import { C, L, N, ask } from '../types';
import type { Beat, ByRole, Line } from '../types';

const suitIssue: Beat = [
  C('music', 'nova'),
  N('The quartermaster\'s cage is a wall of lockers and one very organized quartermaster. Okafor does not look up from his tablet.'),
  L('okafor', 'Name.', 'dry'),
  L('okafor', ['Specialist {player}. Right. Phoenix. Arms up.', 'Do not flap. I will tell you when to flap.'], 'dry'),
  C('sfx', 'helmet_on'),
  L('okafor', ['Standard issue. Thermal lining, rebreather, one tiny cup holder I did not ask for.', 'The cup holder is non-negotiable.'], 'dry'),
  L('okafor', 'Press the collar to slide the helmet. In a pressurized building it retracts on its own.'),
  L('okafor', 'Out here it snaps on. Do not argue with it. It has never lost an argument.', 'dry'),
  ask('How is the fit?', 'okafor', [
    ['Perfect.', [L('okafor', 'Liar. But a polite one. I like that.', 'happy')]],
    ['A bit snug at the shoulders.', [L('okafor', 'Snug is the standard. Loose is how people lose arms. We stay snug.', 'dry')]],
    ['Is that a cup holder?', [L('okafor', 'It is. Water, coffee, a small plant. One person put a goldfish. Do not ask.', 'happy')]],
  ], 'suit_fit'),
  L('okafor', ['The base is yours to wander. Mess hall, hydroponics, workshop, comms.', 'Be curious. Be polite. Do not touch the red lever.'], 'dry'),
  L('okafor', 'When you hear the alarm, you go where it says. That is the only real rule.'),
];

const okaforAgain: Beat = [
  L('okafor', 'Suit holding up? Good. Come back if it itches. I have seven kinds of itch cream.', 'dry'),
  L('okafor', 'Rumor is the Delta Centauri is delayed. I do not do rumors. I do stock counts. The stock counts are strange.', 'worried'),
];

const robotRemark: ByRole<Beat> = {
  engineer: [
    L('robot', 'Surface scan: regolith, low gravity, very poor traction for treads. Fascinating. Annoying.', 'dry'),
    L('robot', 'I will not complain. Out loud.', 'dry'),
  ],
  scout: [
    L('robot', 'So much sky! So many lanes! May I fly just one lap? A small lap? A tiny lap?', 'excited'),
    L('robot', 'Understood. Staying beside you. Vibrating slightly.', 'happy'),
  ],
  scientist: [
    L('robot', 'Regolith composition: iron-rich, glassy, thirty percent more static cling than Earth soil.', 'happy'),
    L('robot', 'I am recording everything. I hope you do not mind. It is very hard to stop.', 'happy'),
  ],
  military: [
    L('robot', 'Perimeter scan complete. No hostiles. Many snack vendors. I am not authorized to engage the snack vendors.', 'dry'),
    L('robot', 'I will stay close, Specialist.', 'proud'),
  ],
};

const wrenFirst: Beat = [
  N('The comms room hums softly. A figure with headphones around their neck sits very still at a console, one finger raised.'),
  L('wren', 'Shh.{p} Shh. One second.', 'whisper'),
  C('sfx', 'static_burst'),
  L('comms', '...kkh... *static* ...halc-- ...relay... ...are you--', 'static'),
  L('wren', ['Did you hear that? Every night, around 02:40. Same band. Like someone clearing their throat.', 'I keep telling the shift lead. The shift lead keeps telling me to drink water.'], 'worried'),
  L('wren', 'Sorry. Wren Vale. Comms. You must be one of the new Specialists.', 'neutral'),
  ask('What do you say?', undefined, [
    ['What do you think it is?', [L('wren', ['If I knew, I would not be whispering. It is not noise. Noise does not have manners.', 'Noise does not wait for me to finish talking.'], 'worried')]],
    ['Can I listen?', [
      C('sfx', 'radio_chatter'),
      L('wren', 'Here. Headphones on. Hear that tiny rise at the end? That is a question. I would swear it.', 'excited'),
    ]],
    ['Probably a bad relay.', [L('wren', 'Probably. That is what everyone says. They also stop looking at me when they say it.', 'dry')]],
  ], 'wren_first'),
  L('wren', 'If you hear it, tell me. Any time. I will be here, whispering.', 'happy'),
];

const wrenRepeat: Beat = [
  L('wren', 'Still nothing new. Just that same little rise, again and again. It has not gotten louder. That is the worst part.', 'worried'),
  L('wren', 'If I could, I would answer it. Command says no transmissions above Band Seven. So I listen.', 'dry'),
];

const lin: Beat = [
  N('The mess hall smells like garlic, ginger and someone\'s burnt toast. A broad figure in a stained apron points a ladle at you.'),
  L('lin', 'Sit. Eat. You look like Earth. Pale and nervous.', 'happy'),
  L('lin', ['Chef Lin. Nova Galactica Mess. I feed every crew that passes through.', 'Fourteen thousand meals last month. I counted. Nobody asked.'], 'proud'),
  ask('What are you having?', 'lin', [
    ['Whatever you recommend.', [L('lin', 'Wise. Noodles with ginger broth. Healing food. Eat the egg last.', 'happy')]],
    ['Something quick. I have a base to see.', [L('lin', 'Quick is how you get hiccups. Sit down for six minutes. The base will wait.', 'dry')]],
    ['Do colonists really send you recipes?', [L('lin', ['Yes. Little notes, by relay. Dumplings from Halcyon. A very odd pepper from further out.', 'Nothing since last Tuesday. I keep the stove warm in case.'], 'worried')]],
  ], 'lin_choice'),
  L('lin', 'Whatever happens out there, people eat. I plan to be here when they do.', 'proud'),
];

const sato: Beat = [
  N('Hydroponics is a long green hall under white lamps. Tomato vines climb in every direction at once. Well, almost every direction.'),
  L('sato', 'Careful. Do not step on the nasturtiums. They bite.', 'dry'),
  L('sato', ['Dr. Hiro Sato. Plant physiologist. I have been growing tomatoes on the moon for nine years.', 'They are getting better. The jokes are not.'], 'happy'),
  L('sato', 'Look at the vines. Every one of them leans east. Same angle. I have measured.', 'worried'),
  ask('What do you say?', 'sato', [
    ['Maybe the lamps are off-center.', [L('sato', 'I moved the lamps. They still lean. They are not leaning toward light.', 'worried')]],
    ['Is it a draft?', [L('sato', 'I sealed the vents. They lean harder. Cheeky little things.', 'dry')]],
    ['What is east of here?', [L('sato', ['A great deal of nothing, from this window. And then the outer worlds.', 'I would not say it aloud, but I find that interesting.'], 'neutral')]],
  ], 'sato_choice'),
  L('sato', 'Anyway. Take a tomato. They are good. The one in the middle is nervous. Be gentle.', 'happy'),
];

const gizmo: Beat = [
  N('The workshop is a happy disaster of half-built robots and cables. A small, wiry person in goggles waves a soldering iron at you.'),
  L('gizmo', 'Do not touch that! Well, you can touch that. Do not touch THAT.', 'excited'),
  L('gizmo', ['Gizmo Haddad. Robot workshop. If it beeps, I fixed it. If it does not beep, I am working on it.', 'Is that a new unit? Sweet chassis. May I look?'], 'excited'),
  L('gizmo', 'Something is strange with the dock robots. They fidget. At night they all turn to look out the same window.', 'worried'),
  ask('What do you say?', 'gizmo', [
    ['Maybe they like the view.', [L('gizmo', 'That is what I told the supervisor. Then I put a hand on one. It was humming. Gently. Like a lullaby.', 'worried')]],
    ['Can I take one for a test?', [L('gizmo', 'No! But I would love to. They would never let me. I have been asking to go on a field trip for three years.', 'sad')]],
    ['Show me your best work.', [L('gizmo', 'This one. A teapot that brews and also reads you the weather. I call it Kettle Jr.', 'proud')]],
  ], 'gizmo_choice'),
  L('gizmo', 'Come back when you have war stories. Or scrap. I will take scrap.', 'happy'),
];

const alarm: Beat = [
  C('music', 'alarm'),
  C('sfx', 'alarm_siren'),
  L('comms', ['ATTENTION. All Outer Reach Specialists, report to Station X.', 'This is not a drill. Repeat: not a drill.'], 'static'),
  L('robot', 'Alarm acknowledged. Station X is marked on your map. I will lead.', 'neutral'),
  L('crew', 'Station X? Nobody goes to Station X. That is where they take the bad news.', 'scared', 'Dock Hand'),
  N('The base slows around you. Doors seal. Boots go quiet. Station X waits at the edge of the base, ringed with wire.'),
];

const alarmReminder: Beat = [
  L('guard', 'Specialist. The alarm is still on. Station X. Not the mess hall. Not hydroponics. Station X.', 'dry'),
  L('guard', 'The Colonel does not like to wait. I like the Colonel to be happy.', 'worried'),
];

const clockNudge: Beat = [
  L('okafor', 'Base clock says it is getting late. Colonel Adebayo-Strand wants all new arrivals by 18:00. Go see the world first, but not all of it.', 'dry'),
];

/** One line per background NPC. At least twenty; the scene scatters them across the base. */
export const NOVA_CROWD: Line[] = [
  L('crew', 'Seven weeks since my last letter from home. The mail ships keep turning around.', 'sad', 'Dock Hand'),
  L('crew', 'You new? Do not drink the green coffee. It is not coffee. It is a dare.', 'dry', 'Technician'),
  L('crew', 'Gravity here is a sixth of Earth. I can jump to the ceiling. I did. It hurt.', 'happy', 'Cargo Hand'),
  L('crew', 'Shift change in ten. I will tell you the secret of this base: eat early.', 'dry', 'Mess Cook'),
  L('guard', 'Badge visible. Helmet on outside. Smile optional.', 'dry'),
  L('crew', 'They have been rerouting traffic all week. Nobody will tell me why.', 'worried', 'Traffic Clerk'),
  L('crew', 'I had a robot that sang while it worked. It stopped last Tuesday. Just stopped.', 'sad', 'Welder'),
  L('crew', 'First day? Everybody walks into the airlock door once. Go on. It is tradition.', 'happy', 'Veteran'),
  L('crew', 'Big Earth in the sky is nice, right? I look at it every day. It never gets old.', 'happy', 'Surveyor'),
  L('crew', 'My supervisor says the static in the comms is nothing. Said it twice.', 'worried', 'Technician'),
  L('crew', 'Please do not hug the robots. They are being recalibrated. They get confused.', 'dry', 'Mechanic'),
  L('guard', 'Watch the grating. The moon dust gets in everything. Even the things that have no gaps.', 'dry'),
  L('crew', 'I volunteered for the outer worlds. They gave me a mop. It is a very important mop.', 'dry', 'Cadet'),
  L('crew', 'Rumor: a whole colony went dark. Rumor: a whole colony is fine. Rumor: lunch is at noon.', 'dry', 'Dock Hand'),
  L('crew', 'My cousin is on Halcyon. She sends me photos of her tomatoes. They stopped a week ago.', 'sad', 'Clerk'),
  L('crew', 'Free tip: the vending machine on the left takes thoughts and prayers. The right one takes coins.', 'dry', 'Engineer'),
  L('crew', 'I would kill for a rainy day. Real rain. Wet. Mud. The works.', 'sad', 'Pilot'),
  L('crew', 'If you see a cat in the vents, do not tell the supervisor. The cat is called Admiral Biscuit-Two.', 'happy', 'Janitor'),
  L('crew', 'The base clock is wrong by about forty seconds. Nobody has fixed it. We like it that way.', 'dry', 'Clerk'),
  L('crew', 'Wren has been staring at the same console for three days. I brought her a sandwich. She said thanks.', 'worried', 'Intern'),
  L('crew', 'Pretty robot. What is it? Nice treads. Does it bite?', 'happy', 'Tourist'),
  L('crew', 'They say you can see the Delta Centauri from the north dome at night. It looks like a small candle.', 'happy', 'Stargazer'),
];

export const NOVA_BEATS: Readonly<Record<string, Beat>> = {
  nova_suit_issue: suitIssue,
  nova_okafor_again: okaforAgain,
  nova_robot_engineer: robotRemark.engineer,
  nova_robot_scout: robotRemark.scout,
  nova_robot_scientist: robotRemark.scientist,
  nova_robot_military: robotRemark.military,
  nova_wren_first: wrenFirst,
  nova_wren_repeat: wrenRepeat,
  nova_lin: lin,
  nova_sato: sato,
  nova_gizmo: gizmo,
  nova_alarm: alarm,
  nova_alarm_reminder: alarmReminder,
  nova_clock_nudge: clockNudge,
};
