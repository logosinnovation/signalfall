// SIGNALFALL engine — public API. Import from '@/engine' only (not deep paths) so internals can move.

// engine + scenes
export { createEngine, getEngine, Engine, DT } from './engine';
export type { EngineOptions, SpeakerDef, SpeakerRef } from './engine';
export type { Scene, SceneFactory, SceneDebug, TransitionKind, TransitionSpec } from './core/scenes';
export type { DebugHook } from './core/debug';

// core
export { RNG, hash2, hashString, fxRandom } from './core/rng';
export { EventBus } from './core/events';
export type { Handler } from './core/events';
export { Input, ACTIONS, isAction } from './core/input';
export type { Action, InputDevice, PointerState } from './core/input';
export { Scheduler, Task, wait, nextTick, waitUntil, all, race, tween, ease, currentDt } from './core/script';
export type { Co, CoYield, WaitUntil, Ease } from './core/script';
export { SaveStore, SAVE_SLOTS, memoryStorage, browserStorage } from './core/save';
export type { SaveSlot, SaveMeta, SaveFile, KVStorage } from './core/save';
export { SettingsStore, DEFAULT_SETTINGS, TEXT_CPS } from './core/settings';
export type { Settings, Quality, TextSpeed } from './core/settings';

// cutscene helpers (coroutines)
export {
  say, choose, menu, confirm, grid, textInput, walkTo, face, fadeOut, fadeIn, irisOut, irisIn, dissolveOut, dissolveIn,
  flash, shake, camPan, camFollow, camZoom, banner, toast, sfx, music, jingle, ambience, gotoScene,
} from './cutscene';

// render
export { Renderer, disposeTree, MAX_POINT_LIGHTS } from './render/renderer';
export type { RenderStats } from './render/renderer';
export { DEFAULT_ENV, resolveEnv } from './render/env';
export type { EnvDef, SunDef, GradeDef, CameraDef, ResolvedEnv, XrayDef } from './render/env';
export { MAX_XRAY, xrayPatchMaterial, type XrayTarget } from './render/xray';
export type { SkyDef, SkyBody, SkyBodyKind } from './render/sky';
export { Particles, PARTICLE_PRESETS } from './render/particles';
export type { ParticlePreset, EmitterOpts, EmitterHandle } from './render/particles';
export { TextureBank, imageTexture, flipRows, PX } from './render/textures';
export { SPRITE_FLOOR, SPRITE_GLOW_I, createSpriteMaterial } from './render/spritemat';

// world
export { WorldScene } from './world/worldscene';
export type { PlayerSpawn, RobotSpawn, NpcOpts } from './world/worldscene';
export { WorldMap, VOID_DEPTH } from './world/map';
export type { MapDef, TileSpec, TileKind, TileInfo, FootMat, SpawnDef, LightDef, RegionDef } from './world/map';
export { SPRITE_LEAN, extrudeGeometry } from './world/props';
export type {
  PropDef, BoxProp, BuildingProp, DomeProp, CylinderProp, BillboardProp, ExtrudeProp, FenceProp, LampProp, SignProp, Side,
} from './world/props';
export { Actor, resolveAnim, dirTo } from './world/actors';
export type { ActorOpts, Behavior, SpriteRef } from './world/actors';
export { Collision, STEP_HEIGHT } from './world/collision';
export type { MoveMode, Body } from './world/collision';
export { PlayerController, DEFAULT_TUNING, facingVec } from './world/player';
export type { PlayerTuning } from './world/player';
export { FollowerController } from './world/follow';
export type { FollowOpts } from './world/follow';
export { CameraRig } from './world/camera';
export { Trigger, Interactable } from './world/triggers';
export type { TriggerDef, InteractableDef, RegionFlags } from './world/triggers';

// ui
export { UI, COLORS, UI_MIN_H } from './ui/ui';
export type { Modal, TextOpts, CoverKind } from './ui/ui';
export { Menu, Confirm, Grid } from './ui/widgets';
export type { MenuItem, MenuOpts, GridCell } from './ui/widgets';
export { Dialogue } from './ui/dialogue';
export type { ResolvedSpeaker } from './ui/dialogue';
export { TextInput } from './ui/textinput';
export type { TextInputOpts } from './ui/textinput';
export { getFonts, BitmapFont } from './ui/font';
export type { FontName } from './ui/font';
export { NAMED_COLORS, resolveColor, stripMarkup } from './ui/markup';

// placeholders (standalone runs, tests)
export { createPlaceholderArt, paintCharacter, paintPortrait, paintDrone } from './placeholder/art';
export { createSilentAudio } from './placeholder/audio';
export { Pix, rgba, packSheet, pnoise } from './placeholder/pixels';
