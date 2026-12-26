// The wave schedule of docs/design-v2.md: zombies per second across the whole map.
import type { EnemyTypeId } from '../types';

export interface Wave {
  fromSec: number; // full-run seconds, like every timed table
  rate: readonly number[]; // by player count, 1 to 4
  mix: readonly number[]; // percentages, in MIX_TYPES order
}

export const MIX_TYPES: readonly EnemyTypeId[] = ['shambler', 'runner', 'spitter', 'bloater'];

export const WAVES: readonly Wave[] = [
  { fromSec: 0, rate: [1.5, 3, 4.5, 6], mix: [95, 5, 0, 0] },
  { fromSec: 150, rate: [2.5, 5, 7.5, 10], mix: [76, 16, 6, 2] },
  { fromSec: 300, rate: [3, 6, 9, 12], mix: [66, 22, 8, 4] },
  { fromSec: 450, rate: [4, 8, 12, 16], mix: [60, 25, 10, 5] },
  { fromSec: 600, rate: [4.5, 9, 13.5, 18], mix: [54, 28, 12, 6] },
  { fromSec: 750, rate: [4.5, 9, 13.5, 18], mix: [48, 32, 12, 8] },
];

export const GROUP_SIZE = 4;

/** Full-run seconds of every brute: each minute, then every 40 s, then every 25 s. */
export const BRUTE_TIMES: readonly number[] = [
  ...[60, 120, 180, 240, 300],
  ...Array.from({ length: 7 }, (_, i) => 340 + i * 40), // to 9:40
  ...Array.from({ length: 12 }, (_, i) => 600 + i * 25), // 10:00 until the boss
];
export const BRUTE_HP_SCALE = [1, 1.5, 2, 2.5];

/** While the boss is out, the last wave mix keeps coming at this fraction. No elites. */
export const BOSS_SPAWN_FACTOR = 0.35;
