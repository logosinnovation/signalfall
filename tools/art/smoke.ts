// Contract smoke test for the art library.  npx tsx tools/art/smoke.ts
// Exits 1 with a list of failures; prints "art smoke: OK" otherwise.

import { art } from '../../src/art/index';
import type { CharacterOpts, SpriteSheet } from '../../src/contracts/art';

const fails: string[] = [];
const check = (ok: boolean, msg: string): void => { if (!ok) fails.push(msg); };

const errors: unknown[] = [];
const origError = console.error;
console.error = (...a: unknown[]): void => { errors.push(a); origError(...a); };

// Unknown ids → undefined, never throw.
check(art.sprite('nope') === undefined, 'sprite(nope) should be undefined');
check(art.texture('nope') === undefined, 'texture(nope) should be undefined');
check(art.portrait('nope') === undefined, 'portrait(nope) should be undefined');
check(art.icon('nope') === undefined, 'icon(nope) should be undefined');

// Generators / placeholders.
const opts: CharacterOpts = { skin: 2, hairStyle: 'afro', hairColor: '#24202e', outfit: 'suit_helmet', outfitColor: '#9c6bff', build: 'tall', accessory: 'visor' };
const c1 = art.character(opts), c2 = art.character({ ...opts });
check(c1 === c2, 'character() should cache by opts');
check(c1 !== art.character({ ...opts, skin: 0 }), 'different opts should give a different sheet');
const p = art.characterPortrait(opts);
check(p.image.w === 48 && p.image.h === 48, 'characterPortrait should be 48x48');
const logo = art.logo();
check(logo.w > 0 && logo.h > 0 && logo.data.length === logo.w * logo.h * 4, 'logo() should return an image');

function validateSheet(s: SpriteSheet, label: string): void {
  check(!!s.anims['idle_down'], `${label}: missing idle_down`);
  check(s.image.data.length === s.image.w * s.image.h * 4, `${label}: bad data length`);
  const cells = Math.floor(s.image.w / s.frameW) * Math.floor(s.image.h / s.frameH);
  for (const [n, a] of Object.entries(s.anims)) {
    check(a.frames.length > 0, `${label}.${n}: no frames`);
    for (const f of a.frames) check(f >= 0 && f < cells, `${label}.${n}: frame ${f} out of range (${cells} cells)`);
  }
  let badAlpha = 0;
  for (let i = 3; i < s.image.data.length; i += 4) { const v = s.image.data[i]!; if (v !== 0 && v !== 255) badAlpha++; }
  check(badAlpha === 0, `${label}: ${badAlpha} pixels with partial alpha`);
  if (s.emissive) check(s.emissive.w === s.image.w && s.emissive.h === s.image.h, `${label}: emissive size mismatch`);
}

for (const id of art.listSprites()) {
  const s = art.sprite(id);
  check(!!s, `sprite ${id} failed to generate`);
  if (s) { check(s.id === id, `sprite ${id} has id ${s.id}`); validateSheet(s, id); }
}
validateSheet(c1, 'character(opts)');

const eng = art.sprite('robot_engineer');
for (const d of ['down', 'up', 'left', 'right']) for (const k of ['idle', 'move']) {
  check(!!eng?.anims[`${k}_${d}`], `robot_engineer missing ${k}_${d}`);
}
const doll = art.sprite('npc_doll_proof');
for (const d of ['down', 'up', 'right']) {
  check(doll?.anims[`idle_${d}`]?.frames.length === 2, `doll idle_${d} should have 2 frames`);
  check(doll?.anims[`walk_${d}`]?.frames.length === 4, `doll walk_${d} should have 4 frames`);
}

for (const id of art.listTextures()) {
  const t = art.texture(id);
  check(!!t, `texture ${id} failed`);
  if (!t) continue;
  for (const v of t.variants ?? []) check(v.w === t.image.w && v.h === t.image.h, `${id}: variant size differs`);
  if (t.emissive) check(t.emissive.w === t.image.w && t.emissive.h === t.image.h, `${id}: emissive size differs`);
  check(t.image.w === 16 && t.image.h % 16 === 0, `${id}: should be 16xN`);
}
for (const id of ['t_moon_regolith', 't_metal_floor', 't_hab_wall']) check(!!art.texture(id), `missing ${id}`);
check((art.texture('t_moon_regolith')?.variants?.length ?? 0) >= 3, 't_moon_regolith needs 3 variants');

check(errors.length === 0, `${errors.length} console.error calls`);
console.error = origError;

if (fails.length) {
  console.log('art smoke: FAIL\n  ' + fails.join('\n  '));
  process.exit(1);
}
console.log(`art smoke: OK (${art.listSprites().length} sprites, ${art.listTextures().length} textures)`);
