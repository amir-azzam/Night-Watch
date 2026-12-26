// Flat shapes on the ground, redrawn every frame as one mesh. It answers the part of the Phaser
// Graphics interface the 2D drawing code uses, so zones, telegraphs, effects and quest marks
// look the same in both renderers. Coordinates are sim units.
import * as THREE from 'three';
import { S } from './stage';

type Point = { x: number; y: number };

const TAU = Math.PI * 2;
const CAP = 60_000; // vertices

export class Painter {
  private position = new Float32Array(CAP * 3);
  private color = new Float32Array(CAP * 4);
  private count = 0;
  private geometry = new THREE.BufferGeometry();
  private fill = new THREE.Color();
  private fillAlpha = 1;
  private stroke = new THREE.Color();
  private strokeAlpha = 1;
  private width = 1;
  private path: Point[] = [];
  private parsed = new Map<number, THREE.Color>();
  readonly mesh: THREE.Mesh;

  /** `height` is in world units. Without `depth` it is drawn over everything. */
  constructor(private height: number, depth: boolean, order: number) {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, depthTest: depth, side: THREE.DoubleSide, toneMapped: false, fog: false,
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  begin() {
    this.count = 0;
    this.path.length = 0;
  }

  end() {
    this.geometry.setDrawRange(0, this.count);
    for (const name of ['position', 'color']) {
      const attribute = this.geometry.attributes[name] as THREE.BufferAttribute;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  private linear(hex: number) {
    let c = this.parsed.get(hex);
    if (!c) this.parsed.set(hex, (c = new THREE.Color().setHex(hex)));
    return c;
  }

  fillStyle(hex: number, alpha = 1) {
    this.fill.copy(this.linear(hex));
    this.fillAlpha = alpha;
    return this;
  }

  lineStyle(width: number, hex: number, alpha = 1) {
    this.width = width;
    this.stroke.copy(this.linear(hex));
    this.strokeAlpha = alpha;
    return this;
  }

  private vertex(p: Point, c: THREE.Color, alpha: number) {
    const i = this.count++;
    this.position[i * 3] = p.x * S;
    this.position[i * 3 + 1] = this.height;
    this.position[i * 3 + 2] = p.y * S;
    this.color[i * 4] = c.r;
    this.color[i * 4 + 1] = c.g;
    this.color[i * 4 + 2] = c.b;
    this.color[i * 4 + 3] = alpha;
  }

  private triangle(a: Point, b: Point, c: Point, color: THREE.Color, alpha: number) {
    if (this.count + 3 > CAP || alpha <= 0.003) return;
    this.vertex(a, color, alpha);
    this.vertex(b, color, alpha);
    this.vertex(c, color, alpha);
  }

  private polygon(points: Point[]) {
    if (points.length < 3) return this;
    const faces = THREE.ShapeUtils.triangulateShape(points.map((p) => new THREE.Vector2(p.x, p.y)), []);
    for (const [a, b, c] of faces) this.triangle(points[a], points[b], points[c], this.fill, this.fillAlpha);
    return this;
  }

  /** A line of the current width through the points, joined at the corners. */
  private line(points: Point[], closed: boolean) {
    const n = points.length;
    if (n < 2) return this;
    const half = this.width / 2;
    const left: Point[] = [], right: Point[] = [];
    for (let i = 0; i < n; i++) {
      const prev = points[i === 0 ? (closed ? n - 1 : 0) : i - 1];
      const next = points[i === n - 1 ? (closed ? 0 : n - 1) : i + 1];
      const at = points[i];
      let ax = at.x - prev.x, ay = at.y - prev.y, bx = next.x - at.x, by = next.y - at.y;
      const al = Math.hypot(ax, ay), bl = Math.hypot(bx, by);
      if (al < 1e-6) { ax = bx; ay = by; } else { ax /= al; ay /= al; }
      if (bl < 1e-6) { bx = ax; by = ay; } else { bx /= bl; by /= bl; }
      // The miter: the normal of the average direction, lengthened to keep the width.
      let tx = ax + bx, ty = ay + by;
      const tl = Math.hypot(tx, ty);
      if (tl < 1e-6) { tx = ax; ty = ay; } else { tx /= tl; ty /= tl; }
      const k = half / Math.max(0.35, tx * ax + ty * ay);
      left.push({ x: at.x - ty * k, y: at.y + tx * k });
      right.push({ x: at.x + ty * k, y: at.y - tx * k });
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      this.triangle(left[i], left[j], right[i], this.stroke, this.strokeAlpha);
      this.triangle(right[i], left[j], right[j], this.stroke, this.strokeAlpha);
    }
    return this;
  }

  private round(x: number, y: number, rx: number, ry: number, from = 0, to = TAU) {
    const span = to - from;
    const n = Math.max(3, Math.ceil((Math.max(rx, ry) / 14 + 14) * (Math.abs(span) / TAU)));
    const whole = Math.abs(span) >= TAU - 1e-3;
    const points: Point[] = [];
    for (let i = 0; i < n + (whole ? 0 : 1); i++) {
      const a = from + (span * i) / n;
      points.push({ x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry });
    }
    return points;
  }

  private fan(centre: Point, points: Point[], closed: boolean) {
    for (let i = 0; i < (closed ? points.length : points.length - 1); i++) {
      this.triangle(centre, points[i], points[(i + 1) % points.length], this.fill, this.fillAlpha);
    }
    return this;
  }

  fillCircle(x: number, y: number, r: number) {
    return r > 0 ? this.fan({ x, y }, this.round(x, y, r, r), true) : this;
  }

  strokeCircle(x: number, y: number, r: number) {
    return r > 0 ? this.line(this.round(x, y, r, r), true) : this;
  }

  /** Width and height, as Phaser takes them. */
  fillEllipse(x: number, y: number, w: number, h: number) {
    return this.fan({ x, y }, this.round(x, y, w / 2, h / 2), true);
  }

  strokeEllipse(x: number, y: number, w: number, h: number) {
    return this.line(this.round(x, y, w / 2, h / 2), true);
  }

  private corners(x: number, y: number, w: number, h: number) {
    return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  }

  fillRect(x: number, y: number, w: number, h: number) {
    const [a, b, c, d] = this.corners(x, y, w, h);
    this.triangle(a, b, c, this.fill, this.fillAlpha);
    this.triangle(a, c, d, this.fill, this.fillAlpha);
    return this;
  }

  strokeRect(x: number, y: number, w: number, h: number) {
    return this.line(this.corners(x, y, w, h), true);
  }

  fillRoundedRect(x: number, y: number, w: number, h: number, _radius?: number) {
    return this.fillRect(x, y, w, h);
  }

  strokeRoundedRect(x: number, y: number, w: number, h: number, _radius?: number) {
    return this.strokeRect(x, y, w, h);
  }

  fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) {
    this.triangle({ x: x0, y: y0 }, { x: x1, y: y1 }, { x: x2, y: y2 }, this.fill, this.fillAlpha);
    return this;
  }

  strokeTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) {
    return this.line([{ x: x0, y: y0 }, { x: x1, y: y1 }, { x: x2, y: y2 }], true);
  }

  lineBetween(x0: number, y0: number, x1: number, y1: number) {
    return this.line([{ x: x0, y: y0 }, { x: x1, y: y1 }], false);
  }

  fillPoints(points: Point[], _close?: boolean) {
    return this.polygon(points);
  }

  strokePoints(points: Point[], close = false) {
    return this.line(points, close);
  }

  beginPath() {
    this.path = [];
    return this;
  }

  moveTo(x: number, y: number) {
    this.path = [{ x, y }];
    return this;
  }

  lineTo(x: number, y: number) {
    this.path.push({ x, y });
    return this;
  }

  arc(x: number, y: number, r: number, from: number, to: number) {
    this.path.push(...this.round(x, y, r, r, from, to));
    return this;
  }

  /** A wedge as the current path. */
  slice(x: number, y: number, r: number, from: number, to: number) {
    const span = Math.min(TAU, to - from);
    const points = this.round(x, y, r, r, from, from + span);
    this.path = span >= TAU - 1e-3 ? points : [{ x, y }, ...points, { x, y }];
    return this;
  }

  strokePath() {
    return this.line(this.path, false);
  }

  fillPath() {
    // A wedge repeats its centre to close the outline. The filler wants it once.
    const last = this.path.length - 1;
    const closed = last > 1 && this.path[0].x === this.path[last].x && this.path[0].y === this.path[last].y;
    return this.polygon(closed ? this.path.slice(0, last) : this.path);
  }
}
