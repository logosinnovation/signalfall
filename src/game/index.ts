// Game layer barrel + installGame(engine). See src/game/README.md.

import type { Engine } from '../engine';
import { useFullStorage } from './saves';
import { autosave, bindEngine, GAMEPLAY_SCENES, gs, isFlag, onStateChange, showObjective, textVars } from './game';
import { recordComm } from './ext/ship';
import { refreshDynamicSpeakers, registerCast } from './cast';
import { installHelmet } from './actors';
import { installDebug } from './debug';

export * from './game';
export { dropsText, handoverText, sessionOnly, slotProblem, stuckText, type AnySlot, type Handover, type SlotInfo } from './saves';
export * from './look';
export * from './hud';
export { GameScene, type PartyOpts } from './scene';
export { spawnPlayer, spawnRobot, spawnPartner, refreshPlayerSprite, syncHelmet, type PartnerPair } from './actors';
export { registerCast, refreshDynamicSpeakers, npcLook, SPEAKER_IDS, type SpeakerId } from './cast';
export { applyChapter, setRole, CHAPTERS, type ChapterId } from './chapters';
export { signalLost, signalLostActive, type SignalLostReason, type SignalLostWake } from './signal';
export { relayGuardianBase } from './bosses';
export { FIELD_USES, fieldUse, type FieldUse, type FieldEffect } from './field';

let installed = false;

/** Install the game layer on the engine: state provider, text vars, speakers, helmet, autosave, debug. */
export function installGame(engine: Engine): void {
  if (installed) return;
  installed = true;
  bindEngine(engine);
  useFullStorage(engine.save);
  engine.setStateProvider(() => gs());
  engine.setTextVars(() => textVars());
  registerCast(engine);
  onStateChange(() => refreshDynamicSpeakers(engine));
  installHelmet(engine);
  engine.events.on('scene:enter', (ev: unknown) => {
    const id = (ev as { id?: string })?.id ?? '';
    const params = (ev as { params?: { noAutosave?: boolean; dev?: boolean } })?.params;
    refreshDynamicSpeakers(engine);
    if (!GAMEPLAY_SCENES.includes(id)) return;
    // the Halcyon distress fragment (Nova's alarm PA, the Station X briefing) belongs in the ship's Comms log;
    // those scenes play it inline, so record it here until they call recordComm themselves (idempotent)
    if (isFlag('alarm') || isFlag('briefed')) recordComm('sx_0a');
    const s = gs();
    if (s.location.scene !== id) s.location = { scene: id };
    showObjective();
    if (!params?.noAutosave && !params?.dev) autosave();
  });
  // playtime (sim seconds while in a gameplay scene; the pause menu stops the clock)
  engine.run(
    (function* () {
      for (;;) {
        yield null;
        if (GAMEPLAY_SCENES.includes(engine.scenes.id) && !engine.ui.has('pause')) gs().playtimeSec += 1 / 60;
      }
    })(),
    'playtime',
  );
  installDebug(engine);
}
