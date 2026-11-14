// Nova's named cast and the prologue beats: the Phoenix touchdown, Okafor's suit issue (the look changes, the
// helmet snaps on in the airlock), and the stable interactables the autoplay uses (talk:okafor, talk:wren,
// talk:lin, talk:sato, talk:gizmo, talk:guard, hall_screen, stationx_door). Talks for the hub live in depart.ts.

import { banner, camFollow, camPan, say, shake, walkTo, type Co } from '@/engine';
import { getBeat } from '@/data/story';
import { emitChange, gs, isFlag, log, setFlag, setObjective, sfxSafe, syncHelmet } from '@/game';
import { playBeat } from './kit';
import { P } from './map';
import { talkGizmo, talkGuard, talkLin, talkSato, talkWren, telescope, restBunk, hallScreen, enterStationX } from './talks';
import { hubOkafor } from './hub';
import type { NovaScene } from './index';

const fastS = (sc: NovaScene, s: number): number => (sc.engine.fast ? 0 : s);

export function setupCast(sc: NovaScene): void {
  const hub = sc.mode === 'hub';
  const ok = hub ? P.okaforHub : P.okafor;
  sc.addProp({ type: 'billboard', id: 'phoenix', x: P.phoenix.x, z: P.phoenix.z, sprite: 'prop_shuttle_phoenix', radius: 1.6 });
  sc.addNpc({ id: 'okafor', sprite: 'npc_okafor', x: ok.x, z: ok.z, facing: 'down', name: 'Okafor', nameColor: '#b8c77a', behavior: { type: 'idle', facing: 'down' }, talk: () => talkOkafor(sc) });
  sc.addNpc({ id: 'wren', sprite: 'npc_wren', x: P.wren.x, z: P.wren.z, facing: 'up', name: 'Wren', nameColor: '#6fe6ff', behavior: { type: 'idle', facing: 'up' }, talk: () => talkWren(sc) });
  sc.addNpc({ id: 'lin', sprite: 'npc_lin', x: P.lin.x, z: P.lin.z, facing: 'down', name: 'Chef Lin', nameColor: '#ffb35c', behavior: { type: 'wander', radius: 1.2, pause: [2, 5] }, talk: () => talkLin(sc) });
  sc.addNpc({ id: 'sato', sprite: 'npc_sato', x: P.sato.x, z: P.sato.z, facing: 'down', name: 'Dr. Sato', nameColor: '#7dff9a', behavior: { type: 'wander', radius: 1.4, pause: [2, 5] }, talk: () => talkSato(sc) });
  sc.addNpc({ id: 'gizmo', sprite: 'npc_gizmo', x: P.gizmo.x, z: P.gizmo.z, facing: 'down', name: 'Gizmo', nameColor: '#ff8a3d', behavior: { type: 'wander', radius: 1.5, pause: [1.5, 4] }, talk: () => talkGizmo(sc) });
  sc.addNpc({ id: 'guard', sprite: 'npc_guard', x: P.guardGate.x, z: P.guardGate.z, facing: 'left', name: 'Guard', behavior: { type: 'idle', facing: 'left' }, talk: () => talkGuard(sc) });
  sc.addInteractable({ id: 'hall_screen', x: 17.6, z: 22.9, radius: 1.3, label: 'Arrivals board', handler: () => hallScreen(sc) });
  sc.addInteractable({ id: 'telescope', x: P.telescope.x, z: P.telescope.z, radius: 1.4, label: 'Look through the telescope', handler: () => telescope(sc) });
  sc.addInteractable({ id: 'quarters_bunk', x: P.quarters.x, z: 23.6, radius: 1.3, label: 'Rest on a bunk', enabled: () => sc.mode === 'prologue' && isFlag('suit_issued') && !isFlag('alarm'), handler: () => restBunk(sc) });
  sc.addInteractable({ id: 'stationx_door', x: P.sxDoor.x, z: P.sxDoor.z, radius: 1.5, label: 'Enter Station X', enabled: () => sc.mode !== 'hub', handler: () => enterStationX(sc) });
  // the airlock stays sealed until Okafor suits you up
  sc.addTrigger({ id: 'airlock_gate', rect: [21.2, 24.6, 22.2, 27.2], cutscene: true, onEnter: () => airlockGate(sc) });
}

function* airlockGate(sc: NovaScene): Co {
  if (isFlag('suit_issued') || sc.mode !== 'prologue') return;
  const p = sc.player!;
  sc.actor('okafor')?.face(p);
  yield* say('okafor', 'Not past my airlock in a cadet uniform, Specialist. Over here. Suit first.');
  yield* walkTo(p, P.okafor.x - 0.6, P.okafor.z + 1.0, { timeout: fastS(sc, 2) });
}

export function* arrival(sc: NovaScene, cinematic: boolean): Co {
  const p = sc.player!;
  if (!cinematic) {
    setObjective('Find Quartermaster {c:olive}Okafor{/c} in the Arrival Hall', { scene: 'nova', x: P.okafor.x, z: P.okafor.z });
    return;
  }
  setFlag('nova_banner');
  setObjective('Step off {c:amber}The Phoenix{/c}');
  // the Phoenix settles on the pad: camera on the ship, a thud, dust
  sc.teleportPlayer(P.padSpawn.x, P.padSpawn.z, 'right');
  sc.snapParty();
  p.hide();
  sc.robot?.hide();
  sc.camera.follow = null;
  sc.camera.lookAt(P.phoenix.x + 1, P.phoenix.z - 1, true);
  sfxSafe('landing');
  yield fastS(sc, 0.6);
  yield* shake(0.22, 0.6);
  sc.particles.burst('smoke', P.phoenix.x, 0.3, P.phoenix.z + 0.6, 26, { radius: 2.2, color: '#c9c3d6' });
  sc.particles.burst('dust', P.phoenix.x, 0.2, P.phoenix.z + 0.6, 30, { radius: 3 });
  yield fastS(sc, 0.8);
  sc.pa.push('BASE PA', 'Welcome to Nova Galactica. Base time fourteen hundred. Arrivals to the hall, please.');
  // a slow pan across the compound to the Arrival Hall
  yield* camPan(16, 22, fastS(sc, 2.4));
  yield* banner('Nova Galactica', 'Moon base • Arrivals', { wait: !sc.engine.fast });
  yield* camPan(P.padSpawn.x, P.padSpawn.z, fastS(sc, 1.2));
  sfxSafe('door_open');
  p.show();
  sc.robot?.show();
  sc.particles.burst('sparkles', p.x, 0.8, p.z, 10, { radius: 0.6 });
  yield* camFollow(p, fastS(sc, 0.4));
  yield* playBeat(sc, getBeat(`nova_robot_${gs().player.role ?? 'engineer'}`).slice(0, 1));
  // up the jetway into the hall
  yield* walkTo(p, P.hallJetway.x - 1.6, P.hallJetway.z, { timeout: fastS(sc, 4) });
  yield* walkTo(p, P.hallJetway.x + 1.2, P.hallJetway.z, { timeout: fastS(sc, 2) });
  if (Math.hypot(p.x - P.hallJetway.x, p.z - P.hallJetway.z) > 2.5) sc.teleportPlayer(P.hallJetway.x + 1, P.hallJetway.z, 'right');
  sc.snapParty();
  syncHelmet(sc.engine);
  setObjective('Find Quartermaster {c:olive}Okafor{/c} in the Arrival Hall', { scene: 'nova', x: P.okafor.x, z: P.okafor.z });
}

export function* talkOkafor(sc: NovaScene): Co {
  if (sc.mode === 'hub') return yield* hubOkafor(sc);
  if (isFlag('suit_issued') && isFlag('alarm')) return yield* say('okafor', 'You heard the siren. Station X, east compound, through the checkpoint. Suit sealed. Go.');
  if (isFlag('suit_issued')) return yield* playBeat(sc, getBeat('nova_okafor_again'));
  yield* suitIssue(sc);
}

/** Okafor issues the suit: the look changes on the helmet cue; the scene ends in the airlock with the helmet on. */
export function* suitIssue(sc: NovaScene): Co {
  const p = sc.player!;
  const s = gs();
  if (Math.hypot(p.x - P.okafor.x, p.z - P.okafor.z) > 1.6) {
    yield* walkTo(p, P.okafor.x - 0.4, P.okafor.z + 1.1, { timeout: fastS(sc, 3) });
    p.face('up');
  }
  sc.actor('okafor')?.face(p);
  const apply = (): void => {
    if (isFlag('suit_issued')) return;
    s.player.outfit = 'suit';
    s.player.suit.issued = true;
    setFlag('suit_issued');
    emitChange();
    sc.refreshLook(true);
    syncHelmet(sc.engine, false);
    sc.particles.burst('sparkles', p.x, 1, p.z, 22, { radius: 0.6 });
    log('story', 'Okafor issued a surface suit at Nova Galactica.');
  };
  yield* playBeat(sc, getBeat('nova_suit_issue'), (name, arg) => {
    if (name === 'sfx' && arg === 'helmet_on') {
      sfxSafe('airlock_cycle');
      apply();
      return true;
    }
    return undefined;
  });
  apply();
  yield* playBeat(sc, getBeat(`nova_robot_${s.player.role ?? 'engineer'}`).slice(1));
  // through the airlock: the door opens, the party steps out, the helmet seals
  sc.openDoor('airlock');
  sfxSafe('airlock_cycle');
  yield* walkTo(p, P.airlockIn.x, P.airlockIn.z, { timeout: fastS(sc, 2.5) });
  yield* walkTo(p, P.airlockOut.x, P.airlockOut.z, { timeout: fastS(sc, 2) });
  if (Math.hypot(p.x - P.airlockOut.x, p.z - P.airlockOut.z) > 0.8) sc.teleportPlayer(P.airlockOut.x, P.airlockOut.z, 'right');
  sc.snapParty();
  syncHelmet(sc.engine, false);
  setObjective('Explore Nova Galactica. Base time {c:amber}14:00{/c}. You will be called.');
}
