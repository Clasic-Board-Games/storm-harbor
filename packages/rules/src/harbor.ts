/**
 * The town: 12 places in a ring around the harbor, three on each side, and the Town Square in the middle.
 * Each side's middle place is where its seawall is raised, with four supplies of that side's kind.
 */
export const PLACES = [
  'Lighthouse', 'North Pier', 'Net Loft',
  'Boatyard', 'East Cove', 'Smokehouse',
  'Bakery', 'South Beach', 'Chapel',
  'School', 'West Rocks', 'Mill',
  'Town Square',
];
export const SQUARE = 12;
export const RING = 12;
export const SIDES = ['North', 'East', 'South', 'West'];
/** The supply each side's wall is built from. */
export const SUPPLIES = ['Lanterns', 'Timber', 'Sandbags', 'Rope'];
export const SUPPLY_ICON = ['🏮', '🪵', '🧱', '🪢'];
export const WALL_PLACE = [1, 4, 7, 10];
export const sideOf = (p: number) => (p === SQUARE ? -1 : Math.floor(p / 3));
export const MAX_STORM = 3;

export function neighbours(p: number): number[] {
  if (p === SQUARE) return WALL_PLACE.slice();
  const n = [(p + 1) % RING, (p + RING - 1) % RING];
  if (WALL_PLACE.includes(p)) n.push(SQUARE);
  return n;
}
/** Steps between two places. */
export function steps(a: number, b: number): number {
  if (a === b) return 0;
  const seen = new Map<number, number>([[a, 0]]);
  const q = [a];
  while (q.length) {
    const x = q.shift()!;
    for (const y of neighbours(x)) if (!seen.has(y)) { seen.set(y, seen.get(x)! + 1); if (y === b) return seen.get(y)!; q.push(y); }
  }
  return 99;
}
/** The next place on a shortest walk from a towards b. */
export function stepToward(a: number, b: number): number {
  if (a === b) return a;
  return neighbours(a).sort((x, y) => steps(x, b) - steps(y, b) || x - y)[0];
}

/** Helper roles: everyone gets a different one. */
export type Role = 'skipper' | 'builder' | 'lifeguard' | 'lookout' | 'quartermaster';
export const ROLES: Role[] = ['skipper', 'builder', 'lifeguard', 'lookout', 'quartermaster'];
export const ROLE_INFO: Record<Role, { name: string; icon: string; text: string }> = {
  skipper: { name: 'Skipper', icon: '⛵', text: 'Moves up to 2 places for one action.' },
  builder: { name: 'Builder', icon: '🔨', text: 'Raises a seawall with 3 supplies instead of 4.' },
  lifeguard: { name: 'Lifeguard', icon: '🛟', text: 'Bailing clears all the water from a place.' },
  lookout: { name: 'Lookout', icon: '🔭', text: 'Can bail a place next door, not just where they stand.' },
  quartermaster: { name: 'Quartermaster', icon: '📦', text: 'Can hand a supply to a crewmate anywhere in town.' },
};

/** Supply cards: 0-3 are supplies by kind, 4 is a Big Wave. */
export const WAVE = 4;
export const PER_KIND = 12;
export const HAND_LIMIT = 7;
/** How many storm cards flip at the end of each turn, by how many Big Waves have hit. */
export const STORM_RATE = [2, 2, 3, 3, 3, 4];
