// Post-processing shaders: tilt-shift (top/bottom depth blur, one pass per axis) and a combined
// grade + vignette + grain pass that runs after OutputPass (display-referred values).

import * as THREE from 'three';

/** Separable tilt-shift blur. Blur grows with distance from the focus line `focus` (uv y). */
export const TiltShiftShader = {
  name: 'SFTiltShift',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    dir: { value: new THREE.Vector2(1, 0) },
    amount: { value: 1.6 },
    focus: { value: 0.45 },
    band: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 dir;
uniform float amount;
uniform float focus;
uniform float band;
varying vec2 vUv;
void main() {
  float d = max(0.0, abs(vUv.y - focus) - band);
  // inside the focus band (and where the blur is under a quarter pixel) just copy: saves 8 taps per pixel
  if (amount * d < 0.25) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
  vec2 s = dir * amount * d;
  vec4 sum = vec4(0.0);
  sum += texture2D(tDiffuse, vUv - 4.0 * s) * 0.051;
  sum += texture2D(tDiffuse, vUv - 3.0 * s) * 0.0918;
  sum += texture2D(tDiffuse, vUv - 2.0 * s) * 0.12245;
  sum += texture2D(tDiffuse, vUv - 1.0 * s) * 0.1531;
  sum += texture2D(tDiffuse, vUv) * 0.1633;
  sum += texture2D(tDiffuse, vUv + 1.0 * s) * 0.1531;
  sum += texture2D(tDiffuse, vUv + 2.0 * s) * 0.12245;
  sum += texture2D(tDiffuse, vUv + 3.0 * s) * 0.0918;
  sum += texture2D(tDiffuse, vUv + 4.0 * s) * 0.051;
  gl_FragColor = sum;
}`,
};

export const GradeShader = {
  name: 'SFGrade',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    exposure: { value: 1 },
    contrast: { value: 1.05 },
    saturation: { value: 1.05 },
    tint: { value: new THREE.Color(1, 1, 1) },
    lift: { value: new THREE.Color(0, 0, 0) },
    vignette: { value: 0.35 },
    grain: { value: 0.025 },
    time: { value: 0 },
    aspect: { value: 16 / 9 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float exposure;
uniform float contrast;
uniform float saturation;
uniform vec3 tint;
uniform vec3 lift;
uniform float vignette;
uniform float grain;
uniform float time;
uniform float aspect;
varying vec2 vUv;
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec4 src = texture2D(tDiffuse, vUv);
  vec3 c = src.rgb * exposure;
  c = (c - 0.5) * contrast + 0.5;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = c * tint + lift * (1.0 - c);
  vec2 d = (vUv - 0.5) * vec2(aspect, 1.0) / max(aspect, 1.0);
  float v = smoothstep(0.85, 0.25, length(d) * 1.25);
  c *= mix(1.0, v, vignette);
  c += (h12(gl_FragCoord.xy + fract(time) * 917.0) - 0.5) * grain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
};


/**
 * OutputPass (tone mapping + sRGB) fused with the grade (exposure, contrast, saturation, tint, lift, vignette, grain):
 * one full-screen pass instead of two. Install with fuseGrade(outputPass, gradePass.uniforms).
 */
export const OUTPUT_GRADE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform float exposure;
uniform float contrast;
uniform float saturation;
uniform vec3 tint;
uniform vec3 lift;
uniform float vignette;
uniform float grain;
uniform float time;
uniform float aspect;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  gl_FragColor = texture2D(tDiffuse, vUv);
  #ifdef LINEAR_TONE_MAPPING
    gl_FragColor.rgb = LinearToneMapping(gl_FragColor.rgb);
  #elif defined(REINHARD_TONE_MAPPING)
    gl_FragColor.rgb = ReinhardToneMapping(gl_FragColor.rgb);
  #elif defined(CINEON_TONE_MAPPING)
    gl_FragColor.rgb = CineonToneMapping(gl_FragColor.rgb);
  #elif defined(ACES_FILMIC_TONE_MAPPING)
    gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);
  #elif defined(AGX_TONE_MAPPING)
    gl_FragColor.rgb = AgXToneMapping(gl_FragColor.rgb);
  #elif defined(NEUTRAL_TONE_MAPPING)
    gl_FragColor.rgb = NeutralToneMapping(gl_FragColor.rgb);
  #endif
  #ifdef SRGB_TRANSFER
    gl_FragColor = sRGBTransferOETF(gl_FragColor);
  #endif
  vec3 c = gl_FragColor.rgb * exposure;
  c = (c - 0.5) * contrast + 0.5;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = c * tint + lift * (1.0 - c);
  vec2 d = (vUv - 0.5) * vec2(aspect, 1.0) / max(aspect, 1.0);
  float v = smoothstep(0.85, 0.25, length(d) * 1.25);
  c *= mix(1.0, v, vignette);
  c += (h12(gl_FragCoord.xy + fract(time) * 917.0) - 0.5) * grain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
