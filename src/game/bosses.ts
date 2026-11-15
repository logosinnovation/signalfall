// Which boss guards a world's relay (shared by the planet scene and the autoplay's readiness checks).
import type { EngagementSetup } from '../contracts/battle';
import type { WorldInfo } from '../contracts/gameplay';
import { guardianFor, lighthouseGuardianFor } from '../systems/battle';
import { LIGHTHOUSES } from '../systems/galaxy';

/** The relay's boss: a Lighthouse world's Lighthouse Guardian (escort + boss), else the relay Guardian. */
export function relayGuardianBase(world: WorldInfo): EngagementSetup {
  return LIGHTHOUSES.includes(world.index) ? lighthouseGuardianFor(world) : guardianFor(world);
}
