import { MAP_SIZE } from '../../shared/data/map';

const CELL = 128;
const COLS = Math.ceil(MAP_SIZE / CELL);

/** Uniform grid rebuilt each tick with a counting sort, so it never allocates per frame. */
export class SpatialHash {
  private start = new Int32Array(COLS * COLS + 1);
  private items: Int32Array;
  private cell: Int32Array;

  constructor(capacity: number) {
    this.items = new Int32Array(capacity);
    this.cell = new Int32Array(capacity);
  }

  private static axis(v: number) {
    return v <= 0 ? 0 : v >= MAP_SIZE ? COLS - 1 : (v / CELL) | 0;
  }

  rebuild(n: number, include: (i: number) => boolean, x: Float32Array, y: Float32Array) {
    this.start.fill(0);
    for (let i = 0; i < n; i++) {
      if (!include(i)) { this.cell[i] = -1; continue; }
      const c = SpatialHash.axis(y[i]) * COLS + SpatialHash.axis(x[i]);
      this.cell[i] = c;
      this.start[c]++;
    }
    for (let c = 1; c <= COLS * COLS; c++) this.start[c] += this.start[c - 1];
    for (let i = 0; i < n; i++) if (this.cell[i] >= 0) this.items[--this.start[this.cell[i]]] = i;
  }

  /** Candidate indices in the cells the circle touches. Callers check the real distance. */
  query(x: number, y: number, r: number, out: number[] = []): number[] {
    const x0 = SpatialHash.axis(x - r), x1 = SpatialHash.axis(x + r);
    const y0 = SpatialHash.axis(y - r), y1 = SpatialHash.axis(y + r);
    for (let cy = y0; cy <= y1; cy++) {
      const from = this.start[cy * COLS + x0];
      const to = this.start[cy * COLS + x1 + 1];
      for (let k = from; k < to; k++) out.push(this.items[k]);
    }
    return out;
  }
}
