import { describe, expect, it } from 'vitest';
import { HERO_BODY, MAPS, MAP_IDS, MAP_SIZE, blocked, type Rect } from '../shared/data/map';
import { movePlayer, type Player } from '../server/sim/players';
import type { World } from '../server/sim/world';
import { DT, arena } from './helpers';

const R = HERO_BODY;
const WINDOW = 15; // ticks
const NUDGE = 4;
const DIAGONALS: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/** How far the hero walked. A walk led out of a corner turns back, so the steps are added up. */
function hold(world: World, p: Player, mx: number, my: number, ticks: number) {
  p.input = { mx, my, ax: p.x, ay: p.y, am: 'auto', k: 0 };
  let walked = 0;
  for (let t = 0; t < ticks; t++) {
    const { x, y } = p;
    movePlayer(world, p, DT);
    walked += Math.hypot(p.x - x, p.y - y);
  }
  return walked;
}

/** Walls on both of the held directions, so standing still is the right answer. */
const cornered = (world: World, p: Player, mx: number, my: number) =>
  blocked(world.map, p.x + mx * NUDGE, p.y, R) && blocked(world.map, p.x, p.y + my * NUDGE, R);

/** Spots 150 units out from the middle of each face, on a diagonal that leads into it. */
function approaches(s: Rect) {
  const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
  const out: { x: number; y: number; mx: number; my: number }[] = [];
  for (const [mx, my] of DIAGONALS) {
    for (const [tx, ty] of [[cx, my > 0 ? s.y0 - R : s.y1 + R], [mx > 0 ? s.x0 - R : s.x1 + R, cy]]) {
      out.push({ x: tx - mx * 106, y: ty - my * 106, mx, my });
    }
  }
  return out;
}

describe.each(MAP_IDS)('terrain on %s', (id) => {
  const map = MAPS[id];

  it('walks a hero diagonally into every prop and keeps it moving', () => {
    const world = arena(['pella'], { map });
    const p = world.players[0];
    const slow: string[] = [];
    let walks = 0;
    for (const prop of map.props) {
      if (!prop.collide) continue;
      const [x, y, w, h] = prop.collide;
      for (const at of approaches({ x0: x, y0: y, x1: x + w, y1: y + h })) {
        if (blocked(map, at.x, at.y, R)) continue;
        walks++;
        Object.assign(p, { x: at.x, y: at.y });
        const n = Math.SQRT1_2;
        for (let k = 0; k < 5; k++) {
          const moved = hold(world, p, at.mx * n, at.my * n, WINDOW);
          const edge = p.x < R + 1 || p.y < R + 1 || p.x > MAP_SIZE - R - 1 || p.y > MAP_SIZE - R - 1;
          if (edge) break;
          // Sliding along one wall keeps at least the other half of a diagonal.
          const enough = p.stats.moveSpeed * WINDOW * DT * 0.6;
          if (moved >= enough) continue;
          if (!cornered(world, p, at.mx, at.my)) {
            // A short window is fine when the walk ends in a corner a moment later.
            const next = hold(world, p, at.mx * n, at.my * n, WINDOW);
            if (next < enough && !cornered(world, p, at.mx, at.my)) slow.push(`${Math.round(p.x)},${Math.round(p.y)} going ${at.mx},${at.my}`);
          }
          if (cornered(world, p, at.mx, at.my)) {
            // Letting go of one key and reversing the other must always lead out.
            const escaped = [[-at.mx, 0], [0, -at.my]].some(([mx, my]) => hold(world, p, mx, my, 6) > 30);
            if (!escaped) slow.push(`trapped at ${Math.round(p.x)},${Math.round(p.y)}`);
          }
          break;
        }
      }
    }
    expect(walks).toBeGreaterThan(200);
    expect(slow).toEqual([]);
  });

  it('leaves no gap a hero could wedge into', () => {
    const wedges: string[] = [];
    for (const a of map.solids) {
      for (const b of map.solids) {
        const gx = b.x0 - a.x1;
        const overlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (gx <= 0 || gx >= R * 2 || overlap <= 0) continue;
        const mx = a.x1 + gx / 2, my = Math.max(a.y0, b.y0) + overlap / 2;
        if (!map.solids.some((s) => mx >= s.x0 && mx <= s.x1 && my >= s.y0 && my <= s.y1)) wedges.push(`${mx},${my}`);
      }
    }
    expect(wedges).toEqual([]);
  });
});

it('nudges a hero around a corner it only just catches', () => {
  const map = MAPS.city;
  const s = map.solids.find((r) => !blocked(map, r.x0 - 120, r.y0 - R + 10, R) && !blocked(map, r.x0 - R - 2, r.y0 - R - 20, R))!;
  const world = arena(['pella'], { map });
  const p = world.players[0];
  Object.assign(p, { x: s.x0 - 120, y: s.y0 - R + 10 });
  hold(world, p, 1, 0, 20);
  expect(p.x).toBeGreaterThan(s.x0);
});
