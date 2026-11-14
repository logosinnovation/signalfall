// See-through occlusion ("xray"): world geometry between the camera and the party dissolves with an ordered-dither
// screen-door inside a soft screen-space ellipse around each character, so walls never hide them.
//
// How: every eligible world material gets a small fragment-shader patch (chained onto any existing onBeforeCompile).
// A fragment is dissolved when it is inside a character's ellipse, on the camera side of the character (world z
// greater than the character's z: the camera never yaws) and higher than the character's feet + minHeight (floors and
// steps never dissolve). Shadows are unaffected (the shadow pass uses depth materials, not these).
//
// Opt-outs: object.userData.noXray (skips the whole subtree) or material.userData.noXray. Sprite materials, additive
// or non-depth-writing transparent FX, Points, Lines and ShaderMaterials are never patched.

import * as THREE from 'three';

export const MAX_XRAY = 4;

/**
 * Shared uniforms (referenced by every patched program). The per-target data is packed into mat4 uniforms (column i =
 * target i) rather than vec4 arrays: three.js caches matrix uniforms per program and skips unchanged uploads, while
 * array uniforms are re-sent on every material switch (that cost ~6 ms of CPU per frame on ANGLE/D3D11).
 */
export const XRAY_UNIFORMS = {
  /** Active targets this frame (0 = effect off; the patched shader then costs one branch). */
  uXrN: { value: 0 },
  /** Column i: ellipse centre x, y (drawing-buffer px), radius x, radius y (px) of target i. */
  uXrC: { value: new THREE.Matrix4() },
  /** Column i: world x, dissolve floor y (feet + minHeight), world z, screen feet line y (px; nothing below it dissolves). */
  uXrP: { value: new THREE.Matrix4() },
  /** Dither strength at the ellipse centre 0..1. */
  uXrS: { value: 0.85 },
  /** Dither cell size in drawing-buffer px. */
  uXrCell: { value: 2 },
};

const ELIGIBLE = new Set([
  'MeshBasicMaterial',
  'MeshLambertMaterial',
  'MeshPhongMaterial',
  'MeshStandardMaterial',
  'MeshPhysicalMaterial',
  'MeshToonMaterial',
  'MeshMatcapMaterial',
]);

const seen = new WeakSet<THREE.Material>();
const defaultKey = THREE.Material.prototype.customProgramCacheKey;

function eligible(m: THREE.Material): boolean {
  if (m.userData.sprite || m.userData.noXray) return false;
  if (!ELIGIBLE.has(m.type)) return false;
  if (m.blending !== THREE.NormalBlending) return false;
  if (m.transparent && !m.depthWrite) return false;
  return true;
}

const VERT_DECL = /* glsl */ `
varying vec3 vSfXrW;`;
const VERT_BODY = /* glsl */ `
{
  vec4 sfXrP = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  sfXrP = batchingMatrix * sfXrP;
#endif
#ifdef USE_INSTANCING
  sfXrP = instanceMatrix * sfXrP;
#endif
  vSfXrW = (modelMatrix * sfXrP).xyz;
}`;

const FRAG_DECL = /* glsl */ `
varying vec3 vSfXrW;
uniform int uXrN;
uniform mat4 uXrC;
uniform mat4 uXrP;
uniform float uXrS;
uniform float uXrCell;
float sfBayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float sfBayer4(vec2 a) { return sfBayer2(floor(a * 0.5)) * 0.25 + sfBayer2(mod(a, 2.0)); }`;

const FRAG_BODY = /* glsl */ `
if (uXrN > 0) {
  float sfXrA = 0.0;
  for (int i = 0; i < ${MAX_XRAY}; i++) {
    if (i >= uXrN) break;
    vec4 c = uXrC[i];
    vec2 d = (gl_FragCoord.xy - c.xy) / max(c.zw, vec2(1.0));
    float e = dot(d, d);
    if (e >= 1.0) continue;
    vec4 p = uXrP[i];
    float front = smoothstep(p.z + 0.12, p.z + 0.5, vSfXrW.z);
    float up = smoothstep(p.y, p.y + 0.35, vSfXrW.y);
    float above = smoothstep(p.w - c.w * 0.2, p.w + c.w * 0.1, gl_FragCoord.y);
    sfXrA = max(sfXrA, (1.0 - smoothstep(0.35, 1.0, sqrt(e))) * front * up * above);
  }
  sfXrA *= uXrS;
  if (sfXrA > 0.0 && sfXrA > sfBayer4(mod(gl_FragCoord.xy / uXrCell, 4.0)) + 0.03) discard;
}`;

function inject(shader: THREE.WebGLProgramParametersWithUniforms): void {
  if (!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('#include <clipping_planes_fragment>')) return;
  Object.assign(shader.uniforms, XRAY_UNIFORMS);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>${VERT_DECL}`)
    .replace('#include <project_vertex>', `#include <project_vertex>${VERT_BODY}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>${FRAG_DECL}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${FRAG_BODY}`);
}

/** Patch one material (idempotent). Returns true when it is (now) xray-enabled. */
export function xrayPatchMaterial(m: THREE.Material): boolean {
  if (seen.has(m)) return !!m.userData.sfXray;
  seen.add(m);
  if (!eligible(m)) return false;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  // the default key is onBeforeCompile.toString(): capture it now, before the wrapper replaces it
  const baseKey = prevKey === defaultKey ? prev.toString() : null;
  m.onBeforeCompile = function (shader, r) {
    prev.call(this, shader, r);
    inject(shader);
  };
  m.customProgramCacheKey = function () {
    return (baseKey ?? prevKey.call(this)) + '|sfxr3';
  };
  m.userData.sfXray = true;
  m.needsUpdate = true;
  return true;
}

/** Write target i's vec4 into column i of a packed xray matrix (uXrC / uXrP). */
export function xraySetColumn(m: THREE.Matrix4, i: number, x: number, y: number, z: number, w: number): void {
  const e = m.elements;
  e[i * 4] = x;
  e[i * 4 + 1] = y;
  e[i * 4 + 2] = z;
  e[i * 4 + 3] = w;
}

const stack: THREE.Object3D[] = [];

/** Walk a subtree and patch every eligible mesh material (skips userData.noXray subtrees). */
export function xrayPatchTree(root: THREE.Object3D): void {
  stack.length = 0;
  stack.push(root);
  while (stack.length) {
    const o = stack.pop()!;
    if (o.userData.noXray) continue;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(o as unknown as THREE.Points).isPoints) {
      const mm = mesh.material;
      if (Array.isArray(mm)) for (const x of mm) xrayPatchMaterial(x);
      else if (mm) xrayPatchMaterial(mm);
    }
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) stack.push(ch[i]);
  }
}

/** A character to keep visible: feet position and body height (world units). */
export interface XrayTarget {
  x: number;
  /** Ground / feet height. */
  y: number;
  z: number;
  /** Body height (default 1.5). */
  h?: number;
}
