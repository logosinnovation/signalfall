// REBOOT DEFENSE: while the relay reboots (a progress ring fills on the tower), waves of hushed robots converge
// from the nests and the wilds. Machines standing next to the relay jam it (the ring slows and flashes). The ring
// fills by time (a jam slows it, never past twice the duration), so the defense always completes unless the
// player is downed. Juno and both robots fight on their
// own (combat AI). Difficulty scales the waves, the enemy mix and the duration.

import type { EnemyHandle, CombatController } from '../../systems/combat';
import type { UI, WorldScene } from '../../engine';
import type { PlanetLayout } from '../../systems/planetgen';
import { drawRing } from './relayfx';

export interface DefenseOpts {
  duration: number;
  waves: number;
  perWave: number;
  types: string[];
  hpMul: number;
  dmgMul: number;
  /** A new wave waits while this many defense machines are still up (no snowballing). */
  maxAlive: number;
}

export function defenseOpts(difficulty: number, tutorial: boolean): DefenseOpts {
  const d = Math.max(1, Math.min(5, difficulty));
  if (tutorial) return { duration: 28, waves: 2, perWave: 3, types: ['crawler', 'crawler', 'swarmling'], hpMul: 0.95, dmgMul: 0.7, maxAlive: 5 };
  const types =
    d <= 1 ? ['crawler', 'crawler', 'swarmling']
    : d === 2 ? ['crawler', 'drone', 'swarmling', 'crawler']
    : d === 3 ? ['crawler', 'drone', 'swarmling', 'brute', 'drone']
    : ['crawler', 'drone', 'brute', 'swarmling', 'drone', 'brute'];
  return {
    duration: 38 + d * 3,
    waves: 3 + (d >= 4 ? 1 : 0),
    perWave: 2 + Math.round(d * 0.8),
    types,
    hpMul: 0.85 + 0.15 * (d - 1),
    dmgMul: 0.8 + 0.12 * (d - 1),
    maxAlive: 4 + d,
  };
}

export class Defense {
  k = 0;
  t = 0;
  wave = 0;
  jammed = false;
  done = false;
  readonly spawned: EnemyHandle[] = [];
  private nextWaveT = 1.2;
  private points: { x: number; z: number }[];
  private sfxT = 0;

  constructor(
    private scene: WorldScene,
    private combat: CombatController,
    private layout: PlanetLayout,
    readonly o: DefenseOpts,
    private seed: number,
  ) {
    this.points = this.spawnPoints();
  }

  /** Spawn points 8-14 units from the relay that can walk to it (nests first). */
  private spawnPoints(): { x: number; z: number }[] {
    const r = this.layout.relay;
    const tgt = r.interact;
    const col = this.scene.collision;
    const ok = (x: number, z: number): boolean => {
      const tile = this.scene.map.tileAt(x, z);
      if (!tile || !tile.walk) return false;
      const reg = this.layout.regionGrid[Math.floor(z) * this.layout.cols + Math.floor(x)] ?? -1;
      if (reg < 0) return false;
      const path = col.findPath(x, z, tgt.x, tgt.z, { r: 0.3, maxNodes: 3000 });
      return !!path && path.length < 40;
    };
    const out: { x: number; z: number }[] = [];
    for (const p of this.layout.pois) {
      if (p.kind !== 'nest') continue;
      const d = Math.hypot(p.x - r.x, p.z - r.z);
      if (d > 6 && d < 18 && ok(p.x + 1, p.z + 1)) out.push({ x: p.x + 1, z: p.z + 1 });
    }
    for (let i = 0; i < 24 && out.length < 5; i++) {
      const a = ((this.seed % 360) * Math.PI) / 180 + (i * Math.PI * 2) / 7.3;
      const rad = 9 + (i % 4) * 1.5;
      const x = r.interact.x + Math.cos(a) * rad, z = r.interact.z + Math.sin(a) * rad;
      if (out.some((q) => Math.hypot(q.x - x, q.z - z) < 4)) continue;
      if (ok(x, z)) out.push({ x, z });
    }
    if (!out.length) out.push({ x: r.interact.x + 6, z: r.interact.z + 4 }, { x: r.interact.x - 6, z: r.interact.z + 4 });
    return out;
  }

  private spawnWave(): void {
    this.wave++;
    const n = this.o.perWave + (this.wave === this.o.waves ? 1 : 0);
    const r = this.layout.relay.interact;
    for (let i = 0; i < n; i++) {
      const p = this.points[(i + this.wave) % this.points.length]!;
      const id = this.o.types[(i * 3 + this.wave * 5 + this.seed) % this.o.types.length]!;
      const h = this.combat.spawnEnemy(id, p.x + ((i % 3) - 1) * 0.8, p.z + (Math.floor(i / 3) - 0.5) * 0.8, {
        group: `defense_${this.wave}`, home: { x: r.x, z: r.z }, aggro: true, hpMul: this.o.hpMul, dmgMul: this.o.dmgMul,
      });
      this.spawned.push(h);
      this.scene.particles.burst('glitch', p.x, 0.6, p.z, 10, { radius: 0.6 });
    }
    this.scene.audio.sfx('static_burst', { volume: 0.5 });
    this.scene.ui.toast(this.wave === this.o.waves ? `Final wave: hushed units converging!` : `Wave ${this.wave}: hushed units converging`, 'i_alert');
  }

  update(dt: number): void {
    if (this.done) return;
    if (!this.scene.controlActive) return; // pause with dialogue/menus
    this.t += dt;
    if (this.wave < this.o.waves && this.t >= this.nextWaveT) {
      const alive = this.spawned.filter((e) => e.state !== 'gone' && e.state !== 'disabled' && e.state !== 'rebooting' && e.state !== 'leaving').length;
      if (alive + this.o.perWave <= this.o.maxAlive + 1 || this.t >= this.nextWaveT + 8) {
        this.spawnWave();
        this.nextWaveT = this.t + this.o.duration / (this.o.waves + 0.4);
      }
    }
    const r = this.layout.relay;
    // only machines actively pressing the tower jam it (idle guards and stunned units do not)
    this.jammed = this.combat.enemies.some((e) => e.def.hushed && (e.state === 'chase' || e.state === 'windup' || e.state === 'attack') && Math.hypot(e.actor.x - r.interact.x, e.actor.z - r.interact.z) < 3.4);
    // a jam slows the ring but never stalls it: the reboot always finishes within twice its duration
    this.k = Math.min(1, Math.max(this.k + (dt / this.o.duration) * (this.jammed ? 0.45 : 1), this.t / (this.o.duration * 2)));
    this.sfxT -= dt;
    if (this.sfxT <= 0) {
      this.scene.audio.sfx(this.jammed ? 'static_burst' : 'relay_tune', { volume: this.jammed ? 0.18 : 0.22, pitch: 0.6 + this.k * 0.9 });
      this.sfxT = this.jammed ? 0.9 : 1.6;
    }
    if (this.k >= 1) this.done = true;
  }

  draw(ui: UI): void {
    const r = this.layout.relay;
    drawRing(ui, this.scene, r.x, 3.2, r.z, this.k, this.jammed, this.t);
    // top bar
    // narrow enough to sit between the objective (top-left) and the toasts (top-right)
    const w = Math.max(120, Math.min(170, ui.w - 300));
    const x = Math.round(ui.w / 2 - w / 2), y = 26;
    ui.panel(x - 6, y - 14, w + 12, 30, { accent: this.jammed ? '#ff5a5f' : '#6fe6ff' });
    ui.text(this.jammed ? 'RELAY JAMMED • clear the tower!' : `REBOOTING • WAVE ${Math.max(1, this.wave)}/${this.o.waves}`, ui.w / 2, y - 10, { font: 'small', color: this.jammed ? '#ff5a5f' : '#c8f8ff', align: 'center' });
    ui.bar(x, y + 2, w, 7, this.k, 1, this.jammed ? '#ff4fd8' : '#6fe6ff', { segments: 24 });
  }
}
