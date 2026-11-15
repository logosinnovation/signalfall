// Planet zones: hazard patches (health drain via src/systems/gates hazardTick unless the suit mod protects, a pulsing
// screen tint and a HUD warning naming the mod), dark zones (a darkness overlay with a light radius around the
// player until the zone's gate is solved or the relay is restored; the Scientist's scanner light reaches further)
// and storm zones (wind streaks, gust particles and a push until the storm is solved or the relay restored).
// Ambient dark/storm patches with no gate in front of them (the generator scatters a few for mood) are softer: a
// lighter darkness with a wider lamp radius and a gentler push, lifted when the relay is restored.

import type { EmitterHandle, UI, WorldScene } from '../../engine';
import { SUIT_MODS, type Hazard } from '../../contracts/gameplay';
import type { Role } from '../../contracts/state';
import type { PlanetLayout, PlanetZone } from '../../systems/planetgen';
import { gs } from '../../game';

const HAZARD_STYLE: Record<Exclude<Hazard, 'none'>, { label: string; tint: string; text: string }> = {
  heat: { label: 'EXTREME HEAT', tint: '#ff6a1f', text: '#ffb85c' },
  cold: { label: 'DEEP COLD', tint: '#6fc8ff', text: '#c8f8ff' },
  toxic: { label: 'TOXIC AIR', tint: '#7fdc3a', text: '#a6e07a' },
  radiation: { label: 'RADIATION', tint: '#d6ff3a', text: '#e8ff9a' },
};

interface ZoneRt {
  z: PlanetZone;
  /** Gate whose solving lifts this zone (dark/storm behind a gate), or null. */
  gateId: string | null;
  /** Soft mood patch (planetgen's `PlanetZone.ambient`): only the relay lifts it. */
  ambient: boolean;
}

export class Zones {
  private list: ZoneRt[];
  hazard: Hazard | null = null;
  dark = false;
  storm = false;
  /** The current dark/storm patch is ambient (no gate lifts it). */
  ambient = false;
  private darkK = 0;
  private stormK = 0;
  private hazK = 0;
  private gust: EmitterHandle | null = null;
  private t = 0;
  private windA = 0;
  /** Drain in the last tick (HUD readout). */
  drain = 0;

  constructor(private scene: WorldScene, layout: PlanetLayout, private isSolved: (gateId: string) => boolean, private calm: () => boolean, private role: Role) {
    this.list = layout.zones.map((z) => {
      const ambient = z.ambient === true;
      // the gate lookup only finds which gate lifts a gated zone; the generator marks the ambient ones
      const g = !ambient && (z.kind === 'dark' || z.kind === 'storm') ? layout.gates.find((g) => g.leadsTo === z.region && g.type === z.kind) : undefined;
      return { z, gateId: g?.id ?? null, ambient };
    });
    // wind direction from the layout seed (deterministic)
    this.windA = ((layout.seed >>> 3) % 360) * (Math.PI / 180);
  }

  private inside(x: number, z: number, zone: PlanetZone): boolean {
    return zone.rects.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  }

  /** Hazard name of the mod that protects against it ("Thermal Lining"). */
  static modFor(h: Hazard): { id: string; name: string } | null {
    const m = SUIT_MODS.find((s) => s.hazard === h);
    return m ? { id: m.id, name: m.name } : null;
  }

  update(dt: number, hazardTick: (h: Hazard, dt: number) => number): void {
    this.t += dt;
    const p = this.scene.player;
    this.hazard = null;
    this.dark = false;
    this.storm = false;
    this.ambient = false;
    this.drain = 0;
    if (p) {
      for (const r of this.list) {
        if (!this.inside(p.x, p.z, r.z)) continue;
        const lifted = this.calm() || (r.gateId !== null && this.isSolved(r.gateId));
        if (r.z.kind === 'hazard' && r.z.hazard && r.z.hazard !== 'none') this.hazard = r.z.hazard;
        else if (r.z.kind === 'dark' && !lifted) {
          this.dark = true;
          this.ambient = r.ambient;
        } else if (r.z.kind === 'storm' && !lifted) {
          this.storm = true;
          this.ambient = r.ambient;
        }
      }
    }
    const k = (cur: number, on: boolean, rate: number): number => Math.max(0, Math.min(1, cur + (on ? dt * rate : -dt * rate)));
    this.darkK = k(this.darkK, this.dark, 2);
    this.stormK = k(this.stormK, this.storm, 1.5);
    this.hazK = k(this.hazK, !!this.hazard, 3);
    if (this.hazard && this.scene.controlActive) this.drain = hazardTick(this.hazard, dt);
    // storm: gusts push the player (never enough to stop them) and blow debris across
    if (this.storm && p && this.scene.controlActive) {
      const gust = (0.9 + 0.6 * Math.max(0, Math.sin(this.t * 1.3)) + 0.3 * Math.sin(this.t * 3.7)) * (this.ambient ? 0.55 : 1);
      const ang = this.windA + Math.sin(this.t * 0.4) * 0.35;
      p.move(Math.cos(ang) * gust * dt, Math.sin(ang) * gust * dt);
      if (!this.gust) this.gust = this.scene.particles.emitter('dust', { rate: 70, at: () => (this.scene.player ? { x: this.scene.player.x - Math.cos(ang) * 4, y: 0.8, z: this.scene.player.z - Math.sin(ang) * 4 } : null), radius: 5 });
    } else if (this.gust) {
      this.gust.stop();
      this.gust = null;
    }
  }

  draw(ui: UI): void {
    const p = this.scene.player;
    const warns: [string, string][] = [];
    // darkness with a light radius around the player
    if (this.darkK > 0.01 && p) {
      const sp = this.scene.toUI(p.x, p.y + 0.7, p.z);
      if (sp) {
        const ctx = ui.ctx;
        const wide = this.ambient ? 1.35 : 1;
        const r0 = (this.role === 'scientist' ? 46 : 30) * wide;
        const r1 = (this.role === 'scientist' ? 104 : 74) * wide;
        const flick = 1 + Math.sin(this.t * 9) * 0.02;
        const g = ctx.createRadialGradient(sp.x, sp.y, r0 * flick, sp.x, sp.y, r1 * flick);
        g.addColorStop(0, 'rgba(5,6,16,0)');
        g.addColorStop(1, `rgba(5,6,16,${((this.ambient ? 0.68 : 0.9) * this.darkK).toFixed(3)})`);
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, ui.w, ui.h);
        if (this.dark) warns.push([this.ambient ? 'DEEP SHADOW • stay close to the lamp light' : 'DARK ZONE • visibility low', '#c9b3ff']);
      }
    }
    // storm streaks
    if (this.stormK > 0.01) {
      const ang = this.windA;
      const dx = Math.cos(ang), dy = Math.sin(ang) * 0.5;
      for (let i = 0; i < 46; i++) {
        const seed = i * 97.13;
        const x = ((seed * 13.7 + this.t * 260 * (0.6 + (i % 5) * 0.12)) % (ui.w + 80)) - 40;
        const y = (seed * 7.31 + Math.sin(this.t + i) * 8) % ui.h;
        const len = 10 + (i % 4) * 5;
        for (let k = 0; k < len; k += 2) ui.rect(x + dx * k, y + dy * k, 1, 1, '#e8e4dc', 0.35 * this.stormK);
      }
      ui.rect(0, 0, ui.w, ui.h, '#8a7a5c', 0.12 * this.stormK);
      if (this.storm) warns.push(['STORM FRONT • the wind is pushing you', '#ffe2a8']);
    }
    // hazard tint + warning
    if (this.hazK > 0.01) {
      const h = (this.hazard ?? 'heat') as Exclude<Hazard, 'none'>;
      const st = HAZARD_STYLE[h] ?? HAZARD_STYLE.heat;
      const pulse = 0.1 + 0.06 * Math.sin(this.t * 4);
      const mod = Zones.modFor(h);
      const safe = !!mod && gs().player.suit.mods.includes(mod.id);
      ui.rect(0, 0, ui.w, ui.h, st.tint, (safe ? 0.04 : pulse) * this.hazK);
      if (this.hazard) {
        const msg = safe ? `${st.label} • ${mod!.name} protects you` : `${st.label} • -${(this.drain * 60).toFixed(1)}/s health${mod ? ` • ${mod.name} protects` : ''}`;
        warns.push([msg, safe ? '#a6e07a' : st.text]);
      }
    }
    // warnings: stacked panels above the hotbar (clear of the area banner and the objective)
    if (!this.scene.inCutscene) {
      warns.forEach(([msg, color], i) => {
        const w = Math.min(ui.w - 16, ui.measure(msg, 'small') + 26);
        const x = Math.round(ui.w / 2 - w / 2), y = ui.h - 98 - i * 20;
        ui.panel(x, y, w, 18, { accent: color, alpha: 0.9 });
        ui.icon('i_alert', x + 3, y + 1);
        ui.text(msg, x + 20, y + 5, { font: 'small', color });
      });
    }
  }

  dispose(): void {
    this.gust?.stop();
    this.gust = null;
  }
}
