// Where build items come from: the chests on the clock, brutes, and won crate quests.
import { ITEM_DROPS } from '../../shared/data/design';
import { MAP_SIZE, blocked } from '../../shared/data/map';
import { FULL_RUN_SECONDS, RUN_LENGTHS } from '../../shared/data/rules';
import { dist2 } from './geometry';
import { FlowField } from './nav';
import { spawnPickup } from './pickups';
import { isAlive } from './players';
import { teamCentre } from './quests';
import type { World } from './world';

const [CHEST, CRATES, ELITE] = ITEM_DROPS.sources;
export const CRATE_ITEM_QUESTS: readonly number[] = CRATES.quests;

export interface Chest { x: number; y: number; left: number; hold: number }

const isShort = (world: World) => world.bossAt < FULL_RUN_SECONDS;

/** When each chest of this run appears, in run seconds. */
export const chestTimes = (world: World) => (isShort(world)
  ? ITEM_DROPS.testRun.at.map((t) => (t * world.bossAt) / RUN_LENGTHS.test.seconds)
  : CHEST.at.map((t) => (t * world.bossAt) / FULL_RUN_SECONDS));

/** A brute leaves an Access Card, or now and then a build item in its place. */
export function dropBruteLoot(world: World, x: number, y: number) {
  const chance = isShort(world) ? ITEM_DROPS.testRun.eliteChance : ELITE.chance;
  const after = isShort(world) ? ITEM_DROPS.testRun.guaranteedAfter : ELITE.guaranteedAfter;
  const item = world.brutesWithoutItem >= after || world.rng() < chance;
  world.brutesWithoutItem = item ? 0 : world.brutesWithoutItem + 1;
  spawnPickup(world, item ? 'item' : 'card', x, y);
}

/** A spot the team can walk to, 700 to 1100 units away. */
function chestSpot(world: World) {
  const centre = teamCentre(world);
  const paths = new FlowField();
  paths.build(world.map, centre.x, centre.y);
  const [near, far] = CHEST.distanceFromTeam;
  for (let attempt = 0; attempt < 40; attempt++) {
    const a = world.rng() * Math.PI * 2, r = near + world.rng() * (far - near);
    const x = centre.x + Math.cos(a) * r, y = centre.y + Math.sin(a) * r;
    if (x < 100 || y < 100 || x > MAP_SIZE - 100 || y > MAP_SIZE - 100) continue;
    if (!blocked(world.map, x, y, 60) && paths.reaches(x, y)) return { x, y };
  }
  return { x: centre.x, y: centre.y };
}

export function updateChest(world: World, dt: number) {
  const chest = world.chest;
  if (!chest) {
    const at = chestTimes(world)[world.chestIndex];
    if (!world.spawning || world.boss || at === undefined || world.time < at) return;
    world.chestIndex++;
    world.chest = { ...chestSpot(world), left: CHEST.staysSeconds, hold: 0 };
    return;
  }
  chest.left -= dt;
  const working = world.players.some((p) => isAlive(p) && p.input.u && dist2(p.x, p.y, chest.x, chest.y) <= CHEST.openRadius ** 2);
  chest.hold = working ? chest.hold + dt : 0;
  if (chest.hold >= CHEST.openSeconds - 1e-9) {
    world.pickQueue.push('item');
    world.chest = null;
  } else if (chest.left <= 0 || world.boss) world.chest = null;
}

export const chestOpenSeconds = CHEST.openSeconds;
