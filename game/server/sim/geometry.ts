import { MAP_SIZE, blocked, bucketAt, type MapDef } from '../../shared/data/map';

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;
export const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * Push a circle out of the solid props and keep it on the map. Writes into `out` and
 * returns true when a prop was in the way.
 */
export function collide(map: MapDef, x: number, y: number, r: number, out: { x: number; y: number }): boolean {
  let hit = false;
  // Leaving one prop can land in the one beside it, so go again until a pass moves nothing.
  for (let pass = 0, moved = true; moved && pass < 4; pass++) {
    moved = false;
    for (const s of bucketAt(map, x, y)) {
      const x0 = s.x0 - r, x1 = s.x1 + r, y0 = s.y0 - r, y1 = s.y1 + r;
      if (x <= x0 || x >= x1 || y <= y0 || y >= y1) continue;
      hit = moved = true;
      // Leave by the shallowest side that stays on the map.
      const left = x0 >= r ? x - x0 : Infinity, right = x1 <= MAP_SIZE - r ? x1 - x : Infinity;
      const up = y0 >= r ? y - y0 : Infinity, down = y1 <= MAP_SIZE - r ? y1 - y : Infinity;
      const least = Math.min(left, right, up, down);
      if (least === left) x = x0;
      else if (least === right) x = x1;
      else if (least === up) y = y0;
      else if (least === down) y = y1;
    }
  }
  out.x = clamp(x, r, MAP_SIZE - r);
  out.y = clamp(y, r, MAP_SIZE - r);
  // Two props can hand a circle back and forth. Then take the nearest free spot instead.
  if (hit && blocked(map, out.x, out.y, r - 0.001)) freeSpot(map, out.x, out.y, r, out);
  return hit;
}

/** Looks outward in rings for somewhere the circle fits. */
function freeSpot(map: MapDef, x: number, y: number, r: number, out: { x: number; y: number }) {
  for (let far = 8; far <= 800; far += 8) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const fx = x + Math.cos(a) * far, fy = y + Math.sin(a) * far;
      if (blocked(map, fx, fy, r)) continue;
      out.x = fx;
      out.y = fy;
      return;
    }
  }
}

const at = { x: 0, y: 0 };
/**
 * How close to the end of a prop a straight walk has to be to be led around it: a hero's own
 * width. Any less and a rock or a car's bumper stops them dead, which reads as being stuck.
 */
const CORNER = 60;
/** The sideways step toward whichever end of an edge is close enough, or 0. */
const around = (v: number, lo: number, hi: number, step: number) =>
  v - lo <= CORNER ? -Math.min(step, v - lo) : hi - v <= CORNER ? Math.min(step, hi - v) : 0;

/**
 * Walks a circle by dx,dy, one axis at a time, so it slides along whatever it meets. It can
 * stop against a prop but is never pushed back the way it came. Writes into `out` and returns
 * true when a prop was in the way.
 */
export function slideMove(
  map: MapDef, fromX: number, fromY: number, dx: number, dy: number, r: number, out: { x: number; y: number },
): boolean {
  // Something that starts inside a prop is pushed out first.
  let hit = collide(map, fromX, fromY, r, at);
  let { x, y } = at;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 30));
  const sx = dx / steps, sy = dy / steps;
  for (let k = 0; k < steps; k++) {
    let nx = clamp(x + sx, r, MAP_SIZE - r);
    let ry = sy;
    for (const s of bucketAt(map, x, y)) {
      if (y <= s.y0 - r || y >= s.y1 + r) continue;
      if (x <= s.x0 - r && nx > s.x0 - r) nx = s.x0 - r;
      else if (x >= s.x1 + r && nx < s.x1 + r) nx = s.x1 + r;
      else continue;
      hit = true;
      // Walking straight into the very end of a prop slips around it.
      if (!sy) ry = around(y, s.y0 - r, s.y1 + r, Math.abs(sx));
    }
    let slip = 0;
    for (const s of bucketAt(map, x, y)) {
      if (x <= s.x0 - r || x >= s.x1 + r) continue;
      if ((y <= s.y0 - r && y + sy > s.y0 - r) || (y >= s.y1 + r && y + sy < s.y1 + r)) {
        if (!sx) slip = around(x, s.x0 - r, s.x1 + r, Math.abs(sy));
      }
    }
    // The slip is a step sideways like any other, and stops at whatever stands there.
    if (slip) {
      nx = clamp(x + slip, r, MAP_SIZE - r);
      for (const s of bucketAt(map, x, y)) {
        if (y <= s.y0 - r || y >= s.y1 + r) continue;
        if (x <= s.x0 - r && nx > s.x0 - r) nx = s.x0 - r;
        else if (x >= s.x1 + r && nx < s.x1 + r) nx = s.x1 + r;
      }
    }
    x = nx;
    let ny = clamp(y + ry, r, MAP_SIZE - r);
    for (const s of bucketAt(map, x, y)) {
      if (x <= s.x0 - r || x >= s.x1 + r) continue;
      if (y <= s.y0 - r && ny > s.y0 - r) { ny = s.y0 - r; hit = true; }
      else if (y >= s.y1 + r && ny < s.y1 + r) { ny = s.y1 + r; hit = true; }
    }
    y = ny;
  }
  out.x = x;
  out.y = y;
  return hit;
}
