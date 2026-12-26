// Pathing around props. A coarse grid marks what a zombie cannot stand in, and a flow field
// holds every cell's walking distance to one goal, so hundreds of zombies share one search.
import { MAP_SIZE, blocked, type MapDef } from '../../shared/data/map';

export const CELL = 48;
export const COLS = Math.ceil(MAP_SIZE / CELL);
const BODY = 22; // clearance a walker needs from a wall
const FAR = 0x7fffffff;

export const cellOf = (x: number, y: number) =>
  Math.max(0, Math.min(COLS - 1, (y / CELL) | 0)) * COLS + Math.max(0, Math.min(COLS - 1, (x / CELL) | 0));
export const cellX = (c: number) => (c % COLS) * CELL + CELL / 2;
export const cellY = (c: number) => ((c / COLS) | 0) * CELL + CELL / 2;

const grids = new WeakMap<MapDef, Uint8Array>();

/** 1 where a walker cannot stand. Built once per map. */
export function solidGrid(map: MapDef): Uint8Array {
  let grid = grids.get(map);
  if (!grid) {
    grid = new Uint8Array(COLS * COLS);
    for (let c = 0; c < grid.length; c++) grid[c] = blocked(map, cellX(c), cellY(c), BODY) ? 1 : 0;
    grids.set(map, grid);
  }
  return grid;
}

/** The closest open cell to a point, for goals that sit against a wall. */
export function openCell(map: MapDef, x: number, y: number): number {
  const grid = solidGrid(map);
  const start = cellOf(x, y);
  if (!grid[start]) return start;
  const cx = start % COLS, cy = (start / COLS) | 0;
  for (let ring = 1; ring < COLS; ring++) {
    let best = -1, bestD = Infinity;
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= COLS || grid[ny * COLS + nx]) continue;
        const d = (cellX(ny * COLS + nx) - x) ** 2 + (cellY(ny * COLS + nx) - y) ** 2;
        if (d < bestD) { bestD = d; best = ny * COLS + nx; }
      }
    }
    if (best >= 0) return best;
  }
  return start;
}

/** True when a walker can go straight from one point to the other. */
export function clearLine(map: MapDef, ax: number, ay: number, bx: number, by: number): boolean {
  const grid = solidGrid(map);
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / (CELL * 0.5));
  for (let i = 1; i < steps; i++) {
    if (grid[cellOf(ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps)]) return false;
  }
  return true;
}

export class FlowField {
  readonly dist = new Int32Array(COLS * COLS).fill(FAR);
  private queue = new Int32Array(COLS * COLS);
  goal = -1;

  /** Breadth first from the goal. Cheap enough to redo for one player every tick. */
  build(map: MapDef, x: number, y: number) {
    const goal = openCell(map, x, y);
    if (goal === this.goal) return;
    this.goal = goal;
    const grid = solidGrid(map);
    const { dist, queue } = this;
    dist.fill(FAR);
    dist[goal] = 0;
    queue[0] = goal;
    let head = 0, tail = 1;
    while (head < tail) {
      const c = queue[head++];
      const next = dist[c] + 1;
      const col = c % COLS;
      const visit = (n: number) => {
        if (grid[n] || dist[n] <= next) return;
        dist[n] = next;
        queue[tail++] = n;
      };
      if (col > 0) visit(c - 1);
      if (col < COLS - 1) visit(c + 1);
      if (c >= COLS) visit(c - COLS);
      if (c < COLS * (COLS - 1)) visit(c + COLS);
    }
  }

  reaches(x: number, y: number) {
    return this.dist[cellOf(x, y)] !== FAR;
  }

  /** Walking distance in world units, Infinity when there is no way. */
  walk(x: number, y: number) {
    const d = this.dist[cellOf(x, y)];
    return d === FAR ? Infinity : d * CELL;
  }

  /** Writes the unit direction toward the goal into `out`. Diagonals never cut a wall corner. */
  step(x: number, y: number, out: { x: number; y: number }): boolean {
    const c = cellOf(x, y);
    const col = c % COLS, row = (c / COLS) | 0;
    let best = -1, bestD = this.dist[c];
    const free = (dx: number, dy: number) => {
      const nx = col + dx, ny = row + dy;
      return nx >= 0 && ny >= 0 && nx < COLS && ny < COLS && this.dist[ny * COLS + nx] !== FAR;
    };
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || !free(dx, dy) || (dx && dy && (!free(dx, 0) || !free(0, dy)))) continue;
        const n = c + dy * COLS + dx;
        // A diagonal is worth taking over a straight step that lands equally close.
        const d = this.dist[n] - (dx && dy ? 0.4 : 0);
        if (d < bestD) { bestD = d; best = n; }
      }
    }
    if (best < 0) return false;
    const dx = cellX(best) - x, dy = cellY(best) - y;
    const len = Math.hypot(dx, dy) || 1;
    out.x = dx / len;
    out.y = dy / len;
    return true;
  }
}

/** A walkable point about `walk` units from the field's goal, or null. */
export function pointAtWalk(field: FlowField, walk: number, rng: () => number): { x: number; y: number } | null {
  const want = Math.round(walk / CELL);
  const found: number[] = [];
  for (let slack = 0; slack < 8 && !found.length; slack++) {
    for (let c = 0; c < field.dist.length; c++) if (field.dist[c] >= want - slack && field.dist[c] <= want + slack) found.push(c);
  }
  if (!found.length) return null;
  const c = found[Math.floor(rng() * found.length)];
  return { x: cellX(c), y: cellY(c) };
}
