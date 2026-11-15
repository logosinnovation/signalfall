// The engagement's script: entry (sweep, static wipe, robots arrive, intro line), the turn loop, results, exit wipe.
import { introText, move, resolveTurn, type BattleState } from '../../systems/battle';
import { activeE, activeP } from '../../systems/battle';
import { jingle, musicFor, playBattleMusic, sfx } from './audio';
import { playEvents, say, tween } from './beats';
import type { BGen } from './co';
import type { EngagementModal } from './modal';
import { syncVis } from './model';
import { resultsData } from './results';
import { GOLD } from '../kit';
import { beamsIn, enemyArrival, firstStrikeBeat } from './intros';
import { captainClose, captainTaunt } from './captain';


function* entry(m: EngagementModal): BGen {
  const v = m.v;
  const fast = v.instant;
  sfx('battle_start', { volume: 0.9 });
  yield* tween(v, 0.32, (k) => (m.sweep = k));
  m.sweep = 1;
  sfx('static_burst', { volume: 0.5 });
  yield* tween(v, 0.28, (k) => (v.wipe = k));
  playBattleMusic(musicFor(m.setup));
  m.mode = 'stage';
  const kind = m.setup.kind;
  const beam = beamsIn(kind);
  v.e.dx = beam ? 0 : 240;
  v.e.beam = beam ? 0 : 1;
  v.p.beam = 0;
  v.wipeDir = -1;
  yield* tween(v, 0.34, (k) => (v.wipe = 1 - k));
  v.wipe = 0;
  v.wipeDir = 1;
  yield* enemyArrival(v, kind, v.e.name);
  v.e.dx = 0;
  v.e.beam = 1;
  sfx('battle_swap', { volume: 0.6 });
  v.fx.play('swap_beam', v.L.px, v.L.ground);
  yield* tween(v, 0.3, (k) => (v.p.beam = k));
  v.p.beam = 1;
  yield* tween(v, 0.25, (k) => (m.hudAlpha = k));
  m.hudAlpha = 1;
  const intro = introText(m.b);
  yield* captainTaunt(v);
  yield* say(v, intro, fast ? 0 : 0.9);
  yield* firstStrikeBeat(v, m.b);
  if (m.setup.tutorial) {
    yield* say(v, 'Pick a move from Moves. Type chips tell you what hits hard: an Overload! does double.', 1.2);
    yield* say(v, 'Weaken a hushed robot below a third, then use a Logic Core from Items to Reboot it.', 1.2);
  }
}

function syncAll(m: EngagementModal): void {
  const b: BattleState = m.b;
  const p = activeP(b), e = activeE(b);
  if (m.v.p.uid === p.unit.uid) syncVis(m.v.p, p);
  if (m.v.e.uid === e.unit.uid && m.v.e.beam > 0) syncVis(m.v.e, e);
  m.v.revealed = b.revealed;
}

function learnHeader(m: EngagementModal): void {
  const pend = m.b.pendingLearn[0];
  if (!pend) return;
  const f = m.b.player.find((x) => x.unit.uid === pend.uid);
  const mv = move(pend.move);
  m.v.overlay = (ui, v) => {
    const r = v.L.cards;
    const y = r.y - 30;
    ui.panel(r.x, y, r.w, 24, { accent: GOLD });
    ui.text(`${f ? f.unit.nickname ?? 'Your robot' : 'Your robot'} can learn`, r.x + 8, y + 7, { color: '#d6dde9' });
    const tx = r.x + 8 + ui.measure(`${f ? f.unit.nickname ?? 'Your robot' : 'Your robot'} can learn `);
    ui.text(`${mv.name} (${mv.type.toUpperCase()}, POW ${mv.power || '-'}, EN ${mv.cost})`, tx, y + 7, { color: GOLD });
    ui.text('Forget which move?', r.x + r.w - 8, y + 7, { align: 'right', color: '#a9b4c9' });
  };
}

export function* mainFlow(m: EngagementModal): BGen {
  const v = m.v;
  yield* entry(m);
  while (m.b.phase !== 'over') {
    const ph = m.b.phase;
    m.menu.reset(ph === 'swap' ? 'swap' : ph === 'learn' ? 'learn' : 'root', ph !== 'choose');
    if (ph === 'learn') learnHeader(m);
    if (ph === 'swap' || ph === 'learn') m.menu.focusFirstOpen(v);
    if (ph === 'swap') yield* say(v, 'Choose who steps in next.', 0);
    m.awaiting = true;
    yield () => m.menu.picked !== null;
    m.awaiting = false;
    const act = m.menu.picked!;
    m.menu.picked = null;
    v.overlay = null;
    const evs = resolveTurn(m.b, act);
    yield* playEvents(v, evs);
    syncAll(m);
  }
  if (m.b.outcome === 'win' || m.b.outcome === 'lose') yield* captainClose(v);
  m.apply();
  const res = m.result!;
  if (res.outcome === 'win') jingle('engagement_won');
  // a lost Training Sim round is not a Signal lost: no loss sting
  else if (res.outcome === 'lose' && m.setup.kind !== 'training') jingle('signal_lost');
  m.results = resultsData(m.b, res, m.before, m.seenBefore);
  m.mode = 'results';
  m.resultsT = 0;
  v.hurry = false;
  yield 0.4;
  yield () => v.hurry || (m.auto && m.resultsT > 1.2) || v.instant;
  sfx('ui_confirm', { volume: 0.6 });
  v.wipeDir = 1;
  yield* tween(v, 0.3, (k) => (v.wipe = k));
  m.mode = 'out';
  v.wipeDir = -1;
  yield* tween(v, 0.3, (k) => (v.wipe = 1 - k));
  m.closed = true;
}
