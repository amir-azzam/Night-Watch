// Your own hero moves the moment you press, and the server has the last word. The server says
// which input its position includes, so it is compared with where you were when you sent that
// input, not with where you are now. Comparing with now would drag the hero backward by the ping.
import { DODGE } from '../shared/data/rules';
import { HERO_BODY, type MapDef } from '../shared/data/map';
import { slideMove } from '../server/sim/geometry';

type Point = { x: number; y: number };

/** Share of the remaining error taken out by each snapshot. */
const GAIN = 0.3;
/** Further off than this is a teleport, a rewind or a respawn. */
const SNAP = 250;
const HISTORY_MS = 2000;
/** Time the server has moved on an input by the time a snapshot reports it, about half a tick. */
const HELD_MS = 16;

export interface Step {
  now: number; // ms
  dt: number; // seconds, 0 while the run is paused
  move: Point; // -1..1
  speed: number;
  map: MapDef;
  arena?: [x: number, y: number, r: number];
}

export interface Report {
  x: number; y: number;
  /** When the input this position includes was sent. */
  sentAt: number;
  /** The server is steering a dash. */
  dashing: boolean;
}

export class Predictor {
  private pos: Point | null = null;
  private history: { t: number; x: number; y: number }[] = [];
  private dash: { vx: number; vy: number; left: number } | null = null;
  private ownDodgeAt = -1e9;
  private following = false;

  reset() {
    this.pos = null;
    this.history = [];
    this.dash = null;
    this.following = false;
  }

  /** Starts the dodge at once. The server starts its own when the key reaches it. */
  dodge(now: number, move: Point, facing: Point) {
    const len = Math.hypot(move.x, move.y);
    const dx = len ? move.x / len : facing.x, dy = len ? move.y / len : facing.y;
    this.dash = { vx: (dx * DODGE.distance) / DODGE.seconds, vy: (dy * DODGE.distance) / DODGE.seconds, left: DODGE.seconds };
    this.ownDodgeAt = now;
  }

  /** One drawn frame. */
  step(start: Point, s: Step): Point {
    const pos = (this.pos ??= { x: start.x, y: start.y });
    if (this.following) return pos;
    let mx = 0, my = 0;
    const d = this.dash;
    if (d && s.dt > 0) {
      const t = Math.min(s.dt, d.left);
      mx = d.vx * t;
      my = d.vy * t;
      d.left -= t;
      if (d.left <= 1e-9) this.dash = null;
    } else if (!d) {
      const len = Math.hypot(s.move.x, s.move.y);
      if (len > 0) {
        mx = (s.move.x / len) * s.speed * s.dt;
        my = (s.move.y / len) * s.speed * s.dt;
      }
    }
    if (mx || my) slideMove(s.map, pos.x, pos.y, mx, my, HERO_BODY, pos);
    if (s.arena) {
      const [x, y, r] = s.arena;
      const far = Math.hypot(pos.x - x, pos.y - y);
      if (far > r) {
        pos.x = x + ((pos.x - x) / far) * r;
        pos.y = y + ((pos.y - y) / far) * r;
      }
    }
    this.history.push({ t: s.now, x: pos.x, y: pos.y });
    while (this.history.length && this.history[0].t < s.now - HISTORY_MS) this.history.shift();
    return pos;
  }

  /** Takes in one new snapshot. */
  correct(now: number, report: Report) {
    const pos = this.pos;
    if (!pos) return;
    // A dash from an ability is the server's to steer, and is followed as it comes.
    const mine = now - this.ownDodgeAt < DODGE.seconds * 1000 + (now - report.sentAt) + 150;
    this.following = report.dashing && !mine;
    if (this.following) {
      pos.x += (report.x - pos.x) * 0.6;
      pos.y += (report.y - pos.y) * 0.6;
      this.history = [];
      this.dash = null;
      return;
    }
    const then = this.at(report.sentAt + HELD_MS) ?? pos;
    const ex = report.x - then.x, ey = report.y - then.y;
    const gain = Math.hypot(ex, ey) > SNAP ? 1 : GAIN;
    pos.x += ex * gain;
    pos.y += ey * gain;
    // The past moves with it, so one error is not corrected twice.
    for (const h of this.history) {
      h.x += ex * gain;
      h.y += ey * gain;
    }
  }

  private at(t: number): Point | null {
    const h = this.history;
    if (!h.length) return null;
    for (let i = h.length - 1; i > 0; i--) {
      const a = h[i - 1], b = h[i];
      if (a.t > t) continue;
      const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    return h[0];
  }
}
