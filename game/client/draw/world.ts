// Ground zones, telegraphs and short lived effects. Every shape says who it belongs to:
// enemy danger is an orange filled area while it warns and red while it hurts, with a pulsing
// edge, inward teeth and a sweep that closes when it lands. Healing is green with plus signs.
// Player effects are open shapes in the owner's colour, faded when the owner is someone else.
import { ZONE_KINDS, type Fx, type Snapshot, type TelegraphSnap } from '../../shared/protocol';
import { HAZARD, HAZARD_WARN, HEAL, type Tone } from '../palette';
import type { PaintTarget } from './target';

/** A Phaser Graphics in the 2D renderer, the ground painter in the 3D one. */
type G = PaintTarget;
type ToneOf = (owner: number) => Tone;
type Point = { x: number; y: number };

const TAU = Math.PI * 2;
/** Twice a second. */
const pulse = (time: number) => 0.5 + 0.5 * Math.sin((time / 500) * TAU);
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

/** Small triangles on the rim pointing inward, which only danger has. */
function teeth(g: G, x: number, y: number, r: number, color: number) {
  const n = Math.max(8, Math.round(r / 14));
  g.fillStyle(color, 0.95);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, half = 9 / r;
    const tip = polar(x, y, a, r - 18), left = polar(x, y, a - half, r), right = polar(x, y, a + half, r);
    g.fillTriangle(tip.x, tip.y, left.x, left.y, right.x, right.y);
  }
}

/** Points of a strip from x,y toward a: distance along it, then sideways. */
const stripAt = (x: number, y: number, a: number) => (along: number, side: number): Point => (
  { x: x + Math.cos(a) * along - Math.sin(a) * side, y: y + Math.sin(a) * along + Math.cos(a) * side }
);

/** The two solid parts of a spore wall. The gap between them has no fill at all. */
function wallParts(len: number, gap: number): [number, number][] {
  const half = 160;
  return ([[0, gap - half], [gap + half, len]] as [number, number][]).filter(([from, to]) => to > from);
}

function strip(g: G, at: (along: number, side: number) => Point, from: number, to: number, half: number) {
  return [at(from, -half), at(to, -half), at(to, half), at(from, half)];
}

/** Enemy zones are drawn last, so they lie on top of anything a player put down. */
export function drawZones(g: G, zones: Snapshot['z'], toneOf: ToneOf, time: number) {
  for (const [kind, x, y, r, owner, a, len, gap] of [...zones].sort((a, b) => Number(a[4] === 0) - Number(b[4] === 0))) {
    const name = ZONE_KINDS[kind];
    const { color, strength } = owner ? toneOf(owner) : { color: HAZARD, strength: 1 };
    switch (name) {
      case 'acid': {
        const edge = ring(28, (i) => r * (0.93 + 0.07 * Math.sin(i * 2.4 + time / 160)), x, y);
        g.fillStyle(HAZARD, 0.55).fillPoints(edge, true);
        g.lineStyle(3 + 3 * pulse(time), HAZARD_WARN, 1).strokePoints(edge, true);
        teeth(g, x, y, r * 0.93, HAZARD_WARN);
        for (let i = 0; i < 7; i++) {
          const at = polar(x, y, noise(i + x) * TAU, noise(i + y) * r * 0.75);
          g.fillStyle(HAZARD_WARN, 0.8).fillCircle(at.x, at.y, 5 + 6 * ((time / 700 + noise(i)) % 1));
        }
        break;
      }
      case 'fire': {
        g.fillStyle(color, 0.1 * strength).fillCircle(x, y, r);
        g.lineStyle(3, color, 0.6 * strength);
        dashes(g, x, y, r, 14, time / 900);
        for (let i = 0; i < 10; i++) {
          const at = polar(x, y, noise(i * 3 + x) * TAU, Math.sqrt(noise(i * 7 + y)) * r * 0.8);
          const h = (22 + 14 * Math.sin(time / 80 + i * 2)) * (0.6 + 0.4 * strength);
          g.fillStyle(color, 0.8 * strength).fillTriangle(at.x - 9, at.y + 6, at.x + 9, at.y + 6, at.x, at.y - h);
        }
        break;
      }
      case 'garden': {
        g.fillStyle(HEAL, 0.12).fillCircle(x, y, r);
        g.lineStyle(4, HEAL, 0.7);
        dashes(g, x, y, r, 24, -time / 1400, 0.7);
        for (let i = 0; i < 12; i++) {
          const rise = (time / 1100 + noise(i)) % 1;
          const at = polar(x, y, noise(i * 5) * TAU, Math.sqrt(noise(i * 11)) * r * 0.85);
          plus(g, at.x, at.y - rise * 60, 22, HEAL, 0.9 * (1 - rise));
        }
        break;
      }
      case 'lock': {
        // A barrier: a double hexagon.
        const outer = ring(6, () => r, x, y, time / 2400);
        g.fillStyle(color, 0.07 * strength).fillPoints(outer, true);
        g.lineStyle(7, color, 0.85 * strength).strokePoints(outer, true);
        g.lineStyle(2, color, 0.7 * strength).strokePoints(ring(6, () => r - 18, x, y, time / 2400), true);
        break;
      }
      case 'rally': {
        const star = ring(16, (i) => (i % 2 ? r * 0.86 : r), x, y, -time / 3000);
        g.fillStyle(color, 0.05 * strength).fillPoints(star, true);
        g.lineStyle(4, color, 0.6 * strength).strokePoints(star, true);
        break;
      }
      case 'wall': {
        const at = stripAt(x, y, a);
        for (const [from, to] of wallParts(len, gap)) {
          const shape = strip(g, at, from, to, r);
          g.fillStyle(HAZARD, 0.6).fillPoints(shape, true);
          g.lineStyle(3 + 3 * pulse(time), HAZARD_WARN, 1).strokePoints(shape, true);
          for (let along = from + 40; along < to; along += 70) {
            const c = at(along, Math.sin(along + time / 200) * r * 0.4);
            g.fillStyle(HAZARD_WARN, 0.85).fillCircle(c.x, c.y, 12);
          }
        }
        break;
      }
      case 'wire': {
        const at = stripAt(x, y, a);
        const from = at(0, 0), to = at(len, 0);
        g.lineStyle(10, 0x14161a, 0.8 * strength).lineBetween(from.x, from.y, to.x, to.y);
        g.lineStyle(4, color, strength).lineBetween(from.x, from.y, to.x, to.y);
        for (let along = 0; along <= len; along += 60) {
          const p = at(along, -10), q = at(along, 10);
          g.lineBetween(p.x, p.y, q.x, q.y);
        }
        g.fillStyle(color, strength).fillCircle(from.x, from.y, 12).fillCircle(to.x, to.y, 12);
        break;
      }
      case 'seam': {
        // Slip seam: a lane of stitches that speeds friends along.
        const at = stripAt(x, y, a);
        g.fillStyle(color, 0.08 * strength).fillPoints(strip(g, at, 0, len, r), true);
        g.lineStyle(5, color, 0.75 * strength);
        for (let along = 20 + ((time / 6) % 60); along < len - 30; along += 60) {
          g.strokePoints([at(along, -r * 0.6), at(along + 26, 0), at(along, r * 0.6)]);
        }
        break;
      }
      case 'coal': {
        g.fillStyle(color, 0.1 * strength).fillCircle(x, y, r);
        g.lineStyle(3, color, 0.6 * strength);
        dashes(g, x, y, r, 10, time / 1200, 0.6);
        for (let i = 0; i < 14; i++) {
          const at = polar(x, y, noise(i * 3 + 1) * TAU, Math.sqrt(noise(i * 7 + 2)) * r * 0.85);
          g.fillStyle(color, (0.45 + 0.45 * Math.sin(time / 140 + i)) * strength).fillRect(at.x - 8, at.y - 6, 16, 12);
        }
        break;
      }
      case 'basin':
      case 'pool': {
        g.fillStyle(color, (name === 'basin' ? 0.1 : 0.07) * strength).fillCircle(x, y, r);
        g.lineStyle(3, color, 0.65 * strength);
        for (let k = 0; k < 3; k++) {
          // Rings that run inward, so it reads as a pull.
          const shrink = 1 - ((time / 1100 + k / 3) % 1);
          g.strokeCircle(x, y, Math.max(12, r * shrink));
        }
        break;
      }
      case 'lure': {
        g.lineStyle(4, color, 0.85 * strength).strokeCircle(x, y, r);
        g.lineStyle(3, color, 0.6 * strength).strokeCircle(x, y, 26).strokeCircle(x, y, 46 + 10 * pulse(time));
        g.fillStyle(color, strength).fillRect(x - 6, y - 40, 12, 44).fillCircle(x, y - 46, 14);
        break;
      }
      case 'cog': {
        g.fillStyle(color, 0.08 * strength).fillCircle(x, y, r);
        g.lineStyle(3, color, 0.5 * strength);
        dashes(g, x, y, r, 20, time / 1500, 0.4);
        loader(g, x, y, time);
        break;
      }
      case 'beacon': {
        g.lineStyle(4, color, 0.8 * strength).strokePoints(ring(4, () => r, x, y, time / 700), true);
        g.fillStyle(color, strength).fillPoints(ring(4, () => r * 0.3, x, y, -time / 500), true);
        break;
      }
      case 'mine': {
        const body = ring(8, () => 24, x, y, TAU / 16);
        g.fillStyle(0x15171c, 0.95).fillPoints(body, true);
        g.lineStyle(4, color, 0.95 * strength).strokePoints(body, true);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU;
          const from = polar(x, y, a, 24), to = polar(x, y, a, 36);
          g.lineBetween(from.x, from.y, to.x, to.y);
        }
        if (Math.floor(time / 250) % 2 === 0) g.fillStyle(color, strength).fillCircle(x, y, 7);
        break;
      }
    }
  }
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

/** A player's own delayed strike: an open mark in their colour, with no filled area. */
function ownMark(g: G, t: TelegraphSnap, tone: Tone, time: number) {
  const { color, strength } = tone;
  g.lineStyle(4, color, 0.8 * strength);
  if (t.len > 0) {
    const at = stripAt(t.x, t.y, t.a);
    g.strokePoints(strip(g, at, 0, t.len, t.r), true);
    g.lineStyle(3, color, 0.9 * strength);
    for (const side of [-1, 1]) {
      const from = at(0, side * t.r * (1 - t.p)), to = at(t.len, side * t.r * (1 - t.p));
      g.lineBetween(from.x, from.y, to.x, to.y);
    }
    return;
  }
  dashes(g, t.x, t.y, t.r, 16, time / 700);
  g.lineStyle(3, color, 0.9 * strength);
  dashes(g, t.x, t.y, t.r * (1 - 0.75 * ((time / 600) % 1)), 4, Math.PI / 4, 0.3);
  for (let i = 0; i < 4; i++) {
    const from = polar(t.x, t.y, (i / 4) * TAU, t.r * 0.82), to = polar(t.x, t.y, (i / 4) * TAU, t.r * 1.1);
    g.lineBetween(from.x, from.y, to.x, to.y);
  }
}

export function drawTelegraphs(g: G, list: TelegraphSnap[], toneOf: ToneOf, time: number) {
  for (const t of [...list].sort((a, b) => Number(a.o === 0) - Number(b.o === 0))) {
    const p = Math.min(1, t.p);
    if (t.o) {
      ownMark(g, t, toneOf(t.o), time);
      continue;
    }
    const width = 3 + 3 * pulse(time);
    if (t.arc > 0) {
      // Claw sweep: a wedge that fills outward.
      const from = t.a - t.arc / 2, to = t.a + t.arc / 2;
      g.fillStyle(HAZARD_WARN, 0.35).slice(t.x, t.y, t.r, from, to).fillPath();
      g.fillStyle(HAZARD, 0.4).slice(t.x, t.y, Math.max(1, t.r * p), from, to).fillPath();
      g.lineStyle(width, HAZARD_WARN, 1).slice(t.x, t.y, t.r, from, to).strokePath();
      g.fillStyle(HAZARD_WARN, 0.95);
      for (let a = from + 0.08; a < to; a += 0.16) {
        const tip = polar(t.x, t.y, a, t.r - 22), left = polar(t.x, t.y, a - 0.02, t.r), right = polar(t.x, t.y, a + 0.02, t.r);
        g.fillTriangle(tip.x, tip.y, left.x, left.y, right.x, right.y);
      }
      continue;
    }
    if (t.len === 0) {
      g.fillStyle(HAZARD_WARN, 0.35).fillCircle(t.x, t.y, t.r);
      g.fillStyle(HAZARD, 0.4).fillCircle(t.x, t.y, t.r * p);
      g.lineStyle(width, HAZARD_WARN, 1).strokeCircle(t.x, t.y, t.r);
      teeth(g, t.x, t.y, t.r, HAZARD_WARN);
      // The sweep closes as the hit lands.
      g.lineStyle(9, HAZARD, 1).beginPath();
      g.arc(t.x, t.y, t.r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * p);
      g.strokePath();
      continue;
    }
    const at = stripAt(t.x, t.y, t.a);
    if (t.gap >= 0) {
      // The spore wall before it moves. The gap is the safe way through.
      for (const [from, to] of wallParts(t.len, t.gap)) {
        g.fillStyle(HAZARD_WARN, 0.35).fillPoints(strip(g, at, from, to, t.r), true);
        g.fillStyle(HAZARD, 0.4).fillPoints(strip(g, at, from, from + (to - from) * p, t.r), true);
        g.lineStyle(width, HAZARD_WARN, 1).strokePoints(strip(g, at, from, to, t.r), true);
      }
      continue;
    }
    const lane = (len: number) => strip(g, at, 0, len, t.r);
    g.fillStyle(HAZARD_WARN, 0.35).fillPoints(lane(t.len), true);
    g.fillStyle(HAZARD, 0.4).fillPoints(lane(t.len * p), true);
    g.lineStyle(width, HAZARD_WARN, 1).strokePoints(lane(t.len), true);
    g.fillStyle(HAZARD_WARN, 0.95);
    for (let along = 40; along < t.len - 20; along += 60) {
      for (const side of [-t.r, t.r]) {
        const tip = at(along, side * 0.82), left = at(along - 12, side), right = at(along + 12, side);
        g.fillTriangle(tip.x, tip.y, left.x, left.y, right.x, right.y);
      }
    }
    // Chevrons point the way the charge will go.
    g.lineStyle(10, HAZARD, 0.9);
    for (let along = 90 + ((time / 4) % 160); along < t.len - 40; along += 160) {
      g.strokePoints([at(along - 50, -t.r * 0.5), at(along, 0), at(along - 50, t.r * 0.5)]);
    }
  }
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

/** The area an aura weapon reaches: short ticks around the edge instead of a filled circle. */
export function drawAura(g: G, x: number, y: number, r: number, tone: Tone, time: number) {
  g.fillStyle(tone.color, 0.05 * tone.strength).fillCircle(x, y, r);
  g.lineStyle(5, tone.color, 0.7 * tone.strength);
  for (let i = 0; i < 28; i++) {
    const a = time / 800 + (i / 28) * TAU;
    const from = polar(x, y, a, r - 14), to = polar(x, y, a + 0.05, r);
    g.lineBetween(from.x, from.y, to.x, to.y);
  }
}
