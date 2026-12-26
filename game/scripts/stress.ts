// Worst case without sockets: 4 full builds, the enemy cap held at 400, step plus snapshots.
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { spawnEnemy, ringPoint } from '../server/sim/enemies';
import { newWeapon } from '../server/sim/players';
import { World } from '../server/sim/world';
import { HERO_IDS } from '../shared/data/heroIds';
import { ENEMY_SOFT_CAP, SNAP_HZ, TICK_HZ } from '../shared/data/rules';
import { SHARED_WEAPON_IDS } from '../shared/data/weapons';
import { snapshotEncoder } from '../shared/wire';

const world = new World({ seed: 5, runSeconds: 1e9 });
HERO_IDS.forEach((hero, i) => world.addPlayer(i + 1, hero, hero));
world.spawning = false;
world.start();
world.team.level = 20;
world.players.forEach((p, i) => {
  for (let k = 0; k < 4; k++) p.weapons.push(newWeapon(SHARED_WEAPON_IDS[(i + k) % SHARED_WEAPON_IDS.length]));
  for (const w of p.weapons) Object.assign(w, { level: 5, evolved: true });
});

const encoders = world.players.map(() => snapshotEncoder());
const ticks = TICK_HZ * 60;
const times: number[] = [];
let snapOwed = 0;
let population = 0;
for (let t = 0; t < ticks; t++) {
  while (world.enemies.count < ENEMY_SOFT_CAP) {
    const p = world.players[t % 4];
    const at = ringPoint(world, p, world.rng() * Math.PI * 2);
    const i = spawnEnemy(world, world.rng() < 0.7 ? 'shambler' : world.rng() < 0.5 ? 'runner' : 'bloater', at.x, at.y);
    // Tough enough to keep the crowd on screen instead of melting at once.
    world.enemies.hp[i] = world.enemies.maxHp[i] = 600;
  }
  for (const p of world.players) {
    p.invulnUntil = Infinity;
    p.input = { mx: Math.cos(t / 90), my: Math.sin(t / 90), ax: p.x + 300, ay: p.y, am: 'auto', k: 8 };
    p.queued = 8;
  }
  const began = performance.now();
  world.step(1 / TICK_HZ);
  snapOwed += SNAP_HZ / TICK_HZ;
  if (snapOwed >= 1) {
    snapOwed -= 1;
    const shared = sharedFrame(world);
    world.players.forEach((p, i) => encoders[i](snapshotFor(world, p.id, 1, shared, 0)));
    world.fx = [];
  }
  times.push(performance.now() - began);
  // A level-up pauses the sim, which would make the timing meaningless. Pick at once
  // and run the countdown out, neither of which is timed.
  while (world.state.kind === 'levelup' || world.state.kind === 'countdown') {
    if (world.state.kind === 'countdown') world.step(1 / TICK_HZ);
    else {
      const round = world.state.round;
      for (const p of world.players) world.choose(p.id, round, 0);
    }
  }
  population += world.enemies.count;
}
times.sort((a, b) => a - b);
const average = times.reduce((a, b) => a + b, 0) / times.length;
console.log('--- stress: 4 players, 5 evolved weapons each, 400 enemies ---');
if (Math.abs(world.time - 60) > 0.1) throw new Error(`sim only advanced ${world.time.toFixed(1)} s of 60`);
console.log(`ticks ${ticks}, game time ${world.time.toFixed(1)} s, mean enemies ${(population / ticks).toFixed(0)}, kills ${world.team.kills}`);
console.log(`tick average ${average.toFixed(2)} ms, p99 ${times[Math.floor(ticks * 0.99)].toFixed(2)} ms, max ${times[ticks - 1].toFixed(2)} ms`);
