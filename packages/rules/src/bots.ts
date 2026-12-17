import type { BotLevel } from './kit.js';
import { HAND_LIMIT, MAX_STORM, RING, WALL_PLACE, steps, stepToward } from './harbor.js';
import { bailTargets, canBuild, giveTargets, moveTargets, wallCost, type Action, type GameState } from './engine.js';

const count = (h: number[], k: number) => h.filter(x => x === k).length;

/** Who is collecting each supply: the crewmate holding the most of it (ties: whoever needs fewer). */
export function collectors(s: GameState): number[] {
  return [0, 1, 2, 3].map(k => {
    let best = -1, bestN = -1;
    s.players.forEach((p, i) => { const n = count(p.hand, k) + (p.role === 'builder' ? 0.5 : 0); if (n > bestN) { best = i; bestN = n; } });
    return best;
  });
}

/** Where to walk: the best place to go next, and why. */
function goal(s: GameState, seat: number, level: BotLevel): number | null {
  const p = s.players[seat];
  // A wall we can raise: go and raise it.
  for (let side = 0; side < 4; side++) if (!s.walls[side] && count(p.hand, side) >= wallCost(p)) return WALL_PLACE[side];
  const danger = s.water.map((w, x) => (x < RING && !s.walls[Math.floor(x / 3)] && w >= MAX_STORM ? x : -1)).filter(x => x >= 0);
  if (level >= 2) {
    // Bring supplies to whoever is collecting them, when they are close to a wall.
    const col = collectors(s);
    for (let k = 0; k < 4; k++) {
      const c = col[k];
      if (s.walls[k] || c === seat || !count(p.hand, k)) continue;
      const q = s.players[c];
      if (count(q.hand, k) + count(p.hand, k) >= wallCost(q) && steps(p.at, q.at) <= (level >= 3 ? 4 : 2)) return q.at;
    }
  }
  if (danger.length) return danger.sort((a, b) => steps(p.at, a) - steps(p.at, b))[0];
  if (level >= 3) {
    // Nothing urgent: head for the wall we are closest to finishing.
    const side = [0, 1, 2, 3].filter(k => !s.walls[k] && count(p.hand, k) >= 2).sort((a, b) => count(p.hand, b) - count(p.hand, a))[0];
    if (side !== undefined) return WALL_PLACE[side];
  }
  const wet = s.water.map((w, x) => (w >= 2 ? x : -1)).filter(x => x >= 0);
  if (wet.length) return wet.sort((a, b) => steps(p.at, a) - steps(p.at, b))[0];
  return null;
}

export function botAction(s: GameState, level: BotLevel, seat: number, rnd: () => number = Math.random): Action | null {
  if (s.phase.k === 'over' || s.cur !== seat) return null;
  const p = s.players[seat];
  if (s.phase.k === 'discard') {
    // Keep what we collect; put back the supplies of walls that are up, then the ones we hold least of.
    const h = p.hand.slice(), out: number[] = [];
    const col = collectors(s);
    const worth = (k: number) => (s.walls[k] ? -10 : 0) + count(h, k) + (col[k] === seat ? 3 : 0);
    for (let n = 0; n < s.phase.n; n++) {
      const k = [...new Set(h)].sort((a, b) => worth(a) - worth(b))[0];
      out.push(k); h.splice(h.indexOf(k), 1);
    }
    return { t: 'discard', kinds: out };
  }
  if (canBuild(s, seat) >= 0) return { t: 'build' };
  const here = bailTargets(s, seat);
  // Easy: bails where it stands, otherwise wanders.
  if (level === 0) {
    if (here.length && rnd() < 0.8) return { t: 'bail', at: here[0] };
    const m = moveTargets(s, seat);
    return { t: 'move', to: m[Math.floor(rnd() * m.length)] };
  }
  // Hand supplies to a collector standing here.
  if (level >= 2) {
    const col = collectors(s), gt = giveTargets(s, seat);
    for (let k = 0; k < 4; k++) if (!s.walls[k] && col[k] !== seat && gt.includes(col[k]) && count(p.hand, k) && s.players[col[k]].hand.length < HAND_LIMIT) return { t: 'give', to: col[k], kind: k };
  }
  // Bail the worst water in reach first.
  const worst = here.sort((a, b) => s.water[b] - s.water[a])[0];
  const g = goal(s, seat, level);
  if (worst !== undefined && (s.water[worst] >= 2 || g === null || g === p.at)) return { t: 'bail', at: worst };
  if (g !== null && g !== p.at) {
    const m = moveTargets(s, seat);
    const to = m.sort((a, b) => steps(a, g) - steps(b, g) || a - b)[0];
    return { t: 'move', to: steps(to, g) < steps(p.at, g) ? to : stepToward(p.at, g) };
  }
  if (worst !== undefined) return { t: 'bail', at: worst };
  return { t: 'done' };
}

