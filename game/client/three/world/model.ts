import * as T from 'three';

// The first nine values index the surface atlas. All parts share one indexed PBR draw per cell.
export enum Finish { Paint, Brick, Concrete, Wood, Cloth, Zinc, Iron, Rock, Straw, Glass, Bulb, Leaf, Water, Sign, Oak = 30, Pine, Grass, Shrub, Blinds, Lobby, Cracked, Tar, Footprint }
export type Point = [number, number, number];
export type Builder = (m: Model, w: number, d: number, seed: number) => void;
export type Lamp = { x: number; y: number; z: number; color: number; size: number };
export const noise = (s: number) => Math.abs(Math.sin(s * 12.9898 + 7.71) * 43758.5453) % 1;
export const iron = 0x635e56, rust = 0x955033, black = 0x262831, steel = 0xb9b7aa, timber = 0xa47f5a;
export const sides = [-1, 1];
const cube = new T.BoxGeometry(), pebble = new T.IcosahedronGeometry(1);
const tubes = new Map<string, T.CylinderGeometry>();
const up = new T.Vector3(0, 1, 0), vertex = new T.Vector3(), tint = new T.Color();
const local = new T.Matrix4(), matrix = new T.Matrix4(), normal = new T.Matrix3();
const rotation = new T.Quaternion(), scale = new T.Vector3(), centre = new T.Vector3(), angles = new T.Euler();

/** Models write directly into the cell's buffers. Coordinates are local metres, y is the bottom. */
export class Model {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private finish: number[] = [];
  private indices: number[] = [];
  private transform = new T.Matrix4();
  lights: Lamp[] = [];
  get count() { return this.finish.length; }
  height(from: number) { let h=0; for(let i=from; i<this.count; i++) h=Math.max(h,this.positions[i*3+1]); return h; }

  /** Fit the lower structure, including trim, tyres and masonry, to the sim rectangle.
   * Tree crowns, lamps and suspended roofs can project past their supports. */
  solid(build: Builder, x: number, z: number, w: number, d: number, seed: number) {
    const first=this.count, firstLamp=this.lights.length;
    build(this,w,d,seed);
    let xMin=0, xMax=0, zMin=0, zMax=0;
    for(let i=first;i<this.count;i++){
      const j=i*3;
      if(this.positions[j+1]>.76 || this.finish[i]>=Finish.Oak&&this.finish[i]<=Finish.Shrub) continue;
      xMin=Math.min(xMin,this.positions[j]);
      xMax=Math.max(xMax,this.positions[j]);
      zMin=Math.min(zMin,this.positions[j+2]);
      zMax=Math.max(zMax,this.positions[j+2]);
    }
    const scaleX=Math.min(1,w/(xMax-xMin)), scaleZ=Math.min(1,d/(zMax-zMin));
    const tx=x-(xMax+xMin)*scaleX/2, tz=z-(zMax+zMin)*scaleZ/2;
    for(let i=first;i<this.count;i++){
      const j=i*3;
      this.positions[j]=tx+this.positions[j]*scaleX;
      this.positions[j+2]=tz+this.positions[j+2]*scaleZ;
    }
    for(let i=firstLamp;i<this.lights.length;i++){
      const light=this.lights[i];
      light.x=tx+light.x*scaleX;
      light.z=tz+light.z*scaleZ;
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

  private add(g: T.BufferGeometry, color: number, surface: Finish, x: number, y: number, z: number,
    w: number, h: number, d: number, q: T.Quaternion) {
    const start = this.count;
    const a = g.attributes;
    matrix.multiplyMatrices(this.transform, local.compose(centre.set(x, y, z), q, scale.set(w, h, d)));
    normal.getNormalMatrix(matrix);
    tint.setHex(color);
    for (let i = 0; i < a.position.count; i++) {
      vertex.fromBufferAttribute(a.position, i).applyMatrix4(matrix);
      this.positions.push(vertex.x, vertex.y, vertex.z);
      vertex.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal);
      this.normals.push(vertex.x, vertex.y, vertex.z);
      this.colors.push(tint.r, tint.g, tint.b);
      this.uv.push(a.uv.getX(i), a.uv.getY(i));
      this.finish.push(surface);
    }
    const index = g.index;
    if (index) for (let i = 0; i < index.count; i++) this.indices.push(start + index.getX(i));
    else for (let i = 0; i < a.position.count; i++) this.indices.push(start + i);
  }

  box(c: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, f = Finish.Paint, rx = 0, ry = 0, rz = 0) {
    this.add(cube, c, f, x, y + h / 2, z, w, h, d, rotation.setFromEuler(angles.set(rx, ry, rz, 'YXZ')));
  }

  rock(c: number, w: number, h: number, d: number, x: number, y: number, z: number, f = Finish.Rock) {
    this.add(pebble, c, f, x, y, z, w, h, d, rotation.setFromEuler(angles.set(x * .2, x + z, z * .12)));
  }

  pipe(c: number, a: Point, b: Point, r: number, f = Finish.Iron, n = 7, taper = 1) {
    const key = n + '/' + taper;
    let tube = tubes.get(key);
    if (!tube) tubes.set(key, tube = new T.CylinderGeometry(taper, 1, 1, n, 1, false));
    vertex.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const height = vertex.length();
    this.add(tube, c, f, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, r, height, r,
      rotation.setFromUnitVectors(up, vertex.normalize()));
  }

  post(c: number, r: number, h: number, x = 0, y = 0, z = 0, f = Finish.Iron, n = 12, taper = 1) {
    this.pipe(c, [x, y, z], [x, y + h, z], r, f, n, taper);
  }

  beam(c: number, a: Point, b: Point, w: number, d = w, f = Finish.Wood) {
    vertex.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.add(cube, c, f, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, w, vertex.length(), d,
      rotation.setFromUnitVectors(up, vertex.normalize()));
  }

  quad(c: number, a: Point, b: Point, e: Point, d: Point, f: Finish, label = -1) {
    const start = this.count;
    const face = new T.Triangle(new T.Vector3(...a), new T.Vector3(...b), new T.Vector3(...e)).getNormal(vertex);
    face.transformDirection(this.transform);
    const nx = face.x, ny = face.y, nz = face.z;
    tint.setHex(c);
    for (const p of [a, b, e, d]) {
      vertex.set(...p).applyMatrix4(this.transform);
      this.positions.push(vertex.x, vertex.y, vertex.z);
      this.normals.push(nx, ny, nz);
      this.colors.push(tint.r, tint.g, tint.b);
      this.finish.push(label < 0 ? f : Finish.Sign + label);
    }
    this.uv.push(0,0, 1,0, 1,1, 0,1);
    this.indices.push(start, start+1, start+2, start, start+2, start+3);
  }

  /** Joined cross-sections let roofs, bonnets, barriers and cloth taper independently on both axes. */
  hull(c: number, levels: [y: number, width: number, depth: number, x?: number, z?: number][], f = Finish.Paint) {
    let last: Point[] | undefined;
    for (const [y,w,d,x = 0,z = 0] of levels) {
      const row: Point[] = [[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2]];
      if (last) for (let i = 0; i < 4; i++) {
        const j = (i+1)%4;
        this.quad(c, last[i], last[j], row[j], row[i], f);
      }
      last = row;
    }
    if (last) this.quad(c, last[0], last[1], last[2], last[3], f);
  }

  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('surface', new T.Float32BufferAttribute(this.finish, 1));
    g.setAttribute('fade', new T.BufferAttribute(new Float32Array(this.count), 1).setUsage(T.DynamicDrawUsage));
    g.setIndex(this.indices);
    g.computeBoundingBox();
    return g;
  }
}

/** Draw lengthwise along x. Quarter-turning the finished model preserves the exact sim bounds. */
export const along = (build: Builder): Builder => (m,w,d,s) => {
  if (w >= d) build(m,w,d,s);
  else m.at(0,0,0,-Math.PI/2, () => build(m,d,w,s));
};
