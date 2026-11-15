// The engagement screen modal: owns the BattleState, the display copy, the command bar and the beat runner.
import { COLORS, type Engine, type Modal, type UI } from '../../engine';
import type { EngagementResult, EngagementSetup } from '../../contracts/battle';
import { PARTNER_ROLE } from '../../contracts/state';
import type { MusicId } from '../../contracts/audio';
import { gs } from '../../game';
import {
  applyEngagement, greedyAction, resolveTurn, squadUnits, startEngagement, type BattleAction, type BattleState,
} from '../../systems/battle';
import { fit } from '../kit';
import { openPause } from '../pause';
import { currentMusic, restoreMusic, trackMusic } from './audio';
import { drawBanner } from './banner';
import { drawCaptain } from './captain';
import { Runner } from './co';
import { mainFlow } from './flow';
import { FxLayer } from './fxplay';
import { drawEnemyPanel, drawPlayerPanel } from './hud';
import { layoutOf } from './layout';
import { CommandMenu } from './menu';
import { activeVis, tickVis } from './model';
import { drawResults, type ResultsData } from './results';
import { drawStage, drawSweep, drawWipe } from './stage';
import { freezeScene, unfreezeScene, type Frozen } from './freeze';
import type { View } from './view';

export type Mode = 'sweep' | 'stage' | 'results' | 'out';

export class EngagementModal implements Modal {
  readonly id = 'engagement';
  blocking = true;
  closed = false;
  readonly b: BattleState;
  readonly v: View;
  readonly menu = new CommandMenu();
  readonly run = new Runner();
  mode: Mode = 'sweep';
  sweep = 0;
  /** Waiting for the player's action. */
  awaiting = false;
  /** The greedy policy drives the real UI (debug auto). */
  auto = false;
  /** Debug: queued action (act()). */
  queued: BattleAction | null = null;
  result: EngagementResult | null = null;
  results: ResultsData | null = null;
  resultsT = 0;
  hudAlpha = 0;
  private frozen: Frozen | null;
  private prevMusic: MusicId | null;
  readonly before: Record<string, { level: number; xp: number }> = {};
  readonly seenBefore: string[];

  constructor(readonly engine: Engine, readonly setup: EngagementSetup, readonly worldIndex: number | undefined) {
    trackMusic(engine);
    const state = gs();
    const role = state.player.role ?? null;
    this.b = startEngagement(setup, squadUnits(state), {
      role, partnerRole: role ? PARTNER_ROLE[role] : null, items: { ...state.inventory }, seed: setup.seed,
    });
    for (const f of this.b.player) this.before[f.unit.uid] = { level: f.unit.level, xp: f.unit.xp };
    this.seenBefore = [...state.index.seen];
    const { p, e } = activeVis(this.b);
    this.v = {
      engine, b: this.b, p, e, L: layoutOf(engine.ui), fx: new FxLayer(), t: 0, line: '', reveal: 0, lineColor: COLORS.text,
      quake: 0, tint: null, wipe: 0, wipeDir: 1, hudAlpha: 0, hurry: false, revealed: false,
      pBox: { cx: 0, cy: 0, top: 0, w: 0, h: 0 }, eBox: { cx: 0, cy: 0, top: 0, w: 0, h: 0 }, overlay: null, instant: false,
      dt: 1 / 60, rate: 1, banner: null,
    };
    this.prevMusic = currentMusic();
    this.frozen = freezeScene(engine);
    this.run.start(mainFlow(this));
  }

  /** Apply the finished engagement to the live state (exactly once). */
  apply(): EngagementResult {
    if (!this.result) this.result = applyEngagement(gs(), this.b, { worldIndex: this.worldIndex });
    return this.result;
  }

  /** Finish headlessly with the greedy policy (aborted modal, scene change, errors), then apply. */
  finishNow(): EngagementResult {
    let guard = 0;
    while (this.b.phase !== 'over' && guard++ < 600) resolveTurn(this.b, greedyAction(this.b));
    if (this.b.phase !== 'over') {
      this.b.outcome = this.b.outcome ?? 'lose';
      this.b.phase = 'over';
    }
    return this.apply();
  }

  onClose(): void {
    if (!this.result) {
      try {
        this.finishNow();
      } catch (e) {
        console.error('[battle] could not finish the engagement', e);
      }
    }
    unfreezeScene(this.frozen);
    this.frozen = null;
    restoreMusic(this.prevMusic);
  }

  update(dt: number, ui: UI): void {
    const v = this.v;
    v.L = layoutOf(ui);
    v.t += dt;
    v.instant = this.engine.fast;
    tickVis(v.p, dt);
    tickVis(v.e, dt);
    v.fx.update(dt);
    v.quake = Math.max(0, v.quake - dt * 18);
    if (v.tint) {
      v.tint.t += dt;
      if (v.tint.t >= v.tint.dur) v.tint = null;
    }
    const inp = ui.input;
    if (this.mode === 'results') this.resultsT += dt;
    if (this.awaiting) {
      if (this.auto) this.menu.picked = greedyAction(this.b);
      else if (this.queued) {
        this.menu.picked = this.queued;
        this.queued = null;
      } else if (inp.pressed('menu') && (!inp.pressed('cancel') || !this.menu.canBack()) && openPause(this.engine)) {
        // Tab / Start (or Esc with nothing to step back from) pauses on the player's turn; the turn waits under it
        inp.consume('menu', 'cancel');
      } else this.menu.update(ui, v);
    } else if (inp.pressed('confirm') || inp.pointer.pressed) v.hurry = true;
    // fast-forward: hold confirm (or dash / the pointer) while the turn plays
    const ff = !this.awaiting && (inp.down('confirm') || inp.down('dash') || inp.pointer.down);
    v.rate = this.auto ? 3 : ff ? 2.6 : 1;
    v.dt = Math.min(1 / 20, dt);
    if (v.banner) {
      v.banner.t += dt * v.rate;
      if (v.banner.t >= v.banner.dur) v.banner = null;
    }
    this.run.speed = v.rate;
    this.run.tick(dt);
    inp.consume('confirm', 'cancel', 'menu', 'interact');
  }

  draw(ui: UI): void {
    const v = this.v;
    if (this.mode === 'sweep') {
      drawSweep(ui, this.sweep);
      drawWipe(ui, v.wipe, v.t, 1);
      return;
    }
    if (this.mode === 'out' && v.wipeDir === -1) {
      drawWipe(ui, v.wipe, v.t, -1);
      return;
    }
    ui.rect(0, 0, ui.w, ui.h, '#05060f');
    drawStage(ui, v);
    if (this.hudAlpha > 0 && this.mode !== 'results') {
      v.hudAlpha = this.hudAlpha;
      drawEnemyPanel(ui, v);
      drawPlayerPanel(ui, v);
      drawCaptain(ui, v, this.engine, this.hudAlpha);
      this.drawStrip(ui);
      this.menu.draw(ui, v, this.awaiting);
    }
    v.overlay?.(ui, v);
    drawBanner(ui, v);
    if (this.mode === 'results' && this.results) {
      ui.rect(0, 0, ui.w, ui.h, '#05060f', Math.min(0.55, this.resultsT * 2));
      drawResults(ui, this.results, this.resultsT, Math.min(1, this.resultsT * 4));
    }
    drawWipe(ui, v.wipe, v.t, v.wipeDir);
  }

  private drawStrip(ui: UI): void {
    const v = this.v;
    const r = v.L.strip;
    ui.rect(r.x, r.y, r.w, r.h, COLORS.glassSolid, 0.9 * this.hudAlpha);
    ui.rect(r.x, r.y, 2, r.h, COLORS.accent, this.hudAlpha);
    ui.frame(r.x, r.y, r.w, r.h, '#2a3150', this.hudAlpha);
    const full = fit(ui, v.line, r.w - 22);
    const shown = full.slice(0, Math.floor(v.reveal));
    ui.text(shown, r.x + 8, r.y + 4, { color: v.lineColor, markup: false, alpha: this.hudAlpha });
    if (!this.awaiting && v.reveal >= full.length && full && Math.floor(v.t * 3) % 2 === 0) ui.text('▼', r.x + r.w - 10, r.y + 5, { font: 'small', color: COLORS.accent });
  }

  options(): string[] | null {
    if (this.mode === 'results') return ['Continue'];
    if (!this.awaiting) return null;
    return this.menu.options(this.v);
  }

  choose(i: number): boolean {
    if (this.mode === 'results') {
      this.v.hurry = true;
      return true;
    }
    if (!this.awaiting) return false;
    return this.menu.choose(this.v, i);
  }

  advance(): void {
    this.v.hurry = true;
  }
}
