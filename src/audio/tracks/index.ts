import type { MusicId } from '../../contracts/audio';
import type { TrackDef } from '../notation';
import * as story from './story';
import * as field from './field';

const ALL: Record<MusicId, TrackDef> = {
  title: story.title,
  earth: story.earth,
  phoenix: story.phoenix,
  nova: story.nova,
  alarm: story.alarm,
  stationx: story.stationx,
  ship: story.ship,
  galaxy: story.galaxy,
  planet_terran: field.planet_terran,
  planet_cold: field.planet_cold,
  planet_hot: field.planet_hot,
  planet_strange: field.planet_strange,
  combat: field.combat,
  shipcombat: field.shipcombat,
  finale: field.finale,
  ending: field.ending,
  credits: field.credits,
};

export const TRACKS: Readonly<Record<MusicId, TrackDef>> = ALL;

export function getTrack(id: MusicId): TrackDef | null {
  return ALL[id] ?? null;
}
