// Points of interest on a planet: supply caches (loot by difficulty), wrecks (salvage, sometimes a data shard),
// Choir fragments (a scan beat; Scientists analyze them for their objective; everyone collects them), hushed nests
// (power the cradle down once its guards are out), role-clue sites (Scout Pathfinder tracks, Scientist Hush samples,
// Engineer schematics, Military distress markers), colonists (worried before the relay, thanks after, hints) and the
// market at a restored colony (openShop). Loot goes to the unbanked mission ledger.

import { jingle, say, sfx, type Co, type SpeakerDef } from '../../engine';
import { ITEMS } from '../../contracts/gameplay';
import { getHint, HALCYON_COLONISTS, pathfinderClueShard, pickShard, type Shard } from '../../data/story';
import { pathfinderClues } from '../../systems/galaxy';
import type { PlanetPoi } from '../../systems/planetgen';
import { addItem, gs, isFlag, log, setFlag } from '../../game';
import { recordShard } from '../../game/ext/ship';
import { openShop } from '../../ui';
import {
  ANALYZE_FRAGMENT, ANALYZE_SAMPLE, CLUE_OTHER, FIRST_FRAGMENT, MORE_FRAGMENT, NEST_DOWN, TRADE_HELLO, dollSpeaker, playBeat,
} from './beats';
import { bumpRoleObjective, isTaken, ledgerAdd, markTaken } from './mission';
import type { PlanetScene } from './scene';

export function setupPois(sc: PlanetScene): void {
  const w = sc.worldIndex;
  for (const p of sc.layout.pois) {
    switch (p.kind) {
      case 'cache':
        if (isTaken(w, p.id)) break;
        cache(sc, p);
        break;
      case 'wreck':
        wreck(sc, p);
        break;
      case 'fragment':
        if (isTaken(w, p.id)) break;
        fragment(sc, p);
        break;
      case 'nest':
        nest(sc, p);
        break;
      case 'clue':
        clue(sc, p);
        break;
      case 'colony':
        market(sc, p);
        break;
      default:
        break;
    }
  }
  colonists(sc);
}

// ───────────────────────────── caches ─────────────────────────────
function cache(sc: PlanetScene, p: PlanetPoi): void {
  const obj = sc.addProp({ type: 'billboard', x: p.x, z: p.z, sprite: 'prop_cache', radius: 0.4 });
  sc.addInteractable({
    id: `poi:${p.id}`, x: p.x, z: p.z + 0.6, radius: 1.4, label: 'Open the supply cache',
    handler: () => (function* (): Co {
      sc.removeInteractable(`poi:${p.id}`);
      markTaken(sc.worldIndex, p.id);
      sfx('door_open');
      sc.player?.play(null);
      yield 0.2;
      sc.particles.burst('sparkles', p.x, 0.8, p.z, 18, { radius: 0.5, color: '#ffb85c' });
      sc.removeProp(obj);
      // cache collision box stays (the case is opened, not gone); swap to a puff
      sc.particles.burst('puff', p.x, 0.3, p.z, 8, { radius: 0.4 });
      const loot = p.loot ?? { scrap: 4 + sc.world.difficulty * 2 };
      ledgerAdd(sc.worldIndex, loot);
      yield* jingle('item_get');
      sc.ui.toast(`Cache: ${lootText(loot)} (unbanked)`, 'i_scrap', 3.4);
    })(),
  });
}

export function lootText(loot: Record<string, number>): string {
  return Object.entries(loot)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => (id === 'scrap' ? `${n} scrap` : `${ITEMS.find((i) => i.id === id)?.name ?? id}${n > 1 ? ` x${n}` : ''}`))
    .join(', ');
}

// ───────────────────────────── wrecks ─────────────────────────────
function wreck(sc: PlanetScene, p: PlanetPoi): void {
  if (isTaken(sc.worldIndex, p.id)) return;
  sc.addInteractable({
    id: `poi:${p.id}`, x: p.x, z: p.z + 0.7, radius: 1.5, label: 'Salvage the wreck',
    handler: () => (function* (): Co {
      sc.removeInteractable(`poi:${p.id}`);
      markTaken(sc.worldIndex, p.id);
      sc.robot?.play('ability', { then: 'auto' });
      sfx('build');
      for (let i = 0; i < 3; i++) {
        sc.particles.burst('sparks', p.x, 0.5, p.z, 8, { radius: 0.4 });
        yield sc.engine.fast ? 0 : 0.25;
      }
      const loot = p.loot ?? { alloy: 1, scrap: 3 };
      ledgerAdd(sc.worldIndex, loot);
      sfx('pickup');
      sc.ui.toast(`Salvage: ${lootText(loot)} (unbanked)`, 'i_scrap', 3.4);
      // sometimes the wreck's memory survived
      const shard = shardFor(sc, p.id);
      if (shard) {
        ledgerAdd(sc.worldIndex, { datashard: 1 });
        yield* jingle('discovery');
        yield* say(null, `Recovered data: "${shard.title}"`);
        yield* say('comms', shard.pages);
        recordShard(shard.id); // the ship's Comms console lists it
        log('note', `Data shard: ${shard.title}.`);
      }
    })(),
  });
}

function shardFor(sc: PlanetScene, id: string): Shard | null {
  const s = gs();
  let h = (sc.world.seed ^ hashStr(id)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  if (h % 100 >= 45) return null;
  const owned = (s.ext['planet.shards'] as string[] | undefined) ?? [];
  const stage = s.story.lighthousesRestored.length >= 3 ? 3 : s.story.lighthousesRestored.length >= 1 ? 2 : s.galaxy.restored.length ? 1 : 0;
  const sh = pickShard(() => ((h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0) % 10000) / 10000, sc.world.sector, stage, owned);
  if (!sh) return null;
  owned.push(sh.id);
  s.ext['planet.shards'] = owned;
  return sh;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ───────────────────────────── Choir fragments ─────────────────────────────
function fragment(sc: PlanetScene, p: PlanetPoi): void {
  const obj = sc.addProp({ type: 'billboard', x: p.x, z: p.z, sprite: 'prop_crystal', radius: 0.35 });
  const glow = sc.particles.emitter('sparkles', { rate: 4, at: { x: p.x, y: 1.2, z: p.z }, radius: 0.5, color: '#9c6bff' });
  sc.disposers.push(() => glow.stop());
  const sci = sc.role === 'scientist';
  sc.addInteractable({
    id: `poi:${p.id}`, x: p.x, z: p.z + 0.7, radius: 1.5, label: sci ? 'Analyze the singing crystal' : 'Scan the singing crystal',
    handler: () => (function* (): Co {
      sc.removeInteractable(`poi:${p.id}`);
      yield* sc.look(p.x, p.z + 1, 0.7);
      sfx('scan');
      sc.robot?.play('ability', { then: 'auto' });
      sc.engine.events.emit('combat:scan', { x: p.x, z: p.z, radius: 3, kind: 'analyze' });
      sc.particles.burst('sparkles', p.x, 1, p.z, 24, { radius: 0.9, color: '#6fe6ff' });
      yield sc.engine.fast ? 0 : 0.6;
      const s = gs();
      const firstEver = s.story.choirFragments === 0 && !isFlag('first_fragment');
      if (firstEver) {
        setFlag('first_fragment');
        yield* playBeat(FIRST_FRAGMENT);
      } else yield* say('robot', MORE_FRAGMENT[s.robot.role ?? sc.role]);
      if (sci) {
        yield* say('player', ANALYZE_FRAGMENT);
        bumpRoleObjective(1, 'Samples analyzed');
      }
      // everyone can collect it
      glow.stop();
      sc.removeProp(obj);
      markTaken(sc.worldIndex, p.id);
      s.story.choirFragments++;
      addItem('choir_fragment', 1);
      yield* jingle('discovery');
      log('story', `Collected a Choir Fragment on ${sc.world.name} (${s.story.choirFragments}).`);
      yield* sc.refocus();
    })(),
  });
}

// ───────────────────────────── nests ─────────────────────────────
function nest(sc: PlanetScene, p: PlanetPoi): void {
  if (isTaken(sc.worldIndex, p.id)) return;
  const group = p.group ?? p.id;
  const guardsDown = (): boolean => (sc.nestGroups.get(group) ?? []).every((e) => e.state === 'disabled' || e.state === 'gone' || e.state === 'rebooting' || e.state === 'leaving');
  sc.addInteractable({
    id: `poi:${p.id}`, x: p.x, z: p.z + 0.9, radius: 1.6, label: sc.peaceful ? 'Strip the dormant cradle for parts' : 'Power down the charging cradle',
    enabled: () => sc.restored || guardsDown(),
    handler: () => (function* (): Co {
      sc.removeInteractable(`poi:${p.id}`);
      markTaken(sc.worldIndex, p.id);
      sfx('robot_powerdown');
      sc.particles.burst('glitch', p.x, 0.8, p.z, 16, { radius: 0.7 });
      sc.particles.burst('smoke', p.x, 0.6, p.z, 10, { radius: 0.6 });
      sc.camera.shake(0.08, 0.3);
      yield sc.engine.fast ? 0 : 0.4;
      ledgerAdd(sc.worldIndex, { capacitor: 1, scrap: 3 + sc.world.difficulty });
      yield* say('robot', sc.peaceful ? 'Dormant cradle stripped. The colony will not miss it.' : NEST_DOWN);
      // Military: clear the nests threatening a populated colony
      const allNests = sc.poi('nest').every((q) => isTaken(sc.worldIndex, q.id));
      const key = `world_${sc.worldIndex}_nests`;
      if (allNests && !isFlag(key) && sc.world.population.humans > 0) {
        setFlag(key);
        log('mission', `Cleared every hushed nest threatening ${sc.world.name}.`);
        if (sc.role === 'military') bumpRoleObjective(1, 'Colonies secured');
      }
    })(),
  });
}

// ───────────────────────────── role clues ─────────────────────────────
function clue(sc: PlanetScene, p: PlanetPoi): void {
  if (isTaken(sc.worldIndex, p.id)) return;
  const r = p.role ?? 'scout';
  const mine = r === sc.role;
  const label = !mine ? 'Inspect the survey marker'
    : r === 'scout' ? 'Follow the Pathfinder tracks'
    : r === 'scientist' ? 'Analyze the Hush sample'
    : r === 'engineer' ? 'Download the relay schematic'
    : 'Read the distress marker';
  // Scout tracks: a trail of footprints leading in from the nearest path point
  if (mine && r === 'scout') {
    let best = sc.layout.path[0] ?? { x: p.x, z: p.z }, bd = Infinity;
    for (const q of sc.layout.path) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    const n = Math.min(8, Math.floor(bd / 1.6));
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      sc.addProp({ type: 'billboard', x: best.x + (p.x - best.x) * t, z: best.z + (p.z - best.z) * t, sprite: 'prop_tracks', collide: false, cast: false });
    }
  }
  sc.addInteractable({
    id: `poi:${p.id}`, x: p.x, z: p.z + 0.8, radius: 1.6, label,
    handler: () => (function* (): Co {
      sc.removeInteractable(`poi:${p.id}`);
      markTaken(sc.worldIndex, p.id);
      yield* sc.look(p.x, p.z + 1, 0.6);
      sfx('scan');
      if (!mine) {
        yield* say('robot', CLUE_OTHER[r]);
        ledgerAdd(sc.worldIndex, { sample: 1, scrap: 4 });
        yield* sc.refocus();
        return;
      }
      if (r === 'scout') {
        const i = pathfinderClues().indexOf(sc.worldIndex);
        const sh = pathfinderClueShard((Math.max(0, i) % 4) as 0 | 1 | 2 | 3);
        yield* say(null, 'Boot prints, decades old, pressed into the ground and never washed out. At the end: a survey stake and a sealed note.');
        yield* jingle('discovery');
        yield* say(null, `"${sh.title}"`);
        yield* say('comms', sh.pages);
        recordShard(sh.id);
        log('story', `Pathfinder-1 clue on ${sc.world.name}: ${sh.title}.`);
        bumpRoleObjective(1, 'Pathfinder clues');
      } else if (r === 'scientist') {
        sc.robot?.play('ability', { then: 'auto' });
        yield* say('player', ANALYZE_SAMPLE);
        ledgerAdd(sc.worldIndex, { sample: 2 });
        bumpRoleObjective(1, 'Samples analyzed');
      } else if (r === 'engineer') {
        yield* say('robot', 'Relay schematic downloaded. Pre-Hush firmware. I can tune faster with this. I can tune faster with anything, honestly.');
        ledgerAdd(sc.worldIndex, { antenna: 1, logic: 1 });
        addItem('datashard', 1);
      } else {
        yield* say('robot', 'Distress marker. The colony logged every nest that threatened them. Coordinates added to the map.');
        ledgerAdd(sc.worldIndex, { medkit: 1, scrap: 6 });
      }
      yield* sc.refocus();
    })(),
  });
}

// ───────────────────────────── colonists ─────────────────────────────
function colonists(sc: PlanetScene): void {
  const st = sc.storyline;
  sc.layout.colonists.forEach((c, i) => {
    const name = sc.isHalcyon ? HALCYON_COLONISTS[i % HALCYON_COLONISTS.length]?.name ?? 'Colonist' : i === 0 ? st.speaker.name : 'Colonist';
    const sp: SpeakerDef = dollSpeaker(name, c.character, i % 3 === 1 ? 'high' : 'default', 0.92 + (i % 4) * 0.06);
    const a = sc.addNpc({
      id: c.id, sprite: { character: c.character }, x: c.x, z: c.z, name: i === 0 && !sc.isHalcyon ? name : undefined,
      nameColor: '#ffe2a8',
      behavior: c.behavior.type === 'wander' ? { type: 'wander', radius: c.behavior.radius, pause: [1.5, 4] } : { type: 'idle', facing: c.behavior.facing },
      talk: () => talkColonist(sc, i, sp),
    });
    sc.colonistActors.push(a);
  });
}

function* talkColonist(sc: PlanetScene, i: number, sp: SpeakerDef): Co {
  const st = sc.storyline;
  const a = sc.colonistActors[i];
  if (sc.isHalcyon) {
    const l = HALCYON_COLONISTS[i % HALCYON_COLONISTS.length]!;
    if (sc.restored) yield* say(sp, (a?.data.celebrate as string | undefined) ?? 'The radio is talking again. Listen to it. Is that not the best sound?');
    else yield* say(sp, l.t);
    return;
  }
  if (sc.restored) {
    if (i === 0) yield* say(sp, st.lines.thanks);
    else yield* say(sp, (a?.data.celebrate as string | undefined) ?? 'Thank you. Truly. The quiet was the worst part.');
    return;
  }
  if (i === 0) yield* say(sp, st.lines.worried);
  else if (i === 1) yield* say(sp, st.lines.hint);
  else yield* say(sp, i % 2 ? st.lines.hint : getHint(gs().robot.role ?? sc.role, 'hushed', i).replace(/^Hushed/, 'The hushed ones'));
}

// ───────────────────────────── market ─────────────────────────────
function market(sc: PlanetScene, p: PlanetPoi): void {
  if (sc.world.population.humans <= 0 && !sc.isHalcyon) return;
  const d = sc.world.difficulty;
  sc.addInteractable({
    id: 'market', x: p.x, z: p.z + 0.8, radius: 1.8, label: 'Colony market (trade)',
    enabled: () => sc.restored,
    handler: () => (function* (): Co {
      const keeper: SpeakerDef = { name: 'Quartermaster', portrait: 'p_crew_b', voice: 'default', color: '#ffe2a8' };
      yield* say(keeper, TRADE_HELLO[(sc.worldIndex + gs().stats.relaysRestored) % TRADE_HELLO.length]!);
      const stock = [
        { id: 'ration', price: 6 },
        { id: 'medkit', price: 16 },
        { id: 'fuel', price: 12, qty: 2 + (d >= 3 ? 1 : 0) },
        { id: 'biogel', price: 9 },
        { id: 'alloy', price: 8 },
        { id: 'coolant', price: 11 },
        { id: 'capacitor', price: 10 },
        ...(d >= 2 ? [{ id: 'lens', price: 13 }, { id: 'antenna', price: 15 }] : []),
        ...(d >= 3 ? [{ id: 'logic', price: 18 }] : []),
        { id: 'hull', price: 6, qty: 4 },
      ];
      yield* openShop(sc.engine, { title: `${sc.world.name} market`, stock, sellRate: 0.5 });
    })(),
  });
}
