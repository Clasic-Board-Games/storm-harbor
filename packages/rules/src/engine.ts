import { OK, fail, newSeed, rng, shuffle, type BotLevel, type FinalSeat, type LogLine, type PlayerInfo, type Result } from './kit.js';
import { HAND_LIMIT, MAX_STORM, PER_KIND, PLACES, RING, ROLES, ROLE_INFO, SIDES, SQUARE, STORM_RATE, SUPPLIES, WALL_PLACE, WAVE, neighbours, sideOf, type Role } from './harbor.js';
import { DAMAGE_LIMIT, WAVES, type LadderId, type Rules } from './modes.js';

export const ACTIONS = 3;

/** turn: spend actions. discard: too many supplies after drawing, put some back. */
export type Phase = { k: 'turn' } | { k: 'discard'; n: number } | { k: 'over'; reason: string };

export type Action =
  | { t: 'move'; to: number }
  | { t: 'bail'; at?: number }
  | { t: 'give'; to: number; kind: number }
  | { t: 'build' }
  | { t: 'done' }
  | { t: 'discard'; kinds: number[] };

export interface Seat extends PlayerInfo { role: Role; at: number; hand: number[] }
export interface Stats { moves: number; bailed: number; gave: number; walls: number }
/** What the storm did at the end of the last turn, for the board to show. */
export interface StormHit { place: number; kind: 'rise' | 'damage' | 'wall' }

export interface GameState {
  rules: Rules;
  ladder: LadderId | null;
  players: Seat[];
  /** Water in each place, 0 to 3. The Town Square never floods. */
  water: number[];
  walls: boolean[];
  damage: number;
  supply: number[];
  /** Big Waves that have hit so far. */
  waves: number;
  stormDeck: number[];
  stormDiscard: number[];
  cur: number;
  actionsLeft: number;
  phase: Phase;
  round: number;
  turns: number;
  lastStorm: { n: number; hits: StormHit[]; wave: boolean; drew: number[] } | null;
  stats: Stats[];
  won: boolean;
  log: LogLine[];
  final: FinalSeat[] | null;
  seed: number;
  startedAt: number;
  endedAt: number | null;
}

export interface NewGame { rules: Rules; ladder?: LadderId | null; players: { id: string; name: string; bot: boolean; level: BotLevel }[]; seed?: number }

export const damageLimit = (s: GameState) => DAMAGE_LIMIT[s.rules.storm];
export const stormRate = (s: GameState) => STORM_RATE[Math.min(s.waves, STORM_RATE.length - 1)];
export const wallCost = (p: Seat) => (p.role === 'builder' ? 3 : 4);

export function createGame(o: NewGame, now = Date.now()): GameState {
  const seed = o.seed ?? newSeed();
  const r = rng(seed);
  const roles = shuffle(ROLES.slice(), r);
  const players: Seat[] = o.players.map((p, i) => ({ ...p, role: roles[i], at: SQUARE, hand: [] }));
  // Deal 2 supplies each from a deck without waves, then shuffle the waves into even piles.
  const plain = shuffle([0, 1, 2, 3].flatMap(k => Array(PER_KIND).fill(k)), r);
  for (const p of players) p.hand = plain.splice(0, 2).sort();
  const nw = WAVES[o.rules.storm];
  const piles: number[][] = Array.from({ length: nw }, () => []);
  plain.forEach((c, i) => piles[i % nw].push(c));
  const supply = piles.flatMap(pile => shuffle([...pile, WAVE], r));
  const s: GameState = {
    rules: o.rules, ladder: o.ladder ?? null, players,
    water: Array(PLACES.length).fill(0), walls: [false, false, false, false], damage: 0,
    supply, waves: 0, stormDeck: shuffle(Array.from({ length: RING }, (_, i) => i), r), stormDiscard: [],
    cur: 0, actionsLeft: ACTIONS, phase: { k: 'turn' }, round: 1, turns: 0, lastStorm: null,
    stats: o.players.map(() => ({ moves: 0, bailed: 0, gave: 0, walls: 0 })),
    won: false, log: [], final: null, seed, startedAt: now, endedAt: null,
  };
  // The storm is already coming in: three places start with 2 water, three with 1.
  for (const amount of [2, 2, 2, 1, 1, 1]) { const p = s.stormDeck.shift()!; s.water[p] = amount; s.stormDiscard.push(p); }
  say(s, -1, `A storm is rolling in! Raise all four seawalls before the town takes ${damageLimit(s)} damage.`, now);
  return s;
}

function say(s: GameState, seat: number, text: string, at = Date.now()) {
  s.log.push({ at: Math.max(at, (s.log[s.log.length - 1]?.at ?? 0) + 1), seat, text });
  if (s.log.length > 200) s.log.shift();
}

export function canAct(s: GameState, seat: number) { return (s.phase.k === 'turn' || s.phase.k === 'discard') && s.cur === seat; }

/** Places this player can move to with one action. */
export function moveTargets(s: GameState, seat: number): number[] {
  const p = s.players[seat];
  const one = neighbours(p.at);
  if (p.role !== 'skipper') return one;
  return [...new Set([...one, ...one.flatMap(neighbours)])].filter(x => x !== p.at);
}
/** Places this player can bail now. */
export function bailTargets(s: GameState, seat: number): number[] {
  const p = s.players[seat];
  const near = p.role === 'lookout' ? [p.at, ...neighbours(p.at)] : [p.at];
  return near.filter(x => s.water[x] > 0);
}
/** Crewmates this player can hand a supply to. */
export function giveTargets(s: GameState, seat: number): number[] {
  const p = s.players[seat];
  return s.players.map((q, i) => i).filter(i => i !== seat && (p.role === 'quartermaster' || s.players[i].at === p.at) && s.players[i].hand.length < HAND_LIMIT);
}
/** The wall this player can raise where they stand, or -1. */
export function canBuild(s: GameState, seat: number): number {
  const p = s.players[seat], side = WALL_PLACE.indexOf(p.at);
  if (side < 0 || s.walls[side]) return -1;
  return p.hand.filter(k => k === side).length >= wallCost(p) ? side : -1;
}

export function apply(s: GameState, seat: number, a: Action, now = Date.now()): Result {
  if (!a || typeof a !== 'object') return fail('Bad move');
  if (s.phase.k === 'over') return fail('The game is over');
  if (s.cur !== seat) return fail('It is not your turn');
  const p = s.players[seat];
  if (s.phase.k === 'discard') {
    if (a.t !== 'discard') return fail(`Put back ${s.phase.n} suppl${s.phase.n === 1 ? 'y' : 'ies'} first`);
    const ks = (a.kinds ?? []).map(Number);
    if (ks.length !== s.phase.n) return fail(`Put back exactly ${s.phase.n}`);
    const h = p.hand.slice();
    for (const k of ks) { const i = h.indexOf(k); if (i < 0) return fail('You don\'t have that'); h.splice(i, 1); }
    p.hand = h;
    say(s, seat, `${p.name} put back ${ks.map(k => SUPPLIES[k]).join(', ')}.`, now);
    s.phase = { k: 'turn' };
    return storm(s, now);
  }
  switch (a.t) {
    case 'move': {
      if (!moveTargets(s, seat).includes(a.to)) return fail('You can\'t get there in one move');
      p.at = a.to; s.stats[seat].moves++;
      say(s, seat, `${p.name} went to the ${PLACES[a.to]}.`, now);
      break;
    }
    case 'bail': {
      const at = a.at ?? p.at;
      if (!bailTargets(s, seat).includes(at)) return fail(s.water[at] ? 'Too far away to bail there' : 'No water there');
      const n = p.role === 'lifeguard' ? s.water[at] : 1;
      s.water[at] -= n; s.stats[seat].bailed += n;
      say(s, seat, `${p.name} bailed ${n === 1 ? 'water' : `${n} water`} out of the ${PLACES[at]}.`, now);
      break;
    }
    case 'give': {
      const k = Number(a.kind);
      if (!giveTargets(s, seat).includes(a.to)) return fail('You can only hand a supply to a crewmate in the same place, with room for it');
      const i = p.hand.indexOf(k);
      if (i < 0) return fail('You don\'t have that');
      p.hand.splice(i, 1);
      const q = s.players[a.to];
      q.hand.push(k); q.hand.sort();
      s.stats[seat].gave++;
      say(s, seat, `${p.name} gave ${q.name} ${SUPPLIES[k]}.`, now);
      break;
    }
    case 'build': {
      const side = canBuild(s, seat);
      if (side < 0) return fail(`Stand at a side's middle place with ${wallCost(p)} matching supplies`);
      for (let n = 0; n < wallCost(p); n++) p.hand.splice(p.hand.indexOf(side), 1);
      s.walls[side] = true; s.stats[seat].walls++;
      for (let x = side * 3; x < side * 3 + 3; x++) s.water[x] = 0;
      say(s, seat, `${p.name} raised the ${SIDES[side]} seawall!`, now);
      if (s.walls.every(Boolean)) return finish(s, true, 'All four seawalls are up. The harbor is safe!', now);
      break;
    }
    case 'done': s.actionsLeft = 1; break;
    default: return fail('Bad move');
  }
  if (--s.actionsLeft > 0) return OK;
  return draw(s, now);
}

/** End of a turn: draw 2 supplies (a Big Wave hits at once), then maybe put some back. */
function draw(s: GameState, now: number): Result {
  const p = s.players[s.cur];
  const drew: number[] = [];
  let wave = false;
  for (let n = 0; n < 2; n++) {
    const c = s.supply.shift();
    if (c === undefined) return finish(s, false, 'The supplies ran out before the walls were up', now);
    if (c === WAVE) { wave = true; bigWave(s, now); if (s.phase.k === 'over') return OK; }
    else { p.hand.push(c); drew.push(c); }
  }
  p.hand.sort();
  s.lastStorm = { n: s.turns + 1, hits: [], wave, drew };
  if (drew.length) say(s, s.cur, `${p.name} drew ${drew.map(k => SUPPLIES[k]).join(' and ')}.`, now);
  if (p.hand.length > HAND_LIMIT) { s.phase = { k: 'discard', n: p.hand.length - HAND_LIMIT }; return OK; }
  return storm(s, now);
}

/** A Big Wave: the storm speeds up, and the side with the most water takes one more in each open place. */
function bigWave(s: GameState, now: number) {
  s.waves++;
  const open = [0, 1, 2, 3].filter(side => !s.walls[side]);
  say(s, -1, `🌊 BIG WAVE! The storm now hits ${stormRate(s)} places a turn.`, now);
  if (!open.length) return;
  const wet = (side: number) => s.water[side * 3] + s.water[side * 3 + 1] + s.water[side * 3 + 2];
  const side = open.sort((a, b) => wet(b) - wet(a) || a - b)[0];
  for (let x = side * 3; x < side * 3 + 3; x++) rise(s, x, now, null);
}

function rise(s: GameState, place: number, now: number, hits: StormHit[] | null) {
  if (s.walls[sideOf(place)]) { hits?.push({ place, kind: 'wall' }); return; }
  if (s.water[place] >= MAX_STORM) {
    s.damage++;
    hits?.push({ place, kind: 'damage' });
    say(s, -1, `The ${PLACES[place]} overflows! Town damage ${s.damage} of ${damageLimit(s)}.`, now);
    if (s.damage >= damageLimit(s)) finish(s, false, 'The storm wrecked the town', now);
  } else { s.water[place]++; hits?.push({ place, kind: 'rise' }); }
}

function storm(s: GameState, now: number): Result {
  const hits: StormHit[] = [];
  for (let n = 0; n < stormRate(s) && s.phase.k !== 'over'; n++) {
    if (!s.stormDeck.length) { s.stormDeck = shuffle(s.stormDiscard, rng(s.seed + s.turns)); s.stormDiscard = []; }
    const place = s.stormDeck.shift()!;
    s.stormDiscard.push(place);
    rise(s, place, now, hits);
  }
  if (s.lastStorm) s.lastStorm.hits = hits; else s.lastStorm = { n: s.turns + 1, hits, wave: false, drew: [] };
  if (s.phase.k === 'over') return OK;
  say(s, -1, `The storm hit ${hits.map(h => PLACES[h.place]).join(', ')}.`, now);
  s.turns++;
  s.cur = (s.cur + 1) % s.players.length;
  if (s.cur === 0) s.round++;
  s.actionsLeft = ACTIONS;
  return OK;
}

function finish(s: GameState, won: boolean, reason: string, now: number): Result {
  s.won = won;
  const walls = s.walls.filter(Boolean).length;
  // Co-op: everyone shares one result.
  s.final = s.players.map((_, seat) => ({ seat, place: won ? 1 : 2, total: walls }));
  s.phase = { k: 'over', reason };
  s.endedAt = now;
  say(s, -1, reason, now);
  return OK;
}

export function seatStats(s: GameState, seat: number): Record<string, number> {
  const st = s.stats[seat];
  return { crewWon: s.won ? 1 : 0, wallsUp: s.walls.filter(Boolean).length, wallsRaised: st.walls, waterBailed: st.bailed, suppliesGiven: st.gave, moves: st.moves, townDamage: s.damage };
}

export const roleOf = (p: Seat) => ROLE_INFO[p.role];
