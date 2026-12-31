// "Players still get stuck on obstacles", reproduced the way it happens in play: the browser
// predicts your own hero with client/predict.ts while the server, some ping away, has the last word.
import { describe, expect, it } from 'vitest';
import { Predictor } from '../client/predict';
import { HERO_BODY, MAPS, MAP_IDS, MAP_SIZE, blocked, type MapDef } from '../shared/data/map';
import { spawnBoss, leash } from '../server/sim/boss';
import { collide } from '../server/sim/geometry';
import { spawnEnemy } from '../server/sim/enemies';
import { knockBack, knockDown, movePlayer, updateLife } from '../server/sim/players';
import { updateAbilities } from '../server/sim/abilities';
import { sharedFrame, snapshotFor } from '../server/snapshot';
import { DODGE_BIT } from '../shared/data/abilityBar';
import { DT, arena, run } from './helpers';

type Point = { x: number; y: number };
const ONE_WAY_MS = 60;

/** Holds one direction for 3 s with 120 ms of ping. Returns where the screen and the server end up. */
function play(map: MapDef, start: Point, dir: [number, number]) {
  const world = arena(['pella'], { map });
  const p = world.players[0];
  Object.assign(p, start);
  const seen = () => snapshotFor(world, p.id, p.id, sharedFrame(world, new Map()), 0);
  const predictor = new Predictor();
  const len = Math.hypot(...dir);
  const move = { x: dir[0] / len, y: dir[1] / len };
  const toServer: { at: number; seq: number }[] = [];
  const toClient: { at: number; st: number; x: number; y: number; ack: number }[] = [];
  const sentAt = new Map<number, number>();
  let latest = seen();
  let shown = { ...start };
  let nextTick = 0, nextSnap = 0, nextSend = 0, seq = 0, ack = 0, noise = 7;
  const ticks: Point[] = [], frames: Point[] = [];
  for (let now = 0; now < 3000;) {
    // Frames do not come evenly.
    noise = (noise * 16807) % 2147483647;
    const frame = 1000 / 60 + (noise / 2147483647 - 0.5) * 8;
    now += frame;
    if (now >= nextSend) {
      nextSend += 1000 / 30;
      sentAt.set(++seq, now);
      toServer.push({ at: now + ONE_WAY_MS, seq });
    }
    while (now >= nextTick) {
      nextTick += 1000 / 30;
      while (toServer.length && toServer[0].at <= nextTick) ack = toServer.shift()!.seq;
      if (ack) {
        p.input = { mx: move.x, my: move.y, ax: 0, ay: 0, am: 'cursor', k: 0 };
        movePlayer(world, p, DT);
      }
      ticks.push({ x: p.x, y: p.y });
      if (nextTick >= nextSnap) {
        nextSnap += 50;
        const { x, y } = seen().ps[0];
        toClient.push({ at: nextTick + ONE_WAY_MS, st: nextTick, x, y, ack });
      }
    }
    while (toClient.length && toClient[0].at <= now) {
      const m = toClient.shift()!;
      latest = { ...latest, ps: [{ ...latest.ps[0], x: m.x, y: m.y }] };
      predictor.correct(now, { x: m.x, y: m.y, sentAt: sentAt.get(m.ack) ?? now - ONE_WAY_MS * 2, dashing: false, ack: m.ack, st: m.st });
    }
    shown = { ...predictor.step(latest.ps[0], { now, dt: frame / 1000, move, speed: latest.me!.speed, map }) };
    frames.push(shown);
  }
  return { shown, server: { x: p.x, y: p.y }, travelled: Math.hypot(p.x - start.x, p.y - start.y), ticks, frames };
}

const apart = (r: ReturnType<typeof play>) => Math.hypot(r.shown.x - r.server.x, r.shown.y - r.server.y);

const WAYS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Walks into every prop from every side, dead centre and off to both edges. */
function* walks(map: MapDef) {
  for (const prop of map.props) {
    if (!prop.collide) continue;
    const [x, y, w, h] = prop.collide;
    for (const dir of WAYS) {
      const len = Math.hypot(...dir), ux = dir[0] / len, uy = dir[1] / len;
      for (const off of [-1, -0.5, 0, 0.5, 1]) {
        const start = {
          x: x + w / 2 - ux * (w / 2 + 130) - uy * off * (h / 2 + 25),
          y: y + h / 2 - uy * (h / 2 + 130) + ux * off * (w / 2 + 25),
        };
        if (!blocked(map, start.x, start.y, HERO_BODY)) yield { start, dir };
      }
    }
  }
}

const apartFrom = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const DIAGONAL = WAYS.filter(([x, y]) => x && y);

/** Inside corners that players reported or judges replayed, with the keys held. */
const CORNERS: [MapDef, number, number, number, number][] = [
  [MAPS.city, 773, 867, 1, 1], // S and D
  [MAPS.city, 2732, 1956, 1, -1], // W and D
  [MAPS.city, 2074, 1804, -1, 1], // A and S
  [MAPS.camp, 881, 3833, 1, -1], // W and D
  [MAPS.farm, 1382, 3348, -1, -1], // W and A
];

/** How far the walk got from the corner, and whether it came back after getting away. */
function leaving(trace: Point[], corner: Point) {
  let reached = false, away = false, returned = false;
  for (const at of trace) {
    const far = apartFrom(at, corner);
    if (far < 30) {
      reached = true;
      if (away) returned = true;
    } else if (reached && far > 60) away = true;
  }
  return { end: apartFrom(trace.at(-1)!, corner), returned };
}

/** Held still for the last half second, within one unit. */
function deadStop(trace: Point[]) {
  const last = trace.slice(-16);
  return last.every((q) => apartFrom(q, last[0]) <= 1);
}

const onEdge = (at: Point) => [at.x, at.y].some((v) => v <= HERO_BODY + 1 || v >= MAP_SIZE - HERO_BODY - 1);

describe('stuck: inside corners', () => {
  it('walks out of every reported corner, on the server and on screen, and stays out', () => {
    for (const [map, x, y, dx, dy] of CORNERS) {
      // The spot itself, a little short of it, and fractions to each side.
      for (const [back, side] of [[0, 0], [0.5, 0.25], [7.25, -0.4], [33.3, 0.75], [61.7, -1.5]]) {
        const start = { x: x - (dx * back + dy * side) / Math.SQRT2, y: y - (dy * back - dx * side) / Math.SQRT2 };
        // A fraction off the spot can be inside the prop, where no hero ever stands.
        collide(map, start.x, start.y, HERO_BODY, start);
        const r = play(map, start, [dx, dy]);
        const name = `${map.id} ${x},${y} ${dx},${dy} from ${back},${side}`;
        for (const [who, trace] of [['server', r.ticks], ['screen', r.frames]] as const) {
          const got = leaving(trace, { x, y });
          expect(got.end, `${name} ${who}`).toBeGreaterThan(150);
          expect(got.returned, `${name} ${who} came back`).toBe(false);
          for (const at of trace) expect(blocked(map, at.x, at.y, HERO_BODY - 0.01), `${name} ${who} inside a prop`).toBe(false);
        }
        expect(apart(r), name).toBeLessThan(40);
      }
    }
  });

  it('keeps diagonal dead stops under half a percent on every map', () => {
    const table: string[] = [];
    for (const id of MAP_IDS) {
      const map = MAPS[id];
      const world = arena(['pella'], { map });
      const p = world.players[0];
      let n = 0, inside = 0, edge = 0, circling = 0, through = 0;
      for (const { start, dir } of walks(map)) {
        if (!DIAGONAL.some(([x, y]) => x === dir[0] && y === dir[1])) continue;
        n++;
        Object.assign(p, start);
        p.input = { mx: dir[0] / Math.SQRT2, my: dir[1] / Math.SQRT2, ax: 0, ay: 0, am: 'cursor', k: 0 };
        const trail: Point[] = [];
        for (let t = 0; t < 90; t++) {
          const from = { x: p.x, y: p.y };
          movePlayer(world, p, DT);
          // Never faster than asked, so nothing jumps over a wall.
          expect(apartFrom(from, p)).toBeLessThanOrEqual(p.stats.moveSpeed * DT + 0.01);
          trail.push({ x: p.x, y: p.y });
          if (blocked(map, p.x, p.y, HERO_BODY - 0.01)) through++;
        }
        if (deadStop(trail)) {
          if (onEdge(p)) edge++;
          else inside++;
          continue;
        }
        // Ping pong: still walking over the last second, yet back where it was.
        const tail = trail.slice(-30);
        const walked = tail.slice(1).reduce((sum, q, i) => sum + apartFrom(q, tail[i]), 0);
        if (walked > 100 && apartFrom(tail[0], tail.at(-1)!) < walked / 4) circling++;
      }
      table.push(`${id}: ${inside}/${n} interior dead stops, ${edge}/${n} at the map edge, ${circling}/${n} going back and forth`);
      expect(inside / n, id).toBeLessThan(0.005);
      expect(circling, id).toBe(0);
      expect(through, id).toBe(0);
    }
    console.log(table.join('\n'));
  }, 120_000);
});

describe('stuck: the screen and the server', () => {
  // Cause 1. The snapshot rounded positions, the browser predicted from the rounded one, and a
  // half unit decided whether a corner was slipped around: the screen walked past the rock while
  // the server, and the zombies, stayed in front of it.
  it('takes the same way past a rock', () => {
    const r = play(MAPS.farm, { x: 137.25, y: 234 }, [0, 1]);
    expect(apart(r)).toBeLessThan(40);
  });

  // The rest of these need the predictor to give way to the server across a prop, which is a
  // change in client/. Until then this holds the count where the server side can bring it.
  it('rarely ends apart after walking into any prop', () => {
    const table: string[] = [];
    for (const id of MAP_IDS) {
      let n = 0, far = 0;
      for (const { start, dir } of walks(MAPS[id])) {
        n++;
        if (apart(play(MAPS[id], start, dir)) > 80) far++;
      }
      expect(n, id).toBeGreaterThan(2000);
      table.push(`${id}: ${far}/${n} walks end more than 80 apart`);
      expect(far / n, id).toBeLessThan(0.0035);
    }
    console.log(table.join('\n'));
  }, 120_000);
});

describe('stuck: walking into things', () => {
  // Cause 2. One key into a prop stopped the hero dead unless they clipped its last 24 units.
  it('slips around a prop it catches by less than its own width', () => {
    const rock = MAPS.farm.props.find((p) => p.collide && p.collide[2] < 40)!;
    const [x, y, w] = rock.collide!;
    const r = play(MAPS.farm, { x: x + w / 2 - 8, y: y - HERO_BODY - 100 }, [0, 1]);
    expect(r.server.y).toBeGreaterThan(y + 200);
  });

  // Cause 3. Where two solids overlap, one push out could land the hero inside the other.
  it('is pushed all the way out of whatever it is in', () => {
    for (const id of MAP_IDS) {
      const map = MAPS[id];
      const stuck: string[] = [];
      for (const s of map.solids) {
        for (let x = s.x0 - HERO_BODY + 3; x < s.x1 + HERO_BODY; x += 11) {
          for (let y = s.y0 - HERO_BODY + 3; y < s.y1 + HERO_BODY; y += 11) {
            if (x < HERO_BODY || y < HERO_BODY || x > MAP_SIZE - HERO_BODY || y > MAP_SIZE - HERO_BODY) continue;
            const out = { x, y };
            collide(map, x, y, HERO_BODY, out);
            if (blocked(map, out.x, out.y, HERO_BODY - 0.01)) stuck.push(`${x},${y}`);
          }
        }
      }
      expect(stuck, id).toEqual([]);
    }
  });
});

describe('stuck: the boss fight', () => {
  // Cause 4. The leash put a hero back on its circle even where a prop stands on that circle.
  it('never leashes a hero into a prop', () => {
    for (const id of MAP_IDS) {
      const world = arena(['pella'], { map: MAPS[id] });
      spawnBoss(world);
      const p = world.players[0];
      const { x, y } = world.boss!.arena;
      let inside = 0;
      for (let k = 0; k < 720; k++) {
        const a = (k / 720) * Math.PI * 2;
        Object.assign(p, { x: x + Math.cos(a) * 900, y: y + Math.sin(a) * 900 });
        leash(world, world.boss!, [p]);
        if (blocked(world.map, p.x, p.y, HERO_BODY - 0.01)) inside++;
      }
      expect(inside, id).toBe(0);
    }
  });

  it('brings the team into the arena outside every prop', () => {
    for (const id of MAP_IDS) {
      const world = arena(['pella', 'sivra', 'brontel', 'kestil'], { map: MAPS[id] });
      spawnBoss(world);
      for (const p of world.players) expect(blocked(world.map, p.x, p.y, HERO_BODY - 0.01), id).toBe(false);
    }
  });
});

describe('stuck: a push a hair off straight', () => {
  // A bot aiming due east sends a minor axis like -4e-15, which is not zero.
  it.each([0, -4.06e-15, -0.0001])('clears the City prop with my = %s, on the server and on screen', (my) => {
    const map = MAPS.city;
    const world = arena(['pella'], { map });
    const p = world.players[0];
    Object.assign(p, { x: 784, y: 1704 });
    p.input = { mx: 1, my, ax: 0, ay: 0, am: 'cursor', k: 0 };
    const predictor = new Predictor();
    let shown = { x: p.x, y: p.y };
    for (let t = 0; t < 10; t++) {
      shown = predictor.step({ x: 784, y: 1704 }, { now: t * DT * 1000, dt: DT, move: { x: 1, y: my }, speed: p.stats.moveSpeed, map });
      movePlayer(world, p, DT);
    }
    expect(p.x).toBeGreaterThan(810);
    expect(shown.x).toBeGreaterThan(810);
    expect(apartFrom(shown, p)).toBeLessThan(1);
  });
});

// These held up in the reproduction, and stay here so they keep holding.
describe('stuck: thrown, dodging, crowded, revived', () => {
  it('is never left inside a prop by a dodge or a shove', () => {
    for (const id of MAP_IDS) {
      const world = arena(['pella'], { map: MAPS[id] });
      const p = world.players[0];
      let inside = 0;
      for (const { start, dir } of walks(MAPS[id])) {
        const len = Math.hypot(...dir);
        Object.assign(p, { x: start.x, y: start.y, dash: null, dodgeReadyAt: 0, queued: DODGE_BIT });
        p.input = { mx: dir[0] / len, my: dir[1] / len, ax: 0, ay: 0, am: 'cursor', k: 0 };
        movePlayer(world, p, DT);
        while (p.dash) updateAbilities(world, p, DT);
        knockBack(world, p, (dir[0] / len) * 200, (dir[1] / len) * 200);
        if (blocked(world.map, p.x, p.y, HERO_BODY - 0.01)) inside++;
      }
      expect(inside, id).toBe(0);
    }
  });

  it('walks out of a zombie crowd against a wall, and gets up where it can walk', () => {
    const map = MAPS.city;
    const [x, y, w] = map.props.find((o) => o.collide && o.collide[2] > 300)!.collide!;
    const world = arena(['pella', 'sivra'], { map });
    const p = world.players[0];
    Object.assign(p, { x: x + w / 2, y: y - HERO_BODY });
    for (let i = 0; i < 40; i++) spawnEnemy(world, 'shambler', p.x + (i % 8) * 12 - 42, p.y - 20 - Math.floor(i / 8) * 12);
    run(world, 1);
    knockDown(world, p);
    world.players[1].x = p.x;
    world.players[1].y = p.y - 40;
    for (let i = 0; i < 200 && p.life.kind !== 'alive'; i++) updateLife(world, p, DT);
    expect(p.life.kind).toBe('alive');
    const from = p.x;
    p.input = { mx: -1, my: 0, ax: 0, ay: 0, am: 'cursor', k: 0 };
    for (let i = 0; i < 30; i++) movePlayer(world, p, DT);
    expect(from - p.x).toBeGreaterThan(p.stats.moveSpeed * 0.9);
  });
});
