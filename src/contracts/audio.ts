// AUDIO CONTRACT — owned by the integrator. Producer: src/audio (Web Audio, procedural, no samples).
// Every id below MUST be implemented by src/audio. Scenes may only use these ids.

export const MUSIC_IDS = [
  'title',          // main theme: hopeful, cosmic; the 5-note "unanswered signal" motif
  'earth',          // Cape Meridian graduation: warm, nostalgic, a little brass-like
  'phoenix',        // shuttle + role select: anticipation, bright, bouncy
  'nova',           // Nova Galactica: bustling lunar base groove
  'alarm',          // alarm sounding over the base: urgent ostinato
  'stationx',       // Station X briefing: tense, low, military
  'ship',           // the Galactic Cruiser: home, cozy, safe
  'galaxy',         // galaxy map: wonder, ambient, wide
  'planet_terran',  // Terran / Jungle / Ocean exploration
  'planet_cold',    // Ice / Crystal exploration
  'planet_hot',     // Magma / Desert / Barren exploration
  'planet_strange', // Gas Giant / Toxic exploration
  'combat',         // field combat
  'engagement',     // turn-based robot engagement: driving, catchy, built on the signal motif
  'guardian',       // Guardian / Lighthouse Guardian engagement: heavier, darker, urgent
  'warden',         // the Warden, final multi-phase engagement: huge, choir-tinged
  'shipcombat',     // ship-to-ship combat
  'finale',         // Cantor's Deep: the Choir — ethereal and huge
  'ending',         // ending: the motif resolved
  'credits',        // credits roll
] as const;
export type MusicId = (typeof MUSIC_IDS)[number];

export const JINGLE_IDS = [
  'role_locked', 'item_get', 'level_up', 'relay_restored', 'mission_complete', 'discovery', 'game_over', 'save',
  'engagement_won', 'robot_rebooted', 'signal_lost',
] as const;
export type JingleId = (typeof JINGLE_IDS)[number];

export const SFX_IDS = [
  // UI
  'ui_move', 'ui_confirm', 'ui_cancel', 'ui_open', 'ui_close', 'ui_error', 'ui_type', 'ui_tab',
  // footsteps
  'step_hard', 'step_soft', 'step_metal', 'step_snow', 'step_sand', 'step_water',
  // world
  'helmet_on', 'helmet_off', 'door_open', 'door_close', 'airlock_cycle', 'alarm_siren',
  'crowd_cheer', 'applause', 'dog_bark', 'sleep', 'wake', 'thrusters', 'landing', 'takeoff',
  // robots
  'robot_beep_engineer', 'robot_beep_scout', 'robot_beep_scientist', 'robot_beep_military',
  'robot_powerdown', 'robot_reboot',
  // field combat + abilities
  'tool_fire', 'tool_overheat', 'hit_enemy', 'hit_player', 'enemy_die', 'explosion_small', 'explosion_big',
  'dash', 'shield_up', 'shield_hit', 'pickup', 'pickup_rare', 'heal',
  'build', 'tether', 'scan', 'weather', 'cannon', 'demolish', 'turret', 'stasis', 'cloak',
  // relay + comms
  'relay_tune', 'relay_lock', 'static_burst', 'radio_chatter',
  // ship
  'jump_charge', 'jump_warp', 'ship_laser', 'ship_missile', 'ship_ion', 'ship_hit', 'ship_shield_hit',
  'hull_breach', 'system_down', 'system_repaired',
  // engagements (turn-based battles)
  'battle_start', 'battle_end', 'hit_kinetic', 'hit_thermal', 'hit_cryo', 'hit_ion', 'hit_signal', 'hit_overload',
  'hit_dampened', 'hit_direct', 'move_miss', 'move_charge', 'status_overheat', 'status_frozen', 'status_shorted',
  'status_jammed', 'status_corroded', 'stat_up', 'stat_down', 'battle_swap', 'battle_withdraw', 'xp_tick', 'core_launch',
] as const;
export type SfxId = (typeof SFX_IDS)[number];

export const AMBIENCE_IDS = [
  'wind', 'base_hum', 'ship_hum', 'ocean', 'lava', 'jungle', 'storm', 'space', 'crowd', 'cave', 'toxic', 'crystal_hum',
] as const;
export type AmbienceId = (typeof AMBIENCE_IDS)[number];

/** Dialogue typewriter voices. */
export const VOICE_IDS = ['default', 'low', 'high', 'robot', 'child', 'radio', 'warden'] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

export interface AudioAPI {
  /** Call from the first user gesture (key/click/pad). Safe to call repeatedly. Before unlock, all calls are no-ops. */
  unlock(): void;
  readonly unlocked: boolean;
  /** Crossfades from the current track. Re-requesting the playing track is a no-op unless restart. */
  playMusic(id: MusicId, opts?: { fade?: number; restart?: boolean }): void;
  stopMusic(fade?: number): void;
  /** 0..1 — raises tension/combat layers in the current track where supported. */
  setIntensity(x: number): void;
  /** Short stinger; ducks music while it plays. */
  jingle(id: JingleId): void;
  sfx(id: SfxId, opts?: { volume?: number; pitch?: number; pan?: number }): void;
  ambience(id: AmbienceId | null, fade?: number): void;
  /** One dialogue blip for the typewriter. pitch multiplies the voice's base pitch. */
  voice(voice: VoiceId, pitch?: number): void;
  setVolumes(v: { master?: number; music?: number; sfx?: number }): void;
  /** 0..1 low-pass muffle (helmet on, pause menu, underwater). */
  setMuffle(x: number): void;
  /** Called every frame by the engine with real dt (seconds). */
  update(dt: number): void;
}
