// Abstract input actions from keyboard, gamepad and pointer, latched once per fixed tick, plus test injection.
// Edges (pressed/released) are computed in beginTick(), so a quick tap between two ticks is never lost and
// debug injection (press/hold/axis) behaves identically under step(n) with a hidden tab.

export const ACTIONS = [
  'up', 'down', 'left', 'right', 'confirm', 'cancel', 'interact', 'menu', 'dash', 'fire',
  'ability1', 'ability2', 'ability3', 'ability4', 'skillA', 'skillB', 'assist', 'ask', 'map',
] as const;
export type Action = (typeof ACTIONS)[number];
export type InputDevice = 'keyboard' | 'gamepad' | 'pointer';

const ACTION_SET = new Set<string>(ACTIONS);
export function isAction(s: string): s is Action {
  return ACTION_SET.has(s);
}

/** Default keyboard bindings by KeyboardEvent.code. One code may trigger several actions. */
export const DEFAULT_KEYS: Record<string, Action[]> = {
  KeyW: ['up'], ArrowUp: ['up'], KeyS: ['down'], ArrowDown: ['down'],
  KeyA: ['left'], ArrowLeft: ['left'], KeyD: ['right'], ArrowRight: ['right'],
  KeyE: ['confirm', 'interact'], Space: ['confirm', 'interact'], KeyZ: ['confirm', 'interact'], Enter: ['confirm'],
  NumpadEnter: ['confirm'],
  Escape: ['cancel', 'menu'], KeyX: ['cancel'], Tab: ['menu'],
  ShiftLeft: ['dash'], ShiftRight: ['dash'], KeyJ: ['fire'],
  Digit1: ['ability1'], Digit2: ['ability2'], Digit3: ['ability3'], Digit4: ['ability4'],
  KeyQ: ['skillA'], KeyF: ['skillB'], KeyR: ['assist'], KeyH: ['ask'], KeyM: ['map'],
};

/** Standard-mapping gamepad buttons. */
export const DEFAULT_PAD: Record<number, Action[]> = {
  0: ['confirm', 'interact'], 1: ['cancel'], 2: ['dash'], 3: ['ask'], 4: ['skillA'], 5: ['skillB'],
  6: ['ability1'], 7: ['fire'], 8: ['map'], 9: ['menu'], 10: ['assist'], 11: ['ability2'],
  12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'],
};

/** Human-readable glyph for prompts ("E", "A"...), by device. */
const PROMPT_KEYS: Partial<Record<Action, [string, string]>> = {
  interact: ['E', 'A'], confirm: ['E', 'A'], cancel: ['X', 'B'], menu: ['TAB', 'START'], dash: ['SHIFT', 'X'],
  fire: ['J', 'RT'], ask: ['H', 'Y'], skillA: ['Q', 'LB'], skillB: ['F', 'RB'], assist: ['R', 'L3'], map: ['M', 'BACK'],
  ability1: ['1', 'LT'], ability2: ['2', 'R3'], ability3: ['3', '-'], ability4: ['4', '-'],
};

export interface PointerState {
  /** Virtual UI coordinates (set through Input.pointerMap). */
  x: number;
  y: number;
  /** Over the page at all. */
  inside: boolean;
  down: boolean;
  /** Edge this tick. */
  pressed: boolean;
  released: boolean;
  /** Moved this tick. */
  moved: boolean;
  rightPressed: boolean;
  wheel: number;
}

export class Input {
  readonly pointer: PointerState = {
    x: -1, y: -1, inside: false, down: false, pressed: false, released: false, moved: false, rightPressed: false, wheel: 0,
  };
  lastDevice: InputDevice = 'keyboard';
  /** While true, printable keys go to the text queue instead of actions. */
  textMode = false;
  /** Maps client (CSS px) coordinates to virtual UI coordinates. Set by the UI. */
  pointerMap: (cx: number, cy: number) => [number, number] = (x, y) => [x, y];
  /** Is a virtual point over UI (open modal, HUD panel)? Set by the UI. */
  overUI: (x: number, y: number) => boolean = () => false;
  /**
   * Left mouse button = 'fire' while the pointer is not over UI (panels, open modals). Opt-in per scene: the engine
   * resets it to false on every scene change, so a scene that wants it sets `engine.input.pointerFire = true` in
   * setup/enter. `firedByPointer` tells whether this tick's 'fire' came from the mouse.
   */
  pointerFire = false;
  /** True while 'fire' is held this tick only because of the left mouse button. */
  firedByPointer = false;

  private keyMap: Record<string, Action[]> = { ...DEFAULT_KEYS };
  private padMap: Record<number, Action[]> = { ...DEFAULT_PAD };
  private rawKeys = new Set<string>();
  private tappedKeys = new Set<string>();
  private padActions = new Set<Action>();
  private padPrev = new Set<Action>();
  private padStick = { x: 0, y: 0 };
  private injectHolds = new Map<Action, number>();
  private injectEdges = new Set<Action>();
  private injectAxis = { x: 0, y: 0, ticks: 0 };
  private cur = new Set<Action>();
  private prev = new Set<Action>();
  private forced = new Set<Action>();
  private consumed = new Set<Action>();
  private heldTicks = new Map<Action, number>();
  private textQueue: string[] = [];
  private rawPointer = { cx: 0, cy: 0, down: false, downEvents: 0, upEvents: 0, rightEvents: 0, moved: false, wheel: 0 };
  /** Left button went down outside UI and is still held / clicked since the last tick. */
  private mouseFire = { down: false, taps: 0 };
  private gestureFns: (() => void)[] = [];
  private detachFns: (() => void)[] = [];
  private blockedAll = false;

  /** Bind DOM listeners. Safe to call once; detach() removes them. */
  attach(win: Window): void {
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      win.addEventListener(type, fn as EventListener, opts);
      this.detachFns.push(() => win.removeEventListener(type, fn as EventListener, opts));
    };
    on('keydown', (e) => {
      this.gesture('keyboard');
      if (this.textMode && !e.ctrlKey && !e.metaKey) {
        if (e.key.length === 1) {
          this.textQueue.push(e.key);
          e.preventDefault();
          return;
        }
        if (e.key === 'Backspace') {
          this.textQueue.push('\b');
          e.preventDefault();
          return;
        }
        if (e.key === 'Enter') {
          this.textQueue.push('\n');
          e.preventDefault();
          return;
        }
      }
      if (this.keyMap[e.code]) {
        if (!e.repeat) {
          this.rawKeys.add(e.code);
          this.tappedKeys.add(e.code);
        }
        if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      }
    });
    on('keyup', (e) => {
      this.rawKeys.delete(e.code);
    });
    on('blur', () => {
      this.rawKeys.clear();
      this.rawPointer.down = false;
      this.mouseFire.down = false;
    });
    on('pointermove', (e) => {
      this.rawPointer.cx = e.clientX;
      this.rawPointer.cy = e.clientY;
      this.rawPointer.moved = true;
      if (e.pointerType === 'mouse') this.lastDevice = 'pointer';
    });
    on('pointerdown', (e) => {
      this.gesture('pointer');
      this.rawPointer.cx = e.clientX;
      this.rawPointer.cy = e.clientY;
      if (e.button === 2) {
        this.rawPointer.rightEvents++;
        return;
      }
      this.rawPointer.down = true;
      this.rawPointer.downEvents++;
      if (e.button === 0) {
        let over = false;
        try {
          const [vx, vy] = this.pointerMap(e.clientX, e.clientY);
          over = this.overUI(vx, vy);
        } catch {
          over = false;
        }
        if (!over) {
          this.mouseFire.down = true;
          this.mouseFire.taps++;
        }
      }
    });
    on('pointerup', (e) => {
      if (e.button === 2) return;
      this.rawPointer.down = false;
      this.rawPointer.upEvents++;
      this.mouseFire.down = false;
    });
    on('wheel', (e) => {
      this.rawPointer.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    on('contextmenu', (e) => e.preventDefault());
  }

  detach(): void {
    for (const f of this.detachFns) f();
    this.detachFns = [];
  }

  /** Called on every user gesture (key, click, gamepad button). */
  onGesture(fn: () => void): void {
    this.gestureFns.push(fn);
  }

  private gesture(dev: InputDevice): void {
    this.lastDevice = dev;
    for (const f of this.gestureFns) {
      try {
        f();
      } catch (e) {
        console.warn('[input] gesture handler failed', e);
      }
    }
  }

  bindKey(code: string, actions: Action[]): void {
    this.keyMap[code] = actions;
  }
  bindPad(button: number, actions: Action[]): void {
    this.padMap[button] = actions;
  }

  // ---------- test injection ----------
  /** Edge-press for one tick (applied at the next beginTick). */
  injectPress(a: Action): void {
    this.injectEdges.add(a);
    this.injectHolds.set(a, Math.max(this.injectHolds.get(a) ?? 0, 1));
  }
  injectHold(a: Action, ticks: number): void {
    this.injectHolds.set(a, Math.max(1, Math.floor(ticks)));
  }
  injectAxisFor(x: number, y: number, ticks: number): void {
    this.injectAxis = { x, y, ticks: Math.max(1, Math.floor(ticks)) };
  }
  injectText(text: string): void {
    for (const ch of text) this.textQueue.push(ch);
  }

  // ---------- tick latch ----------
  beginTick(): void {
    this.pollGamepad();
    const next = new Set<Action>();
    for (const code of this.rawKeys) for (const a of this.keyMap[code] ?? []) next.add(a);
    for (const code of this.tappedKeys) for (const a of this.keyMap[code] ?? []) {
      next.add(a);
      if (this.prev.has(a)) this.forced.add(a); // a fresh tap of a held action still counts as an edge
    }
    this.tappedKeys.clear();
    for (const a of this.padActions) next.add(a);
    for (const [a, t] of this.injectHolds) {
      next.add(a);
      if (t <= 1) this.injectHolds.delete(a);
      else this.injectHolds.set(a, t - 1);
    }
    for (const a of this.injectEdges) this.forced.add(a);
    this.injectEdges.clear();
    // left mouse = fire (opt-in)
    this.firedByPointer = false;
    if (this.pointerFire && (this.mouseFire.down || this.mouseFire.taps > 0)) {
      if (!next.has('fire')) this.firedByPointer = true;
      next.add('fire');
      if (this.mouseFire.taps > 0 && this.cur.has('fire')) this.forced.add('fire');
    }
    this.mouseFire.taps = 0;
    this.prev = this.cur;
    this.cur = next;
    for (const a of ACTIONS) {
      if (next.has(a)) this.heldTicks.set(a, (this.heldTicks.get(a) ?? 0) + 1);
      else this.heldTicks.delete(a);
    }
    // pointer
    const p = this.pointer;
    const rp = this.rawPointer;
    const [vx, vy] = this.pointerMap(rp.cx, rp.cy);
    p.moved = rp.moved;
    p.x = vx;
    p.y = vy;
    p.inside = true;
    p.pressed = rp.downEvents > 0;
    p.released = rp.upEvents > 0;
    p.rightPressed = rp.rightEvents > 0;
    p.down = rp.down || p.pressed;
    p.wheel = rp.wheel;
    rp.downEvents = rp.upEvents = rp.rightEvents = 0;
    rp.moved = false;
    rp.wheel = 0;
    this.consumed.clear();
    this.blockedAll = false;
  }

  /** Clears per-tick edges after the tick ran (forced presses only last one tick). */
  endTick(): void {
    this.forced.clear();
    if (this.injectAxis.ticks > 0) this.injectAxis.ticks--;
  }

  private pollGamepad(): void {
    this.padPrev = this.padActions;
    const acts = new Set<Action>();
    this.padStick.x = 0;
    this.padStick.y = 0;
    let pads: (Gamepad | null)[] = [];
    try {
      pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : [];
    } catch {
      pads = [];
    }
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      pad.buttons.forEach((b, i) => {
        if (b.pressed) for (const a of this.padMap[i] ?? []) acts.add(a);
      });
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (Math.hypot(ax, ay) > 0.25) {
        this.padStick.x = ax;
        this.padStick.y = ay;
      }
      break;
    }
    for (const a of acts) if (!this.padPrev.has(a)) {
      this.gesture('gamepad');
      break;
    }
    if (this.padStick.x !== 0 || this.padStick.y !== 0) this.lastDevice = 'gamepad';
    this.padActions = acts;
  }

  // ---------- queries ----------
  /** Held this tick (and not consumed). */
  down(a: Action): boolean {
    return !this.blockedAll && !this.consumed.has(a) && this.cur.has(a);
  }
  /** Edge: became held this tick (or was freshly tapped/injected). */
  pressed(a: Action): boolean {
    if (this.blockedAll || this.consumed.has(a)) return false;
    return this.forced.has(a) || (this.cur.has(a) && !this.prev.has(a));
  }
  released(a: Action): boolean {
    return !this.blockedAll && !this.cur.has(a) && this.prev.has(a);
  }
  /** Pressed, or held with auto-repeat (menus): delay 18 ticks, then every 5. */
  repeat(a: Action): boolean {
    if (this.pressed(a)) return true;
    if (!this.down(a)) return false;
    const t = this.heldTicks.get(a) ?? 0;
    return t > 18 && (t - 18) % 5 === 0;
  }
  /** Mark an action as handled so lower layers don't see it this tick. */
  consume(...as: Action[]): void {
    for (const a of as) this.consumed.add(a);
  }
  /** Hide all actions from lower layers for the rest of this tick. Pointer stays readable via the UI. */
  consumeAll(): void {
    this.blockedAll = true;
  }
  get blocked(): boolean {
    return this.blockedAll;
  }
  /** Ignores consumption (used by the engine for global hotkeys). */
  rawPressed(a: Action): boolean {
    return this.forced.has(a) || (this.cur.has(a) && !this.prev.has(a));
  }

  /** Movement vector, length <= 1, +x right, +y down (screen) = +z world. */
  axis(): { x: number; y: number } {
    if (this.blockedAll) return { x: 0, y: 0 };
    if (this.injectAxis.ticks > 0) return clampLen(this.injectAxis.x, this.injectAxis.y);
    let x = (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0);
    let y = (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0);
    if (Math.abs(this.padStick.x) + Math.abs(this.padStick.y) > Math.abs(x) + Math.abs(y)) {
      x = this.padStick.x;
      y = this.padStick.y;
    }
    return clampLen(x, y);
  }

  /** Pop all typed characters since the last call ('\b' backspace, '\n' enter). */
  takeText(): string[] {
    const q = this.textQueue;
    this.textQueue = [];
    return q;
  }

  /** Prompt glyph for an action on the last-used device. */
  glyph(a: Action): string {
    const g = PROMPT_KEYS[a];
    if (!g) return a.toUpperCase();
    return this.lastDevice === 'gamepad' ? g[1] : g[0];
  }

  /** Release everything (scene changes, focus loss). */
  reset(): void {
    this.rawKeys.clear();
    this.tappedKeys.clear();
    this.cur.clear();
    this.prev.clear();
    this.forced.clear();
    this.injectHolds.clear();
    this.injectEdges.clear();
    this.injectAxis.ticks = 0;
    this.textQueue = [];
    this.mouseFire.down = false;
    this.mouseFire.taps = 0;
  }
}

function clampLen(x: number, y: number): { x: number; y: number } {
  const l = Math.hypot(x, y);
  if (l > 1) return { x: x / l, y: y / l };
  return { x, y };
}
