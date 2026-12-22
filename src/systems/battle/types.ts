// Engine-side shapes for engagements (plain JSON). Candidates for promotion into src/contracts/battle.ts.
import type {
  BattleType, EngagementOutcome, EngagementSetup, RobotUnit, StatKey, StatusId,
} from '../../contracts/battle';
import type { Role } from '../../contracts/state';

export type StageKey = StatKey | 'accuracy' | 'evasion';
export type Side = 'player' | 'enemy';

/** One robot on the field (a unit plus its in-engagement modifiers). */
export interface Fighter {
  unit: RobotUnit;
  side: Side;
  maxIntegrity: number;
  maxEnergy: number;
  stages: Record<StageKey, number>;
  /** Turns the current status has been active (Jammed lasts 3). */
  statusTurns: number;
  /** Damage halved while > 0. */
  shieldTurns: number;
  /** Move id being charged (fires next turn). */
  charging: string | null;
  critUp: boolean;
  /** Military Overcharge: next attack ×1.6 and ignores shields. */
  overcharged: boolean;
  /** Took part (earns the full XP share). */
  fought: boolean;
  /** Enemy side: defeat already processed (XP/salvage given). */
  out?: boolean;
  /** Boss script (boss_script.ts): actions taken so far and guard moves used. */
  scriptTurn?: number;
  guardUses?: number;
}

export type BattlePhase = 'choose' | 'swap' | 'learn' | 'over';

export interface BattleCtx {
  role: Role | null;
  partnerRole: Role | null;
  /** Consumables available (item id -> count); a copy is kept in the state and spent there. */
  items: Record<string, number>;
  seed: number;
}

export interface BattleState {
  setup: EngagementSetup;
  rng: number;
  turn: number;
  /** Turns since a robot last left the fight (see wearDown in turn.ts). */
  stalled: number;
  player: Fighter[];
  enemy: Fighter[];
  /** Active indexes. */
  pa: number;
  ea: number;
  role: Role | null;
  partnerRole: Role | null;
  items: Record<string, number>;
  itemsUsed: Record<string, number>;
  /** Turns until Command is ready again (0 = ready). */
  commandCd: number;
  assistUsed: boolean;
  /** Scan/Expose: enemy moves and weakness shown. */
  revealed: boolean;
  phase: BattlePhase;
  pendingLearn: { uid: string; move: string }[];
  outcome: EngagementOutcome | null;
  xp: Record<string, number>;
  rebooted: RobotUnit[];
  salvaged: Record<string, number>;
  seen: string[];
}

export type BattleAction =
  | { kind: 'move'; move: string }
  | { kind: 'command' }
  | { kind: 'assist' }
  /** target = squad index for repair items (default: active). */
  | { kind: 'item'; item: string; target?: number }
  | { kind: 'swap'; to: number }
  | { kind: 'reboot' }
  | { kind: 'withdraw' }
  /** Answer a pending learn_move: index of the known move to forget, or -1 to keep the old moves. */
  | { kind: 'learn'; forget: number };

export interface Ref {
  side: Side;
  uid: string;
}

/** Structured events the overlay animates in order. Every event carries a ready-to-show text line ('' = none). */
export type TurnEvent =
  | { t: 'text'; text: string }
  | { t: 'move'; by: Ref; target: Ref; move: string; name: string; type: BattleType; fx: string; /** Energy spent by this event (0: free, or paid when the charge started). */ cost: number; text: string }
  | { t: 'damage'; target: Ref; amount: number; effectiveness: number; direct: boolean; integrity: number; max: number; text: string }
  | { t: 'miss'; by: Ref; target: Ref; text: string }
  | { t: 'status'; target: Ref; status: StatusId | null; text: string }
  | { t: 'stat'; target: Ref; stat: StageKey | 'shield'; stages: number; now: number; text: string }
  | { t: 'heal'; target: Ref; amount: number; integrity: number; max: number; text: string }
  | { t: 'energy'; target: Ref; amount: number; energy: number; max: number; text: string }
  | { t: 'powered_down'; target: Ref; text: string }
  /** phase: the Warden's phase number (2, 3) when an enemy swap is a phase change (stage it big). */
  | { t: 'swap'; side: Side; from: string; to: string; index: number; text: string; phase?: number }
  | { t: 'reboot_try'; target: Ref; chance: number; text: string }
  | { t: 'reboot_ok'; target: Ref; unit: RobotUnit; text: string }
  | { t: 'reboot_fail'; target: Ref; text: string }
  | { t: 'withdraw_ok'; text: string }
  | { t: 'withdraw_fail'; text: string }
  | { t: 'xp'; uid: string; amount: number; text: string }
  | { t: 'level_up'; uid: string; level: number; text: string }
  /** needsChoice: the robot knows 4 moves; answer with a 'learn' action. */
  | { t: 'learn_move'; uid: string; move: string; needsChoice: boolean; text: string }
  | { t: 'command'; id: string; name: string; text: string }
  | { t: 'assist'; move: string; name: string; text: string }
  | { t: 'item'; item: string; target: Ref; text: string }
  | { t: 'end'; outcome: EngagementOutcome; text: string };
