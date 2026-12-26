// Crates and quest markers, all in ivory with their own shapes: nothing here is a filled
// warning, so an objective never reads as something to run from.
import type { MapQuestSnap, QuestSnap } from '../../shared/protocol';
import { OBJECTIVE } from '../palette';
import type { PaintTarget } from './target';

type G = PaintTarget;
const TAU = Math.PI * 2;
const DARK = 0x14120d;

/** Four corner brackets around a point, the mark every objective has. */
function brackets(g: G, x: number, y: number, r: number, width = 6) {
  g.lineStyle(width, OBJECTIVE, 0.95);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.beginPath();
    g.moveTo(x + sx * r, y + sy * r * 0.55);
    g.lineTo(x + sx * r, y + sy * r);
    g.lineTo(x + sx * r * 0.55, y + sy * r);
    g.strokePath();
  }
}

function meter(g: G, x: number, y: number, r: number, frac: number, width = 10) {
  if (frac <= 0) return;
  g.lineStyle(width, OBJECTIVE, 1).beginPath();
  g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, frac));
  g.strokePath();
}

function bar(g: G, x: number, y: number, w: number, frac: number) {
  g.fillStyle(DARK, 0.9).fillRect(x - w / 2 - 3, y - 3, w + 6, 18);
  g.fillStyle(OBJECTIVE, 1).fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), 12);
}

/** A column of light, so a crate can be found from across the screen. */
function beam(g: G, x: number, y: number) {
  g.fillStyle(OBJECTIVE, 0.1).fillRect(x - 40, y - 320, 80, 320);
  g.fillStyle(OBJECTIVE, 0.14).fillRect(x - 16, y - 380, 32, 380);
}

/** The shadow under a crate or chest. The crate itself is a sprite of the scene. */
const shadow = (g: G, x: number, y: number) => g.fillStyle(DARK, 0.45).fillEllipse(x, y + 34, 130, 40);

function flag(g: G, x: number, y: number, time: number) {
  g.lineStyle(9, DARK, 1).lineBetween(x, y + 30, x, y - 96);
  g.lineStyle(4, OBJECTIVE, 1).lineBetween(x, y + 30, x, y - 96);
  const wave = Math.sin(time / 180) * 9;
  g.fillStyle(OBJECTIVE, 1).fillTriangle(x + 3, y - 96, x + 3, y - 48, x + 78, y - 72 + wave);
  g.lineStyle(3, DARK, 1).strokeTriangle(x + 3, y - 96, x + 3, y - 48, x + 78, y - 72 + wave);
}

function generator(g: G, x: number, y: number, time: number) {
  g.fillStyle(DARK, 0.45).fillEllipse(x, y + 44, 170, 52);
  g.fillStyle(0x4a515c, 1).fillRoundedRect(x - 66, y - 44, 132, 88, 12);
  g.lineStyle(6, DARK, 1).strokeRoundedRect(x - 66, y - 44, 132, 88, 12);
  g.lineStyle(4, OBJECTIVE, 0.9);
  for (let i = -2; i <= 2; i++) g.lineBetween(x + i * 20, y - 24, x + i * 20, y + 8);
  g.fillStyle(OBJECTIVE, 0.6 + 0.4 * Math.sin(time / 130)).fillCircle(x, y + 26, 9);
}

/** `solid` says the crate, flag, generator and cans are 3D objects, so only their marks are drawn. */
export function drawQuest(under: G, over: G, q: QuestSnap, time: number, solid = false) {
  const pulse = 0.5 + 0.5 * Math.sin((time / 900) * TAU);
  if (q.phase !== 'active') {
    brackets(under, q.x, q.y, 92 + 10 * pulse);
    if (q.phase === 'marked') {
      under.lineStyle(4, OBJECTIVE, 0.5).strokeCircle(q.x, q.y, 60);
      return;
    }
    if (!solid) {
      beam(over, q.x, q.y);
      shadow(under, q.x, q.y);
    }
    under.lineStyle(3, OBJECTIVE, 0.45).strokeCircle(q.x, q.y, 100);
    meter(over, q.x, q.y, 100, q.hold, 14);
    return;
  }
  if (!solid) shadow(under, q.x, q.y);
  for (const [x, y, r, pct] of q.zones) {
    under.lineStyle(3, OBJECTIVE, 0.9).strokeCircle(x, y, r);
    under.lineStyle(2, OBJECTIVE, 0.45).strokeCircle(x, y, r - 14);
    if (pct >= 1) {
      // Captured: a tick and a closed ring.
      under.lineStyle(14, OBJECTIVE, 1).strokeCircle(x, y, r);
      under.beginPath();
      under.moveTo(x - 46, y);
      under.lineTo(x - 12, y + 34);
      under.lineTo(x + 52, y - 36);
      under.strokePath();
    } else {
      brackets(under, x, y, r * 0.5);
      meter(over, x, y, r, pct, 16);
    }
  }
  if (q.base) {
    const [x, y] = q.base;
    under.lineStyle(5, OBJECTIVE, 0.9).strokeRect(x - 120, y - 120, 240, 240);
    under.lineStyle(2, OBJECTIVE, 0.5).strokeRect(x - 100, y - 100, 200, 200);
    brackets(under, x, y, 150 + 8 * pulse);
  }
  if (q.flag) {
    const [x, y, carrier, drop] = q.flag;
    if (!solid) flag(carrier ? over : under, x + (carrier ? 36 : 0), y - (carrier ? 20 : 0), time);
    if (!carrier) brackets(under, x, y, 80 + 10 * pulse);
    if (drop > 0) meter(over, x, y, 80, drop / 12, 8);
  }
  if (q.gen) {
    const [x, y, hp, mhp] = q.gen;
    if (!solid) generator(under, x, y, time);
    brackets(under, x, y, 100);
    bar(over, x, y - 90, 160, hp / mhp);
  }
  if (q.hunt) {
    const [x, y, hp, mhp] = q.hunt;
    brackets(over, x, y, 96 + 12 * pulse, 8);
    over.fillStyle(OBJECTIVE, 1).fillTriangle(x - 22, y - 166, x + 22, y - 166, x, y - 134);
    bar(over, x, y - 126, 150, hp / mhp);
  }
}

/** A red jerry can with a handle and a spout. */
function can(g: G, x: number, y: number) {
  g.fillStyle(DARK, 0.45).fillEllipse(x, y + 30, 60, 20);
  g.fillStyle(0xb8452f, 1).fillRoundedRect(x - 22, y - 24, 44, 52, 7);
  g.lineStyle(4, DARK, 1).strokeRoundedRect(x - 22, y - 24, 44, 52, 7);
  g.lineStyle(5, DARK, 1).strokeRect(x - 12, y - 36, 20, 12);
  g.lineStyle(3, OBJECTIVE, 0.8).lineBetween(x - 12, y - 10, x + 12, y + 16).lineBetween(x + 12, y - 10, x - 12, y + 16);
}

/** The map's own quest: places to search or hold, cans to carry and root clusters to break. */
export function drawMapQuest(under: G, over: G, q: MapQuestSnap, time: number, solid = false) {
  if (q.phase !== 'active') return;
  const pulse = 0.5 + 0.5 * Math.sin((time / 900) * TAU);
  for (const [x, y, r, pct, done] of q.points) {
    if (done) continue;
    if (q.kind === 'destroy') {
      // The cluster is drawn as an enemy. This marks it and shows what is left of it.
      brackets(under, x, y, r + 16);
      bar(over, x, y - r - 30, 110, pct);
      continue;
    }
    under.lineStyle(3, OBJECTIVE, 0.7).strokeCircle(x, y, r);
    brackets(under, x, y, r * 0.55 + 8 * pulse);
    if (q.kind === 'carry' && !solid) generator(under, x, y, time);
    meter(over, x, y, r, pct, 12);
  }
  for (const [x, y, carrier] of q.cans) {
    if (!solid) can(carrier ? over : under, x, y - (carrier ? 70 : 0));
    if (!carrier) brackets(under, x, y, 56 + 8 * pulse, 4);
  }
}

export function mapQuestPoints(q: MapQuestSnap, you: number): [number, number][] {
  if (q.phase !== 'active') return [];
  const open = q.points.filter((p) => !p[4]).map((p): [number, number] => [p[0], p[1]]);
  if (q.kind !== 'carry') return open;
  // Carrying a can, point at the generators. Otherwise at the cans on the ground.
  if (q.cans.some((c) => c[2] === you)) return open;
  return q.cans.filter((c) => !c[2]).map((c): [number, number] => [c[0], c[1]]);
}

/** Where the off screen arrows should point. */
export function questPoints(q: QuestSnap, you: number): [number, number][] {
  if (q.phase !== 'active') return [[q.x, q.y]];
  if (q.zones.length) return q.zones.filter((z) => z[3] < 1).map((z) => [z[0], z[1]]);
  if (q.flag && q.base) return q.flag[2] === you ? [q.base] : [[q.flag[0], q.flag[1]]];
  if (q.gen) return [[q.gen[0], q.gen[1]]];
  return q.hunt ? [[q.hunt[0], q.hunt[1]]] : [];
}
