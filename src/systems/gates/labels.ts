// Prompt verbs for gate interactables, by visual sequence. Pure data (Node-safe).

import { ABILITIES, type GateSite, type GateType } from '../../contracts/gameplay';
import { sequenceFor, type GateSequence } from './logic';

/** Verb labels for gate prompts by visual sequence. */
export const GATE_VERB: Readonly<Record<GateSequence, string>> = {
  bridge: 'Build a bridge', pontoon: 'Build a pontoon', platform: 'Build a platform', windbreak: 'Build a windbreak',
  fortify: 'Raise a shield wall', zip: 'Tether across', freeze: 'Freeze the water', cool: 'Cool the lava',
  calm: 'Calm the storm', foam: 'Foam bridge', catalyst: 'Dissolve the rubble', battery: 'Rig a bio-battery',
  blast: 'Demolish', topple: 'Topple the pylon', dismantle: 'Dismantle (slow)', vent: 'Crawl through the vent',
  hack: 'Hack the door', track: 'Follow the tracks', breach: 'Breach charge', recon: 'Recon flight',
  light: 'Scanner light', patch: 'Patch the power', bubble: 'Shield bubble',
};

/** The prompt verb for using `abilityId` on a gate (falls back to the ability's name, then its id). */
export function gateVerb(abilityId: string, gate: GateSite | GateType): string {
  const type = typeof gate === 'string' ? gate : gate.type;
  const seq = sequenceFor(abilityId, type);
  return seq ? GATE_VERB[seq] : ABILITIES.find((a) => a.id === abilityId)?.name ?? abilityId;
}
