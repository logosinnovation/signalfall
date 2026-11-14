// The relay climax: SIGNAL TUNING -> REBOOT DEFENSE -> RESTORED. One code path for play and tests:
// restoreRelay(scene, { skipTuning, skipDefense }) — in fast mode (tests) both skips default on, so the whole climax
// runs inside one cutscene and the scripted playthrough can pump it to the end. The RESTORED sequence writes the
// state first (restored worlds, stats, role objective, lighthouses, phases, rewards), then plays the show: a beam of
// light into the sky, the jingle, the comm clearing into a transmission beat, colonists celebrating.

import { banner, camFollow, camZoom, flash, jingle, say, sfx, shake, type Co } from '../../engine';
import type { Role } from '../../contracts/state';
import { LIGHTHOUSES, WORLD } from '../../systems/galaxy';
import {
  commStage, getBeat, getHint, lighthouseBeat, pickComm, roleBeat,
} from '../../data/story';
import { addItem, addRobotXp, addScrap, emitChange, gs, isFlag, log, setFlag } from '../../game';
import { recordComm } from '../../game/ext/ship';
import { bankLedger, bumpRoleObjective, restoreRewards } from './mission';
import { CELEBRATE, dollSpeaker, playBeat } from './beats';
import { runTuning } from './tuning';
import { lootText } from './pois';
import { Defense, defenseOpts } from './defense';
import { lighthouseSpot } from './layouts';
import type { PlanetScene } from './scene';

export interface RestoreOpts {
  skipTuning?: boolean;
  skipDefense?: boolean;
}

const TUNE_FAILS = 'planet.tuneFails';

/** The relay interactable. */
export function* relayInteract(sc: PlanetScene): Co {
  if (sc.restored) {
    yield* say('robot', `Carrier steady. ${sc.world.name} is talking again.`);
    return;
  }
  if (sc.defense) {
    yield* say('robot', 'Reboot in progress. Keep the machines off the tower!');
    return;
  }
  yield* restoreRelay(sc, {});
}

/** Run the climax from the relay console. In fast mode tuning and defense are skipped unless told otherwise. */
export function* restoreRelay(sc: PlanetScene, o: RestoreOpts): Co {
  if (sc.restored || sc.climaxRunning) return;
  const fast = sc.engine.fast;
  const skipTuning = o.skipTuning ?? fast;
  const skipDefense = o.skipDefense ?? fast;
  sc.climaxRunning = true;
  const R = sc.layout.relay;
  const role: Role = gs().player.role ?? 'engineer';
  try {
    yield* sc.look(R.x, R.z + 1.5, 0.9);
    if (!fast) yield* camZoom(0.85, 0.6);
    if (!isFlag(`world_${sc.worldIndex}_relay_seen`)) {
      setFlag(`world_${sc.worldIndex}_relay_seen`);
      yield* say(null, 'The relay console flickers. Its carrier wave is a flat line, broken by bursts of static.');
      yield* say('robot', getHint(gs().robot.role ?? role, 'tuning', sc.worldIndex));
      if (sc.halcyon) yield* sc.halcyon.beforeTuning();
    }
    // ── SIGNAL TUNING ──
    if (!skipTuning) {
      const fails = (gs().ext[TUNE_FAILS] as Record<string, number> | undefined) ?? {};
      sfx('relay_tune');
      const res = yield* runTuning({
        seed: sc.world.seed + (fails[sc.worldIndex] ?? 0) * 31, difficulty: sc.isHalcyon ? 1 : sc.world.difficulty, role,
        subtitle: `${sc.world.name} relay • ${sc.world.designation}`, attempts: fails[sc.worldIndex] ?? 0,
      });
      fails[sc.worldIndex] = res.attempts;
      gs().ext[TUNE_FAILS] = fails;
      if (!res.ok) {
        if (!fast) yield* camZoom(1, 0.4);
        yield* say('robot', 'Carrier still drifting. Whenever you are ready, Specialist.');
        if (sc.player) yield* camFollow(sc.player, 0.5);
        return;
      }
    }
    sfx('relay_lock');
    yield* flash('#6fe6ff', 0.25);
    yield* shake(0.12, 0.4);
    sc.relayFx.lightBase();
    sc.particles.burst('sparkles', R.x, 2.5, R.z, 30, { radius: 1.2, color: '#6fe6ff' });
    if (!fast) yield* camZoom(1, 0.4);
    // ── REBOOT DEFENSE ──
    if (!skipDefense && sc.combat) {
      yield* say('robot', getHint(gs().robot.role ?? role, 'reboot_defense', sc.worldIndex));
      if (sc.halcyon) yield* sc.halcyon.beforeDefense();
      sc.defense = new Defense(sc, sc.combat, sc.layout, defenseOpts(sc.world.difficulty, sc.isHalcyon), sc.world.seed);
      sc.ui.toast('Defend the relay while it reboots!', 'i_relay');
      sc.setMissionObjective();
      if (sc.player) yield* camFollow(sc.player, 0.5);
      return; // the scene ticks the defense; finishDefense runs when the ring is full
    }
    yield* restoredSequence(sc);
  } finally {
    if (!sc.defense) sc.climaxRunning = false;
  }
}

/** Called by the scene when the defense ring fills. */
export function* finishDefense(sc: PlanetScene, d: Defense): Co {
  // the machines that converged on the tower stand down
  for (const e of sc.combat?.enemies ?? []) {
    if (e.state === 'gone') continue;
    sc.particles.burst('sparkles', e.actor.x, 0.8, e.actor.z, 10, { radius: 0.4, color: '#6fe6ff' });
  }
  void d;
  yield* restoredSequence(sc);
  sc.climaxRunning = false;
}

/** The world's thanks speaker (inline, paper-doll portrait when a colonist exists). */
function storySpeaker(sc: PlanetScene): ReturnType<typeof dollSpeaker> | string {
  const c = sc.layout.colonists[0];
  const st = sc.storyline;
  if (c && st.speaker.kind === 'human') return dollSpeaker(st.speaker.name, c.character, 'default', 1, '#ffe2a8');
  return { name: st.speaker.name, portrait: st.speaker.kind === 'robot' ? 'p_robot_engineer_alt' : 'p_crew_a', voice: st.speaker.kind === 'robot' ? 'robot' : 'default' };
}

/** Apply every state change of a restored relay (idempotent per world). Returns the triangulation flag. */
export function applyRestoreState(sc: PlanetScene): { triangulated: boolean; rewards: ReturnType<typeof restoreRewards> } {
  const s = gs();
  const w = sc.worldIndex;
  sc.restored = true;
  const first = !s.galaxy.restored.includes(w);
  if (first) s.galaxy.restored.push(w);
  const rewards = restoreRewards({ seed: sc.world.seed, difficulty: sc.world.difficulty });
  let triangulated = false;
  if (first) {
    s.stats.relaysRestored++;
    if (s.player.role === 'engineer') bumpRoleObjective(1, 'Relays restored');
    bankLedger();
    addScrap(rewards.scrap);
    for (const [id, n] of Object.entries(rewards.items)) addItem(id, n, { silent: true });
    sc.ui.toast(`Relay rewards: ${lootText({ scrap: rewards.scrap, ...rewards.items })}`, 'i_relay', 5);
    addRobotXp(sc.isHalcyon ? 80 : 60 + sc.world.difficulty * 25);
    log('mission', `Restored the ${sc.world.name} relay.`);
    if (LIGHTHOUSES.includes(w) && !s.story.lighthousesRestored.includes(w)) {
      s.story.lighthousesRestored.push(w);
      log('story', `Lighthouse ${sc.world.name} is shining again (${s.story.lighthousesRestored.length} of 5).`);
      if (s.story.lighthousesRestored.length >= 3 && !isFlag('triangulated')) {
        setFlag('triangulated');
        s.story.phase = 3;
        s.story.chapter = 'the_source';
        triangulated = true;
        log('story', 'Three Lighthouse bearings cross at one point: Cantor\'s Deep, in The Quiet.');
      }
    }
    if (w === WORLD.HALCYON) {
      setFlag('relay_halcyon');
      if (s.story.phase < 2) s.story.phase = 2;
      s.story.chapter = 'free_navigation';
      s.galaxy.navLocked = false;
      s.galaxy.assigned = null;
      log('story', 'Restored the Halcyon relay. Command granted Free Navigation.');
    }
    emitChange();
  }
  return { triangulated, rewards };
}

/** RESTORED: state first, then the beam, the jingle and the transmission. */
export function* restoredSequence(sc: PlanetScene): Co {
  const fast = sc.engine.fast;
  const { triangulated } = applyRestoreState(sc);
  sc.setMissionObjective();
  const R = sc.layout.relay;
  const s = gs();
  // the hushed machines stand down as the carrier comes back
  for (const e of sc.combat?.enemies ?? []) if (e.state !== 'gone') sc.particles.burst('sparkles', e.actor.x, 0.8, e.actor.z, 12, { radius: 0.4, color: '#6fe6ff' });
  sc.combat?.clearEnemies();
  // ── the beam ──
  yield* sc.look(R.x, R.z + 1, 0.7);
  if (!fast) yield* camZoom(1.25, 0.8);
  sc.relayFx.startPulse();
  yield* sc.relayFx.beamUp();
  yield* flash('#ffffff', 0.45);
  yield* shake(0.35, 0.9);
  yield* jingle('relay_restored');
  sc.relayFx.settleBeam();
  if (sc.keeper) {
    const ls = lighthouseSpot(sc.layout);
    if (ls) sc.lightLamp(ls, sc.keeper);
  }
  yield* banner('Signal restored', `${sc.world.name} relay online`, { wait: !fast });
  if (!fast) yield* camZoom(1, 0.6);
  // colonists celebrate
  celebrate(sc);
  // ── the transmission ──
  if (sc.isHalcyon) {
    yield* playBeat(getBeat('halcyon_restore'));
    yield* playBeat(getBeat('halcyon_after_restore'));
    yield* playBeat(getBeat('halcyon_command_grants'));
  } else if (sc.keeper) {
    yield* playBeat(lighthouseBeat(sc.keeper.key, 'restore'), { speakers: sc.keeperSpeakers() });
  } else {
    sfx('radio_chatter');
    if (sc.world.population.humans > 0 || sc.storyline.speaker.kind === 'robot') yield* say(storySpeaker(sc), sc.storyline.lines.thanks);
    const heard = (s.ext['planet.commsHeard'] as string[] | undefined) ?? [];
    const stage = commStage({ halcyonRestored: s.galaxy.restored.includes(WORLD.HALCYON), lighthouses: s.story.lighthousesRestored.length, inQuiet: sc.world.sector === 4, atCantor: false });
    let h = (sc.world.seed >>> 0) || 1;
    const c = pickComm({ source: 'planet', stage, sector: sc.world.sector, worldIndex: sc.worldIndex, heard }, () => {
      h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
      return (h % 10000) / 10000;
    });
    if (!heard.includes(c.id)) heard.push(c.id);
    s.ext['planet.commsHeard'] = heard;
    sfx('static_burst');
    yield* say('comms', c.pages);
    recordComm(c.id); // the ship's Comms console lists it
    log('comm', c.pages.join(' '));
    yield* say('robot', 'Relay stable. The network is one voice louder.');
  }
  if (triangulated) {
    yield* say(null, 'Your comm crackles. CORA, from orbit: three Lighthouse bearings just crossed on the bridge plot.');
    yield* playBeat(getBeat('triangulation'));
    yield* playBeat(roleBeat('triangulation_robot', s.player.role));
  }
  sc.setMissionObjective();
  if (sc.player) yield* camFollow(sc.player, 0.6);
  sc.save();
}

function celebrate(sc: PlanetScene): void {
  if (!sc.colonistActors.length) return;
  sfx('crowd_cheer');
  sc.colonistActors.forEach((a, i) => {
    a.play('wave_down', { then: 'auto' });
    sc.particles.burst('sparkles', a.x, 1.4, a.z, 8, { radius: 0.4, color: i % 2 ? '#ffb85c' : '#a6e07a' });
    a.data.celebrate = CELEBRATE[i % CELEBRATE.length];
  });
}
