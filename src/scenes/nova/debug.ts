// window.__game.nova: test helpers for Nova Galactica and Station X.
//  skipToAlarm()  set the base clock to 17:59:59 (the alarm fires on the next sim second of free roam)
//  issueSuit()    give the suit now (no cutscene) and put the party outside the airlock
//  toStationX()   set the alarm and enter Station X
//  hub()          go to the Phase 2+ hub (phase raised to 2 when lower, nav unlocked)
//  board()        after the briefing: Hangar Nine boarding (nova departure)
//  state()        { mode, clock, flags } summary

import type { Engine, WorldScene } from '@/engine';
import { emitChange, gs, isFlag, setFlag, syncHelmet } from '@/game';
import { recordComm } from '@/game/ext/ship';
import { P } from './map';
import type { NovaScene } from './index';

export function registerNovaDebug(engine: Engine): void {
  const nova = (): NovaScene | null => (engine.scenes.id === 'nova' ? (engine.current as unknown as NovaScene) : null);
  const api = {
    skipToAlarm: () => {
      const s = gs();
      if (!isFlag('suit_issued')) api.issueSuit();
      s.clock.day = 1;
      s.clock.minutes = 18 * 60 - 1;
      const sc = nova();
      if (sc) sc.clockAcc = 0.99;
      return true;
    },
    issueSuit: () => {
      const s = gs();
      s.player.outfit = 'suit';
      s.player.suit.issued = true;
      setFlag('suit_issued');
      emitChange();
      const sc = nova();
      if (sc && sc.mode === 'prologue') {
        sc.openDoor('airlock');
        sc.teleportPlayer(P.airlockOut.x, P.airlockOut.z, 'right');
        sc.snapParty();
        sc.refreshLook(false);
      }
      syncHelmet(engine);
      return true;
    },
    toStationX: () => {
      api.issueSuit();
      setFlag('alarm');
      recordComm('sx_0a');
      gs().clock.minutes = Math.max(gs().clock.minutes, 18 * 60);
      engine.goto('stationx', { dev: true }, 'none');
      return true;
    },
    hub: () => {
      const s = gs();
      if (s.story.phase < 2) {
        s.story.phase = 2;
        s.galaxy.navLocked = false;
      }
      engine.goto('nova', { hub: true, dev: true }, 'none');
      return true;
    },
    board: () => {
      setFlag('briefed');
      gs().partner.assigned = true;
      engine.goto('nova', { spawn: 'hangar', dev: true }, 'none');
      return true;
    },
    state: () => {
      const sc = nova() as (NovaScene & WorldScene) | null;
      return { scene: engine.scenes.id, mode: sc?.mode ?? null, clock: gs().clock.minutes, alarm: isFlag('alarm'), suit: isFlag('suit_issued'), seated: isFlag('seated'), briefed: isFlag('briefed'), helmet: gs().player.helmet };
    },
  };
  engine.registerDebug('nova', api);
}
