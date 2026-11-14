// Engine demo install: placeholder art, speakers, text vars, two scenes, debug namespace.

import type { Engine } from '../engine';
import { createDemoArt } from './art';
import { HangarScene } from './hangar';
import { PlazaScene } from './plaza';
import { demoState } from './state';

export function installDemo(engine: Engine): void {
  engine.setArt(createDemoArt());
  engine.registerSpeaker('okafor', {
    name: 'Okafor',
    character: { skin: 3, hairStyle: 'buzz', hairColor: '#1b1410', outfit: 'officer', outfitColor: '#556b2f', accentColor: '#ffb85c', accessory: 'beard' },
    voice: 'low',
    pitch: 0.9,
    color: '#b8c77a',
  });
  engine.setTextVars(() => ({ player: demoState.name, robot: 'Pixel', partner: 'Juno' }));
  engine.setStateProvider(() => demoState);
  engine.register('demo_plaza', (e) => new PlazaScene(e));
  engine.register('demo_hangar', (e) => new HangarScene(e));
  engine.registerDebug('demo', {
    state: () => demoState,
    gpu: () => engine.renderer.stats(),
  });
}
