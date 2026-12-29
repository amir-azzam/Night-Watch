// XP orbs, Access Cards and pod drops.
import { PICKUP_KINDS, type PickupKind } from '../../shared/protocol';
import { dist2 } from './geometry';
import { gainXp } from './levelup';
import { has, heal, isAlive, type Player } from './players';
import type { World } from './world';

export interface Pickup {
  id: number;
  kind: number;
  x: number; y: number;
  value: number;
  to: number; // player it is flying to, 0 = lying on the ground
}

const FLY_SPEED = 1100;
const ORB_CAP = 320;
export const VACUUM_SECONDS = 6;

/** Drops the team must not lose: they are always drawn and follow into the boss arena. */
export const isKept = (kind: number) => PICKUP_KINDS[kind] === 'card' || PICKUP_KINDS[kind] === 'item';

const isOrb = (kind: number) => kind <= PICKUP_KINDS.indexOf('xp3');
const orbKind = (value: number) => PICKUP_KINDS.indexOf(value >= 10 ? 'xp3' : value >= 2 ? 'xp2' : 'xp1');

export function spawnPickup(world: World, kind: PickupKind, x: number, y: number, value = 0): Pickup {
  const p: Pickup = { id: world.newId(), kind: PICKUP_KINDS.indexOf(kind), x, y, value, to: 0 };
  world.pickups.push(p);
  return p;
}

export function dropXp(world: World, x: number, y: number, value: number) {
  // Past the cap, fold the XP into an orb already on the ground.
  if (world.pickups.length >= ORB_CAP) {
    const start = Math.floor(world.rng() * world.pickups.length);
    for (let k = 0; k < world.pickups.length; k++) {
      const p = world.pickups[(start + k) % world.pickups.length];
      if (!isOrb(p.kind)) continue;
      p.value += value;
      p.kind = orbKind(p.value);
      return;
    }
  }
  spawnPickup(world, 'xp1', x, y, value).kind = orbKind(value);
}

export const dropCard = (world: World, x: number, y: number) => void spawnPickup(world, 'card', x, y);

export function dropPodLoot(world: World, x: number, y: number) {
  const roll = world.rng();
  spawnPickup(world, roll < 0.34 ? 'heal' : roll < 0.67 ? 'vacuum' : 'gold', x, y);
}

/** What each pickup does when a player touches it. */
const COLLECT: Record<PickupKind, (world: World, p: Player, value: number) => void> = {
  xp1: collectXp,
  xp2: collectXp,
  xp3: collectXp,
  card: (world) => void world.pickQueue.push('card'),
  heal: (world) => {
    for (const o of world.players) heal(world, o, o.stats.maxHp * 0.2);
  },
  vacuum: (world, p) => {
    world.vacuumUntil = world.time + VACUUM_SECONDS;
    world.vacuumTo = p.id;
  },
  gold: (world) => void world.goldPickups++,
  item: (world) => void world.pickQueue.push('item'),
};

function collectXp(world: World, p: Player, value: number) {
  world.xpGathered += value;
  const levels = gainXp(world.team, value * p.stats.xp);
  for (let i = 0; i < levels; i++) world.pickQueue.push('level');
  if (has(p, 'salvage') && ++p.orbs % 8 === 0) heal(world, p, 15);
}

const nearestAlive = (players: Player[], x: number, y: number) =>
  players.filter(isAlive).sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y))[0] as Player | undefined;

/** Sends loose pickups that match toward a player, or takes them at once. Returns how many XP orbs matched. */
export function grabPickups(world: World, p: Player, inside: (x: number, y: number) => boolean, orbsOnly: boolean): number {
  let orbs = 0;
  for (const item of world.pickups) {
    if ((orbsOnly && !isOrb(item.kind)) || !inside(item.x, item.y)) continue;
    if (isOrb(item.kind)) orbs++;
    item.to = p.id;
  }
  return orbs;
}

export const orbWithin = (world: World, x: number, y: number, r: number) =>
  world.pickups.some((item) => isOrb(item.kind) && dist2(x, y, item.x, item.y) <= r * r);

export function updatePickups(world: World, dt: number) {
  const vacuum = world.time < world.vacuumUntil ? world.players.find((p) => p.id === world.vacuumTo && isAlive(p)) : undefined;
  const list = world.pickups;
  let keep = 0;
  const end = list.length;
  for (let n = 0; n < end; n++) {
    const item = list[n];
    let to = item.to ? world.players.find((p) => p.id === item.to && isAlive(p)) : undefined;
    if (!to) {
      item.to = 0;
      if (vacuum && (isOrb(item.kind) || PICKUP_KINDS[item.kind] === 'gold')) to = vacuum;
      else if (isOrb(item.kind)) to = nearestAlive(world.players, item.x, item.y); // XP needs no walking over
      else {
        for (const p of world.players) {
          if (isAlive(p) && dist2(p.x, p.y, item.x, item.y) <= p.stats.pickup ** 2) { to = p; break; }
        }
      }
      if (to) item.to = to.id;
    }
    if (to) {
      const d = Math.hypot(to.x - item.x, to.y - item.y);
      // An orb speeds up with distance, so one from across the map still arrives quickly.
      const step = (isOrb(item.kind) ? Math.max(FLY_SPEED, d * 4) : FLY_SPEED) * dt;
      if (d <= step + 25) {
        COLLECT[PICKUP_KINDS[item.kind]](world, to, item.value);
        continue;
      }
      item.x += ((to.x - item.x) / d) * step;
      item.y += ((to.y - item.y) / d) * step;
    }
    list[keep++] = item;
  }
  // Keep anything dropped while we were collecting.
  for (let n = end; n < list.length; n++) list[keep++] = list[n];
  list.length = keep;
}
