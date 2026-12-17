import { describe, expect, it } from 'vitest';
import { CASUAL_DEFAULT, HAND_LIMIT, OFFICIAL, PLACES, SQUARE, WALL_PLACE, WAVE, apply, botAction, createGame, ladderFor, neighbours, rng, steps, viewFor, type BotLevel, type GameState, type Rules } from '../src/index.js';

const game = (rules: Partial<Rules> = {}, levels: BotLevel[] = [1, 1, 1], seed = 4) =>
  createGame({ rules: { ...OFFICIAL, ...rules }, players: levels.map((l, i) => ({ id: `p${i}`, name: `P${i}`, bot: true, level: l })), seed });

function playOut(s: GameState, r = rng(1)) {
  for (let i = 0; i < 3000 && s.phase.k !== 'over'; i++) {
    const a = botAction(s, s.players[s.cur].level, s.cur, r)!;
    expect(apply(s, s.cur, a), JSON.stringify(a)).toEqual({ ok: true });
    expect(s.players.every(p => p.hand.length <= HAND_LIMIT) || s.phase.k !== 'turn').toBe(true);
    expect(s.water.every(w => w >= 0 && w <= 3)).toBe(true);
  }
  expect(s.phase.k).toBe('over');
  return s;
}

describe('setup', () => {
  it('builds the town: a ring of 12 plus the square', () => {
    expect(PLACES).toHaveLength(13);
    expect(neighbours(SQUARE)).toEqual(WALL_PLACE);
    expect(neighbours(0).sort()).toEqual([1, 11]);
    expect(steps(0, 6)).toBe(4);
    expect(steps(1, 7)).toBe(2);
  });
  it('gives everyone a different helper, two supplies, and starts the water', () => {
    const s = game({}, [1, 1, 1, 1, 1]);
    expect(new Set(s.players.map(p => p.role)).size).toBe(5);
    expect(s.players.every(p => p.hand.length === 2 && p.at === SQUARE)).toBe(true);
    expect(s.water.reduce((a, b) => a + b, 0)).toBe(9);
    expect(s.supply.filter(c => c === WAVE)).toHaveLength(4);
    expect(s.supply.length + 10).toBe(48 + 4);
  });
  it('is never ranked', () => {
    expect(ladderFor({ ...OFFICIAL, players: 3 })).toBeNull();
  });
});

describe('a turn', () => {
  it('takes three actions, then draws and the storm hits', () => {
    const s = game();
    s.players[0].role = 'builder';
    const before = s.supply.length;
    expect(apply(s, 0, { t: 'move', to: 5 }).ok).toBe(false);
    expect(apply(s, 0, { t: 'move', to: 1 })).toEqual({ ok: true });
    expect(s.actionsLeft).toBe(2);
    expect(apply(s, 0, { t: 'build' }).ok).toBe(false);
    s.players[0].hand = [0, 0, 0];
    expect(apply(s, 0, { t: 'build' })).toEqual({ ok: true });
    expect(s.walls[0]).toBe(true);
    expect(s.water.slice(0, 3)).toEqual([0, 0, 0]);
    expect(apply(s, 0, { t: 'done' })).toEqual({ ok: true });
    expect(s.supply.length).toBeLessThan(before);
    if (s.phase.k === 'turn') expect(s.cur).toBe(1);
    expect(s.lastStorm).not.toBeNull();
  });
  it('a wall keeps its side dry; a full place damages the town', () => {
    const s = game();
    s.walls[1] = true; s.water.fill(0);
    s.water[0] = 3; s.water[6] = 3; s.water[9] = 3;
    s.stormDeck = [3, 4, 5, 0, 6, 9, 2]; s.supply = [0, 1, 2, 3, 0, 1];
    apply(s, 0, { t: 'done' });
    expect(s.water.slice(3, 6)).toEqual([0, 0, 0]);
    expect(s.damage).toBe(0);
    apply(s, 1, { t: 'done' });
    expect(s.damage).toBeGreaterThan(0);
  });
  it('helpers: lifeguard clears a place, quartermaster gives from afar', () => {
    const s = game();
    s.players[0].role = 'lifeguard'; s.players[1].role = 'quartermaster';
    s.players[0].at = 1; s.water[1] = 3;
    expect(apply(s, 0, { t: 'bail' })).toEqual({ ok: true });
    expect(s.water[1]).toBe(0);
    apply(s, 0, { t: 'done' });
    if (s.phase.k === 'discard') return;
    s.players[1].hand = [2];
    s.players[1].at = 7;
    expect(apply(s, 1, { t: 'give', to: 0, kind: 2 })).toEqual({ ok: true });
    expect(s.players[0].hand).toContain(2);
  });
  it('runs out of supplies: the storm wins', () => {
    const s = game();
    s.supply = [0];
    apply(s, 0, { t: 'done' });
    expect(s.phase.k).toBe('over');
    expect(s.won).toBe(false);
    expect(s.final!.every(f => f.place === 2)).toBe(true);
  });
  it('shows every hand to a watcher (co-op)', () => {
    expect(viewFor(game(), null).players[0].hand).toHaveLength(2);
  });
});

describe('bots', () => {
  it('finish games with all moves legal', () => {
    for (let seed = 1; seed <= 20; seed++) playOut(game(seed % 3 === 0 ? CASUAL_DEFAULT : { storm: (seed % 3) as 0 | 1 | 2 }, Array.from({ length: 2 + (seed % 4) }, (_, i) => ((i + seed) % 4) as BotLevel), seed), rng(seed));
  });
  it('an Expert crew wins most calm games and beats an Easy crew', () => {
    let expert = 0, easy = 0;
    for (let seed = 1; seed <= 40; seed++) {
      if (playOut(game(CASUAL_DEFAULT, [3, 3, 3], seed), rng(seed)).won) expert++;
      if (playOut(game(CASUAL_DEFAULT, [0, 0, 0], seed), rng(seed)).won) easy++;
    }
    expect(expert).toBeGreaterThanOrEqual(24);
    expect(expert).toBeGreaterThan(easy);
  });
});
