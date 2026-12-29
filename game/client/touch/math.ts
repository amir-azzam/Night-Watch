// The geometry of the touch controls: the floating stick, drag aiming and where the keys sit.
// Screen numbers are CSS pixels. Nothing here touches the page.

export type Point = { x: number; y: number };

/** An ability slot, 0 to 3, or the dodge. */
export type Button = 'dodge' | 0 | 1 | 2 | 3;
export const BUTTONS: Button[] = [0, 1, 2, 3, 'dodge'];

const unit = (v: number) => Math.max(0, Math.min(1, v));

// ---------------------------------------------------------------- the movement stick

export const STICK = {
  ring: 120,
  puck: 40,
  /** The furthest the puck is drawn from the middle of the ring. */
  travel: 40,
  /** Past this the ring follows the thumb, so turning back is always short. */
  leash: 56,
  enter: 8,
  exit: 6,
  /** The thumb distance at which the hero reaches full speed. */
  full: 24,
  slow: 0.4,
  steps: 128,
};

export interface Stick {
  origin: Point;
  at: Point;
  engaged: boolean;
  /** What goes to the server: direction times speed share, 0 to 1. */
  move: Point;
}

export const stickStart = (p: Point): Stick => ({ origin: { ...p }, at: { ...p }, engaged: false, move: { x: 0, y: 0 } });

export const quantize = (v: number) => Math.round(v * STICK.steps) / STICK.steps || 0;

export function stickStep(stick: Stick, p: Point): Stick {
  let dx = p.x - stick.origin.x, dy = p.y - stick.origin.y;
  let far = Math.hypot(dx, dy);
  let origin = stick.origin;
  if (far > STICK.leash) {
    origin = { x: p.x - (dx / far) * STICK.leash, y: p.y - (dy / far) * STICK.leash };
    dx = p.x - origin.x;
    dy = p.y - origin.y;
    far = STICK.leash;
  }
  const engaged = stick.engaged ? far >= STICK.exit : far >= STICK.enter;
  let move = { x: 0, y: 0 };
  if (engaged && far > 0) {
    const speed = STICK.slow + (1 - STICK.slow) * unit((far - STICK.enter) / (STICK.full - STICK.enter));
    move = { x: quantize((dx / far) * speed), y: quantize((dy / far) * speed) };
  }
  return { origin, at: { ...p }, engaged, move };
}

/** Where the puck is drawn, from the middle of the ring. */
export function puckOffset(stick: Stick): Point {
  const dx = stick.at.x - stick.origin.x, dy = stick.at.y - stick.origin.y;
  const far = Math.hypot(dx, dy);
  const k = far > STICK.travel ? STICK.travel / far : 1;
  return { x: dx * k, y: dy * k };
}

// ---------------------------------------------------------------- drag aiming

export const AIM = { enter: 14, cancel: 8, rearm: 12, throwMax: 64, throwMin: 20, margin: 4 };

/** 'tap' never left the key. Once a finger has aimed, it can only cast what it aims or nothing. */
export type AimState = 'tap' | 'aim' | 'cancel';

export function aimStep(state: AimState, far: number): AimState {
  if (state === 'tap') return far >= AIM.enter ? 'aim' : 'tap';
  if (state === 'aim') return far < AIM.cancel ? 'cancel' : 'aim';
  return far >= AIM.rearm ? 'aim' : 'cancel';
}

/** How far the thumb can travel from `start` along the unit way (dx, dy) before it leaves the screen. */
export function edgeDistance(start: Point, dx: number, dy: number, width: number, height: number) {
  const x = dx > 0 ? (width - start.x) / dx : dx < 0 ? -start.x / dx : Infinity;
  const y = dy > 0 ? (height - start.y) / dy : dy < 0 ? -start.y / dy : Infinity;
  return Math.max(0, Math.min(x, y));
}

/** The drag that reaches full range, shortened where the screen ends sooner. */
export const throwLength = (edge: number) => Math.min(AIM.throwMax, Math.max(AIM.throwMin, edge - AIM.margin));

/** The share of an ability's range a drag of `far` pixels asks for. */
export const rangeShare = (far: number, full: number) => unit((far - AIM.enter) / (full - AIM.enter));

// ---------------------------------------------------------------- where things sit

export interface View {
  w: number;
  h: number;
  /** Safe margins, each at least 12. */
  sl: number;
  sr: number;
  st: number;
  sb: number;
}

export interface KeySpot { x: number; y: number; size: number; radius: number }

export interface Plate {
  keys: Record<Button, KeySpot>;
  /** Where the stick rests while no finger is on it. */
  rest: Point;
  portrait: boolean;
}

/** In portrait the vitals strip spans the screen, so the stick and keys stand on top of it. */
export const PORTRAIT_RAISE = 56;
/** Under this much usable height R would meet the counters at the top right, so it moves aside. */
const SHORT = 278;

export function plate(view: View): Plate {
  const portrait = view.h > view.w;
  const raise = portrait ? PORTRAIT_RAISE : 0;
  const ox = view.w - view.sr, oy = view.h - view.sb - raise;
  const at = (dx: number, dy: number, size: number, radius: number): KeySpot => ({ x: ox + dx, y: oy + dy, size, radius });
  const short = view.h - view.st - view.sb < SHORT;
  return {
    portrait,
    rest: { x: view.sl + 76, y: view.h - view.sb - 72 - raise },
    keys: {
      dodge: at(-48, -44, 72, 18),
      0: at(-128, -48, 56, 14),
      1: at(-128, -120, 56, 14),
      2: at(-48, -120, 56, 14),
      3: short ? at(-208, -120, 60, 14) : at(-88, -184, 60, 14),
    },
  };
}

/** The key under a finger: the nearest centre within half its size plus 8. */
export function hitKey(keys: Plate['keys'], p: Point): Button | null {
  let best: Button | null = null, bestFar = Infinity;
  for (const id of BUTTONS) {
    const key = keys[id];
    const far = Math.hypot(p.x - key.x, p.y - key.y);
    if (far <= key.size / 2 + 8 && far < bestFar) {
      best = id;
      bestFar = far;
    }
  }
  return best;
}

export const inStickZone = (p: Point, view: View) => p.x < view.w * 0.44 && p.y > 64;

// ---------------------------------------------------------------- when a tap may cast

/** A tap this close to ready is kept and sent when the ability comes back. */
export const EARLY_TAP = 0.4;

/** `left` is the cooldown, -1 when locked. `uses` is the stored Q charges, -1 without them. */
export function castGate(left: number, uses = -1): 'now' | 'buffer' | 'no' {
  if (left < 0) return 'no';
  if (left === 0 || uses > 0) return 'now';
  return left <= EARLY_TAP ? 'buffer' : 'no';
}
