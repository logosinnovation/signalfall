// First-run graphics quality: integrated / software GPUs start on 'medium', a saved setting is never overridden.
// npx tsx tests/spine/quality.test.ts (Node, no DOM: detectRenderer() returns null here).

import { memoryStorage } from '../../src/engine/core/save';
import { defaultQualityFor, detectRenderer, isIntegratedGpu, SettingsStore } from '../../src/engine/core/settings';

let pass = 0, fail = 0;
const ok = (label: string, cond: boolean): void => {
  if (cond) pass++;
  else {
    fail++;
    console.log(`  FAIL ${label}`);
  }
};

const INTEGRATED = [
  'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'Intel(R) Iris(TM) Xe Graphics',
  'Mesa Intel(R) HD Graphics 530 (SKL GT2)',
  'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
  'llvmpipe (LLVM 15.0.7, 256 bits)',
  'Mali-G78',
  'Adreno (TM) 650',
  'Apple GPU',
  'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)',
  'Microsoft Basic Render Driver',
];
const DISCRETE = [
  'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'AMD Radeon RX 6800 XT',
  'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)',
  'ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max, Unspecified Version)',
];
for (const r of INTEGRATED) {
  ok(`integrated: ${r}`, isIntegratedGpu(r));
  ok(`medium on ${r}`, defaultQualityFor(r) === 'medium');
}
for (const r of DISCRETE) {
  ok(`discrete: ${r}`, !isIntegratedGpu(r));
  ok(`high on ${r}`, defaultQualityFor(r) === 'high');
}
ok('unknown renderer keeps the default', defaultQualityFor(null) === 'high' && defaultQualityFor('') === 'high');
ok('no DOM: detectRenderer() is null and never throws', detectRenderer() === null);

// first run vs saved settings
{
  const st = new SettingsStore(memoryStorage());
  ok('empty storage is a first run', st.firstRun === true);
  ok('first run in Node (no renderer) keeps high', st.get().quality === 'high');
}
{
  const mem = memoryStorage();
  mem.setItem('signalfall.settings', JSON.stringify({ quality: 'low' }));
  const st = new SettingsStore(mem);
  ok('saved settings are not a first run', st.firstRun === false);
  ok('a saved quality is kept', st.get().quality === 'low');
}
{
  const mem = memoryStorage();
  mem.setItem('signalfall.settings', JSON.stringify({ quality: 'high', music: 0.2 }));
  const st = new SettingsStore(mem);
  ok('a saved high is never lowered', st.get().quality === 'high');
}

console.log(`quality: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
