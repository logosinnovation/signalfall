// Narrative-data tests.   npx tsx tests/events/story.test.ts      (exit code 1 on any failure)
import { readFileSync } from 'node:fs';
import { ABILITIES, GATE_SOLUTIONS, GATE_TYPES } from '../../src/contracts/gameplay';
import { JINGLE_IDS, MUSIC_IDS, SFX_IDS } from '../../src/contracts/audio';
import { PARTNER_ROLE, ROLES } from '../../src/contracts/state';
import { getGalaxy } from '../../src/systems/galaxy';
import {
  BANTER, BEATS, COMMS, CORA_QUIPS, CREDITS, CREDITS_TITLE, EARTH_CROWD, HALCYON_COLONISTS, HINTS, HINT_CONTEXTS,
  LIGHTHOUSE_IDS, NOVA_CROWD, ROLE_CARDS, ROLE_OBJECTIVES, SHARDS, SPEAKER_IDS, beatChoices, beatLines, commStage,
  commandLockBeat, creditsText, epilogueBeat, finaleChoiceBeat, getBeat, getComm, getHint, getShard, isChoice, isCue,
  isLine, junoMeetBeat, lighthouseBeat, pagesOf, pathfinderClueShard, pickBanter, pickComm, pickShard, runBeat,
  wrapLineCount, BOX_CHARS, BOX_LINES,
} from '../../src/data/story';
import type { Beat, Line } from '../../src/data/story';
import {
  BANNED_TERMS, GENDERED_PRONOUN, PLAYER_GENDER, badTokens, done, eq, isAscii, ok, section, seeded,
} from './harness';

// ───────────────────────────── helpers ─────────────────────────────
function checkText(where: string, t: string, opts: { maxLines?: number; gender?: boolean } = {}): void {
  ok(t.trim().length > 0, `${where}: empty text`);
  ok(isAscii(t), `${where}: non-ASCII in "${t.slice(0, 40)}"`);
  ok(badTokens(t).length === 0, `${where}: bad markup ${badTokens(t).join(' ')} in "${t.slice(0, 40)}"`);
  ok(!BANNED_TERMS.test(t), `${where}: banned franchise term in "${t.slice(0, 40)}"`);
  ok(!/  /.test(t), `${where}: double space in "${t.slice(0, 40)}"`);
  ok(t === t.trim(), `${where}: stray whitespace around "${t.slice(0, 40)}"`);
  const lines = wrapLineCount(t, BOX_CHARS);
  ok(lines <= (opts.maxLines ?? BOX_LINES), `${where}: ${lines} lines (> ${opts.maxLines ?? BOX_LINES}) "${t.slice(0, 50)}"`);
  if (opts.gender !== false) {
    ok(!PLAYER_GENDER.test(t), `${where}: gendered word in "${t.slice(0, 50)}"`);
    if (/\bJuno\b/.test(t)) ok(!GENDERED_PRONOUN.test(t), `${where}: gendered pronoun in a Juno line "${t.slice(0, 50)}"`);
  }
}

function checkLine(where: string, l: Line): void {
  ok(l.s === null || (SPEAKER_IDS as readonly string[]).includes(l.s), `${where}: unknown speaker ${String(l.s)}`);
  const pages = pagesOf(l.t);
  ok(pages.length >= 1 && pages.length <= 3, `${where}: ${pages.length} pages (max 3)`);
  pages.forEach((p, i) => checkText(`${where} p${i + 1}`, p));
  if (l.name !== undefined) ok(l.name.length > 0 && l.name.length <= 20 && isAscii(l.name), `${where}: name override "${l.name}"`);
}

function checkBeat(id: string, beat: Beat): void {
  ok(beat.length > 0, `${id}: empty beat`);
  let spoken = 0;
  const walk = (b: Beat, path: string): void => {
    b.forEach((n, i) => {
      const at = `${path}[${i}]`;
      if (isLine(n)) {
        spoken++;
        checkLine(at, n);
      } else if (isChoice(n)) {
        ok(n.choice.length >= 2 && n.choice.length <= 4, `${at}: ${n.choice.length} options`);
        ok(n.branches.length === n.choice.length, `${at}: branches match options`);
        n.choice.forEach((c, k) => {
          checkText(`${at} option ${k}`, c, { maxLines: 1 });
          ok(c.length <= 48, `${at} option ${k}: ${c.length} chars (max 48)`);
        });
        if (n.prompt) checkText(`${at} prompt`, n.prompt, { maxLines: 1 });
        if (n.speaker) ok((SPEAKER_IDS as readonly string[]).includes(n.speaker), `${at}: choice speaker`);
        n.branches.forEach((br, k) => {
          ok(br.length > 0, `${at} branch ${k}: not empty`);
          walk(br, `${at}.${k}`);
        });
      } else if (isCue(n)) {
        ok(n.cue.length > 0 && /^[a-z_]+$/.test(n.cue), `${at}: cue name "${n.cue}"`);
      } else {
        ok(false, `${at}: unknown beat node`);
      }
    });
  };
  walk(beat, id);
  ok(spoken >= 1, `${id}: at least one spoken line`);
}

// ───────────────────────────── speaker list matches the game layer ─────────────────────────────
section('speakers');
{
  const cast = readFileSync(new URL('../../src/game/cast.ts', import.meta.url), 'utf8');
  const m = /SPEAKER_IDS = \[([\s\S]*?)\] as const/.exec(cast);
  ok(!!m, 'found SPEAKER_IDS in src/game/cast.ts');
  if (m) {
    const ids = [...m[1]!.matchAll(/'([a-z_]+)'/g)].map((x) => x[1]!);
    eq(ids.join(','), [...SPEAKER_IDS].join(','), 'our SPEAKER_IDS equal the game layer\'s');
  }
}

// ───────────────────────────── required beats (deliverable 4) ─────────────────────────────
section('manifest');
const REQUIRED: string[] = [
  // Earth
  'earth_graduation', 'earth_family_goodbye', 'earth_officer_plan',
  // Phoenix
  'phoenix_intro', 'phoenix_banter', 'phoenix_landing',
  ...ROLES.flatMap((r) => [`phoenix_role_${r}`, `phoenix_lock_${r}`, `phoenix_naming_${r}`, `phoenix_named_${r}`]),
  // Nova Galactica
  'nova_suit_issue', 'nova_wren_first', 'nova_lin', 'nova_sato', 'nova_gizmo', 'nova_alarm', 'nova_alarm_reminder',
  ...ROLES.map((r) => `nova_robot_${r}`),
  // Station X, Juno, CORA
  'stationx_briefing_full', 'stationx_briefing_tight', 'stationx_partner_assign', 'stationx_send_off',
  ...ROLES.map((r) => `juno_meet_${r}`),
  'cora_boarding', 'cora_sleep', 'cora_wake', 'cora_lock_1', 'cora_free_navigation',
  // Halcyon
  'halcyon_brandt_intro', 'halcyon_tamsin', 'halcyon_restore', 'halcyon_command_grants',
  // Lighthouses
  ...LIGHTHOUSE_IDS.flatMap((w) => [`lh_${w}_arrival`, `lh_${w}_mid`, `lh_${w}_restore`]),
  // Triangulation, finale, endings, epilogues, Pip
  'triangulation', ...ROLES.map((r) => `triangulation_robot_${r}`),
  'cantor_arrival', 'finale_warden', 'finale_choice', 'finale_choice_locked', 'ending_silence', 'ending_share',
  'pip_final_silence', 'pip_final_share',
  ...ROLES.flatMap((r) => [`epilogue_${r}_done`, `epilogue_${r}_notdone`]),
];
for (const id of REQUIRED) ok(!!BEATS[id], `required beat ${id} exists`);
ok(Object.keys(BEATS).length >= REQUIRED.length, 'BEATS has at least the required beats');
console.log(`  ${Object.keys(BEATS).length} beats registered`);

// ───────────────────────────── every beat ─────────────────────────────
section('beats');
for (const [id, beat] of Object.entries(BEATS)) checkBeat(id, beat);

section('crowd lines');
{
  const groups: [string, Line[], number][] = [
    ['NOVA_CROWD', NOVA_CROWD, 20], ['EARTH_CROWD', EARTH_CROWD as Line[], 5], ['HALCYON_COLONISTS', HALCYON_COLONISTS, 5], ['CORA_QUIPS', CORA_QUIPS, 6],
  ];
  for (const [name, list, min] of groups) {
    ok(list.length >= min, `${name} has at least ${min} lines (have ${list.length})`);
    list.forEach((l, i) => {
      checkLine(`${name}[${i}]`, l);
      ok(pagesOf(l.t).length === 1, `${name}[${i}]: crowd lines are one page`);
    });
    const texts = new Set(list.map((l) => pagesOf(l.t).join(' ')));
    eq(texts.size, list.length, `${name}: all lines are different`);
  }
  ok(NOVA_CROWD.filter((l) => l.s === 'crew' || l.s === 'guard').length === NOVA_CROWD.length, 'NOVA_CROWD speaks as crew or guard');
}

// ───────────────────────────── cues and choice keys ─────────────────────────────
section('cues');
{
  const keys = new Map<string, string>();
  const KNOWN = new Set(['sfx', 'jingle', 'music', 'pause', 'fade', 'give', 'ending', 'robot_possessed']);
  const walk = (id: string, beat: Beat): void => {
    for (const n of beat) {
      if (isCue(n)) {
        ok(KNOWN.has(n.cue), `${id}: unknown cue ${n.cue}`);
        if (n.cue === 'sfx') ok((SFX_IDS as readonly string[]).includes(String(n.arg)), `${id}: sfx ${String(n.arg)} exists`);
        if (n.cue === 'jingle') ok((JINGLE_IDS as readonly string[]).includes(String(n.arg)), `${id}: jingle ${String(n.arg)} exists`);
        if (n.cue === 'music') ok((MUSIC_IDS as readonly string[]).includes(String(n.arg)), `${id}: music ${String(n.arg)} exists`);
        if (n.cue === 'pause' || n.cue === 'fade') ok(typeof n.arg === 'number' && n.arg > 0 && n.arg <= 3, `${id}: ${n.cue} seconds`);
        if (n.cue === 'ending') ok(['silence', 'share', 'cancel'].includes(String(n.arg)), `${id}: ending cue arg`);
      } else if (isChoice(n)) {
        if (n.key) {
          ok(!keys.has(n.key), `${id}: choice key ${n.key} is unique (also in ${keys.get(n.key)})`);
          keys.set(n.key, id);
        }
        for (const b of n.branches) walk(id, b);
      }
    }
  };
  for (const [id, beat] of Object.entries(BEATS)) walk(id, beat);
  ok(keys.size >= 20, `at least 20 keyed choices (have ${keys.size})`);
}

// ───────────────────────────── spoilers: early beats stay clean ─────────────────────────────
section('spoilers');
{
  const early = ['earth_', 'phoenix_', 'nova_', 'juno_', 'cora_boarding', 'cora_sleep', 'stationx_gate', 'stationx_sit'];
  for (const [id, beat] of Object.entries(BEATS)) {
    if (!early.some((p) => id.startsWith(p))) continue;
    for (const l of beatLines(beat)) {
      const t = pagesOf(l.t).join(' ');
      ok(!/\b(choir|warden|seeder)/i.test(t), `${id}: spoils the Choir/Warden/Seeders too early ("${t.slice(0, 40)}")`);
      ok(!/\bhush/i.test(t), `${id}: names the Hush before Station X ("${t.slice(0, 40)}")`);
    }
  }
  // Halcyon (the first mission) and the briefing may name the Hush but not the Choir or the Warden
  for (const id of ['stationx_briefing_full', 'stationx_briefing_tight', 'halcyon_descent', 'halcyon_brandt_intro', 'halcyon_tamsin', 'halcyon_mid', 'halcyon_restore', 'halcyon_command_grants']) {
    for (const l of beatLines(getBeat(id))) {
      const t = pagesOf(l.t).join(' ');
      ok(!/\b(choir|warden)/i.test(t), `${id}: names the Choir/Warden before the lighthouses ("${t.slice(0, 40)}")`);
    }
  }
  // The Warden speaks only from the Ashfall restore onward; nobody names the Warden in Mireth or Kessler
  for (const id of ['lh_mireth_arrival', 'lh_mireth_mid', 'lh_mireth_restore', 'lh_kessler_arrival', 'lh_kessler_mid', 'lh_kessler_restore']) {
    for (const l of beatLines(getBeat(id))) {
      ok(l.s !== 'warden', `${id}: the Warden does not speak this early`);
      ok(!/\bchoir/i.test(pagesOf(l.t).join(' ')), `${id}: the Choir is first named at Pyre`);
    }
  }
  const pieces: [string, RegExp][] = [
    ['lh_mireth_restore', /east|096/i], ['lh_kessler_mid', /protect|stairwell|guard/i], ['lh_pyre_restore', /choir/i],
    ['lh_verdance_restore', /loud/i], ['lh_ashfall_restore', /too loud/i],
  ];
  for (const [id, re] of pieces) ok(beatLines(getBeat(id)).some((l) => re.test(pagesOf(l.t).join(' '))), `${id} reveals its piece of the truth`);
  ok(beatLines(getBeat('lh_ashfall_restore')).some((l) => l.s === 'warden'), 'Ashfall restore plays the Warden\'s first words');
  ok(beatLines(getBeat('finale_warden')).filter((l) => l.s === 'warden').length >= 5, 'the Warden speaks through the robot in the finale');
}

// ───────────────────────────── cast coverage ─────────────────────────────
section('cast');
{
  const speakers = new Set<string>();
  for (const b of Object.values(BEATS)) for (const l of beatLines(b)) if (l.s) speakers.add(l.s);
  for (const id of SPEAKER_IDS) ok(speakers.has(id), `speaker ${id} has lines in the beats`);
  // role explanations by castell, banter by moreno, family, Pip's radio
  for (const r of ROLES) ok(beatLines(getBeat(`phoenix_role_${r}`)).every((l) => l.s === 'castell') && beatLines(getBeat(`phoenix_role_${r}`)).length >= 3, `castell explains ${r}`);
  ok(beatLines(getBeat('phoenix_banter')).filter((l) => l.s === 'moreno').length >= 4, 'moreno banter');
  const fam = new Set(beatLines(getBeat('earth_family_goodbye')).map((l) => l.s));
  for (const s of ['dana', 'teo', 'pip']) ok(fam.has(s as Line['s']), `${s} is in the goodbye`);
  ok(JSON.stringify(getBeat('earth_family_goodbye')).includes('radio'), 'Pip gives the radio');
  ok(getBeat('earth_family_goodbye').some((n) => isCue(n) && n.cue === 'give' && n.arg === 'radio_half'), 'the goodbye gives radio_half');
  ok(beatLines(getBeat('pip_final_silence')).some((l) => l.s === 'pip') && beatLines(getBeat('pip_final_share')).some((l) => l.s === 'pip'), 'Pip speaks in both endings');
  // Strand briefing facts
  const brief = beatLines(getBeat('stationx_briefing_full')).map((l) => pagesOf(l.t).join(' ')).join(' ');
  for (const k of ['Delta Centauri', 'Halcyon', 'one hundred thousand', 'Hush']) ok(brief.includes(k), `full briefing mentions ${k}`);
  ok(beatLines(getBeat('stationx_briefing_tight')).length <= 6, 'tight briefing is tight');
  ok(beatLines(getBeat('stationx_briefing_full')).length >= beatLines(getBeat('stationx_briefing_tight')).length * 2, 'full briefing is fuller');
  // Halcyon grants Free Navigation
  ok(beatLines(getBeat('halcyon_command_grants')).some((l) => /Free Navigation/.test(pagesOf(l.t).join(' '))), 'Command grants Free Navigation');
  // finale
  ok(beatChoices(getBeat('finale_choice'))[0]!.choice.join('|').includes('Silence the Lattice') && beatChoices(getBeat('finale_choice'))[0]!.choice.join('|').includes('Share the Sky'), 'finale choice offers both endings');
  ok(JSON.stringify(getBeat('finale_choice_locked')).includes('3 Choir Fragments'), 'locked choice explains the 3 fragments');
  ok(finaleChoiceBeat(2) === getBeat('finale_choice_locked') && finaleChoiceBeat(3) === getBeat('finale_choice'), 'finaleChoiceBeat gates on 3 fragments');
  // role epilogues name the objective
  for (const r of ROLES) {
    const d = beatLines(epilogueBeat(r, true)).map((l) => pagesOf(l.t).join(' ')).join(' ');
    const n = beatLines(epilogueBeat(r, false)).map((l) => pagesOf(l.t).join(' ')).join(' ');
    ok(d !== n, `${r}: done and not-done epilogues differ`);
    const kw = { engineer: 'Lattice', scout: 'Pathfinder', scientist: 'Hush', military: 'Frontier' }[r];
    ok(d.includes(kw) || JSON.stringify(epilogueBeat(r, true)).includes(kw), `${r}: done epilogue names its objective (${kw})`);
    ok(JSON.stringify(epilogueBeat(r, false)).includes(kw), `${r}: not-done epilogue names its objective (${kw})`);
    ok(JSON.stringify(epilogueBeat(r, true)).includes(ROLE_OBJECTIVES[r].late.title), `${r}: epilogue headline uses the objective title`);
  }
  ok(JSON.stringify(epilogueBeat('engineer', true)).includes('Long Array'), 'Engineer epilogue designs the Long Array');
}

// ───────────────────────────── lighthouses vs the galaxy ─────────────────────────────
section('galaxy cross-check');
{
  const g = getGalaxy();
  const names: Record<string, number> = { mireth: 2, kessler: 3, pyre: 4, verdance: 5, ashfall: 6 };
  for (const w of LIGHTHOUSE_IDS) {
    const world = g[names[w]!]!;
    ok(world.name.toLowerCase().startsWith(w), `lighthouse ${w} is world ${names[w]} (${world.name})`);
    ok(world.lighthouse, `${w} is flagged as a lighthouse`);
    ok(lighthouseBeat(w, 'arrival') === BEATS[`lh_${w}_arrival`], `lighthouseBeat(${w}) resolves`);
  }
  eq(g[1]!.name, 'Halcyon', 'world 1 is Halcyon');
  eq(g[499]!.name, "Cantor's Deep", 'world 499 is Cantor\'s Deep');
  // keepers named in the galaxy storylines match our beats
  const keepers: [string, string][] = [['lh_mireth_arrival', 'Ione'], ['lh_kessler_arrival', 'Hob Marrin'], ['lh_pyre_arrival', 'Dessa Orrin'], ['lh_verdance_arrival', 'Bix Calloway'], ['lh_ashfall_arrival', 'Sable Quint']];
  for (const [id, who] of keepers) ok(beatLines(getBeat(id)).some((l) => l.name?.includes(who)), `${id} features ${who}`);
  // comms tied to worlds name the world
  for (const [idx, key] of [[1, 'Halcyon'], [2, 'Mireth'], [3, 'Kessler'], [4, 'Pyre'], [5, 'Verdance'], [6, 'Ashfall']] as [number, string][]) {
    ok(COMMS.some((c) => c.source === 'planet' && c.worldIndex === idx && c.pages.join(' ').includes(key)), `a planet fragment for world ${idx} names ${key}`);
  }
  ok(COMMS.some((c) => c.source === 'planet' && c.worldIndex === 499), 'Cantor\'s Deep has planet fragments');
}

// ───────────────────────────── comm fragments ─────────────────────────────
section('comms');
{
  ok(COMMS.length >= 30, `at least 30 comm fragments (have ${COMMS.length})`);
  const ids = new Set<string>();
  for (const c of COMMS) {
    ok(!ids.has(c.id), `unique comm id ${c.id}`);
    ids.add(c.id);
    ok(c.pages.length >= 1 && c.pages.length <= 3, `${c.id}: 1-3 pages`);
    c.pages.forEach((p, i) => checkText(`${c.id} p${i + 1}`, p));
    ok(/(\.\.\.|--|\*)/.test(c.pages.join(' ')), `${c.id}: reads as broken (has a gap marker)`);
    const t = c.pages.join(' ');
    if (c.stage < 2) ok(!/choir/i.test(t), `${c.id}: Choir too early`);
    if (c.stage < 4) ok(!/\bwarden/i.test(t), `${c.id}: Warden before the finale`);
    ok(c.worldIndex !== undefined || c.sector !== undefined, `${c.id}: every fragment is tied to a world or a sector`);
    if (c.source === 'console') ok(c.sector !== undefined, `${c.id}: console fragments are tied to a sector`);
  }
  for (const src of ['station_x', 'console', 'planet'] as const) {
    ok(COMMS.filter((c) => c.source === src).length >= 8, `source ${src} has at least 8 fragments`);
    for (const st of [0, 1, 2, 3] as const) ok(COMMS.some((c) => c.source === src && c.stage === st), `source ${src} has a stage ${st} fragment`);
  }
  for (const st of [0, 1, 2, 3, 4]) ok(COMMS.some((c) => c.stage === st), `stage ${st} has fragments`);
  for (const sec of [0, 1, 2, 3, 4]) ok(COMMS.some((c) => c.sector === sec), `sector ${sec} has fragments`);
  // the mystery escalates: names appear in order
  const first = (re: RegExp): number => Math.min(...COMMS.filter((c) => re.test(c.pages.join(' '))).map((c) => c.stage));
  ok(first(/singing|hum|three notes/i) >= 1, 'singing/humming first appears after Halcyon');
  ok(first(/too loud|quiet, please|only quiet|be quiet/i) >= 2, 'the plea for quiet comes late');
  // picking
  eq(commStage({ halcyonRestored: false, lighthouses: 0, inQuiet: false, atCantor: false }), 0, 'stage 0');
  eq(commStage({ halcyonRestored: true, lighthouses: 0, inQuiet: false, atCantor: false }), 1, 'stage 1');
  eq(commStage({ halcyonRestored: true, lighthouses: 2, inQuiet: false, atCantor: false }), 2, 'stage 2');
  eq(commStage({ halcyonRestored: true, lighthouses: 3, inQuiet: false, atCantor: false }), 3, 'stage 3 at three lighthouses');
  eq(commStage({ halcyonRestored: true, lighthouses: 3, inQuiet: true, atCantor: true }), 4, 'stage 4 at Cantor');
  for (const src of ['station_x', 'console', 'planet'] as const) {
    for (let st = 0; st <= 4; st++) {
      const c = pickComm({ source: src, stage: st as 0 | 1 | 2 | 3 | 4, sector: 2 }, seeded(st + 1));
      ok(c.source === src && c.stage <= st, `pickComm ${src} stage ${st} never runs ahead of the story`);
    }
  }
  eq(pickComm({ source: 'planet', stage: 2, worldIndex: 4 }, () => 0).id, 'pl_pyre', 'planet pick prefers the world match');
  const again = pickComm({ source: 'planet', stage: 2, worldIndex: 4, heard: ['pl_pyre'] }, () => 0);
  ok(again.id !== 'pl_pyre', 'heard fragments are skipped when others exist');
  eq(pickComm({ source: 'console', stage: 1, sector: 1 }, () => 0.5).id, pickComm({ source: 'console', stage: 1, sector: 1 }, () => 0.5).id, 'pickComm is deterministic');
  ok(getComm('nope') === undefined, 'unknown comm id is undefined');
}

// ───────────────────────────── data shards ─────────────────────────────
section('shards');
{
  ok(SHARDS.length >= 40, `at least 40 shards (have ${SHARDS.length})`);
  const ids = new Set<string>();
  for (const s of SHARDS) {
    ok(!ids.has(s.id), `unique shard id ${s.id}`);
    ids.add(s.id);
    ok(s.title.length > 0 && s.title.length <= 36, `${s.id}: title length`);
    checkText(`${s.id} title`, s.title, { maxLines: 1 });
    ok(s.pages.length >= 1 && s.pages.length <= 3, `${s.id}: 1-3 pages`);
    s.pages.forEach((p, i) => checkText(`${s.id} p${i + 1}`, p));
    const t = s.pages.join(' ');
    if (s.stage < 2) ok(!/choir/i.test(t), `${s.id}: Choir named too early`);
    if (s.stage < 3) ok(!/\bwarden/i.test(t), `${s.id}: Warden named too early`);
  }
  for (const k of ['colonist', 'seeder', 'pathfinder', 'command'] as const) ok(SHARDS.filter((s) => s.kind === k).length >= 8, `kind ${k} has at least 8 shards`);
  for (const i of [0, 1, 2, 3] as const) {
    ok(SHARDS.filter((s) => s.clue === i).length === 1, `exactly one Pathfinder clue note ${i}`);
    eq(pathfinderClueShard(i).clue, i, `pathfinderClueShard(${i})`);
  }
  ok(SHARDS.filter((s) => s.kind === 'pathfinder').every((s) => /Day \d+|P-1|Team/.test(s.title + ' ' + s.pages.join(' '))), 'Pathfinder notes read like survey notes');
  const clueSectors = [0, 1, 2, 3].map((i) => pathfinderClueShard(i as 0 | 1 | 2 | 3).sector ?? -1);
  ok(clueSectors.every((s, i) => i === 0 || s >= clueSectors[i - 1]!), 'Pathfinder clue notes lead outward');
  ok(SHARDS.filter((s) => s.kind === 'command').every((s) => /RE:|TO:|FROM:|Signed|Memo|memo/i.test(s.title + ' ' + s.pages.join(' '))), 'Command memos read like memos');
  // picking
  const owned: string[] = [];
  const rng = seeded(9);
  for (let i = 0; i < 80; i++) {
    const s = pickShard(rng, 2, 4, owned);
    if (!s) break;
    ok(!owned.includes(s.id) && s.clue === undefined, 'pickShard never repeats or hands out clue notes');
    owned.push(s.id);
  }
  ok(owned.length === SHARDS.filter((s) => s.clue === undefined).length, 'pickShard eventually hands out every random shard');
  ok(pickShard(rng, 2, 4, owned) === null, 'pickShard returns null when everything is owned');
  ok(pickShard(() => 0, 2, 0, [])!.stage === 0, 'stage 0 picks are stage 0');
  ok(getShard('sd_choir')?.kind === 'seeder', 'getShard works');
  ok(getShard('zzz') === undefined, 'unknown shard is undefined');
}

// ───────────────────────────── hints ─────────────────────────────
section('hints');
{
  const abilityName = (id: string): string => (ABILITIES.find((a) => a.id === id)?.name ?? id).toLowerCase();
  for (const r of ROLES) {
    for (const ctx of HINT_CONTEXTS) {
      const list = HINTS[r][ctx];
      ok(!!list && list.length >= 1, `${r}/${ctx}: has a hint`);
      (list ?? []).forEach((t, i) => checkText(`hint ${r}/${ctx}#${i}`, t));
    }
    // gate hints are correct for the role (GATE_SOLUTIONS)
    for (const g of GATE_TYPES) {
      const text = HINTS[r][`gate_${g}`].join(' ').toLowerCase();
      const own = GATE_SOLUTIONS[g][r];
      if (own) ok(text.includes(abilityName(own)), `${r}/gate_${g}: names ${abilityName(own)}`);
      else ok(text.includes('{partner}') && text.includes('partner assist'), `${r}/gate_${g}: sends the player to Partner Assist (${r} has no solution)`);
      const partnerSolution = GATE_SOLUTIONS[g][PARTNER_ROLE[r]];
      ok(own !== undefined || partnerSolution !== undefined, `${r}/gate_${g}: someone can solve it`);
    }
    for (const ctx of ['engage', 'field', 'low_health', 'low_integrity', 'relay', 'tuning', 'guardian', 'reboot', 'role_objective'] as const) {
      ok(HINTS[r][ctx].length >= 1, `${r}/${ctx} present`);
    }
  }
  ok(/Rebuild the Lattice/.test(HINTS.engineer.role_objective.join(' ')), 'engineer objective hint');
  ok(/Pathfinder/.test(HINTS.scout.role_objective.join(' ')), 'scout objective hint');
  ok(/Understand the Hush/.test(HINTS.scientist.role_objective.join(' ')), 'scientist objective hint');
  ok(/Secure the Frontier/.test(HINTS.military.role_objective.join(' ')), 'military objective hint');
  ok(/Weather|Experiment/.test(HINTS.scientist.gate_hazard.join(' ') + HINTS.scientist.gate_chasm.join(' ')), 'scientist hints name robot abilities');
  eq(getHint('scout', 'engage', 0), HINTS.scout.engage[0]!, 'getHint returns the first variant');
  eq(getHint('scout', 'engage', 1), HINTS.scout.engage[1]!, 'getHint picks variants');
  eq(getHint('scout', 'engage', 5), HINTS.scout.engage[1]!, 'getHint wraps');
  eq(getHint('scout', 'engage', -1), HINTS.scout.engage[1]!, 'getHint wraps negatives');
  ok(getHint(null, 'engage').length > 0, 'getHint with no role never throws');
  ok(getHint('scout', 'nonsense' as never).length > 0, 'getHint with an unknown context never throws');
}

// ───────────────────────────── banter ─────────────────────────────
section('banter');
{
  const all = ROLES.flatMap((r) => BANTER[r]);
  ok(all.length >= 30, `at least 30 banter lines (have ${all.length})`);
  for (const r of ROLES) {
    ok(BANTER[r].length >= 9, `${r}: at least 9 lines`);
    for (const ctx of ['idle', 'engage', 'engage_win', 'hurt', 'gate', 'relay', 'ship', 'low_health', 'reboot', 'hushed', 'night'] as const) {
      ok(BANTER[r].some((b) => b.ctx === ctx && b.s === 'partner'), `${r}: Juno has a ${ctx} line`);
    }
    ok(BANTER[r].some((b) => b.s === 'partner_robot'), `${r}: Juno's robot has lines`);
    BANTER[r].forEach((b, i) => {
      checkText(`banter ${r}#${i}`, b.t);
      ok(!/\b(Rivet|Swift|Petri|Bastion|Patch|Zip|Beaker|Brick)\b/.test(b.t), `banter ${r}#${i}: never hard-code a robot name`);
    });
  }
  const texts = new Set(all.map((b) => b.t));
  eq(texts.size, all.length, 'banter lines are all different');
  eq(pickBanter('scout', 'gate', 0).ctx, 'gate', 'pickBanter returns the context');
  ok(pickBanter(null, 'gate').t.length > 0, 'pickBanter with no role never throws');
  ok(pickBanter('scout', 'gate', -7).t.length > 0, 'pickBanter wraps');
}

// ───────────────────────────── role cards and objectives ─────────────────────────────
section('role cards');
for (const r of ROLES) {
  const c = ROLE_CARDS[r];
  for (const k of ['role', 'robot', 'ability', 'tradeoff', 'objective', 'defaultName'] as const) ok(c[k].length > 0, `${r}.${k}`);
  ok(isAscii(JSON.stringify(c)), `${r}: ASCII only`);
  ok(c.brief.length === 3 && c.brief.every((b) => b.length <= 50), `${r}: brief fits the panel`);
  const o2 = ROLE_OBJECTIVES[r];
  ok(!/hush/i.test(o2.early.title + o2.early.text), `${r}: early objective does not name the Hush`);
  ok(!/choir/i.test(o2.early.title + o2.early.text + c.objective), `${r}: early objective does not name the Choir`);
}
eq(ROLE_CARDS.engineer.defaultName, 'Rivet', 'engineer default name');
eq(ROLE_OBJECTIVES.scientist.late.title, 'Understand the Hush', 'scientist late objective');
eq(ROLE_OBJECTIVES.engineer.late.title, 'Rebuild the Lattice', 'engineer late objective');

// ───────────────────────────── credits ─────────────────────────────
section('credits');
{
  const lines = creditsText();
  ok(CREDITS_TITLE === 'SIGNALFALL', 'credits title');
  for (const l of lines) ok(l.length <= 44 && isAscii(l), `credits line fits: "${l}"`);
  const text = lines.join('\n');
  ok(/SIGNALFALL team/.test(text), 'credits: game by the SIGNALFALL team');
  ok(/Prox/.test(text), 'credits: Prox is named');
  ok(CREDITS.some((s) => /brief/i.test(s.heading) && s.lines.includes('Prox')), 'credits: created from Prox\'s brief');
  ok((text.match(/\bProx\b/g) ?? []).length === 1, 'credits: Prox appears exactly once');
  ok(!/\b(Anthropic|Claude|OpenAI)\b/.test(text), 'credits: no other real names');
}

// ───────────────────────────── API behaviour ─────────────────────────────
section('api');
{
  const missing = getBeat('no_such_beat');
  ok(missing.length === 1 && isLine(missing[0]!) && JSON.stringify(missing[0]).includes('[missing: no_such_beat]'), 'missing beat gives a [missing: id] line');
  for (const r of ROLES) ok(junoMeetBeat(PARTNER_ROLE[r]) === BEATS[`juno_meet_${PARTNER_ROLE[r]}`], `junoMeetBeat for ${r}'s partner`);
  ok(commandLockBeat(0).length > 0 && commandLockBeat(7).length > 0 && commandLockBeat(-3).length > 0, 'command lock variants wrap');

  // runBeat plays lines in order, branches on the chosen index, handles cues, never throws on bad indices
  const heard: string[] = [];
  const cues: string[] = [];
  const keys: string[] = [];
  const io = (pick: number) => ({
    *say(l: Line) { heard.push(`${l.s}:${pagesOf(l.t).join('/')}`); },
    *choose(_p: string | null, o: string[]) { heard.push(`?${o.length}`); return pick; },
    cue(n: string, a?: string | number) { cues.push(`${n}:${a ?? ''}`); },
    onChoice(k: string, i: number) { keys.push(`${k}=${i}`); },
  });
  const drain = (g: Generator<unknown, void, unknown>): void => { for (;;) { const r = g.next(); if (r.done) return; } };
  const grad = getBeat('earth_graduation');
  drain(runBeat(grad, io(1)));
  ok(heard.length > 8 && heard.some((h) => h.startsWith('?3')), 'runBeat plays the graduation and the salute choice');
  ok(cues.includes('sfx:applause'), 'runBeat passes cues to the scene');
  ok(keys.includes('grad_salute=1'), 'runBeat reports the choice key');
  heard.length = 0;
  drain(runBeat(grad, io(99)));
  ok(heard.length > 8, 'runBeat survives an out-of-range choice');
  heard.length = 0;
  drain(runBeat(grad, io(-4)));
  ok(heard.length > 8, 'runBeat survives a negative choice');
  const bare = { *say(_l: Line) { /* ignore */ }, *choose() { return 0; } };
  drain(runBeat(getBeat('finale_choice'), bare));
  ok(true, 'runBeat works without cue handling');
  // the finale branches carry ending cues
  const endings = new Set<string>();
  const endIo = (pick: number) => ({ *say(_l: Line) { /* skip */ }, *choose() { return pick; }, cue(n: string, a?: string | number) { if (n === 'ending') endings.add(String(a)); } });
  drain(runBeat(getBeat('finale_choice'), endIo(0)));
  drain(runBeat(getBeat('finale_choice'), endIo(1)));
  drain(runBeat(getBeat('finale_choice_locked'), endIo(1)));
  ok(endings.has('silence') && endings.has('share') && endings.has('cancel'), 'finale branches emit ending cues (silence, share, cancel)');
}

// ───────────────────────────── counts at a glance ─────────────────────────────
section('totals');
{
  let lines = 0;
  for (const b of Object.values(BEATS)) lines += beatLines(b).length;
  console.log(`  ${Object.keys(BEATS).length} beats, ${lines} spoken lines, ${COMMS.length} comm fragments, ${SHARDS.length} shards, ${NOVA_CROWD.length} Nova one-liners, ${ROLES.flatMap((r) => BANTER[r]).length} banter lines`);
  ok(lines >= 350, `at least 350 authored lines in beats (have ${lines})`);
}

done('story');
