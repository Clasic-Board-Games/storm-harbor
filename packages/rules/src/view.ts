import type { FinalSeat, LogLine } from './kit.js';
import { ROLE_INFO, type Role } from './harbor.js';
import { bailTargets, canAct, canBuild, damageLimit, giveTargets, moveTargets, stormRate, wallCost, type GameState, type Phase } from './engine.js';
import type { LadderId, Rules } from './modes.js';

export interface SeatView { id: string; name: string; bot: boolean; level: number; score: number; role: Role; roleName: string; at: number; hand: number[] }
export interface YourView { seat: number; canAct: boolean; moves: number[]; bails: number[]; gives: number[]; build: number; wallCost: number }

/** Storm Harbor is co-op and open: everyone sees every hand. */
export interface GameView {
  rules: Rules;
  ladder: LadderId | null;
  players: SeatView[];
  you: YourView | null;
  water: number[];
  walls: boolean[];
  damage: number;
  damageLimit: number;
  supplyLeft: number;
  waves: number;
  stormRate: number;
  /** Places the storm hit recently (the discard pile, newest last). */
  stormSeen: number[];
  actionsLeft: number;
  cur: number;
  phase: Phase;
  round: number;
  won: boolean;
  lastStorm: GameState['lastStorm'];
  log: LogLine[];
  final: FinalSeat[] | null;
}

export function viewFor(s: GameState, seat: number | null): GameView {
  const mine = seat !== null && s.cur === seat && s.phase.k === 'turn';
  return {
    rules: s.rules, ladder: s.ladder,
    players: s.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, level: p.level, score: s.walls.filter(Boolean).length, role: p.role, roleName: ROLE_INFO[p.role].name, at: p.at, hand: p.hand.slice() })),
    you: seat === null ? null : {
      seat, canAct: canAct(s, seat),
      moves: mine ? moveTargets(s, seat) : [], bails: mine ? bailTargets(s, seat) : [], gives: mine ? giveTargets(s, seat) : [],
      build: mine ? canBuild(s, seat) : -1, wallCost: wallCost(s.players[seat]),
    },
    water: s.water.slice(), walls: s.walls.slice(), damage: s.damage, damageLimit: damageLimit(s),
    supplyLeft: s.supply.length, waves: s.waves, stormRate: stormRate(s), stormSeen: s.stormDiscard.slice(-6),
    actionsLeft: s.actionsLeft, cur: s.cur, phase: s.phase, round: s.round, won: s.won, lastStorm: s.lastStorm,
    log: s.log.slice(-60), final: s.final,
  };
}
