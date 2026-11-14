// Silent AudioAPI stub so the engine runs without src/audio. Records the last requests for debugging.

import type { AudioAPI } from '../../contracts/audio';

export interface SilentAudio extends AudioAPI {
  /** Last few calls, newest last (debug aid). */
  readonly log: string[];
}

export function createSilentAudio(): SilentAudio {
  let unlocked = false;
  const log: string[] = [];
  const rec = (s: string) => {
    log.push(s);
    if (log.length > 50) log.shift();
  };
  return {
    log,
    unlock() {
      unlocked = true;
    },
    get unlocked() {
      return unlocked;
    },
    playMusic(id) {
      rec(`music:${id}`);
    },
    stopMusic() {
      rec('music:stop');
    },
    setIntensity() {},
    jingle(id) {
      rec(`jingle:${id}`);
    },
    sfx(id) {
      rec(`sfx:${id}`);
    },
    ambience(id) {
      rec(`ambience:${id}`);
    },
    voice() {},
    setVolumes() {},
    setMuffle() {},
    update() {},
  };
}
