// Paper-doll looks: CharacterOpts → colour ramps + an outfit Spec the painter in doll.ts reads.
// Every ramp is 5 shades, darkest → lightest (index 2 = base). Light is upper-left.

import type { CharacterOpts } from '../../contracts/art';
import { CLOTH, PAL, clothRamp, col, hairRamp, hashStr, lighten, mix, skinRamp, type RGBA } from '../lib/index';

export type R = readonly RGBA[];

const r5 = (hexes: readonly string[]): R => hexes.map((h) => col(h) >>> 0);

/** Space Force gold piping. */
export const GOLD: R = r5(['#5e3f12', '#9a6a1e', '#d29d36', '#f2c766', '#fff0b8']);
export const NAVY: R = clothRamp(CLOTH.navy);
export const WHITE: R = r5(['#6f7890', '#a3adc2', '#cfd6e3', '#e9edf4', '#fbfcff']);
export const BLACK: R = r5(['#0d0c14', '#1a1824', '#2c2938', '#45405a', '#67607e']);
export const LEATHER: R = r5(['#24130c', '#4a2a18', '#6e4128', '#93603c', '#b98458']);
export const STEEL: R = r5(['#2c3142', '#4c556b', '#7a849c', '#a9b4c9', '#e2e8f2']);
export const GLASS: R = r5(['#0a1230', '#14234f', '#20407a', '#3b74b0', '#8fd2ff']);
export const AMBER_GLASS: R = r5(['#3d1d06', '#7a3e0e', '#c8741c', '#ffb85c', '#ffe7b0']);

/** Unique emissive colours (only ever used for glowing pixels). */
export const GLOW = {
  cyan: col('#8af3ff') >>> 0,
  amber: col('#ffcf6b') >>> 0,
  red: col('#ff6b74') >>> 0,
  green: col('#9bff8a') >>> 0,
} as const;
export const GLOW_COLORS: readonly RGBA[] = [GLOW.cyan, GLOW.amber, GLOW.red, GLOW.green];

export interface Look {
  /** [outline, shadow, mid, light, highlight] */
  skin: R;
  blush: RGBA;
  hair: R;
  spec: Spec;
  kid: boolean;
}

export type Collar = 'crew' | 'v' | 'stand' | 'lapel' | 'hood' | 'scarf' | 'kerchief' | 'ring' | 'flight' | 'none';
export type Front = 'none' | 'zip' | 'piped' | 'buttons' | 'double' | 'open';
export type Chest =
  | 'medals' | 'panel' | 'pocket' | 'pens' | 'badge' | 'stripe' | 'harness' | 'sash' | 'plates' | 'tie' | 'pouch' | 'logo';

export interface Spec {
  top: R;
  sleeve: R;
  sleeves: 'long' | 'short' | 'rolled';
  cuff?: R;
  gloves?: R;
  collar: Collar;
  collarC?: R;
  front: Front;
  under?: R;
  trim?: R;
  belt?: R;
  buckle?: R;
  shoulders: 'none' | 'epaulette' | 'pads' | 'boards';
  shoulderC?: R;
  /** Patch on the screen-left sleeve. */
  patch?: R;
  chest: Chest[];
  chestC?: R;
  /** Coat / apron rows hanging over the legs. */
  hem: number;
  hemC?: R;
  hemOpen: boolean;
  pants: R;
  pantsStripe?: R;
  shorts: boolean;
  socks?: R;
  boots: R;
  foot: 'boot' | 'shoe' | 'sneaker' | 'suit';
  kneePads?: R;
  hat: 'none' | 'toque' | 'helmet' | 'guard' | 'goggles';
  hatC?: R;
  pack: boolean;
  bulky: boolean;
  belowBelt: 'top' | 'pants';
}

function base(top: R, pants: R): Spec {
  return {
    top, sleeve: top, sleeves: 'long', collar: 'crew', front: 'none', shoulders: 'none', chest: [],
    hem: 0, hemOpen: false, pants, shorts: false, boots: BLACK, foot: 'boot', hat: 'none', pack: false,
    bulky: false, belowBelt: 'top',
  };
}

const ramp = (c: string | undefined, def: string): R => clothRamp(c && /^#?[0-9a-f]{3,8}$/i.test(c) ? (c.startsWith('#') ? c : '#' + c) : def);

/** Colour is near-white / very light (used to keep white suits readable). */
function isLight(c: string | undefined): boolean {
  if (!c) return false;
  const v = col(c);
  const r = (v >>> 24) & 255, g = (v >>> 16) & 255, b = (v >>> 8) & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 200;
}

export function specFor(o: CharacterOpts): Spec {
  const oc = o.outfitColor, ac = o.accentColor;
  switch (o.outfit) {
    case 'cadet': {
      const top = ramp(oc, CLOTH.navy);
      const s = base(top, top);
      return {
        ...s, collar: 'stand', front: 'piped', trim: GOLD, cuff: GOLD, belt: BLACK, buckle: GOLD,
        patch: ramp(ac, '#2fb7d6'), shoulders: 'none', pantsStripe: GOLD, belowBelt: 'top', chest: ['badge'],
      };
    }
    case 'dress_uniform': {
      const top = ramp(oc, CLOTH.navy);
      const s = base(top, top);
      return {
        ...s, collar: 'stand', front: 'double', trim: GOLD, cuff: GOLD, gloves: WHITE, belt: WHITE, buckle: GOLD,
        shoulders: 'epaulette', shoulderC: GOLD, chest: ['medals'], hem: 1, hemOpen: false, pantsStripe: GOLD,
        foot: 'shoe', boots: BLACK, chestC: ramp(ac, '#c42a3c'),
      };
    }
    case 'officer': {
      const top = ramp(oc, CLOTH.midnight);
      const acc = ramp(ac, CLOTH.mustard);
      const s = base(top, top);
      return {
        ...s, collar: 'stand', front: 'buttons', trim: acc, belt: LEATHER, buckle: acc, shoulders: 'boards',
        shoulderC: acc, chest: ['sash', 'badge'], chestC: acc, cuff: acc,
      };
    }
    case 'jumpsuit': {
      const top = ramp(oc, CLOTH.engineer);
      const acc = ramp(ac, CLOTH.charcoal);
      const s = base(top, top);
      return {
        ...s, collar: 'v', collarC: acc, front: 'zip', sleeves: 'rolled', belt: acc, buckle: STEEL, chest: ['pocket', 'pouch'],
        chestC: acc, patch: acc, kneePads: acc, boots: BLACK,
      };
    }
    case 'suit':
    case 'suit_helmet': {
      // White shell; outfitColor is the paint (pads, stripes); accentColor the small details.
      const paint = ramp(oc, CLOTH.engineer);
      const acc = ramp(ac, isLight(oc) ? CLOTH.engineer : '#2fb7d6');
      const s = base(WHITE, WHITE);
      return {
        ...s, collar: 'ring', front: 'none', shoulders: 'pads', shoulderC: isLight(oc) ? acc : paint, chest: ['panel'],
        chestC: acc, gloves: STEEL, cuff: isLight(oc) ? acc : paint, belt: STEEL, foot: 'suit', boots: STEEL,
        kneePads: isLight(oc) ? acc : paint, hat: o.outfit === 'suit_helmet' ? 'helmet' : 'none', hatC: isLight(oc) ? acc : paint,
        pack: true, bulky: true,
      };
    }
    case 'labcoat': {
      const under = ramp(oc && !isLight(oc) ? oc : undefined, CLOTH.teal);
      const s = base(WHITE, ramp(undefined, CLOTH.slate));
      return {
        ...s, collar: 'lapel', front: 'open', under, chest: ['pens', 'tie'], chestC: ramp(ac, CLOTH.maroon), hem: 3,
        hemOpen: true, foot: 'shoe', boots: BLACK, belowBelt: 'top',
      };
    }
    case 'colonist': {
      const top = ramp(oc, CLOTH.sand);
      const shirt = ramp(undefined, '#7d5a48');
      const s = base(top, ramp(undefined, '#5a5f52'));
      return {
        ...s, sleeve: shirt, sleeves: 'rolled', collar: 'scarf', collarC: ramp(ac, CLOTH.coral), front: 'zip',
        chest: ['pocket', 'pouch'], chestC: LEATHER, belt: LEATHER, buckle: STEEL, boots: LEATHER, belowBelt: 'pants',
      };
    }
    case 'guard': {
      const top = ramp(oc, CLOTH.charcoal);
      const acc = ramp(ac, '#d9822b');
      const s = base(top, ramp(undefined, '#2b2c36'));
      return {
        ...s, sleeve: ramp(undefined, '#3a3d48'), collar: 'stand', front: 'none', shoulders: 'pads', shoulderC: top,
        chest: ['plates', 'badge'], chestC: acc, belt: BLACK, buckle: acc, patch: acc, hat: 'guard', hatC: clothRamp('#5b6378'),
        kneePads: top, boots: BLACK, belowBelt: 'pants',
      };
    }
    case 'chef': {
      const apron = ramp(oc && !isLight(oc) ? oc : undefined, CLOTH.slate);
      const s = base(WHITE, BLACK);
      return {
        ...s, collar: 'kerchief', collarC: ramp(ac, CLOTH.coral), front: 'double', trim: STEEL, sleeves: 'rolled', cuff: WHITE,
        hem: 2, hemC: apron, hemOpen: false, hat: 'toque', hatC: WHITE, foot: 'shoe', boots: BLACK, chest: [],
        pantsStripe: undefined, belowBelt: 'top',
      };
    }
    case 'pilot': {
      const top = ramp(oc, '#6f7a4e');
      const acc = ramp(ac, CLOTH.maroon);
      const s = base(top, top);
      return {
        ...s, collar: 'flight', collarC: ramp(undefined, '#d8c3a0'), front: 'zip', chest: ['harness', 'logo'], chestC: acc,
        belt: BLACK, buckle: STEEL, patch: acc, hat: 'goggles', boots: LEATHER, kneePads: undefined,
      };
    }
    case 'kid': {
      const top = ramp(oc, CLOTH.coral);
      const acc = ramp(ac, CLOTH.mustard);
      const s = base(top, ramp(undefined, CLOTH.denim));
      return {
        ...s, sleeves: 'short', collar: 'crew', chest: ['stripe'], chestC: acc, shorts: true, socks: WHITE,
        foot: 'sneaker', boots: acc, belowBelt: 'pants',
      };
    }
    case 'casual':
    default: {
      const top = ramp(oc, CLOTH.teal);
      const acc = ramp(ac, CLOTH.white);
      const v = hashStr(String(oc ?? 'teal')) % 4;
      if (v === 0) { // tee + jeans
        const s = base(top, ramp(undefined, CLOTH.denim));
        return { ...s, sleeves: 'short', collar: 'crew', chest: ['stripe'], chestC: acc, foot: 'sneaker', boots: acc, belowBelt: 'pants', belt: LEATHER, buckle: STEEL };
      }
      if (v === 1) { // hoodie + joggers
        const s = base(top, ramp(undefined, CLOTH.charcoal));
        return { ...s, collar: 'hood', front: 'none', chest: ['logo', 'pouch'], chestC: acc, foot: 'sneaker', boots: WHITE, belowBelt: 'top' };
      }
      if (v === 2) { // open jacket over a light tee
        const s = base(top, ramp(undefined, '#3a3f52'));
        return { ...s, collar: 'lapel', front: 'open', under: acc, chest: [], foot: 'shoe', boots: LEATHER, belowBelt: 'pants', belt: LEATHER, buckle: STEEL };
      }
      // sweater + chinos
      const s = base(top, ramp(undefined, CLOTH.khaki));
      return { ...s, collar: 'v', collarC: WHITE, front: 'none', chest: ['stripe'], chestC: acc, foot: 'shoe', boots: LEATHER, belowBelt: 'top' };
    }
  }
}

export function lookFor(o: CharacterOpts): Look {
  const sk = skinRamp(typeof o.skin === 'number' ? o.skin : 1);
  const skin: R = [col(sk[0]!) >>> 0, col(sk[1]!) >>> 0, col(sk[2]!) >>> 0, col(sk[3]!) >>> 0, lighten(sk[3]!, 0.6) >>> 0];
  const hc = o.hairColor && /^#?[0-9a-f]{3,8}$/i.test(o.hairColor) ? (o.hairColor.startsWith('#') ? o.hairColor : '#' + o.hairColor) : '#45291b';
  return {
    skin,
    blush: mix(sk[3]!, PAL.red[3], 0.35) >>> 0,
    hair: hairRamp(hc),
    spec: specFor(o),
    kid: o.outfit === 'kid' || o.build === 'small',
  };
}
