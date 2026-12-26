// Turns the wave schedule into zombies, spawns the brutes on their timetable and drops supply pods.
import { BOSS_SPAWN_FACTOR, BRUTE_HP_SCALE, BRUTE_TIMES, GROUP_SIZE, MIX_TYPES, WAVES, type Wave } from '../../shared/data/waves';
import { ENEMY_SOFT_CAP, bruteStride, XP_SCALE, orbXp, waveScale } from '../../shared/data/rules';
import { blocked } from '../../shared/data/map';
import { ringPoint, spawnEnemy } from './enemies';
import { collide } from './geometry';
import { runTime, tableSeconds } from './timeline';
import { isAlive, type Player } from './players';
import type { World } from './world';

const POD_EVERY = 25;
const spot = { x: 0, y: 0 };

export const waveAt = (tableSec: number): Wave => [...WAVES].reverse().find((w) => w.fromSec <= tableSec) ?? WAVES[0];

function pickType(world: World, wave: Wave) {
  let left = world.rng() * 100;
  return MIX_TYPES[wave.mix.findIndex((share) => (left -= share) < 0)] ?? 'shambler';
}

/** Living zombies from the wave table. Elites, nests and summons have their own room. */
export function regularCount(world: World) {
  const { alive, type, role, high } = world.enemies;
  let n = 0;
  for (let i = 0; i < high; i++) if (alive[i] && type[i] < MIX_TYPES.length && !role[i]) n++;
  return n;
}

function spawnGroup(world: World, wave: Wave, around: Player) {
  // Every third group waits ahead of where the player is walking.
  const ahead = world.groups++ % 3 === 2;
  const base = ahead ? Math.atan2(around.faceY, around.faceX) : world.rng() * Math.PI * 2;
  const center = ringPoint(world, around, base);
  const room = ENEMY_SOFT_CAP - regularCount(world);
  for (let k = 0; k < Math.min(GROUP_SIZE, room); k++) {
    let x = center.x + (world.rng() - 0.5) * 220, y = center.y + (world.rng() - 0.5) * 220;
    if (blocked(world.map, x, y, 30)) ({ x, y } = center);
    const i = spawnEnemy(world, pickType(world, wave), x, y);
    if (i >= 0) world.enemies.orb[i] = orbXp(world.playerCount) * XP_SCALE;
  }
  world.scheduled += GROUP_SIZE;
}

export function updateSpawns(world: World, dt: number) {
  const alive = world.players.filter(isAlive);
  if (alive.length === 0) return;
  const pick = () => alive[Math.floor(world.rng() * alive.length)];
  const bossOut = world.state.kind === 'boss';
  // While the boss is out, the final mix keeps coming.
  const wave = bossOut ? WAVES[WAVES.length - 1] : waveAt(tableSeconds(world.bossAt, world.time));
  world.waveDebt += wave.rate[world.playerCount - 1] * waveScale(world.bossAt) * (bossOut ? BOSS_SPAWN_FACTOR : 1) * dt;
  while (world.waveDebt >= GROUP_SIZE) {
    world.waveDebt -= GROUP_SIZE;
    spawnGroup(world, wave, alive[world.groups % alive.length]);
  }

  while (!bossOut && world.brutes < BRUTE_TIMES.length && runTime(world.bossAt, BRUTE_TIMES[world.brutes]) <= world.time) {
    if (world.brutes++ % bruteStride(world.bossAt)) continue;
    const at = ringPoint(world, pick(), world.rng() * Math.PI * 2);
    const i = spawnEnemy(world, 'brute', at.x, at.y);
    if (i >= 0) {
      const scale = BRUTE_HP_SCALE[world.playerCount - 1];
      world.enemies.hp[i] = world.enemies.maxHp[i] = world.enemies.maxHp[i] * scale;
    }
  }

  world.podIn -= dt;
  if (world.podIn <= 0) {
    world.podIn = POD_EVERY;
    const around = pick();
    const a = world.rng() * Math.PI * 2;
    const r = 400 + world.rng() * 300;
    collide(world.map, around.x + Math.cos(a) * r, around.y + Math.sin(a) * r, 40, spot);
    spawnEnemy(world, 'pod', spot.x, spot.y);
  }
}
