// The server's position is compared with where the hero was when the input it includes was sent.
// Comparing with now would drag the hero backward by the ping.
import { DODGE } from '../shared/data/rules';
import { HERO_BODY, blocked, type MapDef } from '../shared/data/map';
import { collide, slideMove } from '../server/sim/geometry';

type Point = { x: number; y: number };

const GAIN = 0.3;
/** Further off than this is a teleport, a rewind or a respawn. */
const SNAP = 250;
/** Off by more than this with a prop in between, the screen took another way round it. */
const ACROSS = 40;

function crosses(map: MapDef, a: Point, b: Point) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10);
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    if (blocked(map, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, HERO_BODY - 1)) return true;
  }
  return false;
}
const HISTORY_MS = 2000;
/** Time the server has moved on an input by the time a snapshot reports it, about half a tick. */
const HELD_MS = 16;
/** The longest the server is taken to have walked on one input since it first reported it. */
const REPEAT_MS = 250;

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
  dashing: boolean;
  ack: number;
  /** Server clock of the snapshot. */
  st: number;
}

export class Predictor {
  private pos: Point | null = null;
  private history: { t: number; x: number; y: number }[] = [];
  private dash: { vx: number; vy: number; left: number } | null = null;
  private ownDodgeAt = -1e9;
  private following = false;
  private map: MapDef | null = null;
  private first: { ack: number; st: number } | null = null; // the earliest report of the latest input

  reset() {
    this.pos = null;
    this.history = [];
    this.dash = null;
    this.following = false;
    this.first = null;
  }

  dodge(now: number, move: Point, facing: Point) {
    const len = Math.hypot(move.x, move.y);
    const dx = len ? move.x / len : facing.x, dy = len ? move.y / len : facing.y;
    this.dash = { vx: (dx * DODGE.distance) / DODGE.seconds, vy: (dy * DODGE.distance) / DODGE.seconds, left: DODGE.seconds };
    this.ownDodgeAt = now;
  }

  step(start: Point, s: Step): Point {
    const pos = (this.pos ??= { x: start.x, y: start.y });
    this.map = s.map;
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
    // The same solver as the server's: a walk is led out of inside corners, a dash is not.
    if (mx || my) slideMove(s.map, pos.x, pos.y, mx, my, HERO_BODY, pos, !d);
    if (s.arena) {
      const [x, y, r] = s.arena;
      const far = Math.hypot(pos.x - x, pos.y - y);
      if (far > r) {
        pos.x = x + ((pos.x - x) / far) * r;
        pos.y = y + ((pos.y - y) / far) * r;
        // The arena circle may run through a prop.
        collide(s.map, pos.x, pos.y, HERO_BODY, pos);
      }
    }
    this.history.push({ t: s.now, x: pos.x, y: pos.y });
    while (this.history.length && this.history[0].t < s.now - HISTORY_MS) this.history.shift();
    return pos;
  }

  correct(now: number, report: Report) {
    const pos = this.pos;
    if (!pos) return;
    if (this.first?.ack !== report.ack) this.first = { ack: report.ack, st: report.st };
    const repeated = Math.max(0, Math.min(REPEAT_MS, report.st - this.first.st));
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
    const then = this.at(report.sentAt + HELD_MS + repeated) ?? pos;
    const ex = report.x - then.x, ey = report.y - then.y;
    const off = Math.hypot(ex, ey);
    // Easing across a prop would drag the hero into it and leave them there, so it snaps.
    const gain = off > SNAP || (off > ACROSS && this.map !== null && crosses(this.map, then, report)) ? 1 : GAIN;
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
