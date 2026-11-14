// Speaker registry: every id the narrative agent writes dialogue against. Dynamic speakers (player, robot,
// partner_robot) are re-registered whenever the look, role or names change (onStateChange).

import type { Engine, SpeakerDef } from '../engine';
import { PARTNER_ROLE, ROLE_COLOR, type Role } from '../contracts/state';
import type { CharacterOpts } from '../contracts/art';
import { NAMED_CHARACTERS } from '../art/characters/index';
import { gs } from './game';
import { playerLook } from './look';

/** Every speaker id the game registers. */
export const SPEAKER_IDS = [
  'castell', 'kade', 'moreno', 'okafor', 'wren', 'strand', 'juno', 'dana', 'teo', 'pip', 'lin', 'sato', 'gizmo',
  'brandt', 'tamsin', 'cora', 'warden', 'comms', 'guard', 'crew', 'officer', 'player', 'robot', 'partner', 'partner_robot',
] as const;
export type SpeakerId = (typeof SPEAKER_IDS)[number];

const OFFICER_LOOK: CharacterOpts = {
  skin: 2, hairStyle: 'short', hairColor: '#24202e', outfit: 'officer', outfitColor: '#26346a', accentColor: '#ffb85c', build: 'average', accessory: 'cap',
};

const STATIC: Record<string, SpeakerDef> = {
  castell: { name: 'Dr. Castell', portrait: 'p_castell', voice: 'default', pitch: 1.08, color: '#ff8a3d' },
  kade: { name: 'Admiral Kade', portrait: 'p_kade', voice: 'low', pitch: 0.92, color: '#ffe2a8' },
  moreno: { name: 'Lt. Moreno', portrait: 'p_moreno', voice: 'default', pitch: 1.14, color: '#b8c77a' },
  okafor: { name: 'Okafor', portrait: 'p_okafor', voice: 'low', pitch: 0.9, color: '#b8c77a' },
  wren: { name: 'Wren', portrait: 'p_wren', voice: 'high', pitch: 1.05, color: '#6fe6ff' },
  strand: { name: 'Col. Adebayo-Strand', portrait: 'p_strand', voice: 'low', pitch: 0.98, color: '#ffb85c' },
  juno: { name: 'Juno', portrait: 'p_juno', voice: 'default', pitch: 1.2, color: '#ffb85c' },
  dana: { name: 'Mom', portrait: 'p_dana', voice: 'default', pitch: 1.12, color: '#ffc08a' },
  teo: { name: 'Dad', portrait: 'p_teo', voice: 'low', pitch: 1.0, color: '#a6e07a' },
  pip: { name: 'Pip', portrait: 'p_pip', voice: 'child', pitch: 1.0, color: '#ffe2a8' },
  lin: { name: 'Chef Lin', portrait: 'p_lin', voice: 'default', pitch: 1.0, color: '#ffb3b3' },
  sato: { name: 'Dr. Sato', portrait: 'p_sato', voice: 'low', pitch: 1.05, color: '#a6e07a' },
  gizmo: { name: 'Gizmo', portrait: 'p_gizmo', voice: 'high', pitch: 0.95, color: '#ff8a3d' },
  brandt: { name: 'Mayor Brandt', portrait: 'p_brandt', voice: 'default', pitch: 0.95, color: '#d2b8ff' },
  tamsin: { name: 'Tamsin', portrait: 'p_tamsin', voice: 'child', pitch: 1.1, color: '#a6e07a' },
  cora: { name: 'CORA', portrait: 'p_cora', voice: 'robot', pitch: 1.1, color: '#6fe6ff' },
  warden: { name: 'The Warden', portrait: 'p_warden', voice: 'warden', pitch: 1.0, color: '#d2b8ff' },
  comms: { name: '??? (broken signal)', portrait: 'p_unknown', voice: 'radio', pitch: 1.0, color: '#ff4fd8' },
  guard: { name: 'Guard', portrait: 'p_guard', voice: 'low', pitch: 0.9, color: '#ffb85c' },
  crew: { name: 'Crew', portrait: 'p_crew_a', voice: 'default', pitch: 1.0, color: '#a9b4c9' },
  officer: { name: 'Officer', character: OFFICER_LOOK, voice: 'low', pitch: 1.0, color: '#ffe2a8' },
};

const ROBOT_PITCH: Record<Role, number> = { engineer: 0.9, scout: 1.35, scientist: 1.15, military: 0.75 };

/** Register (or refresh) every speaker. Safe to call often. */
export function registerCast(engine: Engine): void {
  for (const [id, def] of Object.entries(STATIC)) engine.registerSpeaker(id, def);
  refreshDynamicSpeakers(engine);
}

/** Re-register the speakers that depend on state (player look, robot role and name, partner). */
export function refreshDynamicSpeakers(engine: Engine): void {
  const s = gs();
  engine.registerSpeaker('player', { name: s.player.name || 'You', character: playerLook(), voice: 'default', pitch: 1.0, color: '#f2f5fb' });
  const role = s.player.role;
  engine.registerSpeaker('robot', {
    name: s.robot.name || 'Robot',
    portrait: role ? `p_robot_${role}` : 'p_robot_engineer',
    voice: 'robot',
    pitch: role ? ROBOT_PITCH[role] : 1,
    color: role ? ROLE_COLOR[role] : '#6fe6ff',
  });
  const pRole = s.partner.role ?? (role ? PARTNER_ROLE[role] : null);
  engine.registerSpeaker('partner', { ...STATIC.juno, name: (s.partner.name || 'Juno Reyes').split(' ')[0] });
  engine.registerSpeaker('partner_robot', {
    name: s.partner.robotName || 'Partner robot',
    portrait: pRole ? `p_robot_${pRole}_alt` : 'p_robot_scout_alt',
    voice: 'robot',
    pitch: pRole ? ROBOT_PITCH[pRole] * 1.05 : 1,
    color: pRole ? ROLE_COLOR[pRole] : '#9c6bff',
  });
}

/** Named NPC sprite look (paper-doll preset) for scenes. */
export function npcLook(name: keyof typeof NAMED_CHARACTERS): CharacterOpts {
  return NAMED_CHARACTERS[name];
}
