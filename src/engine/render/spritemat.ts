// Lambert material for pixel sprites with: hit flash, tint (hushed grey), readability floor (sprites never go
// black in dark scenes), and an emissive glow mask (eyes, thrusters, screens) that blooms.

import * as THREE from 'three';

/** Global readability floor shared by every sprite material (set per scene through the env). */
export const SPRITE_FLOOR = { value: 0.32 };

export interface SpriteUniforms {
  uFlash: { value: THREE.Vector4 };
  uTint: { value: THREE.Vector4 };
  uGlowTint: { value: THREE.Vector4 };
  uGlowI: { value: number };
  uGlowMap: { value: THREE.Texture | null };
  uFloor: { value: number };
}

export type SpriteMaterial = THREE.MeshLambertMaterial & { userData: { sprite: SpriteUniforms } };

/** Default sprite glow-mask intensity (emissive multiplier on the glowing pixels' own colour). */
export const SPRITE_GLOW_I = 2.6;

export function createSpriteMaterial(map: THREE.Texture, glow: THREE.Texture | null, glowIntensity = SPRITE_GLOW_I): SpriteMaterial {
  const mat = new THREE.MeshLambertMaterial({
    map,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    transparent: false,
  }) as SpriteMaterial;
  const u: SpriteUniforms = {
    uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
    uTint: { value: new THREE.Vector4(1, 1, 1, 0) },
    uGlowTint: { value: new THREE.Vector4(1, 1, 1, 0) },
    uGlowI: { value: glowIntensity },
    uGlowMap: { value: glow },
    uFloor: SPRITE_FLOOR,
  };
  mat.userData.sprite = u;
  const hasGlow = !!glow;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    if (hasGlow) shader.defines = { ...(shader.defines ?? {}), SPRITE_GLOW: '' };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec4 uFlash;
uniform vec4 uTint;
uniform vec4 uGlowTint;
uniform float uFloor;
uniform float uGlowI;
#ifdef SPRITE_GLOW
uniform sampler2D uGlowMap;
#endif`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec3 sfBase = diffuseColor.rgb;
{
  float sfL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(diffuseColor.rgb, sfL * uTint.rgb, uTint.a);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef SPRITE_GLOW
{
  float sfG = texture2D(uGlowMap, vMapUv).a;
  vec3 sfGC = mix(sfBase, uGlowTint.rgb, uGlowTint.a);
  totalEmissiveRadiance += sfGC * sfG * uGlowI;
}
#endif`,
      )
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight = max(outgoingLight, diffuseColor.rgb * uFloor);
outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => (hasGlow ? 'sf-sprite-glow' : 'sf-sprite');
  return mat;
}

const tmpColor = new THREE.Color();

/** Set flash color (sRGB hex) and amount 0..1. */
export function setFlash(mat: SpriteMaterial, color: string | number, amount: number): void {
  tmpColor.set(color);
  mat.userData.sprite.uFlash.value.set(tmpColor.r, tmpColor.g, tmpColor.b, amount);
}

export function setTint(mat: SpriteMaterial, color: string | number, amount: number): void {
  tmpColor.set(color);
  mat.userData.sprite.uTint.value.set(tmpColor.r, tmpColor.g, tmpColor.b, amount);
}

export function setGlowTint(mat: SpriteMaterial, color: string | number, amount: number): void {
  tmpColor.set(color);
  mat.userData.sprite.uGlowTint.value.set(tmpColor.r, tmpColor.g, tmpColor.b, amount);
}
