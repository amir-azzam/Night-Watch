// Draws the world a little in the past, between the two snapshots around that moment. How far
// back follows how unevenly the snapshots arrive, so a steady link stays close to live and a
// jittery one does not stutter.
import { ENEMY_STRIDE, PROJ_STRIDE, type Snapshot } from '../shared/protocol';

/** Snapshots are at most two ticks apart, so this covers one gap and a little more. */
export const MIN_DELAY_MS = 100;
export const MAX_DELAY_MS = 350;
const GAP_MS = 75;
const SAMPLES = 60; // about 3 s of snapshots
/** When the next snapshot is late, things carry on this long before they stop. */
const EXTRAPOLATE_MS = 100;
/** The playback clock may run this much fast or slow to get back on target. */
const DRIFT = 0.1;

interface Frame {
  snap: Snapshot;
  enemies: Map<number, number>; // id -> offset in snap.e
  projectiles: Map<number, number>;
}

function index(list: number[], stride: number) {
  const map = new Map<number, number>();
  for (let i = 0; i < list.length; i += stride) map.set(list[i], i);
  return map;
}

export interface Lerped {
  id: number; kind: number; x: number; y: number; extra: number; flags: number;
  owner: number; // who fired a projectile, 0 otherwise
}

export class Interpolator {
  private frames: Frame[] = [];
  private samples: number[] = []; // server clock minus local clock, per snapshot
  private offset = 0; // the fastest of the samples
  delay = MIN_DELAY_MS;
  private clock: { at: number; local: number } | null = null; // the server moment being drawn

  get latest(): Snapshot | null {
    return this.frames.at(-1)?.snap ?? null;
  }

  clear() {
    this.frames = [];
    this.samples = [];
    this.clock = null;
    this.delay = MIN_DELAY_MS;
  }

  push(snap: Snapshot, now: number) {
    const sample = snap.st - now;
    if (this.samples.length && Math.abs(sample - this.offset) > 1000) {
      this.samples = [];
      this.clock = null;
    }
    this.samples.push(sample);
    if (this.samples.length > SAMPLES) this.samples.shift();
    this.offset = Math.max(...this.samples);
    // How late all but the worst few arrive, next to the fastest one.
    const late = this.samples.map((s) => this.offset - s).sort((a, b) => a - b);
    const jitter = late[Math.floor((late.length - 1) * 0.95)];
    const target = Math.min(MAX_DELAY_MS, Math.max(MIN_DELAY_MS, GAP_MS + jitter));
    // Grows at once, shrinks slowly, so one bad second is not forgotten straight away.
    this.delay = target > this.delay ? target : this.delay + (target - this.delay) * 0.02;
    this.frames.push({ snap, enemies: index(snap.e, ENEMY_STRIDE), projectiles: index(snap.pr, PROJ_STRIDE) });
    if (this.frames.length > 30) this.frames.shift();
  }

  /** The server moment to draw. It only moves forward, and never jumps for a small correction. */
  private renderAt(now: number) {
    const target = now + this.offset - this.delay;
    const c = this.clock;
    let at = target;
    if (c && Math.abs(target - c.at) < 500) {
      const elapsed = Math.max(0, now - c.local);
      const next = c.at + elapsed;
      const pull = Math.max(-DRIFT * elapsed, Math.min(DRIFT * elapsed, target - next));
      at = next + pull;
    }
    this.clock = { at, local: now };
    return at;
  }

  /** The two frames around render time, and how far between them we are. */
  private around(now: number): [Frame, Frame, number] | null {
    if (this.frames.length === 0) return null;
    const at = this.renderAt(now);
    for (let i = this.frames.length - 1; i > 0; i--) {
      const a = this.frames[i - 1], b = this.frames[i];
      if (a.snap.st > at) continue;
      const span = Math.max(1, b.snap.st - a.snap.st);
      // Past the newest snapshot this runs a little over 1, which carries movement on.
      return [a, b, Math.min(1 + EXTRAPOLATE_MS / span, (at - a.snap.st) / span)];
    }
    const first = this.frames[0];
    return [first, first, 0];
  }

  sample(now: number) {
    const found = this.around(now);
    if (!found) return null;
    const [a, b, t] = found;
    const mix = (from: number, to: number) => from + (to - from) * t;

    const enemies: Lerped[] = [];
    const e = b.snap.e;
    for (let i = 0; i < e.length; i += ENEMY_STRIDE) {
      const id = e[i];
      const j = a.enemies.get(id);
      enemies.push({
        id, kind: e[i + 1],
        x: j === undefined ? e[i + 2] : mix(a.snap.e[j + 2], e[i + 2]),
        y: j === undefined ? e[i + 3] : mix(a.snap.e[j + 3], e[i + 3]),
        extra: e[i + 4], flags: e[i + 5], owner: 0,
      });
    }

    const projectiles: Lerped[] = [];
    const pr = b.snap.pr;
    for (let i = 0; i < pr.length; i += PROJ_STRIDE) {
      const id = pr[i];
      const j = a.projectiles.get(id);
      projectiles.push({
        id, kind: pr[i + 1],
        x: j === undefined ? pr[i + 2] : mix(a.snap.pr[j + 2], pr[i + 2]),
        y: j === undefined ? pr[i + 3] : mix(a.snap.pr[j + 3], pr[i + 3]),
        extra: pr[i + 4], flags: pr[i + 5], owner: pr[i + 6],
      });
    }

    const before = new Map(a.snap.ps.map((p) => [p.id, p]));
    const players = b.snap.ps.map((p) => {
      const q = before.get(p.id);
      return q ? { ...p, x: mix(q.x, p.x), y: mix(q.y, p.y) } : p;
    });

    return { snap: b.snap, enemies, projectiles, players };
  }
}
