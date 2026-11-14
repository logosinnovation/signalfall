// Public API of the galaxy system (pure data and helpers; nothing runs at import time).
export { generateGalaxy } from './generate';
export {
  WORLD, LIGHTHOUSES, LIGHTHOUSES_NEEDED, WORLD_COUNT, OUTER_POPULATION, MAP, SECTOR_EDGES, SECTOR_COUNTS,
  SECTOR_CODES, jumpFuelCost, sectorOfPoint,
} from './constants';
export {
  getGalaxy, getWorld, sectorOf, neighbors, isUncharted, quietOpen, reachableNow, relayJumpTargets, jumpOptions,
  shortestPath, criticalPath, pathfinderClues, roleTargets, getStoryline,
} from './travel';
export type { JumpOption, PathOptions, CriticalPath } from './travel';
export { STORY_TEMPLATES, SPECIAL_STORIES, compatibleTemplates, fillStoryline, storylineFor } from './storylines';
export type { Storyline, StoryTemplate, SpecialStory } from './storylines';
