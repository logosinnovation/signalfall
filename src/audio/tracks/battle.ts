// Engagement themes: engagement (turn-based robot battle), guardian, warden. All built on the 5-note signal call.
// engagement: A dorian, 126 bpm, pulse lead + sawbass drive. guardian lives in battle_guardian.ts, warden in battle_warden.ts.

import type { TrackDef } from '../notation';
import { CALL } from './story';

export const engagement: TrackDef = {
  id: 'engagement',
  bpm: 126,
  key: 45,
  mode: 'dorian',
  seed: 41,
  inst: { lead: 'pulse:0.25', harm: 'pulsev:0.125', pad: 'pad:0.3', bass: 'sawbass', drive: 'tri', arp: 'pluck', fx: 'chime' },
  shift: { lead: 12, harm: 12 },
  mix: {
    lead: { g: 0.85, rev: 0.2, del: 0.2 },
    harm: { g: 0.4 },
    pad: { g: 0.55 },
    arp: { g: 0.5, del: 0.35 },
    bass: { g: 1.05 },
    drive: { g: 0.7 },
  },
  tiers: { arp: [0.3, 0.7], drive: [0.5, 0.8] },
  phrases: {
    call: CALL,
    ea: "call 3'e 2'e 1'e 2'e 3'q 5q  6e 6e 1'e 3'e 1'q 6q  5e 5e 7e 2'e 7q 5q",
    eb: "call@1 5'e 4'e 3'e 4'e 5'q 2'q  3'e 3'e 5'e 3'e 1'q 7q  6e 7e 1'e 2'e 1'h",
    ec: "6q 6e 1'e 3'q 1'q  7q 7e 2'e 4'q 2'q  6q 6e 1'e 3'e 5'e 3'q  4'h 5'q 4'q",
    ed: "3'q 3'e 5'e 3'q 1'q  2'q 2'e 4'e 2'q 7q  1'q 1'e 3'e 5'q 3'q  2'h. 5e 7e",
    ee: "1e 1e re 1e 3e 5e 3e 1e  7,e 7,e re 7,e 2e 4e 2e 7,e  6,e 6,e re 6,e 1e 3e 1e 6,e  5,e 5,e re 5,e 7,e 2e 7,e 5,e",
  },
  sections: {
    intro: { chords: '0m7 10M 5M 0m7', bass: 'ostinato', pad: 'push', drums: 'drive', fill: 4, fx: 'call+ .3' },
    A: {
      chords: '0m7 10M 5M 0m7 0m7 10M 5M 7sus4',
      lead: 'ea eb',
      bass: 'ostinato',
      drive: 'pulse4',
      pad: 'push',
      drums: 'drive',
      arp: 'gallop',
    },
    B: {
      chords: '5M 0m7 10M 7m7 5M 0m7 10M 7sus4',
      lead: 'ec ed',
      bass: 'drive',
      pad: 'push',
      drums: 'rush',
      arp: 'broken',
    },
    A2: {
      chords: '0m7 10M 5M 0m7 0m7 10M 5M 7sus4',
      lead: 'ea eb',
      harm: 'ea eb',
      bass: 'ostinato',
      drive: 'pulse4',
      pad: 'push',
      drums: 'drive',
      arp: 'gallop',
      crash: true,
    },
    B2: {
      chords: '5M 0m7 10M 7m7 5M 0m7 10M 7sus4',
      lead: 'ec ed',
      harm: 'ec ed',
      bass: 'drive',
      pad: 'push',
      drums: 'rush',
      arp: 'broken',
    },
    C: {
      chords: '0m7 10M 5M 7sus4',
      rep: 1,
      lead: 'ee',
      bass: 'gallop',
      pad: 'stab',
      drums: 'rush',
      arp: 'up',
      crash: true,
    },
  },
  form: ['intro', 'A', 'B', 'A2', 'B2', 'C'],
  loopFrom: 1,
};
