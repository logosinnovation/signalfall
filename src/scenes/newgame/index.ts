// New game: name entry + appearance (skin, hair style, hair colour) with a live animated preview.
// Writes state.player.name / appearance, then goes to Earth.

import { Menu, Scheduler, textInput, type Co, type Engine, type MenuItem, type Scene, type UI } from '@/engine';
import type { CharacterOpts, HairStyle, SkinTone } from '@/contracts/art';
import { emitChange, gs, playerLook, sfxSafe } from '@/game';

const HAIR: readonly HairStyle[] = ['short', 'buzz', 'curly', 'long', 'bun', 'ponytail', 'mohawk', 'bald', 'braids', 'afro'];
const HAIR_LABEL: Record<HairStyle, string> = {
  short: 'Short', buzz: 'Buzz', curly: 'Curly', long: 'Long', bun: 'Bun', ponytail: 'Ponytail', mohawk: 'Mohawk', bald: 'Bald', braids: 'Braids', afro: 'Afro',
};
const COLORS: readonly { name: string; hex: string }[] = [
  { name: 'Espresso', hex: '#3b2a20' },
  { name: 'Black', hex: '#1e1a24' },
  { name: 'Chestnut', hex: '#6e4428' },
  { name: 'Auburn', hex: '#8e3b22' },
  { name: 'Copper', hex: '#c4531e' },
  { name: 'Honey', hex: '#dcb35c' },
  { name: 'Silver', hex: '#cfcfd8' },
  { name: 'Teal', hex: '#2fb7d6' },
  { name: 'Violet', hex: '#9c6bff' },
  { name: 'Rose', hex: '#e07a9a' },
];
const SKINS = ['Fair', 'Light', 'Tan', 'Deep'];
const DIRS = ['down', 'right', 'up', 'left'] as const;

export class NewGameScene implements Scene {
  readonly id = 'newgame';
  private scripts = new Scheduler();
  private t = 0;
  private dirT = 0;
  private dir = 0;
  private menu: Menu | null = null;
  private started = false;

  constructor(private engine: Engine) {}

  enter(): void {
    this.engine.renderer.setEnv({
      sky: { top: '#05060f', mid: '#0b0e1f', bottom: '#1b2448', stars: 220, nebula: { color: '#1a7f9e', color2: '#3b1f6b', strength: 0.35, seed: 3 } },
      tiltShift: 0,
      grade: { vignette: 0.5 },
    });
    try {
      this.engine.audio.playMusic('title');
    } catch {
      /* optional */
    }
    const s = gs();
    if (!s.player.name) s.player.name = 'Avery';
    s.player.outfit = 'cadet';
    s.location = { scene: 'newgame' };
    this.engine.ui.hudVisible = false;
    this.scripts.run(this.form(), 'newgame');
  }

  exit(): void {
    this.scripts.cancelAll();
    this.engine.ui.hudVisible = true;
  }

  update(dt: number): void {
    this.t += dt;
    this.dirT += dt;
    if (this.dirT > 2.4) {
      this.dirT = 0;
      this.dir = (this.dir + 1) % DIRS.length;
    }
    this.scripts.tick(dt);
  }

  private *form(): Co {
    const s = gs();
    const ui = this.engine.ui;
    const ap = s.player.appearance;
    const items: MenuItem[] = [
      { label: 'Name', value: 'name', right: s.player.name, desc: 'You will be addressed as Specialist {player}.' },
      { label: 'Skin', kind: 'choice', choices: SKINS, get: () => ap.skin, set: (v) => { ap.skin = (v as number) as SkinTone; this.changed(); } },
      { label: 'Hair', kind: 'choice', choices: HAIR.map((h) => HAIR_LABEL[h]), get: () => Math.max(0, HAIR.indexOf(ap.hairStyle)), set: (v) => { ap.hairStyle = HAIR[v as number]; this.changed(); } },
      { label: 'Hair color', kind: 'choice', choices: COLORS.map((c) => c.name), get: () => Math.max(0, COLORS.findIndex((c) => c.hex === ap.hairColor)), set: (v) => { ap.hairColor = COLORS[v as number].hex; this.changed(); } },
      { label: 'Begin', value: 'begin', color: '#ffe2a8', desc: 'Graduation day at Cape Meridian.' },
    ];
    if (COLORS.findIndex((c) => c.hex === ap.hairColor) < 0) ap.hairColor = COLORS[0].hex;
    const w = 196;
    this.menu = new Menu({
      id: 'newgame',
      title: 'New Specialist',
      items,
      w,
      x: ui.w < 470 ? Math.round(ui.w / 2 - w / 2) : Math.max(12, Math.round(ui.w * 0.5 - w - 24)),
      y: ui.w < 470 ? 8 : Math.round(ui.h * 0.5 - 70),
      keepOpen: true,
      cancelable: true,
      accent: '#6fe6ff',
      onSelect: (_i, item) => {
        if (item.value === 'name') this.scripts.run(this.editName(items[0]), 'name');
        else if (item.value === 'begin') this.begin();
      },
    });
    ui.push(this.menu);
    sfxSafe('ui_open');
    yield { until: () => !!this.menu?.closed };
    if (!this.started) {
      // cancelled: back to title
      this.engine.goto('title', undefined, 'fade');
    }
  }

  private *editName(item: MenuItem): Co {
    const s = gs();
    const name = yield* textInput({ id: 'name_entry', prompt: 'Your name, Specialist', initial: s.player.name, max: 12, cancelable: true, accent: '#6fe6ff' });
    if (name && name.trim()) {
      s.player.name = name.trim();
      item.right = s.player.name;
      this.changed();
    }
  }

  private changed(): void {
    emitChange();
  }

  private begin(): void {
    if (this.started) return;
    const s = gs();
    if (!s.player.name.trim()) s.player.name = 'Avery';
    this.started = true;
    s.location = { scene: 'earth' };
    sfxSafe('ui_confirm');
    this.menu?.close(0);
    this.engine.goto('earth', { fresh: true }, 'fade');
  }

  drawUI(ui: UI): void {
    const look: CharacterOpts = playerLook();
    const sheet = this.engine.art.character(look);
    const walking = Math.floor(this.t / 4) % 2 === 1;
    const dir = DIRS[this.dir];
    const anim = sheet.anims[`${walking ? 'walk' : 'idle'}_${dir === 'left' ? 'right' : dir}`] ?? sheet.anims.idle_down;
    const f = anim.frames[Math.floor(this.t * anim.fps) % anim.frames.length] ?? 0;
    const cols = Math.max(1, Math.floor(sheet.image.w / sheet.frameW));
    const sx = (f % cols) * sheet.frameW, sy = Math.floor(f / cols) * sheet.frameH;
    const scale = 5;
    const narrow = ui.w < 470;
    const cx = narrow ? Math.round(ui.w / 2) : Math.round(ui.w * 0.5 + 70);
    const cy = narrow ? ui.h - 40 : Math.round(ui.h * 0.5 + 40);
    // pedestal
    ui.panel(cx - 64, cy - 150, 128, 182, { accent: '#6fe6ff' });
    ui.rect(cx - 40, cy + 6, 80, 3, '#2fb7d6', 0.5);
    ui.rect(cx - 30, cy + 9, 60, 2, '#2fb7d6', 0.25);
    ui.image(sheet.image, cx - (sheet.frameW * scale) / 2, cy + 6 - sheet.frameH * scale, { scale, sx, sy, sw: sheet.frameW, sh: sheet.frameH, flipX: dir === 'left' });
    const s = gs();
    ui.text(`Specialist ${s.player.name}`, cx, cy + 16, { font: 'body', align: 'center', color: '#ffe2a8', shadow: true });
    ui.text('Space Force Academy • Graduating class', cx, cy - 144, { font: 'small', align: 'center', color: '#a9b4c9' });
    if (!narrow) ui.text('Arrows: change   E: select   Esc: back', ui.w / 2, ui.h - 14, { font: 'small', align: 'center', color: '#7a849c' });
  }
}

export function install(engine: Engine): void {
  engine.register('newgame', (e) => new NewGameScene(e));
}
