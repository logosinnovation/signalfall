// Paper-doll hair: 10 styles × 3 views, hand-authored ASCII.
// Keys are hair RAMP SLOTS (J darkest … I highlight) plus 'a' (hair tie / bead = accent mid).
// Each map is 16 columns wide and is stamped at x = 0, y = headY + dy, where the head map's
// top row is headY. Light is upper-left: highlights sit up-left, the right side falls into j/J.
//
// Head reference (down view, rows relative to headY):
//   row 0: x4..11 · rows 1-6: x3..12 · row 7: x4..11 · row 8: neck x6..9
//   eyes: rows 5-6 at x5-6 and x9-10 · mouth row 7.  Fringes must stop at head row 4.

export interface HairLayer { rows: readonly string[]; dy: number }
export interface HairView { front?: HairLayer; back?: HairLayer }
export interface HairDef {
  down: HairView;
  up: HairView;
  right: HairView;
  /** Ears show (styles that are short or tied back). */
  ears: boolean;
}

const L = (dy: number, rows: string[]): HairLayer => ({ dy, rows });

export const HAIR_STYLES: Record<string, HairDef> = {
  short: {
    ears: false,
    down: {
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHHIHhhhj...',
        '..hHHIHHhhhhhj..',
        '..hHHhhhhhhhjj..',
        '..hhhhhhhhhjjj..',
        '..hhj.hj.hhjjj..',
        '..hj.........j..',
        '..j.............',
      ]),
    },
    up: {
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHHIHhhhj...',
        '..hHHHHhhhhhhj..',
        '..hHhhhhhhhhjj..',
        '..hhhhjhhhhhjj..',
        '..hhhjhhhjhhjj..',
        '..jhhhhhjhhhjj..',
        '...jhjhhhjhjj...',
        '....jjjjjjjj....',
      ]),
    },
    right: {
      front: L(-1, [
        '....hhhhhh......',
        '..hhHHIHhhhh....',
        '..hHHHHhhhhhh...',
        '..hhhhhhhhhhj...',
        '..hhhhhhhjhj....',
        '..hhhhhjj.......',
        '..jhhhj.........',
        '...jjj..........',
      ]),
    },
  },

  buzz: {
    ears: true,
    down: {
      front: L(0, [
        '....jhhhhhhj....',
        '...jhHHhhhhhj...',
        '...hHhhhhhhhj...',
        '...j........j...',
      ]),
    },
    up: {
      front: L(0, [
        '....jhhhhhhj....',
        '...jhHHhhhhhj...',
        '...hHhhhhhhhj...',
        '...hhhhhhhhhj...',
        '...hhhhhhhhjj...',
        '...jhhhhhhhjj...',
        '....jjhhhhjj....',
      ]),
    },
    right: {
      front: L(0, [
        '....jhhhhhj.....',
        '...jhHHhhhhj....',
        '...hHhhhhhj.....',
        '...hhhhhj.......',
        '...hhhj.........',
        '...jj...........',
      ]),
    },
  },

  curly: {
    ears: false,
    down: {
      front: L(-1, [
        '....hhh.hhh.....',
        '...hHHhhHHhhj...',
        '..hHIHhhIHhhhj..',
        '..hHhhhHhhhhjj..',
        '..hhhHhhhhHhjj..',
        '..hhjhhjhjhjjj..',
        '..hj........jj..',
        '..j..........j..',
      ]),
    },
    up: {
      front: L(-1, [
        '....hhh.hhh.....',
        '...hHHhhHHhhj...',
        '..hHIHhhIHhhhj..',
        '..hHhhhHhhhhjj..',
        '..hhhHhhhhHhjj..',
        '..hHhhhhHhhhjj..',
        '..hhhhHhhhhjjj..',
        '..jhhhhhhjhjjj..',
        '...jhjhhjhjjj...',
        '....jjjjjjjj....',
      ]),
    },
    right: {
      front: L(-1, [
        '...hhh.hh.......',
        '..hHHhhHHhj.....',
        '..HIHhhIHhhj....',
        '..hHhhHhhhhhj...',
        '..hhHhhhhHhj....',
        '..hHhhhjhj......',
        '..hhhhj.........',
        '..jhhj..........',
        '...jj...........',
      ]),
    },
  },

  long: {
    ears: false,
    down: {
      back: L(-1, [
        '................', '................', '................', '................',
        '................', '................', '................', '................',
        '...hhhhhhhhhj...',
        '..hhhhhhhhhhjj..',
        '..hh........jj..',
        '..hj........jj..',
        '...j........j...',
      ]),
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHHIHhhhj...',
        '..hHHIHHhhhhhj..',
        '..hHHhhhhjhhjj..',
        '..hHhhhhj.jhjj..',
        '..hhhhj....jjj..',
        '..hhj.......jj..',
        '..hh........jj..',
        '..Hh........jj..',
        '..hj........jj..',
      ]),
    },
    up: {
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHHIHhhhj...',
        '..hHHHHhhhhhhj..',
        '..hHhhhhhhhhjj..',
        '..hhHhhhhhhhjj..',
        '..hhhhhhhhhhjj..',
        '..hhhhjhhhjhjj..',
        '..hhhjhhhhjhjj..',
        '...hhjhhhhjhj...',
        '...hhjhhhjhhj...',
        '....hjhhhjhj....',
        '....hhhhhhhj....',
        '.....jjhhjj.....',
      ]),
    },
    right: {
      front: L(-1, [
        '....hhhhhh......',
        '..hhHHIHhhhh....',
        '..hHHHHhhhhhh...',
        '..hhhhhhhhhhj...',
        '..hhhhhhhjhj....',
        '..hhhhhhj.......',
        '..hhhhhj........',
        '..hHhhj.........',
        '..hhhhj.........',
        '..hhhj..........',
        '..jhhj..........',
        '..jhj...........',
        '...j............',
      ]),
    },
  },

  bun: {
    ears: true,
    down: {
      front: L(-2, [
        '......hHhj......',
        '.....hHIhjj.....',
        '....hhhaahhj....',
        '...hHHIHhhhhj...',
        '...hHhhhhhhhj...',
        '...hhhj..jhjj...',
        '...j........j...',
      ]),
    },
    up: {
      front: L(-2, [
        '......hHhj......',
        '.....hHIhjj.....',
        '....hhhaahhj....',
        '...hHHHhhhhhj...',
        '...hHhhhhhhhj...',
        '...hhhhjhhhhj...',
        '...hhhjhhhhjj...',
        '...jhhhjhhhjj...',
        '....jhhjhhjj....',
        '.....jjjjjj.....',
      ]),
    },
    right: {
      front: L(-2, [
        '...hHhj.........',
        '..hHIhhj........',
        '..jhahhhhh......',
        '..hHHIHhhhh.....',
        '..hhHhhhhhhh....',
        '..hhhhhhhhj.....',
        '..hhhhhjj.......',
        '..jhhhj.........',
        '...jjj..........',
      ]),
    },
  },

  ponytail: {
    ears: true,
    down: {
      back: L(-1, [
        '................', '................', '................', '................', '................',
        '............hhj.',
        '............hjj.',
        '.............hj.',
        '.............jj.',
        '.............j..',
      ]),
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHHIHhhhj...',
        '..hHHIHhhhhhhj..',
        '..hHhhhhhhhhjj..',
        '..hhhhhhj.hjjj..',
        '..hhj......jjj..',
        '..j..........j..',
      ]),
    },
    up: {
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHHIHhhhj...',
        '..hHHHHhhhhhhj..',
        '..hHhhhhhhhhjj..',
        '..hhhhhhhhhhjj..',
        '..hhhhhaahhhjj..',
        '..jhhhhHhhhhjj..',
        '...jhhhHhhhjj...',
        '....jjhHhjjj....',
        '......hHhj......',
        '......hHhj......',
        '.......hj.......',
      ]),
    },
    right: {
      front: L(-1, [
        '....hhhhhh......',
        '..hhHHIHhhhh....',
        '..hHHHHhhhhhh...',
        '..hhhhhhhhhhj...',
        '.hahhhhhhjhj....',
        '.hHjhhhjj.......',
        '.hHj............',
        '.hhj............',
        '..hj............',
        '..j.............',
      ]),
    },
  },

  mohawk: {
    ears: true,
    down: {
      front: L(-2, [
        '......hHj.......',
        '......HIhj......',
        '.....jHhhj......',
        '.....hHhhj......',
        '......hhj.......',
      ]),
    },
    up: {
      front: L(-2, [
        '......hHj.......',
        '......HIhj......',
        '.....jHhhj......',
        '.....hHhhj......',
        '.....hHhhj......',
        '.....hhhhj......',
        '.....jhhhj......',
        '......hhj.......',
        '......jj........',
      ]),
    },
    right: {
      front: L(-2, [
        '.....hHhj.......',
        '...hHHIhhj......',
        '..jhHhhhhj......',
        '..jhhhhhj.......',
        '..jhhj..........',
        '..jj............',
      ]),
    },
  },

  bald: {
    ears: true,
    down: { front: L(0, ['................', '.....XX.........', '....X...........']) },
    up: { front: L(0, ['................', '.....XX.........', '....X...........']) },
    right: { front: L(0, ['................', '....XX..........', '...X............']) },
  },

  braids: {
    ears: false,
    down: {
      back: L(-1, [
        '................', '................', '................', '................',
        '................', '................', '................', '................',
        '...hjhjhjhjhj...',
        '..hjhjhjhjhjhj..',
        '..h..........j..',
      ]),
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHjHjHhhj...',
        '..hHjHjHjhjhhj..',
        '..hHjHjhjhjhjj..',
        '..hhjhjhjhjhjj..',
        '..hhj......jjj..',
        '..hj........jj..',
        '..H..........h..',
        '..h..........j..',
        '..H..........h..',
        '..h..........j..',
        '..a..........a..',
      ]),
    },
    up: {
      front: L(-1, [
        '.....hhhhhh.....',
        '...hhHjHjHhhj...',
        '..hHjHjHjhjhhj..',
        '..hHjHjhjhjhjj..',
        '..hHjhjhjhjhjj..',
        '..hhjhjhjhjhjj..',
        '..jhjhjhjhjhjj..',
        '...hjhjhjhjhj...',
        '...HjHjHjHjHj...',
        '...h.H.h.H.h....',
        '...H.h.H.h.H....',
        '...h.H.h.H.h....',
        '...a.a.a.a.a....',
      ]),
    },
    right: {
      front: L(-1, [
        '....hhhhhh......',
        '..hhHjHjHhhh....',
        '..hHjHjHjhhhh...',
        '..hhjhjhjhhhj...',
        '..hhjhjhjjhj....',
        '..hHjhjhj.......',
        '..H.h...........',
        '..h.H...........',
        '..H.h...........',
        '..h.H...........',
        '..H.h...........',
        '..a.a...........',
      ]),
    },
  },

  afro: {
    ears: false,
    down: {
      front: L(-2, [
        '....hhhhhhhh....',
        '..hhHHHhhhhhhj..',
        '.hHHIIHhhhhhhjj.',
        '.hHHIHhhhhhhhjj.',
        '.hHhhhhhhhhhjjj.',
        '.hhhhhjjjjhhjjj.',
        '.hhhj......hjjj.',
        '.hhj........jjj.',
        '.hhj........jjj.',
        '..hj........jj..',
        '...j........j...',
      ]),
    },
    up: {
      front: L(-2, [
        '....hhhhhhhh....',
        '..hhHHHhhhhhhj..',
        '.hHHIIHhhhhhhjj.',
        '.hHHIHhhhhhhhjj.',
        '.hHhhhhhhhhhjjj.',
        '.hhhhhhhhhhhjjj.',
        '.hhhhhhhhhhhjjj.',
        '.hhhhhhhhhhjjjj.',
        '.jhhhhhhhhhjjjj.',
        '..jhhhhhhhhjjj..',
        '...jjhhhhhjjj...',
        '.....jjjjjj.....',
      ]),
    },
    right: {
      front: L(-2, [
        '...hhhhhhh......',
        '.hhHHHhhhhhh....',
        '.hHHIIHhhhhhj...',
        '.hHHIHhhhhhhjj..',
        '.hHhhhhhhhhjjj..',
        '.hhhhhhhhhjjj...',
        '.hhhhhhhjj......',
        '.hhhhhhj........',
        '.jhhhhhj........',
        '..jhhhj.........',
        '...jjj..........',
      ]),
    },
  },
};

export function hairDef(style: string | undefined): HairDef {
  return HAIR_STYLES[style ?? 'short'] ?? HAIR_STYLES['short']!;
}
