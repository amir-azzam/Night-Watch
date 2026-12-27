import { MAP_SIZE, blocked, bucketAt, type MapDef, type Rect } from '../../shared/data/map';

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

/** How far back along a face a walk is led out of an inside corner. */
const POCKET = 400;
/** Positions this close to a face are touching it. Clamped moves land on it exactly. */
const TOUCH = 0.001;

type Axis = 'x' | 'y';
const OTHER: Record<Axis, Axis> = { x: 'y', y: 'x' };
/** The span a solid blocks on one axis for a circle of radius r. */
const span = (s: Rect, axis: Axis, r: number): [number, number] =>
  (axis === 'x' ? [s.x0 - r, s.x1 + r] : [s.y0 - r, s.y1 + r]);

/**
 * The first place ahead on `axis`, going `dir` from `from`, where the circle is stopped by a
 * solid or the map edge. `at` is its coordinate on the other axis.
 */
function stopAhead(map: MapDef, axis: Axis, at: number, from: number, dir: number, r: number): number {
  let stop = dir > 0 ? MAP_SIZE - r : r;
  for (const s of map.solids) {
    const [a0, a1] = span(s, OTHER[axis], r);
    if (at <= a0 || at >= a1) continue;
    const [lo, hi] = span(s, axis, r);
    const face = dir > 0 ? lo : hi;
    if ((face - from) * dir >= -TOUCH && (stop - face) * dir > 0) stop = face;
  }
  return stop;
}

/**
 * Where the wall in front of a circle ends. The wall is on the `axis` side, `dirAxis` of the
 * circle at `at`, and it is followed from `from` along the other axis, going `dir`. Null when
 * there is no wall there.
 */
function faceEnd(map: MapDef, axis: Axis, at: number, dirAxis: number, from: number, dir: number, r: number): number | null {
  const probe = at + dirAxis * TOUCH * 2;
  if (probe < r || probe > MAP_SIZE - r) return dir > 0 ? Infinity : -Infinity; // the map edge has no end
  const along = OTHER[axis];
  const face: [number, number][] = [];
  for (const s of map.solids) {
    const [a0, a1] = span(s, axis, r);
    if (probe > a0 && probe < a1) face.push(span(s, along, r));
  }
  let end = from, found = false;
  for (let grew = true; grew;) {
    grew = false;
    for (const [lo, hi] of face) {
      if (end <= lo || end >= hi) continue;
      end = dir > 0 ? hi : lo;
      found = grew = true;
    }
  }
  return found ? end : null;
}

/**
 * Where to walk back to on `axis` to get out of `corner`: the end of the wall that holds the
 * other axis. A step in that wall smaller than the body is followed past. Null when the way is
 * shut or too long.
 */
function exitAlong(map: MapDef, axis: Axis, corner: { x: number; y: number }, step: { x: number; y: number }, r: number): number | null {
  const wall = OTHER[axis], back = -step[axis];
  let at = corner[wall], from = corner[axis];
  for (let turn = 0; turn < 4; turn++) {
    // Just short of the start, so the wall is found where two faces only meet.
    const end = faceEnd(map, wall, at, step[wall], from - back * TOUCH * 2, back, r);
    if (end === null || Math.abs(end - corner[axis]) > POCKET || end < r || end > MAP_SIZE - r) return null;
    if ((stopAhead(map, axis, at, from, back, r) - end) * back < -TOUCH) return null; // something is in the way
    const gained = (stopAhead(map, wall, end, at, step[wall], r) - at) * step[wall];
    if (gained >= r * 2) return end;
    at += gained * step[wall];
    from = end;
  }
  return null;
}

/**
 * A diagonal walk into an inside corner stops on both axes. This finds the way out: back along
 * one of the two walls to its nearer end. It answers the same from any spot along that way, so
 * the walk never turns round and steps back into the corner. Returns null when nothing needs
 * doing: no corner ahead, or the way out is to carry on toward the corner.
 */
function wayOut(map: MapDef, x: number, y: number, sx: number, sy: number, r: number): { axis: Axis; dir: number; left: number } | null {
  // Most steps touch nothing, and the solids near are enough to say so.
  const near = bucketAt(map, x, y);
  const against = (sign: number, p: number, lo: number, hi: number, q: number, q0: number, q1: number) =>
    q > q0 && q < q1 && Math.abs(p - (sign > 0 ? lo : hi)) <= TOUCH;
  if (x > r && x < MAP_SIZE - r && y > r && y < MAP_SIZE - r
    && !near.some((s) => against(sx, x, s.x0 - r, s.x1 + r, y, s.y0 - r, s.y1 + r) || against(sy, y, s.y0 - r, s.y1 + r, x, s.x0 - r, s.x1 + r))) return null;
  const pos = { x, y };
  const step = { x: Math.sign(sx), y: Math.sign(sy) };
  const touches = (axis: Axis) => stopAhead(map, axis, pos[OTHER[axis]], pos[axis], step[axis], r);
  const wallX = Math.abs(touches('x') - x) <= TOUCH, wallY = Math.abs(touches('y') - y) <= TOUCH;
  if (!wallX && !wallY) return null;
  const corner = { x, y };
  if (!(wallX && wallY)) {
    // Sliding along one wall: is there a corner before it ends?
    const held: Axis = wallX ? 'x' : 'y', free = OTHER[held];
    const stop = stopAhead(map, free, pos[held], pos[free], step[free], r);
    const end = faceEnd(map, held, pos[held], step[held], pos[free], step[free], r);
    if (end === null || (end - stop) * step[free] <= TOUCH) return null;
    corner[free] = stop;
  }
  let best: { axis: Axis; dir: number; end: number; length: number } | null = null;
  // Back along x first, so a tie has one answer.
  for (const axis of ['x', 'y'] as const) {
    const back = -step[axis];
    const end = exitAlong(map, axis, corner, step, r);
    if (end === null) continue;
    const length = Math.abs(end - corner[axis]);
    if (!best || length < best.length - TOUCH) best = { axis, dir: back, end, length };
  }
  if (!best) return null;
  // Only the walk that is on the wall to follow turns back. On the other wall, carry on in.
  if (!(best.axis === 'x' ? wallY : wallX)) return null;
  const left = Math.abs(best.end - pos[best.axis]);
  return left > TOUCH ? { axis: best.axis, dir: best.dir, left } : null;
}

/**
 * Walks a circle by dx,dy, one axis at a time, so it slides along whatever it meets. It can
 * stop against a prop but is never pushed back the way it came, except that a hero walking on
 * their own (`walking`) is led back out of an inside corner. Writes into `out` and returns
 * true when a prop was in the way.
 */
export function slideMove(
  map: MapDef, fromX: number, fromY: number, dx: number, dy: number, r: number, out: { x: number; y: number }, walking = false,
): boolean {
  // Something that starts inside a prop is pushed out first.
  let hit = collide(map, fromX, fromY, r, at);
  let { x, y } = at;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 30));
  const sx = dx / steps, sy = dy / steps;
  for (let k = 0; k < steps; k++) {
    let mx = sx, my = sy;
    const back = walking && sx && sy ? wayOut(map, x, y, sx, sy, r) : null;
    if (back) {
      // One axis turns round, at the same speed, and stops exactly at the end of the wall.
      if (back.axis === 'x') mx = back.dir * Math.min(Math.abs(sx), back.left);
      else my = back.dir * Math.min(Math.abs(sy), back.left);
      hit = true;
    }
    let nx = clamp(x + mx, r, MAP_SIZE - r);
    let ry = my;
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
