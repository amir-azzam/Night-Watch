// The drawing calls the zone, telegraph, effect and quest code makes. Phaser's Graphics has them
// all, and so does the ground painter of the 3D renderer.
type Point = { x: number; y: number };

export interface PaintTarget {
  fillStyle(color: number, alpha?: number): PaintTarget;
  lineStyle(width: number, color: number, alpha?: number): PaintTarget;
  fillCircle(x: number, y: number, r: number): PaintTarget;
  strokeCircle(x: number, y: number, r: number): PaintTarget;
  fillEllipse(x: number, y: number, w: number, h: number): PaintTarget;
  strokeEllipse(x: number, y: number, w: number, h: number): PaintTarget;
  fillRect(x: number, y: number, w: number, h: number): PaintTarget;
  strokeRect(x: number, y: number, w: number, h: number): PaintTarget;
  fillRoundedRect(x: number, y: number, w: number, h: number, radius?: number): PaintTarget;
  strokeRoundedRect(x: number, y: number, w: number, h: number, radius?: number): PaintTarget;
  fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): PaintTarget;
  strokeTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): PaintTarget;
  lineBetween(x0: number, y0: number, x1: number, y1: number): PaintTarget;
  fillPoints(points: Point[], close?: boolean): PaintTarget;
  strokePoints(points: Point[], close?: boolean): PaintTarget;
  beginPath(): PaintTarget;
  moveTo(x: number, y: number): PaintTarget;
  lineTo(x: number, y: number): PaintTarget;
  arc(x: number, y: number, r: number, from: number, to: number): PaintTarget;
  slice(x: number, y: number, r: number, from: number, to: number): PaintTarget;
  strokePath(): PaintTarget;
  fillPath(): PaintTarget;
}
