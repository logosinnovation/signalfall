// Title logo: setLogoGenerator(() => PixelImage) backs art.logo(). Owned by the robots/icons/logo art agent.
// Rules: register inside install() only (no import-time side effects); see src/art/ART_GUIDE.md.

import { setLogoGenerator } from '../lib/registry';
import { signalfallLogo } from './logo';

/** Register this folder's art with the lazy registries. Called once by src/art/index.ts. */
export function install(): void {
  setLogoGenerator(signalfallLogo);
}
