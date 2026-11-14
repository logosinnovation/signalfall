// Storyline library: 47 generic templates (30 told by human colonists, 17 by robots) plus 8 handmade ones for
// the fixed worlds. A template is filled with names generated from the world itself, so each world's text is
// unique. Lines stay short (dialogue box: two lines) and never gender the player. ASCII only.
//
// Placeholders:  {world} world name   {place} a local landmark   {speaker} who talks (colonist or robot callsign)
//                {leader} the person or robot in charge   {kid} a child (human templates only)

import type { Biome, ColonyType, ConflictType, GateType, WorldInfo } from '../../contracts/gameplay';
import { Rand, mix } from './rng';
import { firstName, personName, placeName, robotCallsign } from './names';

export interface StoryTemplate {
  id: string;
  title: string;
  hook: string;
  /** Conflicts this story can tell. */
  conflicts: readonly ConflictType[];
  /** Biomes it fits; null = any. */
  biomes: readonly Biome[] | null;
  /** Colony types it fits; null = any (within its voice). */
  colonies: readonly ColonyType[] | null;
  /** 'human' needs colonists (humans > 0); 'robot' is for robot-only and abandoned worlds. */
  voice: 'human' | 'robot';
  /** The hint line names these gate types: the world must have at least one of them (omitted = any). */
  needs?: readonly GateType[];
  worried: string;
  hint: string;
  thanks: string;
}

export interface Storyline {
  id: string;
  title: string;
  hook: string;
  speaker: { name: string; kind: 'human' | 'robot' };
  leader: string;
  lines: { worried: string; hint: string; thanks: string };
}

const ANY = null;
const HUMAN_COLONIES: readonly ColonyType[] = ['terraformed_colony', 'research_outpost', 'mining_station'];
const ROBOT_COLONIES: readonly ColonyType[] = ['robot_terraforming_site', 'abandoned'];

type B = readonly Biome[] | null;
type C = readonly ColonyType[] | null;

function human(
  id: string, conflict: ConflictType, biomes: B, colonies: C,
  title: string, hook: string, worried: string, hint: string, thanks: string,
): StoryTemplate {
  return { id, title, hook, conflicts: [conflict], biomes, colonies: colonies ?? HUMAN_COLONIES, voice: 'human', worried, hint, thanks };
}
function robot(
  id: string, conflict: ConflictType, biomes: B, colonies: C,
  title: string, hook: string, worried: string, hint: string, thanks: string,
): StoryTemplate {
  return { id, title, hook, conflicts: [conflict], biomes, colonies: colonies ?? ROBOT_COLONIES, voice: 'robot', worried, hint, thanks };
}

const WET: B = ['ocean', 'jungle', 'terran', 'toxic'];

// prettier-ignore
const NEEDS: Record<string, readonly GateType[]> = {
  st_dust: ['storm'],
  st_sea: ['water'],
  st_gale: ['storm'],
  rd_stash: ['door'],
  fs_blight: ['door'],
  sk_fever: ['door'],
  sk_spores: ['hazard'],
  sk_cold: ['dark'],
  qk_fault: ['chasm'],
  qk_shaft: ['rubble'],
  fl_rising: ['water'],
  fl_melt: ['water'],
  lc_relay: ['door'],
  rs_anchor: ['storm'],
  rx_cold: ['power'],
  rq_tremor: ['chasm'],
  rq_survey: ['chasm'],
  rf_pumps: ['water'],
  rl_log: ['door'],
};

// prettier-ignore
export const STORY_TEMPLATES: readonly StoryTemplate[] = ([
  // ───── hushed_machines, told by people ─────
  human('hm_haulers', 'hushed_machines', ANY, ['terraformed_colony', 'mining_station'],
    'The Still Haulers of {world}',
    'Every cargo hauler on {world} stopped mid-route. They block {place}, and {leader} cannot move the harvest.',
    'They did not crash. They just stopped, like they were listening for something.',
    'Nothing near {place} answers a radio. The relay tower is somewhere past the blocked road.',
    'Haulers rolling again! First time I have been glad of the beeping, I swear.'),
  human('hm_greenhouse', 'hushed_machines', ['terran', 'jungle', 'ocean', 'desert'], ['terraformed_colony', 'research_outpost'],
    'Greenhouse Keepers of {world}',
    'The tending robots at {place} stopped watering a fortnight ago. {kid} is the only one still singing to the seedlings.',
    'The seedlings are wilting and the tenders just stand there with their arms folded.',
    'They guard the hydro gate now. Go gently. They are frightened, not mean.',
    'They are watering again. {kid} says the seedlings missed the singing. I think it was the other way round.'),
  human('hm_drills', 'hushed_machines', ['barren', 'ice', 'magma', 'desert', 'crystal'], ['mining_station', 'research_outpost'],
    'Dead Drills of {world}',
    'The deep drills at {place} went quiet, then started walking at night. {leader} keeps the crew inside.',
    'Every morning they are back where they started, humming to themselves.',
    'Their charging cradles are the nests. Cut the power there and they sleep. Do not scrap them if you can help it.',
    'Night shift is just my shift again. Never thought I would miss being bored.'),
  human('hm_clinic', 'hushed_machines', ANY, ['terraformed_colony', 'research_outpost'],
    'The Silent Nurses of {world}',
    'The medical robots at {place} still stand beside every bed, but nobody answers when spoken to.',
    '{leader} sleeps in the clinic now and will not leave the unit that nursed them back to health.',
    'Their clinic link runs through the relay. Climb the tower and the nurses may remember how to talk.',
    'The nurses are humming again. {leader} says that sound is the best medicine we have.'),

  // ───── storm_season, told by people ─────
  human('st_dust', 'storm_season', ['desert'], ANY,
    'The Red Wind over {world}',
    'Dust storms have buried the road to {place}. The relay mast stands beyond a wall of wind.',
    'Dust gets into everything. Our comms died the day the first wall came through.',
    'The wind drops for a few minutes at dawn. Anyone who can calm it, or shield themselves, can cross.',
    'Clear sky, clear signal. I had forgotten the colour of the horizon.'),
  human('st_sea', 'storm_season', ['ocean', 'terran'], ANY,
    'Storm Season at {world}',
    'Waves have swamped the pier at {place}. Supply boats cannot dock until the relay is back.',
    'The forecast buoys went quiet. We sail blind into every squall.',
    'The old relay stands out on the far reef. A pontoon, a freeze or a tether will get you there.',
    'Buoys are reporting again. First honest forecast in a month. We could cry.'),
  human('st_gale', 'storm_season', ['gas'], ANY,
    'Thunderheads over {world}',
    'The platforms at {place} are lashed down against thunderheads that will not pass.',
    'We cannot leave the deck. Every time the lightning walks across, the lights go out.',
    'The relay sits on the storm deck past the gap. Calm the wind or hide behind a shield before you cross.',
    'The storm is still there, but now we can hear each other over it. That is enough.'),
  human('st_blizzard', 'storm_season', ['ice', 'crystal'], ANY,
    'White-Out at {world}',
    'A blizzard has sat on {place} for nineteen days. The relay is somewhere in the white.',
    'We rope up to cross to the mess hall. Do not ask what we do about the comms.',
    'Follow the rope lines from {place}. Where they end, the drifts get deep.',
    'We heard it all the way over here. The whole hall cheered. I think it may have been the blizzard cheering too.'),

  // ───── wildlife ─────
  human('wl_stalkers', 'wildlife', ['terran', 'jungle', 'desert', 'barren'], ANY,
    'The Stalkers of {world}',
    'Something big hunts the fringe around {place}. {leader} has called every shift in early.',
    'They never used to come this close. They are hungry and the fences are not humming.',
    'Stalkers hate being chased and love being startled. Keep the high ground and they get shy.',
    'The fences hum again. The stalkers have drifted back. I might even miss them a little.'),
  human('wl_swarm', 'wildlife', WET, ANY,
    'Swarm Season on {world}',
    'Biting swarms have turned {place} into a place nobody walks at dusk.',
    'They come out when the lamps flicker. And the lamps flicker all the time now.',
    'Bright lights keep them off. The relay powers the lamp grid, so that is where you are headed.',
    'The lamps are steady. The swarms went elsewhere. Tonight we eat outside!'),
  human('wl_gliders', 'wildlife', ['gas', 'crystal', 'ice', 'toxic'], ANY,
    'Gliders over {world}',
    'Great winged things now nest over {place} and dive at anything with a light on it.',
    'We started painting our rooftops dark. It helps a little.',
    'Gliders follow heat and shine. Go in dim and quick, and do not hurt the young ones.',
    'The gliders still circle, but they ignore us now. We call it a truce.'),

  // ───── raiders ─────
  human('rd_toll', 'raiders', ANY, ['terraformed_colony', 'mining_station'],
    'The Toll Road of {world}',
    'Raiders hold the only road out of {place} and charge for every crate that leaves.',
    'They know the relay is dead. They know nobody can call for help.',
    'They camp where the road narrows. Sneak, distract or break through. Whatever works.',
    'Word is going out right now. The raiders are packing their camp. Somebody is finally listening.'),
  human('rd_stash', 'raiders', ['desert', 'barren', 'ice', 'crystal'], ['research_outpost', 'mining_station'],
    'Stash Hunters of {world}',
    'Scavengers believe the survey crew left a hoard at {place} and have dug up half the ridge.',
    'They are not wrong. There is a vault. It is just not a vault of anything they would want.',
    'The vault door is sealed. A keycard, a hack or a charge will open it. Better you than them.',
    'The vault is open and nothing in it was worth the digging. They are leaving, quietly, embarrassed.'),
  human('rd_cutters', 'raiders', ANY, ['terraformed_colony'],
    'The Wire Cutters of {world}',
    'Armed crews slip in at night and strip cable from {place}. {leader} is running out of lines to protect.',
    'Every morning there is less of us wired together. They are cutting our voice away.',
    'Raiders keep their tent south of {place}. Mind the sentries, mind the rifles.',
    'New cable, new signal, and a night watch of volunteers. We have never felt so loud.'),

  // ───── reactor_failure ─────
  human('rf_brownout', 'reactor_failure', ANY, ANY,
    'Brownout on {world}',
    'The main reactor at {place} is sulking. Lights go out in rolling waves and the relay goes with them.',
    'Last week we got six hours of power. This week, three.',
    'The reactor hall is at the end of the service tunnel. Whoever restores power there gets the relay back too.',
    'Power is steady! {leader} cried and then went to look at the reactor. You know, to be safe.'),
  human('rf_coolant', 'reactor_failure', ['magma', 'ice', 'barren', 'crystal', 'gas'], ['research_outpost', 'mining_station'],
    'Coolant Leak at {world}',
    'A coolant line burst at {place}. Without it the reactor hums at a pitch nobody likes.',
    'We shut down half the station to buy time. The half with the comms.',
    'Patch the line and the reactor behaves. Bring a Coolant Cell if you have one. We are all out.',
    'Quiet reactor, quiet shift. Our sleep schedule is going to be a mess in the best way.'),
  human('rf_grid', 'reactor_failure', ['terran', 'ocean', 'jungle', 'desert'], ['terraformed_colony'],
    'The Broken Grid of {world}',
    'The solar grid at {place} never recovered from the last storm and now half the town runs on candles.',
    'We keep the clinic on batteries. Everything else waits for sunrise, and for the relay.',
    'Panels need rerouting at the junction tower. Power up the line and the relay has something to run on.',
    'The grid is humming! We turned every light on for ten minutes just to look at it.'),

  // ───── food_shortage ─────
  human('fs_harvest', 'food_shortage', ['terran', 'jungle', 'desert', 'ocean'], ['terraformed_colony'],
    'The Hungry Season on {world}',
    'The harvest at {place} is rotting in the silos because the sorters went silent.',
    'We know what to plant. We just cannot get it out of the ground without the machines.',
    'The silos are past the blocked road. The relay brings the sorters back, and that brings the grain.',
    'The first full silo in a month! {kid} wants to hold a feast. We might actually let them.'),
  human('fs_ration', 'food_shortage', ['ice', 'barren', 'magma', 'gas', 'crystal', 'toxic'], ['research_outpost', 'mining_station'],
    'Short Rations at {world}',
    'Resupply stopped when the lane went dark. {place} has nine days of rations and counting.',
    'We have started counting spoonfuls. {leader} counts them twice.',
    'A supply cache dropped near {place} before the Hush. It is guarded by what is left of the station machines.',
    'A cargo drop is on its way! I may weep into the ration pack. Thank you.'),
  human('fs_blight', 'food_shortage', ['terran', 'jungle', 'toxic', 'ocean'], ['terraformed_colony', 'research_outpost'],
    'The Blight at {world}',
    'A grey blight is creeping through the crops at {place}. The lab robots who could cure it stopped speaking.',
    'We burn what we can and plant what is left. We need the lab. We need the lab to wake up.',
    'The lab sits behind a sealed door. A keycard, a hack or a good charge will get you inside.',
    'Lab is awake and already working on a cure. We can plant without fear.'),

  // ───── quake ─────
  human('qk_fault', 'quake', ['magma', 'crystal', 'ice', 'barren', 'desert'], ANY,
    'The Shaking Ground of {world}',
    'Tremors have cracked the road to {place}. The relay mast leans a little more each day.',
    'The ground talks to us now, in groans. We would very much like to talk back.',
    'Bridge the cracks and you reach the mast. Do not stand under the leaning pylon.',
    'The mast is straight again. The ground is still grumbling, but we can hear help now.'),
  human('qk_shaft', 'quake', ANY, ['mining_station'],
    'Collapse at {world}',
    'A shaft fell in at {place}. Seven crew are cut off below and the relay down there is dead.',
    'They tap on the pipes every hour. We tap back. That is all we have.',
    'There is rubble on the main stair. Clear it, or squeeze around it, and the shaft relay is within reach.',
    'They are out! All seven. They are eating soup and complaining. Best sound I ever heard.'),

  // ───── flooding ─────
  human('fl_rising', 'flooding', WET, ANY,
    'The Rising Water of {world}',
    'The river at {place} is over its banks and the pumps that could stop it have fallen silent.',
    'The water comes up a hand every day. We have moved the school twice.',
    'The pump house is on the far bank. Cross the deep water however you can and wake the pumps.',
    'The pumps are working! We stood on the roof and watched the river go down. It felt like applause.'),
  human('fl_melt', 'flooding', ['ice'], ANY,
    'Meltwater at {world}',
    'An early thaw is sending meltwater through {place}, and the gates that should hold it back are not answering.',
    'The ice is moaning. It never moaned before.',
    'Freeze the channel or bridge it. The sluice relay is on the far side.',
    'Sluice gates closed! We drank to the cold tonight. Nobody has said that before.'),

  // ───── sickness ─────
  human('sk_fever', 'sickness', ['jungle', 'terran', 'ocean', 'toxic'], ANY,
    'The Fever on {world}',
    'A fever is moving through {place}. The clinic robots that could treat it have gone silent.',
    'We take turns sitting up with the sick. {leader} has not slept in three days.',
    'Medicine is in the clinic locker, behind a sealed door. A keycard, a hack or a charge will open it.',
    'Treatment has started. Nobody got worse tonight. That is the whole good news and it is enough.'),
  human('sk_spores', 'sickness', ['toxic'], ANY,
    'Spore Cough at {world}',
    'Spores drift through {place} at night. People cough until morning and no filter keeps up.',
    'We tape the vents and wear the old masks. We would give anything for a working filter.',
    'The filter plant is gated behind a hazard floor. Weather, a platform or a lot of nerve gets you in.',
    'Clean air! Nobody coughed last night. Someone hugged the filter. I will not say who.'),
  human('sk_cold', 'sickness', ['ice', 'barren'], ANY,
    'The Winter Sickness at {world}',
    'A lingering sickness has taken hold at {place}, and nobody can reach the pharmacy depot on the ridge.',
    'The sick bay is full and the heat is failing. Both problems have the same cure: the relay.',
    'The depot lies beyond the ridge, where it is dark and cold. Take a light, or send your robot ahead.',
    'Medicine reached us. Heat is back. The sick bay is quiet for all the right reasons.'),

  // ───── lost_contact ─────
  human('lc_signal', 'lost_contact', ANY, ANY,
    'Lost Signal on {world}',
    'Nobody at {place} has spoken to another world in a year. {kid} has started writing letters anyway.',
    'We keep sending. Nothing returns. Some days I forget there is anyone else out there.',
    'The relay tower is above {place}. It is tall, it is cold, and it is waiting for someone brave.',
    'Letters can go out! {kid} wants to read theirs aloud to the whole settlement.'),
  human('lc_relay', 'lost_contact', ANY, ['research_outpost', 'terraformed_colony'],
    'The Relay Keepers of {world}',
    'The people of {place} once kept the relay running. Now they just sit under it and wait.',
    'We hear the tower hum, sometimes. Then it stops. Then we wait for it to hum again.',
    'The control room is locked tight. We tried everything and lost heart.',
    'We are online. {leader} read the first message out loud twice. It was only a weather report.'),
  human('lc_lost', 'lost_contact', ANY, ['mining_station', 'terraformed_colony'],
    'Missing Crews of {world}',
    'Two survey crews left {place} before the Hush. Neither has called in since.',
    'I keep looking at the door. They told us they would be back for supper.',
    'Their tracks lead past {place}. Where the tracks end, the dark begins.',
    'We heard from them! Safe, if sulking. They would have been home sooner, but their radio died.'),

  // ───── robot voices: hushed_machines ─────
  robot('rm_foreman', 'hushed_machines', ANY, ANY,
    'The Quiet Foremen of {world}',
    'Foreman {leader} stopped giving orders at {place}. The units there wait for a voice that does not come.',
    'Unit {speaker} reports. Cycle halted. No instruction received. Waiting.',
    'Unit {speaker} reports. Relay beacon is above {place}. Gates are sealed. Please assist.',
    'Unit {speaker} reports. Orders received. The cycle resumes. Thank you for the voice.'),
  robot('rm_standby', 'hushed_machines', ANY, ANY,
    'Standby Mode at {world}',
    'Every unit at {place} has gone to standby. A few wake at night and wander. Nobody is quite sure why.',
    '{speaker} here. We rest. We do not know what for. It feels like waiting.',
    '{speaker} here. The nest is near {place}. Be kind to the units there. They are not themselves.',
    '{speaker} here. I remember my name now. Thank you for saying it first.'),
  robot('rm_chorus', 'hushed_machines', ANY, ANY,
    'The Chorus of {world}',
    'The units at {place} hum the same low note together. It never changes. It never stops.',
    'Unit {speaker}: I joined the hum. I do not know how to leave it.',
    'Unit {speaker}: the hum is loudest near the nest. Quiet it and we can think again.',
    'Unit {speaker}: the hum is gone. I can hear the wind. It is a lovely noise.'),

  // ───── robot: storm_season ─────
  robot('rs_anchor', 'storm_season', ['gas', 'ocean', 'desert', 'ice', 'terran'], ANY,
    'Holding Down {world}',
    'Units at {place} have anchored themselves to the ground against a storm that will not end.',
    '{speaker} here. Anchors hold. Batteries do not. Forecast unavailable.',
    '{speaker} here. The beacon is past the storm front. Calm the wind or raise a shield and go through.',
    '{speaker} here. Storm is the same. I can see it so much better now.'),
  robot('rs_shelter', 'storm_season', ANY, ANY,
    'Shelter in Place at {world}',
    'The terraforming crew at {place} sealed every hatch when the storm came. They have not reopened them.',
    'Unit {speaker}: sheltering. Estimated duration unknown. Request a weather update.',
    'Unit {speaker}: the weather mast at {place} is down. Raise it and the sky will be forecastable again.',
    'Unit {speaker}: forecast received. Hatches open. We have work to do. Thank you.'),

  // ───── robot: wildlife ─────
  robot('rw_herd', 'wildlife', ANY, ANY,
    'The Grazers of {world}',
    'Native herds now graze through the idle machine yard at {place}, and no unit can chase them off.',
    'Unit {speaker} observes. Herds have eaten the seed trays. Chase protocol offline.',
    'Unit {speaker} observes. The seed vault at {place} is sealed and the herds are curious. Please be gentle.',
    'Unit {speaker} observes. Trays replanted. The herd shares the yard. A good outcome.'),
  robot('rw_nest', 'wildlife', WET, ANY,
    'Nesting Season on {world}',
    'Something nested in the charging bays at {place}. Several units refuse to disturb the eggs.',
    '{speaker} here. We will not move the nest. We will not move at all until someone tells us how.',
    '{speaker} here. The relay is above the bays. Step quietly. The parents are protective.',
    '{speaker} here. The eggs are safe. I am told this is a type of joy.'),

  // ───── robot: raiders ─────
  robot('rr_scrappers', 'raiders', ANY, ANY,
    'The Scrappers of {world}',
    'A crew of scavengers is pulling units apart for parts at {place}. The rest keep very still.',
    '{speaker} here. Pretend I am a wall. Please.',
    '{speaker} here. Their camp is past {place}. They have rifles and no patience.',
    '{speaker} here. The camp is quiet. I am still a wall. A relieved wall.'),
  robot('rr_stripped', 'raiders', ['barren', 'desert', 'ice', 'crystal', 'magma'], ANY,
    'Stripped Bare at {world}',
    'Raiders have stripped half the site at {place}. What is left is mostly frame and stubbornness.',
    'Unit {speaker}: inventory is 40 percent of what it was. Morale is not tracked.',
    'Unit {speaker}: the relay mast still stands. The raiders have not found the ladder.',
    'Unit {speaker}: inventory is still low, but we can order more now. Morale: improving.'),

  // ───── robot: reactor_failure ─────
  robot('rx_cold', 'reactor_failure', ANY, ANY,
    'Cold Reactor on {world}',
    'The reactor at {place} cycled down and refuses to wake. Units ration their own batteries.',
    'Unit {speaker}: power at 11 percent and falling. I am conserving by not saying much.',
    'Unit {speaker}: the reactor hall is dead. A patch or a bio-battery will restart the core.',
    'Unit {speaker}: power at 94 percent. I am talking too much. It feels wonderful.'),
  robot('rx_core', 'reactor_failure', ['magma', 'barren', 'ice', 'gas'], ANY,
    'The Hot Core of {world}',
    'A runaway core at {place} bakes the site and every unit has moved to the shade.',
    '{speaker} here. Heat at the red line. Do not go near the core.',
    '{speaker} here. Keep clear of the core. Cool the hall first, then patch the coolant loop.',
    '{speaker} here. Core is stable. I opened a window. We do not have windows. I made one.'),

  // ───── robot: quake ─────
  robot('rq_tremor', 'quake', ANY, ANY,
    'Tremors at {world}',
    'Daily tremors keep shifting the platforms at {place}. Units have started labelling the cracks.',
    '{speaker} here. Crack 14 is wider today. Crack 15 is new. Suggest you do not stand here.',
    '{speaker} here. The relay mast is across crack 15. Bridge it and walk on.',
    '{speaker} here. Cracks are stable. I relabeled all of them. They are just lines now.'),
  robot('rq_survey', 'quake', ['crystal', 'ice', 'barren', 'magma', 'desert'], ANY,
    'The Survey Gap at {world}',
    'A quake split the survey site at {place} in two. Half the units are on the wrong side.',
    'Unit {speaker}: team divided. Cannot reach colleagues. Cannot reach the relay. Cannot cross.',
    'Unit {speaker}: the chasm is eleven metres wide. A bridge or a tether would do nicely.',
    'Unit {speaker}: team reunited. Counting. All here. I did not know I could miss them.'),

  // ───── robot: flooding ─────
  robot('rf_pumps', 'flooding', ['ocean', 'jungle', 'terran', 'toxic', 'ice'], ANY,
    'Flooded Yards of {world}',
    'Water covers the lower yards at {place}. The pump units are waist-deep and fully silent.',
    '{speaker} here. Water at the second rung. Pumps do not respond.',
    '{speaker} here. The pump house is across deep water. Freeze it, bridge it or fly over.',
    '{speaker} here. Water is going down. I can see my feet. Congratulations to my feet.'),

  // ───── robot: lost_contact ─────
  robot('rl_pings', 'lost_contact', ANY, ANY,
    'Pings from {world}',
    'The site at {place} sends a status ping every minute. Nobody has answered one in a year.',
    'Unit {speaker}: status ping 524,160 sent. No reply. I will send another.',
    'Unit {speaker}: the relay mast is at {place}, up the long stair. Please answer the ping.',
    'Unit {speaker}: reply received. Ping 524,161 will be my last. Thank you.'),
  robot('rl_waiting', 'lost_contact', ANY, ANY,
    'Still Waiting on {world}',
    'The units at {place} were told to wait for Command. They are still waiting.',
    '{speaker} here. Our orders were to wait. Nobody said how long.',
    '{speaker} here. The relay tower is beyond the gate. We were told not to go. We are not very good at disobeying.',
    '{speaker} here. Command has spoken. We are all very excited. Also confused. Mostly excited.'),
  robot('rl_log', 'lost_contact', ANY, ANY,
    'The Log Keepers of {world}',
    'The archive units at {place} have recorded every day since the Hush. The logs are very long and very sad.',
    'Unit {speaker}: log entry 400. Nothing to report. Nothing to report. Nothing to report.',
    'Unit {speaker}: the archive tower holds the relay. Its door is sealed. I have read the manual four hundred times.',
    'Unit {speaker}: log entry 401. Something to report. Something to report. Something to report!'),
]).map((t) => (NEEDS[t.id] ? { ...t, needs: NEEDS[t.id] } : t));

// ───────────────────────────── Handmade stories for the fixed worlds ─────────────────────────────

export interface SpecialStory {
  id: string;
  title: string;
  hook: string;
  speaker: { name: string; kind: 'human' | 'robot' };
  leader: string;
  lines: { worried: string; hint: string; thanks: string };
}

// prettier-ignore
export const SPECIAL_STORIES: readonly SpecialStory[] = [
  {
    id: 'nova_hub', title: 'Nova Galactica: Last Light of the Moon',
    hook: 'The hub. Command, the shop and the dock for every ship bound for the outer worlds. Quartermaster Okafor keeps the lights on.',
    speaker: { name: 'Wren Vale', kind: 'human' }, leader: 'Colonel Adebayo-Strand',
    lines: {
      worried: 'We catch pieces of them. A name, a word, then static. I keep listening anyway.',
      hint: 'Fuel is one cell per lane. Stock up here before you jump. The shop trades scrap for parts.',
      thanks: 'Every relay you restore is another voice on the line. Keep them coming.',
    },
  },
  {
    id: 'halcyon_brandt', title: 'Halcyon: The Quiet Harvest',
    hook: 'The closest colony. Mayor Ottilie Brandt asks for help, and a child named Tamsin saw the robots go quiet.',
    speaker: { name: 'Tamsin', kind: 'human' }, leader: 'Ottilie Brandt',
    lines: {
      worried: 'They all stopped at once. They looked up, like somebody called their names.',
      hint: 'The relay is up on the ridge past the broken bridge. The robots near it are not themselves.',
      thanks: 'It is talking! Mayor Brandt cried and pretended it was dust.',
    },
  },
  {
    id: 'lh_mireth', title: 'Mireth Light: The Drowned Stair',
    hook: 'A tall relay tower on a tidal shelf. Its keeper climbed to the lamp the night of the Hush and has not come down.',
    speaker: { name: 'Keeper Ione', kind: 'human' }, leader: 'Keeper Ione',
    lines: {
      worried: 'The tide takes the stair twice a day. I stay up here and keep the lamp trimmed.',
      hint: 'Cross the shallows at low tide, then climb. The wind off the water will try to throw you off.',
      thanks: 'The lamp is singing again. All the way to the sea and past it.',
    },
  },
  {
    id: 'lh_kessler', title: "Kessler's Drift: The Long Cold Night",
    hook: 'An old survey tower frozen into a glacier. Its heaters died with the Hush and the crew moved underground.',
    speaker: { name: 'Hob Marrin', kind: 'human' }, leader: 'Hob Marrin',
    lines: {
      worried: 'The tower creaks all night. We keep our boots on and our hopes low.',
      hint: 'Crevasses guard the tower. Bridge them, or go over. The cold bites, so dress warm.',
      thanks: 'Heat in the tower! Tonight we sleep with our boots off. Imagine that.',
    },
  },
  {
    id: 'lh_pyre', title: 'Pyre Light: Fire Under the Tower',
    hook: 'A beacon on a volcanic shelf. The foundry beneath it fell out of balance and the tower sits above a lava lake.',
    speaker: { name: 'Dessa Orrin', kind: 'human' }, leader: 'Dessa Orrin',
    lines: {
      worried: 'The floor is warm. Then it is hot. Then it is orange. We are running out of floor.',
      hint: 'Cool the lava or bridge it. Do not stand still on the hot plates, and watch the power lines.',
      thanks: 'The foundry is steady. The tower is shining. I have never been so pleased to be warm.',
    },
  },
  {
    id: 'lh_verdance', title: 'Verdance Light: The Tower in the Canopy',
    hook: 'A relay built into a tree-tall pylon above a dense jungle. Everything beneath it has grown a little too fond of the tower.',
    speaker: { name: 'Bix Calloway', kind: 'human' }, leader: 'Bix Calloway',
    lines: {
      worried: 'The vines have taken the lower stair and the animals have taken the vines.',
      hint: 'Go up, not through. Clear what blocks the roots, and the animals will let you pass.',
      thanks: 'The pylon is ringing! The whole canopy is listening. I would swear on it.',
    },
  },
  {
    id: 'lh_ashfall', title: 'Ashfall Light: The Last Beacon',
    hook: 'The outermost lighthouse before The Quiet. It stands in a plain of ash, in a wind that never quite stops.',
    speaker: { name: 'Sable Quint', kind: 'human' }, leader: 'Sable Quint',
    lines: {
      worried: 'From here you can see where the signal ends. That is a hard thing to look at every day.',
      hint: 'The ash wall moves by hour. Cross when it thins. The tower door is sealed from inside.',
      thanks: 'Now the signal reaches the dark. Point it where you must. We will light the way.',
    },
  },
  {
    id: 'cantor_deep', title: "Cantor's Deep: The Choir Below",
    hook: 'A gas giant that sings. The Warden waits at the core of a lattice of voices, and asks the world to be quiet.',
    speaker: { name: 'The Warden', kind: 'robot' }, leader: 'The Warden',
    lines: {
      worried: '...too loud... all of you too loud... we only wished to keep them... safe...',
      hint: 'Listen first. Do not shout. The lattice answers a gentle voice better than a loud one.',
      thanks: '...we are heard... small ones... thank you for listening...',
    },
  },
];

const SPECIAL_BY_ID: ReadonlyMap<string, SpecialStory> = new Map(SPECIAL_STORIES.map((s) => [s.id, s]));
const TEMPLATE_BY_ID: ReadonlyMap<string, StoryTemplate> = new Map(STORY_TEMPLATES.map((t) => [t.id, t]));

export function storyTemplateById(id: string): StoryTemplate | undefined {
  return TEMPLATE_BY_ID.get(id);
}

// ───────────────────────────── Selection and filling ─────────────────────────────

/** Templates that can tell this world's conflict, in this voice, for this biome and colony type. */
export function compatibleTemplates(
  biome: Biome, conflict: ConflictType, colony: ColonyType, humans: number, gates?: readonly GateType[],
): StoryTemplate[] {
  const voice = humans > 0 ? 'human' : 'robot';
  return STORY_TEMPLATES.filter(
    (t) =>
      t.voice === voice &&
      t.conflicts.includes(conflict) &&
      (t.biomes === null || t.biomes.includes(biome)) &&
      (t.colonies === null || t.colonies.includes(colony)) &&
      (!gates || !t.needs || t.needs.some((n) => gates.includes(n))),
  );
}

type FillInput = Pick<WorldInfo, 'name' | 'seed' | 'biome' | 'population'>;

function fillText(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

/** Fill a template for a world. Pure: depends only on the template and the world's name, seed and biome. */
export function fillStoryline(tpl: StoryTemplate, w: FillInput): Storyline {
  const rng = new Rand(mix(w.seed, 0x5709));
  const isHuman = tpl.voice === 'human';
  const speaker = isHuman ? firstName(rng) : robotCallsign(rng);
  const leader = isHuman ? personName(rng) : robotCallsign(rng);
  const kid = firstName(rng);
  const place = placeName(rng, w.biome);
  const vars = { world: w.name, place, speaker, leader, kid };
  return {
    id: tpl.id,
    title: fillText(tpl.title, vars),
    hook: fillText(tpl.hook, vars),
    speaker: { name: speaker, kind: isHuman ? 'human' : 'robot' },
    leader,
    lines: {
      worried: fillText(tpl.worried, vars),
      hint: fillText(tpl.hint, vars),
      thanks: fillText(tpl.thanks, vars),
    },
  };
}

/** Story for any storyline id (generic template or handmade). Never throws: unknown ids get a placeholder. */
export function storylineFor(id: string, w: FillInput): Storyline {
  const special = SPECIAL_BY_ID.get(id);
  if (special) return { ...special, lines: { ...special.lines } };
  const tpl = TEMPLATE_BY_ID.get(id);
  if (tpl) return fillStoryline(tpl, w);
  console.warn(`[galaxy] unknown storyline id "${id}"`);
  return {
    id,
    title: `[missing: ${id}]`,
    hook: `[missing: ${id}]`,
    speaker: { name: '???', kind: 'human' },
    leader: '???',
    lines: { worried: `[missing: ${id}]`, hint: `[missing: ${id}]`, thanks: `[missing: ${id}]` },
  };
}
