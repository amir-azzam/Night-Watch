import * as T from 'three';

/**
 * What a surface is made of. The first sixteen are cells of `surfaces.webp` in order. Planks is the
 * wood cell with its boards kept upright; plain Wood turns the grain along the longer side.
 */
export enum Finish {
  Paint, Brick, Concrete, Wood, Cloth, Zinc, Iron, Rock, Straw, Bark, Rust, Roof, Boulder, Masonry, Boards, Tar,
  Planks, Glass, Bulb, Blinds, Lobby, Cracked, Footprint, Plain, Sign = 32,
}
/** Cells of `foliage.webp`. */
export enum Leaf { Oak, Pine, Grass, Shrub, Turf, Weed, Ivy, Stubble }
export type Point = [number, number, number];
export type Builder = (m: Model, w: number, d: number, seed: number) => void;
export type Lamp = { x: number; y: number; z: number; color: number; size: number };
export const noise = (s: number) => Math.abs(Math.sin(s * 12.9898 + 7.71) * 43758.5453) % 1;
export const iron = 0x5d5a56, rust = 0x8a5238, black = 0x2b2c30, steel = 0xa9a8a0, timber = 0x8d7355;
export const sides = [-1, 1];

const cube = new T.BoxGeometry();
const tubes = new Map<string, T.CylinderGeometry>();
const up = new T.Vector3(0, 1, 0), vertex = new T.Vector3(), tint = new T.Color();
const local = new T.Matrix4(), matrix = new T.Matrix4(), normal = new T.Matrix3();
const rotation = new T.Quaternion(), scale = new T.Vector3(), centre = new T.Vector3(), angles = new T.Euler();

/** A boulder: a sphere cut by a few planes and roughened, so it has flat faces and soft edges. */
function boulder(seed: number, detail: number) {
  const g = new T.IcosahedronGeometry(1, detail);
  const at = g.attributes.position, seen = new Map<string, number>(), index: number[] = [];
  const cuts = Array.from({ length: 11 }, (_, i) => {
    const a = noise(seed * 7 + i) * 6.28, h = noise(seed * 13 + i * 3) * 1.7 - 0.7, r = Math.sqrt(Math.max(0.05, 1 - h * h));
    return { n: new T.Vector3(Math.cos(a) * r, h, Math.sin(a) * r).normalize(), d: 0.52 + noise(seed + i * 5) * 0.3 };
  });
  const points: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((v) => v.toFixed(3)).join();
    let found = seen.get(key);
    if (found === undefined) {
      seen.set(key, found = points.length / 3);
      const p = new T.Vector3().fromBufferAttribute(at, i);
      for (const cut of cuts) p.addScaledVector(cut.n, -Math.max(0, p.dot(cut.n) - cut.d) * 0.96);
      p.multiplyScalar(1 + (noise(found + seed * 31) - 0.5) * 0.06);
      points.push(p.x, p.y, p.z);
    }
    index.push(found);
  }
  const made = new T.BufferGeometry();
  made.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  made.setAttribute('uv', new T.Float32BufferAttribute(points.flatMap((_, i) => (i % 3 ? [] : [
    Math.atan2(points[i + 2], points[i]) / 6.2832 + 0.5, points[i + 1] * 0.5 + 0.5 + points[i] * 0.21])), 2));
  made.setIndex(index);
  made.computeVertexNormals();
  return made;
}
const boulders = [1, 2, 3, 4].map((s) => boulder(s, 3));
const stones = [5, 6, 7].map((s) => boulder(s, 1));

/** Vertex data of one mesh. */
class Buffers {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  uv: number[] = [];
  span: number[] = [];
  kind: number[] = [];
  indices: number[] = [];
  get count() { return this.kind.length; }

  geometry() {
    const g = new T.BufferGeometry(), normals = new Int8Array(this.count * 4);
    for (let i = 0; i < this.count; i++) {
      const n = this.normals.slice(i * 3, i * 3 + 3);
      // A face without area has no direction, and a zero normal is a black hole on some GPUs.
      if (!(Math.hypot(...n) > 0.1)) n.splice(0, 3, 0, 1, 0);
      n.forEach((v, k) => { normals[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, v)) * 127); });
    }
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new T.BufferAttribute(normals, 4, true));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('span', new T.Float32BufferAttribute(this.span, 2));
    g.setAttribute('surface', new T.Float32BufferAttribute(this.kind, 1));
    g.setAttribute('fade', new T.BufferAttribute(new Float32Array(this.count), 1).setUsage(T.DynamicDrawUsage));
    g.setIndex(this.indices);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Models write directly into the cell's buffers. Coordinates are local metres, y is the bottom. */
export class Model {
  private hard = new Buffers();
  /** Crowns and bushes, and the low plants that cast no shadow. */
  private soft = new Buffers();
  private low = new Buffers();
  private transform = new T.Matrix4();
  private part = 0;
  lights: Lamp[] = [];
  smokes: Lamp[] = [];
  get count() { return this.hard.count; }
  get leafCount() { return this.soft.count; }
  height(from: number) {
    let h = 0;
    for (let i = from; i < this.count; i++) h = Math.max(h, this.hard.positions[i * 3 + 1]);
    return h;
  }

  /**
   * Fit the lower structure, including trim, tyres and masonry, to the sim rectangle. Tree crowns,
   * lamps and suspended roofs can project past their supports. Foliage is never counted.
   */
  solid(build: Builder, x: number, z: number, w: number, d: number, seed: number) {
    const first = this.count, firstLeaf = this.soft.count, firstLow = this.low.count, firstLamp = this.lights.length, firstSmoke = this.smokes.length;
    build(this, w, d, seed);
    const at = this.hard.positions;
    let xMin = 0, xMax = 0, zMin = 0, zMax = 0;
    for (let i = first; i < this.count; i++) {
      const j = i * 3;
      if (at[j + 1] > 0.76) continue;
      xMin = Math.min(xMin, at[j]);
      xMax = Math.max(xMax, at[j]);
      zMin = Math.min(zMin, at[j + 2]);
      zMax = Math.max(zMax, at[j + 2]);
    }
    const scaleX = Math.min(1, w / (xMax - xMin || 1)), scaleZ = Math.min(1, d / (zMax - zMin || 1));
    const tx = x - (xMax + xMin) * scaleX / 2, tz = z - (zMax + zMin) * scaleZ / 2;
    const move = (list: number[], from: number, to: number) => {
      for (let j = from * 3; j < to * 3; j += 3) {
        list[j] = tx + list[j] * scaleX;
        list[j + 2] = tz + list[j + 2] * scaleZ;
      }
    };
    move(at, first, this.count);
    move(this.soft.positions, firstLeaf, this.soft.count);
    move(this.low.positions, firstLow, this.low.count);
    for (const p of [...this.lights.slice(firstLamp), ...this.smokes.slice(firstSmoke)]) {
      p.x = tx + p.x * scaleX;
      p.z = tz + p.z * scaleZ;
    }
  }

  at(x: number, y: number, z: number, yaw: number, draw: () => void) {
    const saved = this.transform;
    this.transform = saved.clone().multiply(local.makeRotationY(yaw).setPosition(x, y, z));
    draw();
    this.transform = saved;
  }

  light(x: number, y: number, z: number, color = 0xffb24c, size = 1) {
    const p = vertex.set(x, y, z).applyMatrix4(this.transform);
    this.lights.push({ x: p.x, y: p.y, z: p.z, color, size });
  }

  /** Smoke or steam that rises from a point and leans with the wind. `size` is its reach in metres, about. */
  smoke(x: number, y: number, z: number, color: number, size = 1) {
    const p = vertex.set(x, y, z).applyMatrix4(this.transform);
    this.smokes.push({ x: p.x, y: p.y, z: p.z, color, size });
  }

  /** The fraction of the surface number seeds the texture offset, so no two parts look the same. */
  private next(surface: number) {
    this.part = (this.part + 0.6180339) % 1;
    return surface + 0.02 + this.part * 0.9;
  }

  private add(g: T.BufferGeometry, color: number, surface: Finish, x: number, y: number, z: number,
    w: number, h: number, d: number, q: T.Quaternion, span: (i: number) => [number, number], skip = -1) {
    const b = this.hard, a = g.attributes, kind = this.next(surface);
    const place: number[] = [];
    matrix.multiplyMatrices(this.transform, local.compose(centre.set(x, y, z), q, scale.set(w, h, d)));
    normal.getNormalMatrix(matrix);
    tint.setHex(color);
    for (let i = 0; i < a.position.count; i++) {
      if (skip === i >> 2) { place.push(-1); continue; }
      place.push(b.count);
      vertex.fromBufferAttribute(a.position, i).applyMatrix4(matrix);
      b.positions.push(vertex.x, vertex.y, vertex.z);
      vertex.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal);
      b.normals.push(vertex.x, vertex.y, vertex.z);
      b.colors.push(tint.r, tint.g, tint.b);
      b.uv.push(a.uv.getX(i), a.uv.getY(i));
      b.span.push(...span(i));
      b.kind.push(kind);
    }
    const index = g.index;
    const total = index ? index.count : a.position.count;
    for (let i = 0; i < total; i++) {
      const to = place[index ? index.getX(i) : i];
      if (to >= 0) b.indices.push(to);
    }
  }

  box(c: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, f = Finish.Paint, rx = 0, ry = 0, rz = 0) {
    const faces: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    // The camera never sees the underside of a part that stands on the ground.
    const skip = rx === 0 && rz === 0 && y < 0.3 ? 3 : -1;
    this.add(cube, c, f, x, y + h / 2, z, w, h, d, rotation.setFromEuler(angles.set(rx, ry, rz, 'YXZ')), (i) => faces[i >> 2], skip);
  }

  rock(c: number, w: number, h: number, d: number, x: number, y: number, z: number, f = Finish.Rock) {
    const big = Math.max(w, h, d) > 0.24;
    const list = big ? boulders : stones;
    const shape = list[Math.floor(noise(x * 3.1 + z * 7.7 + w) * list.length)];
    this.add(shape, c, f, x, y, z, w, h, d, rotation.setFromEuler(angles.set(noise(x + 3) * 0.5 - 0.25, x * 5 + z * 3, noise(z) * 0.5 - 0.25)),
      () => [-(w + d) * 3.14, h * 2]);
  }

  pipe(c: number, a: Point, b: Point, r: number, f = Finish.Iron, n = 7, taper = 1, open = false) {
    const key = `${n}/${taper}/${open}`;
    let tube = tubes.get(key);
    if (!tube) tubes.set(key, tube = new T.CylinderGeometry(taper, 1, 1, n, 1, open));
    vertex.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const height = vertex.length(), wall = (n + 1) * 2;
    this.add(tube, c, f, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, height, r,
      rotation.setFromUnitVectors(up, vertex.normalize()), (i) => (i < wall ? [-6.283 * r, height] : [-2 * r, 2 * r]));
  }

  post(c: number, r: number, h: number, x = 0, y = 0, z = 0, f = Finish.Iron, n = 12, taper = 1) {
    this.pipe(c, [x, y, z], [x, y + h, z], r, f, n, taper);
  }

  /** A rope, hose or cable through the points, sagging along the way. */
  hose(c: number, points: Point[], r: number, f = Finish.Plain, n = 5) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const steps = Math.max(4, Math.round(curve.getLength() / 0.16));
    const list = curve.getPoints(steps);
    for (let i = 0; i < steps; i++) this.pipe(c, list[i].toArray() as Point, list[i + 1].toArray() as Point, r, f, n, 1, true);
  }

  beam(c: number, a: Point, b: Point, w: number, d = w, f = Finish.Wood) {
    vertex.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const long = vertex.length();
    const faces: [number, number][] = [[d, long], [d, long], [w, d], [w, d], [w, long], [w, long]];
    this.add(cube, c, f, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w, long, d,
      rotation.setFromUnitVectors(up, vertex.normalize()), (i) => faces[i >> 2]);
  }

  quad(c: number, a: Point, b: Point, e: Point, d: Point, f: Finish, label = -1) {
    const s = this.hard, start = s.count, kind = label < 0 ? this.next(f) : Finish.Sign + label + 0.02;
    const face = new T.Triangle(new T.Vector3(...a), new T.Vector3(...b), new T.Vector3(...e)).getNormal(vertex);
    face.transformDirection(this.transform);
    const nx = face.x, ny = face.y, nz = face.z;
    const wide = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(e[0] - d[0], e[1] - d[1], e[2] - d[2]));
    const tall = Math.max(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), Math.hypot(e[0] - b[0], e[1] - b[1], e[2] - b[2]));
    tint.setHex(c);
    for (const p of [a, b, e, d]) {
      vertex.set(...p).applyMatrix4(this.transform);
      s.positions.push(vertex.x, vertex.y, vertex.z);
      s.normals.push(nx, ny, nz);
      s.colors.push(tint.r, tint.g, tint.b);
      s.span.push(wide, tall);
      s.kind.push(kind);
    }
    s.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    s.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  /** Joined cross-sections let roofs, bonnets, barriers and cloth taper independently on both axes. */
  hull(c: number, levels: [y: number, width: number, depth: number, x?: number, z?: number][], f = Finish.Paint) {
    let last: Point[] | undefined;
    for (const [y, w, d, x = 0, z = 0] of levels) {
      const row: Point[] = [[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]];
      if (last) for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.quad(c, last[i], last[j], row[j], row[i], f);
      }
      last = row;
    }
    if (last) this.quad(c, last[0], last[1], last[2], last[3], f);
  }

  /** A smooth sheet over a grid, for cloth, sacks and mounds. `shape` takes both sides from 0 to 1. */
  sheet(c: number, nu: number, nv: number, wide: number, long: number, shape: (u: number, v: number) => Point, f = Finish.Cloth) {
    const s = this.hard, start = s.count, kind = this.next(f);
    const list: T.Vector3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) list.push(new T.Vector3(...shape(i / nu, j / nv)).applyMatrix4(this.transform));
    const get = (i: number, j: number) => list[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    const across = new T.Vector3(), along = new T.Vector3();
    tint.setHex(c);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = get(i, j);
      across.subVectors(get(i + 1, j), get(i - 1, j));
      along.subVectors(get(i, j + 1), get(i, j - 1)).cross(across).normalize();
      if (along.lengthSq() < 0.5) along.set(0, 1, 0);
      s.positions.push(p.x, p.y, p.z);
      s.normals.push(along.x, along.y, along.z);
      s.colors.push(tint.r, tint.g, tint.b);
      s.uv.push(i / nu, 1 - j / nv);
      s.span.push(-wide, -long);
      s.kind.push(kind);
      if (i < nu && j < nv) {
        const a = start + j * (nu + 1) + i, b = a + nu + 1;
        s.indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  /**
   * One foliage card standing at the foot (x, y, z). It turns by `a` and leans by `tilt` metres.
   * Low plants cast no shadow, because flat cards throw plank-shaped ones.
   */
  leaf(cell: Leaf, x: number, y: number, z: number, w: number, h: number, a: number, tilt: number, color = 0xffffff, casts = false) {
    const s = casts ? this.soft : this.low, start = s.count;
    const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, tx = -Math.sin(a) * tilt, tz = Math.cos(a) * tilt;
    const points: Point[] = [[x - dx, y, z - dz], [x + dx, y, z + dz], [x + dx + tx, y + h, z + dz + tz], [x - dx + tx, y + h, z - dz + tz]];
    tint.setHex(color);
    for (const p of points) {
      vertex.set(...p).applyMatrix4(this.transform);
      s.positions.push(vertex.x, vertex.y, vertex.z);
      // Lit as part of a tuft or crown: mostly upward, a little outward.
      vertex.set(p[0] - x + tx * 0.7, 0.62, p[2] - z + tz * 0.7).transformDirection(this.transform);
      s.normals.push(vertex.x, vertex.y, vertex.z);
      s.colors.push(tint.r, tint.g, tint.b);
      s.span.push(w, h);
      s.kind.push(cell + 0.02);
    }
    s.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    s.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  geometry() { return this.hard.geometry(); }
  crowns() { return this.soft.count ? this.soft.geometry() : undefined; }
  plants() { return this.low.count ? this.low.geometry() : undefined; }
}

/** Draw lengthwise along x. Quarter-turning the finished model preserves the exact sim bounds. */
export const along = (build: Builder): Builder => (m, w, d, s) => {
  if (w >= d) build(m, w, d, s);
  else m.at(0, 0, 0, -Math.PI / 2, () => build(m, d, w, s));
};
