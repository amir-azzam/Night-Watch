import { describe, expect, it } from 'vitest';
import { MAPS, MAP_IDS, blocked } from '../shared/data/map';
import { collide } from '../server/sim/geometry';
import { ringPoint, spawnEnemy } from '../server/sim/enemies';
import { FlowField, clearLine } from '../server/sim/nav';
import { World } from '../server/sim/world';
import { DT } from './helpers';

describe.each(MAP_IDS)('map %s', (id) => {
  const map = MAPS[id];
  const paths = new FlowField();
  paths.build(map, map.spawn.x, map.spawn.y);

  it('starts the team in the open', () => {
    for (const dx of [-90, 90]) for (const dy of [-90, 90]) expect(blocked(map, map.spawn.x + dx, map.spawn.y + dy, 30)).toBe(false);
  });

  it('can walk from the spawn to every quest zone and the boss arena', () => {
    for (const z of map.zones) expect(paths.reaches(z.x, z.y), `${z.kind} at ${z.x},${z.y}`).toBe(true);
    expect(paths.reaches(map.bossArena.x, map.bossArena.y)).toBe(true);
  });

  it('pushes a body out of every solid rect', () => {
    for (const s of map.solids) {
      const out = { x: 0, y: 0 };
      expect(collide(map, (s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, 20, out)).toBe(true);
    }
  });

  it('never spawns a zombie on a prop or on screen', () => {
    const world = new World({ seed: 9, map });
    const p = world.addPlayer(1, 'a', 'pella');
    for (const z of map.zones) {
      for (let k = 0; k < 24; k++) {
        const at = ringPoint(world, z, (k / 24) * Math.PI * 2);
        expect(blocked(map, at.x, at.y, 30), `${id} ${at.x},${at.y}`).toBe(false);
      }
    }
    expect(p.hero).toBe('pella');
  });

  it('walks zombies around buildings to a player they cannot see', () => {
    const world = new World({ seed: 5, map });
    const p = world.addPlayer(1, 'a', 'pella');
    world.spawning = false;
    world.start();
    p.weapons = [];
    // Start a ring of zombies out of sight of the spawn and count how many arrive.
    const far: [number, number][] = [];
    for (let k = 0; k < 400 && far.length < 12; k++) {
      const x = map.spawn.x + Math.cos(k) * (500 + (k % 7) * 80), y = map.spawn.y + Math.sin(k) * (500 + (k % 7) * 80);
      const walk = paths.walk(x, y);
      if (!blocked(map, x, y, 40) && !clearLine(map, x, y, p.x, p.y) && walk < 2400) far.push([x, y]);
    }
    const zombies = far.map(([x, y]) => spawnEnemy(world, 'runner', x, y));
    const arrived = new Set<number>();
    for (let t = 0; t < 14; t += DT) {
      p.invulnUntil = Infinity;
      world.step(DT);
      for (const i of zombies) if (Math.hypot(world.enemies.x[i] - p.x, world.enemies.y[i] - p.y) < 220) arrived.add(i);
    }
    expect(far.length).toBeGreaterThan(0);
    expect(arrived.size).toBe(zombies.length);
  });
});
