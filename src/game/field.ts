// Field uses of the ability keys on planets (pure data). Engagements are turn-based, so the robot abilities on 1-4 and
// the role skills on Q/F act on the map's encounter units instead: hold one in place, lure it off, slip past unseen,
// scan it, land a first strike before contact, or patch the squad between engagements. Gate uses are unchanged
// (src/systems/gates): beside a gate the key opens the gate. The planet scene runs these (src/scenes/planet/field.ts);
// the HUD strip, hints and the pause menu read the text from here.

export type FieldEffect = 'hold' | 'lure' | 'cloak' | 'scan' | 'strike' | 'mend';

export interface FieldUse {
  effect: FieldEffect;
  /** Short label for the HUD strip ("Hold", "First strike"). */
  label: string;
  /** One-line tooltip: what the key does to encounter units. */
  text: string;
  /** Reach in metres (target search radius; for 'mend' and 'cloak' unused). */
  range: number;
  /** Effect length in seconds (hold, lure, cloak). */
  sec: number;
  /** Cooldown in seconds. */
  cd: number;
  /** strike: enemy integrity lost before the engagement (fraction of max). */
  dmg?: number;
  /** strike: status the enemy starts the engagement with. */
  status?: 'overheat' | 'frozen' | 'shorted' | 'jammed' | 'corroded';
  /** strike / hold: every unit in range instead of the nearest one. */
  area?: boolean;
  /** mend: integrity restored (fraction of max) for the lead and the squad. */
  heal?: number;
}

const hold = (text: string, range: number, sec: number, cd: number, area = false): FieldUse => ({ effect: 'hold', label: area ? 'Hold all' : 'Hold', text, range, sec, cd, area });
const strike = (text: string, range: number, cd: number, o: Partial<FieldUse> = {}): FieldUse => ({ effect: 'strike', label: 'First strike', text, range, sec: 0, cd, dmg: 0.15, ...o });
const mend = (text: string, heal: number, cd: number): FieldUse => ({ effect: 'mend', label: 'Patch squad', text, range: 0, sec: 0, cd, heal });

/** Every key-bound ability id (ROBOT_SLOTS and PLAYER_SKILLS) has a field use. */
export const FIELD_USES: Readonly<Record<string, FieldUse>> = {
  // engineer
  construct: { effect: 'lure', label: 'Lure', text: 'Builds a humming frame past the nearest unit; units near it go to inspect it for 8 s.', range: 8, sec: 8, cd: 16 },
  repair: mend('Patches your squad between engagements: +20% integrity.', 0.2, 40),
  turret: strike('A sentry shot at the nearest unit: it starts the engagement at -15% integrity.', 8, 18),
  fortify: hold('A shield wall pins every unit within 4 m in place for 6 s.', 4, 6, 25, true),
  patch: mend('A quick field patch: your squad +12% integrity.', 0.12, 30),
  barricade: hold('Drops cover in front of the nearest unit: it is boxed in for 6 s.', 4, 6, 14),
  // scout
  tether: hold('Anchors a line to the nearest unit: it is held in place for 5 s.', 6, 5, 12),
  recon: { effect: 'scan', label: 'Scan', text: 'Flies a wide loop: every unit within 16 m shows its species, level and types.', range: 16, sec: 0, cd: 10 },
  dart: strike('A diving strike on the nearest unit: it starts the engagement at -15% integrity.', 7, 8),
  decoy: { effect: 'lure', label: 'Lure', text: 'Projects a hologram beyond the nearest unit; units near it chase it for 8 s.', range: 9, sec: 8, cd: 20 },
  pulse_scan: { effect: 'scan', label: 'Scan', text: 'Pings units within 10 m: species, level and types on their nameplates.', range: 10, sec: 0, cd: 8 },
  cloak: { effect: 'cloak', label: 'Cloak', text: 'Unseen for 6 s: units do not notice you and touching one starts nothing.', range: 0, sec: 6, cd: 16 },
  // scientist
  weather: { effect: 'cloak', label: 'Fog', text: 'Rolls a fog bank over you for 6 s: units lose sight of you.', range: 0, sec: 6, cd: 18 },
  experiment: strike('A sticky foam shot at the nearest unit: it starts the engagement Shorted.', 7, 14, { dmg: 0, status: 'shorted' }),
  stasis: hold('A stasis field freezes every unit within 5 m for 7 s.', 5, 7, 16, true),
  bloom: mend('A repair spore cloud: your squad +25% integrity.', 0.25, 50),
  analyze: { effect: 'scan', label: 'Analyze', text: 'Analyzes units within 10 m: species, level and types (weak points) on their nameplates.', range: 10, sec: 0, cd: 6 },
  synthesize: mend('Synthesizes repair gel from field samples: your squad +15% integrity.', 0.15, 45),
  // military
  cannon: strike('A shoulder-cannon shot at the nearest unit: it starts the engagement at -15% integrity.', 9, 10),
  demolish: hold('A blast at the feet of the nearest unit knocks it down for 5 s.', 5, 5, 12),
  shield_bubble: { effect: 'cloak', label: 'Ward', text: 'A dome for 6 s: units bounce off it, so touching one starts nothing.', range: 0, sec: 6, cd: 20 },
  barrage: strike('Shells every unit within 7 m: each starts its engagement at -15% integrity.', 7, 24, { area: true }),
  overcharge: strike('A heavy Multi-Tool blast at the nearest unit: it starts the engagement Overheated.', 7, 12, { dmg: 0.08, status: 'overheat' }),
  breach: hold('A breach charge staggers the nearest unit for 5 s.', 4, 5, 12),
};

/** The field use of an ability id (undefined for gate-only abilities). */
export function fieldUse(id: string): FieldUse | undefined {
  return FIELD_USES[id];
}
