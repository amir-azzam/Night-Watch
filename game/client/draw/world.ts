// Short lived effects and Tullo's loader, painted flat on the ground of the 3D world.
import type { Fx } from '../../shared/protocol';
import { HAZARD, HAZARD_WARN, HEAL, type Tone } from '../palette';
import type { PaintTarget } from './target';

type G = PaintTarget;
type ToneOf = (owner: number) => Tone;
type Point = { x: number; y: number };

const TAU = Math.PI * 2;
const polar = (x: number, y: number, a: number, r: number): Point => ({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
/** A repeatable number in 0..1 for decoration, so it does not jump between frames. */
const noise = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

function ring(n: number, radius: (i: number) => number, x: number, y: number, turn = 0): Point[] {
  return Array.from({ length: n }, (_, i) => polar(x, y, turn + (i / n) * TAU, radius(i)));
}

/** An arc broken into dashes, drawn as separate strokes. */
function dashes(g: G, x: number, y: number, r: number, count: number, turn: number, fill = 0.55) {
  for (let i = 0; i < count; i++) {
    const from = turn + (i / count) * TAU;
    g.beginPath();
    g.arc(x, y, r, from, from + (TAU / count) * fill);
    g.strokePath();
  }
}

export function plus(g: G, x: number, y: number, size: number, color: number, alpha: number) {
  g.fillStyle(color, alpha).fillRect(x - size / 6, y - size / 2, size / 3, size).fillRect(x - size / 2, y - size / 6, size, size / 3);
}

/** Points of a strip from x,y toward a: distance along it, then sideways. */
const stripAt = (x: number, y: number, a: number) => (along: number, side: number): Point => (
  { x: x + Math.cos(a) * along - Math.sin(a) * side, y: y + Math.sin(a) * along + Math.cos(a) * side }
);

function strip(g: G, at: (along: number, side: number) => Point, from: number, to: number, half: number) {
  return [at(from, -half), at(to, -half), at(to, half), at(from, half)];
}

/** Tullo's heavy loader: two tracks, a dark gray body, two steel forks and a lime lamp. */
export function loader(g: G, x: number, y: number, time: number) {
  g.fillStyle(0x000000, 0.4).fillEllipse(x, y + 52, 178, 60);
  for (const side of [-1, 1]) {
    g.fillStyle(0x17181b, 1).fillRoundedRect(x - 76, y + side * 46 - 17, 134, 34, 15);
    g.lineStyle(3, 0x55585f, 1);
    for (let along = (time / 40) % 18; along < 120; along += 18) {
      g.lineBetween(x - 68 + along, y + side * 46 - 13, x - 68 + along, y + side * 46 + 13);
    }
    g.fillStyle(0xb9bec6, 1).fillRect(x + 36, y + side * 22 - 6, 62, 12);
    g.fillStyle(0xd9dde3, 1).fillTriangle(x + 98, y + side * 22 - 6, x + 98, y + side * 22 + 6, x + 116, y + side * 22);
  }
  g.fillStyle(0x3b3e44, 1).fillRoundedRect(x - 58, y - 36, 100, 72, 12);
  g.lineStyle(4, 0x121316, 1).strokeRoundedRect(x - 58, y - 36, 100, 72, 12);
  g.fillStyle(0xb6e03a, 1).fillRect(x - 40, y - 5, 66, 10);
  g.fillStyle(0xb6e03a, Math.floor(time / 300) % 2 ? 1 : 0.35).fillCircle(x - 42, y - 22, 8);
}

export interface LiveFx { fx: Fx; age: number; life: number }

export const fxLife = (f: Fx) =>
  (f.k === 'nova' ? 1.2 : f.k === 'cast' ? 0.45 : f.k === 'ring' || f.k === 'beam' ? 0.3 : f.k === 'boom' ? 0.3 : f.k === 'heal' ? 0.7 : 0.18);

/** The shape of an ability, shown as it is cast. */
function castShape(g: G, f: Extract<Fx, { k: 'cast' }>, color: number, alpha: number, t: number) {
  g.lineStyle(6, color, 0.95 * alpha);
  if (f.sh === 'cone') {
    const from = f.a - f.arc / 2, to = f.a + f.arc / 2;
    g.fillStyle(color, 0.12 * alpha).slice(f.x, f.y, f.r, from, to).fillPath();
    g.slice(f.x, f.y, f.r, from, to).strokePath();
    return;
  }
  if (f.sh === 'line' || f.sh === 'dash') {
    const at = stripAt(f.x, f.y, f.a);
    const half = f.w / 2;
    g.fillStyle(color, 0.12 * alpha).fillPoints(strip(g, at, 0, f.len, half), true);
    g.strokePoints(strip(g, at, 0, f.len, half), true);
    if (f.sh === 'dash') {
      // Chevrons show which way the hero goes.
      for (let along = 60; along < f.len - 20; along += 90) {
        g.strokePoints([at(along - 36, -half * 0.55), at(along, 0), at(along - 36, half * 0.55)]);
      }
    }
    return;
  }
  const r = f.sh === 'self' || f.sh === 'ally' ? f.r * (0.6 + 0.6 * t) : f.r;
  g.fillStyle(color, 0.1 * alpha).fillCircle(f.x, f.y, r);
  g.strokeCircle(f.x, f.y, r);
  dashes(g, f.x, f.y, r * (0.4 + 0.5 * t), 12, t * 2);
}

/** `ground` lies under the warnings, so player effects never hide one. `top` is above everything. */
export function drawFx(ground: G, top: G, list: LiveFx[], toneOf: ToneOf, view: { x: number; y: number; width: number; height: number }) {
  for (const { fx: f, age, life } of list) {
    const t = age / life;
    const fade = 1 - t;
    if (f.k === 'heal') {
      for (let i = 0; i < 5; i++) {
        const x = f.x + (noise(i + f.x) - 0.5) * 110;
        plus(top, x, f.y - 30 - i * 14 - 60 * t, 26 + (i % 2) * 10, HEAL, fade);
      }
      continue;
    }
    if (f.k === 'nova') {
      top.fillStyle(HAZARD, 0.85 * fade).fillRect(view.x, view.y, view.width, view.height);
      continue;
    }
    const { color, strength } = f.o ? toneOf(f.o) : { color: HAZARD, strength: 1 };
    const g = ground;
    switch (f.k) {
      case 'cast':
        castShape(g, f, color, strength * Math.min(1, fade * 1.8), t);
        break;
      case 'ring': {
        g.lineStyle(12 * fade + 2, color, fade * strength).strokeCircle(f.x, f.y, f.r * (0.35 + 0.65 * t));
        g.lineStyle(3, color, 0.6 * fade * strength).strokeCircle(f.x, f.y, f.r);
        break;
      }
      case 'beam': {
        const at = stripAt(f.x, f.y, f.a);
        g.fillStyle(color, 0.3 * fade * strength).fillPoints(strip(g, at, 0, f.len, (f.w / 2) * fade + 2), true);
        const from = at(0, 0), to = at(f.len, 0);
        g.lineStyle(10 * fade + 2, color, fade * strength).lineBetween(from.x, from.y, to.x, to.y);
        g.lineStyle(3 * fade + 1, 0xffffff, fade * strength).lineBetween(from.x, from.y, to.x, to.y);
        break;
      }
      case 'boom': {
        const r = f.r * (0.6 + 0.4 * t);
        if (!f.o) {
          g.fillStyle(HAZARD, 0.55 * fade).fillCircle(f.x, f.y, r);
          g.lineStyle(10 * fade + 1, HAZARD_WARN, fade).strokeCircle(f.x, f.y, r);
          break;
        }
        // A player's blast is a burst with points, never a plain circle.
        const burst = ring(20, (i) => (i % 2 ? r * 0.66 : r), f.x, f.y, f.x + f.y);
        g.fillStyle(color, 0.14 * fade * strength).fillPoints(burst, true);
        g.lineStyle(5 * fade + 1, color, fade * strength).strokePoints(burst, true);
        break;
      }
      case 'cone': {
        const whole = f.arc >= TAU - 0.01;
        const from = whole ? 0 : f.a - f.arc / 2;
        const to = whole ? TAU : f.a + f.arc / 2;
        g.fillStyle(color, 0.14 * fade * strength).slice(f.x, f.y, f.r, from, to).fillPath();
        g.lineStyle(10 * fade + 1, color, fade * strength).beginPath();
        g.arc(f.x, f.y, f.r * (0.8 + 0.2 * t), from, to);
        g.strokePath();
        break;
      }
      case 'chain': {
        g.lineStyle(7 * fade + 1, color, fade * strength).beginPath();
        g.moveTo(f.pts[0], f.pts[1]);
        for (let i = 2; i < f.pts.length; i += 2) {
          const jx = Math.sin(i * 7.3 + age * 90) * 18;
          g.lineTo((f.pts[i - 2] + f.pts[i]) / 2 + jx, (f.pts[i - 1] + f.pts[i + 1]) / 2 - jx);
          g.lineTo(f.pts[i], f.pts[i + 1]);
        }
        g.strokePath();
        break;
      }
    }
  }
}
