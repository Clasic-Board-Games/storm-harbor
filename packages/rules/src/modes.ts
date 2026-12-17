import { clamp, cleanName, oneOf, type BotLevel, type LadderInfo, type RuleField, type RuleSet } from './kit.js';

export const GAME_TITLE = 'Storm Harbor';

/** Table rules. Storm Harbor is co-op: everyone wins or loses together, so no table is ranked. */
export interface Rules {
  /** 0 calm, 1 rough, 2 gale: how much damage the town can take and how many Big Waves are in the deck. */
  storm: 0 | 1 | 2;
}
export interface TableSettings extends Rules { name: string; players: number; ranked: boolean }

export const OFFICIAL: Rules = { storm: 1 };
export const CASUAL_DEFAULT: Rules = { storm: 0 };
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
export const DAMAGE_LIMIT = [10, 8, 6];
export const WAVES = [3, 4, 5];
export const STORM_NAMES = ['Calm', 'Rough', 'Gale'];

export type LadderId = 'crew';
export const LADDERS: Record<LadderId, LadderInfo> = {
  crew: { label: 'Crew', desc: '2 to 5 players', blurb: 'Rough seas. Everyone wins or loses together.', color: '#0e7490', min: 2, max: 5, quick: 3 },
};
export const PRESETS: Record<LadderId, { label: string; desc: string; players: number; rules: Rules }> = {
  crew: { label: 'Crew', desc: '2 to 5 players', players: 3, rules: OFFICIAL },
};
export const RULE_SETS: RuleSet<Rules>[] = [
  { id: 'calm', label: 'Calm', blurb: 'The town can take 10 damage. 3 Big Waves. Good for first games and little kids.', color: '#0e7490', rules: { storm: 0 } },
  { id: 'rough', label: 'Rough', blurb: 'The town can take 8 damage. 4 Big Waves.', color: '#1d4ed8', rules: { storm: 1 } },
  { id: 'gale', label: 'Gale', blurb: 'Only 6 damage, and 5 Big Waves. For a crew that knows its stuff.', color: '#7c3aed', rules: { storm: 2 } },
];
export const RULE_FIELDS: RuleField[] = [
  { k: 'storm', label: 'Storm', opts: [[0, 'Calm (10 damage, 3 Big Waves)'], [1, 'Rough (8 damage, 4 Big Waves)'], [2, 'Gale (6 damage, 5 Big Waves)']] },
];
export const BOT_BLURB: Record<BotLevel, string> = {
  0: 'Easy: bails what it stands in and wanders',
  1: 'Normal: heads for the worst water and builds when it can',
  2: 'Hard: also passes supplies to whoever is collecting them',
  3: 'Expert: plans as a crew and races for the walls',
};

export function sanitizeRules(i: any): Rules { return { storm: oneOf(Number(i?.storm), [0, 1, 2] as const, 1) }; }
export function sanitizeTable(input: any): TableSettings {
  return { ...sanitizeRules(input), name: cleanName(input?.name, 'My crew'), players: clamp(input?.players, MIN_PLAYERS, MAX_PLAYERS, 3), ranked: false };
}
export const isOfficial = (r: Rules) => r.storm === 1;
/** Co-op: no ladder. Wins still count for everyone at the table. */
export function ladderFor(_r: Rules & { players: number }): LadderId | null { return null; }

export function rulesSummary(r: Rules): string[] {
  return [
    'Everyone plays together. Raise all four seawalls before the storm wrecks the town.',
    'On your turn, take 3 actions: move, bail water, hand a supply to a crewmate in the same place, or raise a wall.',
    'Raise a side\'s wall at its middle place with 4 matching supplies. A wall keeps that whole side dry for good.',
    'Then draw 2 supplies (keep 7 at most), and the storm hits places around town. A place already full of water damages the town.',
    `${STORM_NAMES[r.storm]} storm: the town falls at ${DAMAGE_LIMIT[r.storm]} damage, and ${WAVES[r.storm]} Big Waves hide in the supply deck. If the deck runs out, the storm wins too.`,
  ];
}
