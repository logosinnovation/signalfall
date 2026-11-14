// SIGNALFALL boot: createEngine -> art -> audio -> game layer -> every scene -> title.
// Dev URL params: ?scene=<id> (cheat setup for that scene, then warp), ?role=<role>, ?demo (the engine demo).

import { createEngine, type Engine } from './engine';
import { installDemo } from './engine/demo';
import { art } from './art';
import { createAudio } from './audio';
import { applyChapter, CHAPTERS, installGame, syncHelmet } from './game';
import { ROLES, type Role } from './contracts/state';
import { install as installTitle } from './scenes/title';
import { install as installNewGame } from './scenes/newgame';
import { install as installEarth } from './scenes/earth';
import { install as installPhoenix } from './scenes/phoenix';
import { install as installNova } from './scenes/nova';
import { install as installStationX } from './scenes/stationx';
import { install as installShip } from './scenes/ship';
import { install as installGalaxy } from './scenes/galaxy';
import { install as installPlanet } from './scenes/planet';
import { install as installShipCombat } from './scenes/shipcombat';
import { install as installTravel } from './scenes/travel';
import { install as installFinale } from './scenes/finale';
import { install as installEnding } from './scenes/ending';
import { install as installUI } from './ui';

const SCENES: readonly ((e: Engine) => void)[] = [
  installTitle, installNewGame, installEarth, installPhoenix, installNova, installStationX, installShip, installGalaxy, installPlanet,
  installShipCombat, installTravel, installFinale, installEnding,
];

function boot(): void {
  const root = document.getElementById('game');
  if (!root) throw new Error('#game root element missing');
  const params = new URLSearchParams(window.location.search);
  const engine = createEngine({ root });

  if (params.has('demo')) {
    // the engine demo replaces art, speakers and the state provider: keep it exclusive
    installDemo(engine);
    engine.goto('demo_plaza', undefined, 'fade');
    return;
  }

  engine.setArt(art);
  engine.setAudio(createAudio());
  installGame(engine);
  for (const install of SCENES) install(engine);
  installUI(engine);

  const scene = params.get('scene');
  const roleParam = params.get('role') as Role | null;
  const role: Role = roleParam && ROLES.includes(roleParam) ? roleParam : 'engineer';
  if (scene && engine.scenes.has(scene)) {
    if ((CHAPTERS as readonly string[]).includes(scene)) applyChapter(scene, role);
    engine.goto(scene, { dev: true }, 'none');
    engine.events.once('scene:enter', () => syncHelmet(engine, true));
  } else {
    if (scene) console.warn(`[boot] unknown ?scene=${scene}; starting at the title`);
    engine.goto('title', undefined, 'fade');
  }
}

boot();
