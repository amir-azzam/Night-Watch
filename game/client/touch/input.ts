// Which finger does what. Every pointer id owns one job from the moment it lands until it lifts,
// so a thumb on the stick never casts and a cast never steers.
import {
  AIM, aimStep, edgeDistance, hitKey, inStickZone, rangeShare, stickStart, stickStep, throwLength,
  type AimState, type Button, type Plate, type Point, type Stick, type View,
} from './math';

/** 'all' hears nothing. 'actions' keeps the stick but takes no cast, for level up and countdown. */
export type Blocked = 'none' | 'actions' | 'all';

export interface Surface {
  view: View;
  plate: Plate;
  /** Whether a key fires at once, waits to be aimed, or does nothing at all. */
  keyKind: (button: Button) => 'instant' | 'aimed' | 'off';
  /** Full manual: a drag on empty space on the right aims the weapon. */
  manual: boolean;
}

export interface Drag {
  /** The unit way of the drag on screen. */
  dx: number;
  dy: number;
  /** How much of full range it asks for. */
  share: number;
}

export interface Press { button: Button; drag: Drag | null }

export interface Aiming {
  button: Button;
  start: Point;
  at: Point;
  state: Exclude<AimState, 'tap'>;
  drag: Drag | null;
}

type Finger =
  | { role: 'stick'; stick: Stick }
  | { role: 'key'; button: Button; aimed: boolean; start: Point; at: Point; state: AimState; drag: Drag | null; order: number }
  | { role: 'weapon'; start: Point };

export class TouchInput {
  private fingers = new Map<number, Finger>();
  private blocked: Blocked = 'none';
  private order = 0;
  /** The last way a weapon drag pointed, on screen. */
  weapon: Point | null = null;

  private stickFinger() {
    for (const f of this.fingers.values()) if (f.role === 'stick') return f;
    return null;
  }

  /** A finger landed. Returns a press when its key fires at once. */
  down(id: number, p: Point, s: Surface): Press | null {
    if (this.blocked === 'all') return null;
    const button = hitKey(s.plate.keys, p);
    if (button !== null) {
      const kind = s.keyKind(button);
      if (this.blocked === 'actions' || kind === 'off') return null;
      const held = [...this.fingers.values()].some((f) => f.role === 'key' && f.button === button);
      if (held) return null;
      this.fingers.set(id, { role: 'key', button, aimed: kind === 'aimed', start: { ...p }, at: { ...p }, state: 'tap', drag: null, order: ++this.order });
      return kind === 'instant' ? { button, drag: null } : null;
    }
    if (inStickZone(p, s.view)) {
      if (!this.stickFinger()) this.fingers.set(id, { role: 'stick', stick: stickStart(p) });
    } else if (s.manual && this.blocked === 'none' && p.x > s.view.w / 2) {
      this.fingers.set(id, { role: 'weapon', start: { ...p } });
    }
    return null;
  }

  move(id: number, p: Point, s: Surface) {
    const f = this.fingers.get(id);
    if (!f) return;
    if (f.role === 'stick') {
      f.stick = stickStep(f.stick, p);
      return;
    }
    const dx = p.x - f.start.x, dy = p.y - f.start.y;
    const far = Math.hypot(dx, dy);
    if (f.role === 'weapon') {
      if (far >= AIM.cancel) this.weapon = { x: dx / far, y: dy / far };
      return;
    }
    f.at = { ...p };
    if (!f.aimed) return;
    f.state = aimStep(f.state, far);
    if (f.state === 'aim' && far > 0) {
      const ux = dx / far, uy = dy / far;
      const full = throwLength(edgeDistance(f.start, ux, uy, s.view.w, s.view.h));
      f.drag = { dx: ux, dy: uy, share: rangeShare(far, full) };
    }
  }

  /** A finger lifted. Returns the cast an aimed key makes on release. */
  up(id: number, p: Point, s: Surface): Press | null {
    this.move(id, p, s);
    const f = this.fingers.get(id);
    this.fingers.delete(id);
    if (!f || f.role !== 'key' || !f.aimed || f.state === 'cancel') return null;
    return { button: f.button, drag: f.state === 'aim' ? f.drag : null };
  }

  /** The browser took the finger away: nothing is cast. */
  cancel(id: number) {
    this.fingers.delete(id);
  }

  /** Lets go of what the new state does not allow. */
  block(blocked: Blocked) {
    this.blocked = blocked;
    for (const [id, f] of this.fingers) {
      if (blocked === 'all' || (blocked === 'actions' && f.role !== 'stick')) this.fingers.delete(id);
    }
  }

  get blocking() {
    return this.blocked;
  }

  /** Drops every finger, whatever the state. */
  drop() {
    this.fingers.clear();
  }

  owns(id: number) {
    return this.fingers.has(id);
  }

  /** The stick under the thumb, or null while it rests. */
  stick(): Stick | null {
    return this.stickFinger()?.stick ?? null;
  }

  move2d(): Point {
    return this.stick()?.move ?? { x: 0, y: 0 };
  }

  held(button: Button) {
    for (const f of this.fingers.values()) if (f.role === 'key' && f.button === button) return true;
    return false;
  }

  /** The key being aimed, the newest one if two are. */
  aiming(): Aiming | null {
    let best: Finger | null = null;
    for (const f of this.fingers.values()) {
      if (f.role === 'key' && f.state !== 'tap' && (!best || (best.role === 'key' && f.order > best.order))) best = f;
    }
    if (!best || best.role !== 'key' || best.state === 'tap') return null;
    return { button: best.button, start: best.start, at: best.at, state: best.state, drag: best.drag };
  }
}
