// Field abilities on planets: keys 1-4 (robot) and Q/F (role skills) act on encounter units (src/game/field.ts holds
// the table): hold a unit in place, lure it off, cloak past it, scan it, land a first strike before contact (the
// engagement starts with the enemy dented or with a status), or patch the squad between engagements. Beside a gate the
// key still opens the gate (scene.gateKeys runs first and consumes it). Cooldowns run on the units' clock, which stops
// during cutscenes, dialogue and modals. The HUD strip and its hint line are in fieldhud.ts.

import { sfx } from '../../engine';
import type { SfxId } from '../../contracts/audio';
import { ABILITIES } from '../../contracts/gameplay';
import { FIELD_USES, gs, type FieldUse } from '../../game';
import { statsOf, statusImmune, unitFromCrew, unitFromLead, writeCrew, writeLead } from '../../systems/battle';
import { PLAYER_SKILLS, ROBOT_SLOTS } from '../../systems/gates';
import { addStrike, NOTICE_RANGE } from './encounters';
import { unitLabel, type EncounterUnit } from './units';
import type { PlanetScene } from './scene';

export const FIELD_KEYS = ['ability1', 'ability2', 'ability3', 'ability4', 'skillA', 'skillB'] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

const SFX: Record<string, SfxId> = {
  construct: 'build', repair: 'heal', turret: 'turret', fortify: 'shield_up', patch: 'heal', barricade: 'build',
  tether: 'tether', recon: 'scan', dart: 'hit_enemy', decoy: 'cloak', pulse_scan: 'scan', cloak: 'cloak',
  weather: 'weather', experiment: 'status_shorted', stasis: 'stasis', bloom: 'heal', analyze: 'scan', synthesize: 'heal',
  cannon: 'cannon', demolish: 'demolish', shield_bubble: 'shield_up', barrage: 'explosion_small', overcharge: 'tool_overheat', breach: 'explosion_small',
};

export interface FieldSlot {
  key: FieldKey;
  id: string;
  name: string;
  icon: string;
  use: FieldUse;
  robot: boolean;
  /** Robot level the ability needs (0 = ready). */
  locked: number;
  /** Seconds of cooldown left. */
  cd: number;
}

export class FieldAbilities {
  private ready: Record<string, number> = {};
  private cloakTint = false;
  /** Last ability used (HUD highlight) and when (units' clock). */
  last = { id: '', at: -9 };

  constructor(private sc: PlanetScene) {}

  /** The HUD tooltip for the slot just used is up (3.5 s); other bottom-centre hints step aside meanwhile. */
  tipShown(): boolean {
    return !!this.last.id && this.now - this.last.at < 3.5;
  }

  /** A unit is close enough that the HUD shows the field-key line (fieldhud.ts). */
  unitsClose(): boolean {
    const p = this.sc.player;
    return !!p && !!this.sc.units?.live.some((u) => Math.hypot(u.actors[0]!.x - p.x, u.actors[0]!.z - p.z) < NOTICE_RANGE + 3);
  }

  private get now(): number {
    return this.sc.units?.time ?? 0;
  }

  /** The six key slots for the current robot and role. */
  slots(): FieldSlot[] {
    const s = gs(), sc = this.sc;
    const rr = s.robot.role ?? sc.role;
    const ids = [...ROBOT_SLOTS[rr], ...PLAYER_SKILLS[sc.role]];
    return FIELD_KEYS.map((key, i) => {
      const id = ids[i]!;
      const def = ABILITIES.find((a) => a.id === id);
      const robot = i < 4;
      const lv = def?.unlockLevel ?? 1;
      return {
        key, id, name: def?.name ?? id, icon: def?.icon ?? 'i_alert', use: FIELD_USES[id]!, robot,
        locked: robot && lv > s.robot.level ? lv : 0, cd: Math.max(0, (this.ready[id] ?? 0) - this.now),
      };
    });
  }

  /** Ability keys not consumed by a gate: use them on the field. Call after scene.gateKeys(). */
  keys(): void {
    const sc = this.sc;
    this.updateCloak();
    if (!sc.controlActive || sc.leaving) return;
    for (const sl of this.slots()) {
      if (!sc.input.pressed(sl.key)) continue;
      sc.input.consume(sl.key);
      this.use(sl);
      return;
    }
  }

  private updateCloak(): void {
    const us = this.sc.units;
    if (this.cloakTint && (!us || us.time >= us.hiddenUntil)) {
      this.cloakTint = false;
      this.sc.player?.tint('#ffffff', 0);
    }
  }

  /** Nearest live units within `range` of the player (nearest first). */
  private inReach(range: number): EncounterUnit[] {
    const p = this.sc.player, us = this.sc.units;
    if (!p || !us) return [];
    const d = (u: EncounterUnit): number => Math.hypot(u.actors[0]!.x - p.x, u.actors[0]!.z - p.z);
    return us.live.filter((u) => d(u) <= range).sort((a, b) => d(a) - d(b));
  }

  /** Use one slot. True when it did something (the cooldown starts). */
  use(sl: FieldSlot): boolean {
    const sc = this.sc, ui = sc.ui;
    if (sl.locked) {
      ui.toast(`${sl.name} comes online at robot Lv ${sl.locked}`, sl.icon, 2.4);
      return false;
    }
    if (sl.cd > 0) {
      ui.toast(`${sl.name}: ready in ${Math.ceil(sl.cd)} s`, sl.icon, 1.6);
      return false;
    }
    const done = this.apply(sl);
    if (!done) return false;
    this.ready[sl.id] = this.now + sl.use.cd;
    this.last = { id: sl.id, at: this.now };
    sfx(SFX[sl.id] ?? 'scan');
    if (sl.robot) sc.robot?.play('ability', { then: 'auto' });
    return true;
  }

  private apply(sl: FieldSlot): boolean {
    const sc = this.sc, ui = sc.ui, us = sc.units, p = sc.player, f = sl.use;
    if (f.effect === 'mend') return this.mend(sl);
    if (!us || !p) {
      ui.toast(`${sl.name}: nothing out here to use it on`, sl.icon, 2);
      return false;
    }
    if (f.effect === 'cloak') {
      us.hiddenUntil = us.time + f.sec;
      p.tint('#6fe6ff', 0.55);
      this.cloakTint = true;
      sc.particles.burst('sparkles', p.x, 1, p.z, 14, { radius: 0.5, color: '#6fe6ff' });
      ui.toast(`${sl.name}: ${f.sec} s unseen. Walk past them.`, sl.icon, 2.6);
      return true;
    }
    const near = this.inReach(f.range);
    if (!near.length) {
      ui.toast(`${sl.name}: no robots within ${f.range} m`, sl.icon, 2);
      return false;
    }
    const hits = f.area || f.effect === 'scan' ? near : near.slice(0, 1);
    const fx = (u: EncounterUnit, color: string, n = 12): void => {
      for (const a of u.actors) {
        a.flash(color, 0.25);
        sc.particles.burst('sparkles', a.x, 0.9, a.z, n, { radius: 0.4, color });
      }
    };
    if (f.effect === 'hold') {
      for (const u of hits) {
        us.hold(u, f.sec);
        fx(u, '#9fe8ff');
      }
      ui.toast(`${sl.name}: ${hits.length > 1 ? `${hits.length} units` : unitLabel(hits[0]!)} held for ${f.sec} s`, sl.icon, 2.6);
    } else if (f.effect === 'lure') {
      const u = hits[0]!, l = u.actors[0]!;
      const dx = l.x - p.x, dz = l.z - p.z, d = Math.hypot(dx, dz) || 1;
      const spot = sc.walkableNear(l.x + (dx / d) * 4, l.z + (dz / d) * 4) ?? { x: l.x, z: l.z };
      let n = 0;
      for (const v of us.live) {
        const a = v.actors[0]!;
        if (v !== u && Math.hypot(a.x - spot.x, a.z - spot.z) > 6) continue;
        us.lureTo(v, spot.x, spot.z, f.sec);
        n++;
      }
      sc.particles.burst('sparkles', spot.x, 1, spot.z, 20, { radius: 0.6, color: '#ffe2a8' });
      ui.toast(`${sl.name}: ${n > 1 ? `${n} units` : unitLabel(u)} drawn off for ${f.sec} s`, sl.icon, 2.6);
    } else if (f.effect === 'scan') {
      for (const u of hits) {
        u.scanned = true;
        fx(u, '#6fe6ff', 6);
      }
      ui.toast(`${sl.name}: ${hits.slice(0, 2).map(unitLabel).join('; ')}${hits.length > 2 ? ` (+${hits.length - 2})` : ''}`, sl.icon, 4);
    } else {
      for (const u of hits) {
        u.st = { ...u.st, strike: addStrike(u.st.strike, f.dmg ?? 0, f.status) };
        fx(u, '#ffb85c', 16);
      }
      // a status the robot is immune to does not take (encounters.ts withFirstStrike)
      const st = f.status && !hits.every((u) => statusImmune(u.plan.setup.enemies[0]!.species, f.status!)) ? f.status : null;
      const what = st ? `starts ${st === 'overheat' ? 'Overheated' : st[0]!.toUpperCase() + st.slice(1)} when you engage`
        : f.dmg ? `starts ${Math.round(f.dmg * 100)}% down when you engage` : 'shrugs it off';
      ui.toast(`First strike: ${hits.length > 1 ? `${hits.length} units` : unitLabel(hits[0]!)} ${what}`, sl.icon, 3);
    }
    return true;
  }

  /** Patch the lead and the squad by a fraction of their max integrity (false when everyone is already full). */
  private mend(sl: FieldSlot): boolean {
    const s = gs(), heal = sl.use.heal ?? 0.15;
    let healed = 0;
    const fix = (u: ReturnType<typeof unitFromLead>): boolean => {
      const max = statsOf(u).integrity;
      if (u.integrity <= 0 || u.integrity >= max) return false;
      u.integrity = Math.min(max, u.integrity + Math.ceil(max * heal));
      return true;
    };
    const lead = unitFromLead(s);
    if (fix(lead)) {
      writeLead(s, lead);
      healed++;
    }
    for (const id of s.squad) {
      const c = s.ship.crew.find((x) => x.id === id);
      if (!c) continue;
      const u = unitFromCrew(c);
      if (fix(u)) {
        writeCrew(c, u);
        healed++;
      }
    }
    if (!healed) {
      this.sc.ui.toast(`${sl.name}: the squad is already at full integrity`, sl.icon, 2);
      return false;
    }
    const r = this.sc.robot;
    if (r) this.sc.particles.burst('sparkles', r.x, 0.8, r.z, 16, { radius: 0.5, color: '#a6e07a' });
    this.sc.ui.toast(`${sl.name}: ${healed} robot${healed > 1 ? 's' : ''} patched (+${Math.round(heal * 100)}% integrity)`, sl.icon, 2.6);
    return true;
  }
}
