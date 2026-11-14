// Dev page: audition every music track, jingle, SFX, ambience bed and voice.
// Served by Vite at http://localhost:5173/tools/audio/jukebox.html (npm run dev).

import { AMBIENCE_IDS, JINGLE_IDS, MUSIC_IDS, SFX_IDS, VOICE_IDS } from '../../src/contracts/audio';
import type { AmbienceId, MusicId } from '../../src/contracts/audio';
import { createAudio, getAudioDebug } from '../../src/audio/index';

const audio = createAudio();
const dbg = getAudioDebug(audio);

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function btn(parent: HTMLElement, label: string, cls: string, onClick: (e: MouseEvent) => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  if (cls) b.className = cls;
  b.addEventListener('click', (e) => {
    audio.unlock();
    onClick(e);
  });
  parent.appendChild(b);
  return b;
}

// ---------------------------------------------------------------- sliders
function slider(label: string, min: number, max: number, step: number, value: number, onInput: (v: number) => void): void {
  const wrap = document.createElement('label');
  wrap.className = 'sl';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  const out = document.createElement('output');
  out.textContent = value.toFixed(2);
  input.addEventListener('input', () => {
    audio.unlock();
    const v = Number(input.value);
    out.textContent = v.toFixed(2);
    onInput(v);
  });
  wrap.append(name, input, out);
  $('sliders').appendChild(wrap);
}

const vols = { master: 0.9, music: 0.8, sfx: 0.9 };
slider('intensity', 0, 1, 0.01, 0, (v) => audio.setIntensity(v));
slider('muffle', 0, 1, 0.01, 0, (v) => audio.setMuffle(v));
slider('master', 0, 1, 0.01, vols.master, (v) => audio.setVolumes({ master: v }));
slider('music', 0, 1, 0.01, vols.music, (v) => audio.setVolumes({ music: v }));
slider('sfx', 0, 1, 0.01, vols.sfx, (v) => audio.setVolumes({ sfx: v }));

// ---------------------------------------------------------------- music
const musicButtons = new Map<MusicId, HTMLButtonElement>();
for (const id of MUSIC_IDS) {
  const b = btn($('music'), id, '', (e) => {
    audio.playMusic(id, { fade: 1.0, restart: e.shiftKey });
  });
  musicButtons.set(id, b);
}
$('stop').addEventListener('click', () => audio.stopMusic(1));
$('stopamb').addEventListener('click', () => audio.ambience(null, 0.8));

// ---------------------------------------------------------------- jingles, ambience, voices
for (const id of JINGLE_IDS) btn($('jingles'), id, 'jingle', () => audio.jingle(id));

const ambButtons = new Map<AmbienceId, HTMLButtonElement>();
for (const id of AMBIENCE_IDS) {
  ambButtons.set(id, btn($('amb'), id, 'amb', () => audio.ambience(id, 1.2)));
}

for (const id of VOICE_IDS) {
  const b = document.createElement('button');
  b.textContent = id;
  b.className = 'voice';
  let t: number | undefined;
  const start = (): void => {
    audio.unlock();
    audio.voice(id, 1);
    t = window.setInterval(() => audio.voice(id, 1), 42);
  };
  const stop = (): void => {
    if (t !== undefined) window.clearInterval(t);
    t = undefined;
  };
  b.addEventListener('pointerdown', start);
  b.addEventListener('pointerup', stop);
  b.addEventListener('pointerleave', stop);
  $('voices').appendChild(b);
}

// ---------------------------------------------------------------- sfx grouped by prefix
const groups: [string, (id: string) => boolean][] = [
  ['UI', (id) => id.startsWith('ui_')],
  ['Footsteps', (id) => id.startsWith('step_')],
  ['Robots', (id) => id.startsWith('robot_')],
  ['Ship', (id) => /^(jump_|ship_|hull_|system_)/.test(id)],
  ['Relay and comms', (id) => /^(relay_|static_|radio_)/.test(id)],
  [
    'Field combat and abilities',
    (id) => /^(tool_|hit_|enemy_|explosion_|dash|shield_|pickup|heal|build|tether|scan|weather|cannon|demolish|turret|stasis|cloak)/.test(id),
  ],
];
const used = new Set<string>();
const sfxRoot = $('sfx');
const makeGroup = (title: string, ids: readonly string[]): void => {
  const h = document.createElement('h3');
  h.textContent = title;
  const row = document.createElement('div');
  row.className = 'row';
  sfxRoot.append(h, row);
  for (const id of ids) btn(row, id, '', () => audio.sfx(id as (typeof SFX_IDS)[number]));
};
for (const [title, test] of groups) {
  const ids = SFX_IDS.filter((id) => test(id));
  for (const id of ids) used.add(id);
  makeGroup(title, ids);
}
makeGroup('World', SFX_IDS.filter((id) => !used.has(id)));

// ---------------------------------------------------------------- demo all sfx
let demoTimer: number | undefined;
$('demo').addEventListener('click', () => {
  audio.unlock();
  const status = $('status');
  if (demoTimer !== undefined) {
    window.clearInterval(demoTimer);
    demoTimer = undefined;
    status.textContent = '';
    return;
  }
  let i = 0;
  demoTimer = window.setInterval(() => {
    if (i >= SFX_IDS.length) {
      window.clearInterval(demoTimer);
      demoTimer = undefined;
      status.textContent = 'demo finished';
      return;
    }
    const id = SFX_IDS[i++];
    status.textContent = `sfx ${i}/${SFX_IDS.length}: ${id}`;
    audio.sfx(id);
  }, 1100);
});

// ---------------------------------------------------------------- frame loop: update() + meter + labels
const meter = $('meter').firstElementChild as HTMLElement;
const dbEl = $('db');
const nowEl = $('now');
const buf = new Float32Array(1024);
let peakHold = -120;
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  audio.update(dt);
  const an = dbg?.analyser();
  if (an) {
    an.getFloatTimeDomainData(buf);
    let p = 0;
    for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i]));
    const db = p > 0 ? 20 * Math.log10(p) : -120;
    peakHold = Math.max(db, peakHold - 20 * dt);
    meter.style.width = `${Math.max(0, Math.min(100, ((peakHold + 60) / 60) * 100))}%`;
    dbEl.textContent = peakHold > -119 ? `${peakHold.toFixed(1)} dB` : '-inf dB';
    dbEl.classList.toggle('clip', peakHold > -1);
  }
  const info = dbg?.info();
  if (info) {
    nowEl.textContent = info.id
      ? `${info.id}: section ${info.section}, bar ${info.bar + 1}, loops ${info.loops}`
      : `no music${dbg?.ambience() ? ` | ambience ${dbg.ambience()}` : ''}`;
    for (const [id, b] of musicButtons) b.classList.toggle('on', id === info.id);
  }
  const amb = dbg?.ambience() ?? null;
  for (const [id, b] of ambButtons) b.classList.toggle('on', id === amb);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });
