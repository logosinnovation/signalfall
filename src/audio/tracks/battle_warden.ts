// Warden engagement theme: D harmonic minor, 92 bpm, choir lead over timpani and taiko. The call, twisted (tritone, flat second).

import type { TrackDef } from '../notation';

/** The signal call bent: flat second and raised fourth where the original rises true. */
export const TWISTED = "5e 1'e b2'e 3'e #4'h";

export const warden: TrackDef = {
  id: 'warden',
  bpm: 92,
  key: 38,
  mode: 'harmMinor',
  seed: 13,
  inst: { lead: 'choir:0', harm: 'choir:1', pad: 'pad:0.8', bass: 'sub', drive: 'sawbass', arp: 'glass', fx: 'bell' },
  shift: { lead: 12, harm: 12 },
  mix: {
    lead: { g: 0.8, rev: 0.6, del: 0.25 },
    harm: { g: 0.55, rev: 0.6 },
    pad: { g: 0.75, rev: 0.6 },
    arp: { g: 0.42, rev: 0.5, del: 0.4 },
    bass: { g: 1 },
    drive: { g: 0.7 },
    fx: { g: 0.6, rev: 0.6 },
  },
  tiers: { arp: [0.3, 0.7], drive: [0.5, 0.8] },
  phrases: {
    tw: TWISTED,
    wa: "tw 3'q 2'q 1'q 7q  b6h 5h 7w  tw@1 5'q 4'q 3'q 2'q  1'h b2'h 7w",
    wb: "1'w b2'h 7h  6w 5h 7h  4w b6h 5h  7h 5h 1'w",
    wc: "5q 1'q b2'q 5q  1'q b2'q 3'q 1'q  b6q 7q 1'q b2'q  3'h 2'h",
    wd: "1,e 1,e re 1,e 1,e re 1,e 1,e  b2,e b2,e re b2,e 5,e re 5,e 5,e  b6,e b6,e re b6,e b6,e re b6,e b6,e  5,e 5,e re 5,e 7,e 5,e 7,e 2e",
  },
  sections: {
    intro: { chords: '0m:8 1M:8', pad: 'swell', bass: 'hold', drums: 'timp', fill: 8, fx: 'tw .3' },
    A: {
      chords: '0m:8 8M:8 1M:8 7d7:8',
      lead: 'wa',
      bass: 'hold',
      drive: 'half',
      pad: 'hold',
      drums: 'epic',
      arp: 'shimmer:2:1',
      fill: 8,
    },
    B: {
      chords: '5m7b5:8 8M:8 0m:8 7d7:8',
      lead: 'wb',
      harm: 'wb',
      bass: 'heartbeat',
      drive: 'pulse4',
      pad: 'hold',
      drums: 'taiko',
      arp: 'sparkle:2:1',
      fill: 8,
      crash: true,
    },
    C: {
      chords: '0m 1M 8M 7d7 0m 1M 5dim 7d7',
      lead: 'wc wc@2',
      harm: 'wc wc@2',
      bass: 'ostinato',
      drive: 'pulse4',
      pad: 'push',
      drums: 'drive',
      arp: 'gallop',
      crash: true,
    },
    D: {
      chords: '0m 8M 1M 7d7',
      lead: 'wd',
      bass: 'gallop',
      pad: 'stab',
      drums: 'rush',
      arp: 'up',
      crash: true,
    },
  },
  form: ['intro', 'A', 'B', 'C', 'D', 'A', 'B'],
  loopFrom: 1,
};
