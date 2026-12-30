// What a run pays. The formula is the `shop.payout` block of docs/design-v3.md.
import { SHOP } from '../../shared/data/design';
import { DIFFICULTY, FULL_RUN_SECONDS } from '../../shared/data/rules';
import type { PayoutParts } from '../../shared/protocol';
import type { World } from './world';

/** The share of the boss's health the team has taken off. */
function bossShare(world: World) {
  if (world.state.kind === 'won') return 1;
  const b = world.boss;
  if (!b || !world.enemies.alive[b.idx]) return 0;
  return Math.max(0, 1 - world.enemies.hp[b.idx] / world.enemies.maxHp[b.idx]);
}

/** Leaving a run before this many seconds with fewer than this many team kills pays nothing. */
export const EARLY_LEAVE = { seconds: 30, kills: 10 };
export const leftTooEarly = (world: World) => world.time < EARLY_LEAVE.seconds && world.team.kills < EARLY_LEAVE.kills;

/** Everyone gets the same, then adds their own Better pay ranks. */
export function payoutFor(world: World, goldRank = 0): { parts: PayoutParts; total: number } {
  const pay = SHOP.payout;
  const length = world.bossAt / FULL_RUN_SECONDS;
  const raw: [keyof PayoutParts, number][] = [
    ['base', pay.base],
    ['time', (pay.perMinuteBeforeBoss * Math.min(world.time, world.bossAt)) / 60],
    ['kills', world.team.kills / world.playerCount / pay.killsPerGold],
    ['pickups', world.goldPickups * pay.perGoldPickup],
    ['crates', length * pay.perCrateQuest * world.questStats.succeeded],
    ['mapQuest', length * (world.mapQuest?.phase === 'done' ? pay.mapQuest : 0)],
    ['boss', length * pay.bossDamageFull * bossShare(world)],
    ['win', length * (world.state.kind === 'won' ? pay.win : 0)],
  ];
  const parts = { difficulty: 0, bonus: 0 } as PayoutParts;
  let sum = 0;
  for (const [key, value] of raw) {
    const before = Math.floor(sum + 1e-9);
    sum += value;
    // Whole gold for each line, still adding up to the whole total.
    parts[key] = Math.floor(sum + 1e-9) - before;
  }
  const rate = SHOP.upgrades.find((u) => u.id === 'gold_gain')!.perRank!.value - 1;
  const tiered = sum * DIFFICULTY[world.difficulty].gold;
  const total = Math.floor(tiered * (1 + rate * goldRank) + 1e-9);
  parts.difficulty = Math.floor(tiered + 1e-9) - Math.floor(sum + 1e-9);
  parts.bonus = total - Math.floor(tiered + 1e-9);
  return { parts, total };
}
