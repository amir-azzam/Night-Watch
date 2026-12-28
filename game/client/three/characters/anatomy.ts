// The shapes under the clothes. Everything here is authored in centimetres with +z forward and +x
// toward the character's left, as rings and loops of points that are joined into one surface.
import * as T from 'three';
import data from './landmarks.json';
import type { Lay, Point } from './rig';

export type Pair = readonly [number, number];
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * An indexed surface. Neighbouring faces share their points, so normals run smoothly across the seams
 * of the drawing, while every corner of a face keeps its own place on that drawing.
 */
export class Clay {
  readonly points: Point[] = [];
  private faces: number[] = [];
  private inks: Pair[] = [];

  spot(x: number, y: number, z: number) {
    this.points.push([x, y, z]);
    return this.points.length - 1;
  }

  tri(a: number, b: number, c: number, ia: Pair, ib: Pair, ic: Pair) {
    this.faces.push(a, b, c);
    this.inks.push(ia, ib, ic);
  }

  /** Counterclockwise from outside. The shorter diagonal keeps folds and brows from zigzagging. */
  quad(a: number, b: number, c: number, d: number, ia: Pair, ib: Pair, ic: Pair, id: Pair) {
    const p = this.points, far = (i: number, j: number) =>
      (p[i][0] - p[j][0]) ** 2 + (p[i][1] - p[j][1]) ** 2 + (p[i][2] - p[j][2]) ** 2;
    if (far(a, c) <= far(b, d)) {
      this.tri(a, b, c, ia, ib, ic);
      this.tri(a, c, d, ia, ic, id);
    } else {
      this.tri(a, b, d, ia, ib, id);
      this.tri(b, c, d, ib, ic, id);
    }
  }

  /** Move every point, for a lean, a slump or a swollen side. */
  bend(by: (x: number, y: number, z: number) => Point) {
    this.points.forEach((p, i) => { this.points[i] = by(...p); });
    return this;
  }

  get triangles() { return this.faces.length / 3; }

  /**
   * One corner per vertex, with normals taken from the joined surface. `shade` is how open each point
   * is to the sky: folds, sockets and the crease behind the nose come out darker.
   */
  solid(cavity = 1) {
    const { points, faces } = this;
    const at = points.map((p) => new T.Vector3(...p)), normal = points.map(() => new T.Vector3());
    const around = points.map(() => new T.Vector3()), near = new Float32Array(points.length), reach = new Float32Array(points.length);
    const u = new T.Vector3(), v = new T.Vector3();
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]];
      u.subVectors(at[b], at[a]).cross(v.subVectors(at[c], at[a]));
      for (const [j, k, l] of [[a, b, c], [b, c, a], [c, a, b]]) {
        normal[j].add(u);
        around[j].add(at[k]).add(at[l]);
        near[j] += 2;
        reach[j] += at[j].distanceTo(at[k]) + at[j].distanceTo(at[l]);
      }
    }
    const open = points.map((_, i) => {
      if (!near[i]) return 1;
      normal[i].normalize();
      const dip = around[i].divideScalar(near[i]).sub(at[i]).dot(normal[i]) / (reach[i] / near[i] + 1e-6);
      return clamp(1 - dip * 1.5 * cavity, .45, 1.08);
    });
    const position = new Float32Array(faces.length * 3), way = new Float32Array(faces.length * 3);
    const uv = new Float32Array(faces.length * 2), shade = new Float32Array(faces.length);
    faces.forEach((i, n) => {
      at[i].toArray(position, n * 3);
      normal[i].toArray(way, n * 3);
      uv.set(this.inks[n], n * 2);
      shade[n] = open[i];
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(position, 3));
    g.setAttribute('normal', new T.BufferAttribute(way, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setAttribute('shade', new T.BufferAttribute(shade, 1));
    return g;
  }
}

/** Eight points round a cut through the body: front, front left, left, back left, back, and round again. */
export interface Ring { y: number; at: readonly Point[] }

/** A cut through the trunk. Front, side and back are drawn on their own, so a chest is not a tube. */
export const trunk = (y: number, front: number, [ax, az]: Pair, [sx, sz]: Pair, [cx, cz]: Pair, back: number): Ring =>
  ({ y, at: [[0, y, front], [ax, y, az], [sx, y, sz], [cx, y, cz], [0, y, back], [-cx, y, cz], [-sx, y, sz], [-ax, y, az]] });

/** A cut through a limb: how far it bulges to the front, the outside, the back and the inside. `s` is the side. */
export function round(s: number, y: number, front: number, out: number, back: number, inside: number, x = 0, z = 0): Ring {
  const k = .73, left = s > 0 ? out : inside, right = s > 0 ? inside : out;
  return { y, at: [[x * s, y, z + front], [x * s + left * k, y, z + front * k], [x * s + left, y, z], [x * s + left * k, y, z - back * k],
    [x * s, y, z - back], [x * s - right * k, y, z - back * k], [x * s - right, y, z], [x * s - right * k, y, z + front * k]] };
}

/** A curve through a row of samples, read at a place between them. */
export function curve(sample: (i: number) => readonly number[], at: number): number[] {
  const i = Math.floor(at), f = at - i, p = [i - 1, i, i + 1, i + 2].map(sample);
  return p[1].map((_, c) => .5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * f + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * f * f
    + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * f ** 3));
}
/** The point `t` eighths of the way round. */
export const along = (ring: Ring, t: number) => curve((j) => ring.at[(j % 8 + 8) % 8], t) as Point;
export function winding(path: readonly Point[], steps: number): Point[] {
  const last = path.length - 1;
  return Array.from({ length: steps + 1 }, (_, i) => curve((j) => path[clamp(j, 0, last)], i / steps * last) as Point);
}
/** Rings with `more` new ones between each two, so that a bowl or a hood has no corners in profile. */
export function rounder(rings: readonly Ring[], more = 1): Ring[] {
  const last = rings.length - 1;
  return Array.from({ length: last * (more + 1) + 1 }, (_, i) => {
    const t = i / (more + 1), points = rings[0].at.map((_, k) => curve((j) => rings[clamp(j, 0, last)].at[k], t) as Point);
    return { y: curve((j) => [rings[clamp(j, 0, last)].y], t)[0], at: points };
  });
}

/** A ring pulled in by `by` toward its middle and moved up. Turned under, it gives cloth an edge. */
export function inset(ring: Ring, by: number, up = 0): Ring {
  const cx = ring.at.reduce((n, p) => n + p[0], 0) / 8, cz = ring.at.reduce((n, p) => n + p[2], 0) / 8;
  return { y: ring.y, at: ring.at.map(([x, y, z]) => {
    const d = Math.hypot(x - cx, z - cz) || 1, k = Math.max(0, 1 - by / d);
    return [cx + (x - cx) * k, y + up, cz + (z - cz) * k] as Point;
  }) };
}
/** The edge of a garment: out, round and back in. */
export const cuffed = (rings: readonly Ring[], where: 'top' | 'bottom' | 'both', thick = .9, deep = 2.4): Ring[] => [
  ...(where !== 'top' ? [inset(rings[0], thick, deep), inset(rings[0], thick * .35, -.35)] : []),
  ...rings,
  ...(where !== 'bottom' ? [inset(rings[rings.length - 1], thick * .35, .35), inset(rings[rings.length - 1], thick, -deep)] : []),
];

export interface Shell {
  /** Moves a point in or out. `angle` starts at the front and grows toward +x. */
  fold?: (angle: number, y: number) => number;
  /** Close the first or last ring. */
  cap?: 'top' | 'bottom' | 'both';
  /** Which cells of the grid to draw, asked at their middle. The rest is torn away. */
  keep?: (angle: number, y: number) => boolean;
  /** How thick the edge round a tear is. */
  lip?: number;
}

/** Rings from bottom to top, joined into one skin. */
export function shell(rings: readonly Ring[], sides: number, lay: Lay, { fold, cap, keep, lip = 0 }: Shell = {}) {
  const clay = new Clay();
  const ids = rings.map((ring) => {
    const cx = ring.at.reduce((n, p) => n + p[0], 0) / 8, cz = ring.at.reduce((n, p) => n + p[2], 0) / 8;
    return Array.from({ length: sides }, (_, k) => {
      const [x, y, z] = along(ring, k / sides * 8), r = fold?.(k / sides * 2 * Math.PI, y) ?? 0;
      const d = Math.hypot(x - cx, z - cz) || 1;
      return clay.spot(x + (x - cx) / d * r, y, z + (z - cz) / d * r);
    });
  });
  // Seen flat the sides of a drawing are squeezed to nothing. Part of the turn is spread out evenly.
  const ink = (ring: number, k: number, back: 0 | 1): Pair => {
    let turn = k / sides * 4;
    if (back) turn = 2 - turn; else if (turn > 2) turn -= 4;
    return lay(back, rings[ring].y, mix(Math.sin(turn * Math.PI / 2), turn, .35)) as Pair;
  };
  const kept = (j: number, k: number) => j < 1 || j >= rings.length || !keep || keep((((k + sides) % sides) + .5) / sides * 2 * Math.PI, (rings[j - 1].y + rings[j].y) / 2);
  /** The edge of a tear runs from the outside of the cloth to its inside. */
  const hem = (a: number, b: number, ia: Pair, ib: Pair) => {
    const inner = [a, b].map((i) => {
      const [x, y, z] = clay.points[i], d = Math.hypot(x, z) || 1;
      return clay.spot(x - x / d * lip, y, z - z / d * lip);
    });
    clay.quad(a, b, inner[1], inner[0], ia, ib, ib, ia);
  };
  for (let j = 1; j < rings.length; j++) for (let k = 0; k < sides; k++) {
    if (!kept(j, k)) {
      if (!lip) continue;
      const next = (k + 1) % sides, side: 0 | 1 = (k + .5) / sides > .25 && (k + .5) / sides < .75 ? 1 : 0;
      const [a, b, c, d] = [ids[j - 1][k], ids[j - 1][next], ids[j][next], ids[j][k]];
      const [ia, ib, ic, id] = [ink(j - 1, k, side), ink(j - 1, k + 1, side), ink(j, k + 1, side), ink(j, k, side)];
      if (j > 1 && kept(j - 1, k)) hem(a, b, ia, ib);
      if (j < rings.length - 1 && kept(j + 1, k)) hem(c, d, ic, id);
      if (kept(j, k + 1)) hem(b, c, ib, ic);
      if (kept(j, k - 1)) hem(d, a, id, ia);
      continue;
    }
    const next = (k + 1) % sides, back = (k + .5) / sides > .25 && (k + .5) / sides < .75 ? 1 : 0;
    clay.quad(ids[j - 1][k], ids[j - 1][next], ids[j][next], ids[j][k],
      ink(j - 1, k, back), ink(j - 1, k + 1, back), ink(j, k + 1, back), ink(j, k, back));
  }
  for (const end of ['bottom', 'top'] as const) {
    if (cap !== end && cap !== 'both') continue;
    const j = end === 'top' ? rings.length - 1 : 0, ring = ids[j];
    const middle = ring.reduce((n, i) => n.map((v, c) => v + clay.points[i][c] / sides), [0, 0, 0]);
    const heart = clay.spot(middle[0], middle[1] + (end === 'top' ? .4 : -.4), middle[2]);
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides, back = (k + .5) / sides > .25 && (k + .5) / sides < .75 ? 1 : 0;
      const centre = lay(back, rings[j].y, 0) as Pair;
      if (end === 'top') clay.tri(ring[k], ring[next], heart, ink(j, k, back), ink(j, k + 1, back), centre);
      else clay.tri(ring[next], ring[k], heart, ink(j, k + 1, back), ink(j, k, back), centre);
    }
  }
  return clay;
}

/** How far a skin of rings reaches to the front or the back at a height and a distance from the middle. */
export function surface(rings: readonly Ring[]) {
  return (back: 0 | 1, x: number, y: number) => {
    let i = 1;
    while (i < rings.length - 1 && rings[i].y < y) i++;
    const lo = rings[i - 1], hi = rings[i], k = clamp((y - lo.y) / (hi.y - lo.y || 1));
    const at = (ring: Ring) => {
      let best = Infinity, z = 0;
      for (let t = 0; t <= 16; t++) {
        const p = along(ring, back ? 2 + t / 8 : t / 8), d = Math.abs(p[0] - Math.abs(x));
        if (d < best) { best = d; z = p[2]; }
      }
      return z;
    };
    return mix(at(lo), at(hi), k);
  };
}

// The body ---------------------------------------------------------------------------------------

/** Joints in centimetres, the rest as a share of a plain adult: width first, then depth. */
export interface Build {
  shoulder:number; hip:number; chest:Pair; waist:Pair; hips:Pair; arm:number; leg:number; neck:number;
  bust:number; belly:number;
}
export const between = (table:readonly (readonly number[])[],y:number) => {
  let i = 1;
  while (i<table.length-1 && table[i][0]<y) i++;
  const [lo,hi] = [table[i-1],table[i]], k = Math.min(1,Math.max(0,(y-lo[0])/(hi[0]-lo[0])));
  return lo.map((v,j)=>mix(v,hi[j],k));
};

// The trunk of a plain adult from the seat to the neck: height, front, the turn of the chest or hip, the
// side, the turn of the back and the spine. The spine lies between the shoulder blades and the buttocks.
export const TRUNK = [
  [-15,3.4,4.6,2.4,6.8,-1.6,5.2,-6,-4.8],
  [-10.5,8.2,9.6,6.8,14.8,-1.2,10.6,-11,-8.6],
  [-5,10,11.6,8.2,17,-1,12.4,-12.4,-10.2],
  [2,10.5,11.6,8.5,16.4,-.6,12,-10.8,-9.4],
  [9,10.3,10.8,8.4,14.7,-.4,10.8,-8.9,-8.2],
  [16,10.6,11,8.8,14.8,-.4,11.2,-9.4,-8.5],
  [23,11.3,11.8,9.6,15.8,-.5,12,-10.6,-9.4],
  [30,11.9,12.7,10.6,16.6,-.7,12.7,-11.6,-10.2],
  [36,11.8,12.6,10.9,16.6,-1.1,12.9,-12.2,-10.8],
  [41,10.8,12.2,9.4,15.6,-1.5,12.6,-12.1,-11],
  [45,8.9,11,7,15.8,-1.9,12.2,-11.2,-10.9],
  [48.5,6.8,8.8,4.6,14,-2.3,10.4,-9.8,-10.2],
  [51.5,5.1,6.4,3,10,-2.6,7.6,-8.4,-9.2],
  [55,4.6,5,2.6,6.5,-2.3,5.4,-7.4,-8.3],
] as const;
/** The trunk of one body at the given heights, `loose` centimetres off the skin. */
export function torso({chest,waist,hips,neck,bust,belly}:Build,heights:readonly number[],loose:number|((y:number)=>number)=0):Ring[] {
  const share = (n:0|1) => [[-15,hips[n]],[-4,hips[n]],[9,waist[n]],[16,waist[n]],[32,chest[n]],[42,chest[n]],[51,mix(chest[n],neck,.75)],[55,neck]];
  const across = share(0), deep = share(1);
  return heights.map(y => {
    const [,f,ax,az,sx,sz,cx,cz,b] = between(TRUNK,y), w = between(across,y)[1], d = between(deep,y)[1];
    const full = bust*2.3*Math.exp(-(((y-34)/4.8)**2)), round = belly*Math.exp(-(((y-11)/11)**2));
    const at = trunk(y,f*d+full*.5+round,[ax*w*(full>.4?.94:1),az*d+full+round*.9],[sx*w,sz],[cx*w,cz*d],b*d);
    return inset(at,-(typeof loose==='number'?loose:loose(y)));
  });
}
export const ARM = [
  [-36,2.4,2.4,2.8,2.4],[-34.4,4.1,4,4.7,4],[-31,4.7,4.8,5.6,4.6],[-26,5.1,4.9,5.3,4.7],[-19,6.3,5.3,5.9,5.1],
  [-12,6.3,5.6,6.5,5.2],[-6,6,6.3,6.3,5.3],[-1,6,6.7,6.2,5.2],[2.6,5.2,5.5,5.3,4.6],[4.7,3,3,3.2,2.8],
] as const;
export const FORE = [
  [-32,2,2.6,2,2.5],[-29,2.7,3.2,2.7,3.1],[-24,3.1,3.6,3.2,3.4],[-17,4.2,4.6,4.1,4.4],[-10,5.1,6,5,5.5],[-4,5,5.8,5.1,5.3],[0,4.4,4.6,5.1,4.4],[2.9,2.8,3,3.4,2.8],
] as const;
export const THIGH = [
  [-48,3.2,3,3,3],[-46,5.4,5,4.8,5.2],[-42.5,7,6,5.6,6.1],[-38,7,6.3,6.2,6.7],[-30,8.3,6.9,7.4,7.3],
  [-20,9.5,7.9,8.6,8.2],[-10,9.8,9,9.8,8.6],[-3,9.2,9.4,10.4,8],[3,7.4,7.8,8.8,6.2],[7,3.6,4,4.4,3],
] as const;
export const SHIN = [
  [-43,3.2,3.2,3.4,3.2],[-40,3.7,3.6,4.1,3.6],[-33,4,3.9,5,3.9],[-24,4.5,4.9,7.4,5.1],[-15,4.9,5.9,8.8,6.2],
  [-8,5.3,6.1,7.4,6.1],[-3,5.9,6,6.1,6],[1,6.4,5.9,5.6,6],[4.5,4,3.8,3.8,3.9],
] as const;
export const limb = (table:readonly (readonly number[])[],s:number,heights:readonly number[],k:number,loose:number|((y:number)=>number)=0,z=0) =>
  heights.map(y=>{
    const [,f,o,b,i] = between(table,y), l = typeof loose==='number'?loose:loose(y);
    return round(s,y,f*k+l,o*k+l,b*k+l,i*k+l,0,z);
  });
/** Cloth gathers in slanted creases. It lies deepest where the joint bends. */
export const creased = (deep:number,at:readonly number[],seed=0) => (angle:number,y:number) => {
  const near = at.reduce((n,j)=>Math.max(n,Math.exp(-(((y-j)/7)**2))),.24);
  return deep*near*(Math.sin(2*angle+y*.62+seed)*.62+Math.sin(3*angle-y*.41+seed*2.1)*.5);
};
/** A ring whose front, sides and back stand at different heights. */
export const raised = (at:readonly [front:number,turn:number,side:number,rear:number,back:number],y:readonly [number,number,number,number,number],z:readonly [turn:number,side:number,rear:number,back:number]):Ring =>
  ({y:y[2],at:[[0,y[0],at[0]],[at[1],y[1],z[0]],[at[2],y[2],z[1]],[at[3],y[3],z[2]],[0,y[4],z[3]],[-at[3],y[3],z[2]],[-at[2],y[2],z[1]],[-at[1],y[1],z[0]]]});

/** A shoe with a heel, an arch, a ball and a round toe, and its sole. `k` is its size, `low` a running shoe or a bare foot. */
export function shoe(s:number,k:number,low=false):{upper:Ring[];sole:Ring[]} {
  const cutAt = (y:number,toe:number,ball:number,heel:number,rear:number):Ring => ({y,at:[
    [s*.7,y,toe*k],[ball*.86*k+s*.5,y,toe*k*.7],[ball*k,y,2.5*k],[rear*k,y,heel*.72*k],[0,y,heel*k],[-rear*k,y,heel*.72*k],[-ball*k,y,2.5*k],[-ball*.86*k+s*.5,y,toe*k*.7]]});
  return {
    upper:[cutAt(-7.6,19.4,5.5,-8.2,4.2),cutAt(-5,19,5.5,-8.2,4.4),cutAt(-2.6,low?14.6:16.2,5.1,-8,4.3),cutAt(-.3,10.2,4.7,-7.6,4.3),cutAt(2.6,6.6,4.6,-7,4.3),cutAt(5.4,4.6,4,-5.6,3.6)],
    sole:[cutAt(-9.6,19.4,5.5,-8.4,4.2),cutAt(-9.2,20.4,6,-9,4.7),cutAt(-7.3,20.4,6,-9,4.7),cutAt(-6.9,19.2,5.4,-8,4.1)],
  };
}

/**
 * A round strand along a path: a finger, a lock of hair, a cord. `r` is its half width at a share of the
 * way and a turn about it, `across` says which way it is wide at a point, and `flat` how much thinner it is the other way.
 */
export function cord(clay:Clay,path:readonly Point[],r:(k:number,turn:number)=>number,n:number,across:(p:Point,dir:T.Vector3)=>T.Vector3,flat=1,ink:(k:number,j:number)=>Pair=()=>[0,0]) {
  let last:number[] = [];
  const end = path.length-1;
  path.forEach((p,i)=>{
    const a = path[Math.max(0,i-1)], b = path[Math.min(end,i+1)], k = i/end;
    const dir = new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(), w = across(p,dir).normalize(), up = dir.clone().cross(w).normalize();
    const now = Array.from({length:n},(_,j)=>{
      const turn = j*2*Math.PI/n, size = r(k,turn), u = Math.cos(turn)*size, v = Math.sin(turn)*size*flat;
      return clay.spot(p[0]+w.x*u+up.x*v,p[1]+w.y*u+up.y*v,p[2]+w.z*u+up.z*v);
    });
    for (let j=0;j<n;j++) {
      const m = (j+1)%n;
      if (i) clay.quad(last[j],last[m],now[m],now[j],ink((i-1)/end,j),ink((i-1)/end,j+1),ink(k,j+1),ink(k,j));
      if (j && j<n-1 && i===end) clay.tri(now[0],now[j],now[m],ink(1,0),ink(1,j),ink(1,j+1));
      if (j && j<n-1 && !i) clay.tri(now[0],now[m],now[j],ink(0,0),ink(0,j+1),ink(0,j));
    }
    last = now;
  });
  return clay;
}

// The head ---------------------------------------------------------------------------------------

/** What makes one face differ from the next, measured on the art. All of it is in landmarks.json. */
export interface Face {
  /** Scale of the whole head, then of its width, its depth and its jaw. */
  size: number; wide: number; deep: number; jaw: number;
  /** Height of the head against its width. */
  tall: number;
  /** How far the chin stands out and how far it hangs. */
  chin: number[];
  cheek: number; hollow: number; brow: number; socket: number;
  /** Length out from the face, width, rise of the tip, bump of the bridge. */
  nose: number[];
  /** Half width, height of the upper and of the lower lip, how full they are. */
  lips: number[];
  /** How open the eyes are, how much their outer corners rise, their size. */
  eyes: number[];
  smile: number; neck: number;
  /** Everybody is a little crooked. */
  skew: number;
  /** Where the hair starts, as turns from the front and heights. */
  hairline: number[][];
  /** For the infected: how far the jaw hangs, how sunken the eyes, whether the nose is gone, a torn cheek. */
  gape?: number; sunk?: number; broken?: number; torn?: number;
}
export type Who = keyof typeof data.heads;
export const faceOf = (who: Who) => data.heads[who] as Face;

const TURN: readonly number[] = data.columns, HIGH: readonly number[] = data.rows, LAST = TURN.length - 1;
const row = (h: number) => HIGH.indexOf(h);
const heightAt = (r: number) => mix(HIGH[Math.floor(r)], HIGH[Math.ceil(r)], r % 1);
const turnOf = (c: number) => Math.sign(c) * mix(TURN[Math.floor(Math.abs(c))], TURN[Math.ceil(Math.abs(c))], Math.abs(c) % 1);
const [CHIN, LIP, MOUTH, PHILTRUM, SUBNASAL, TIP, BELOW, EYE, BROW] = [1.5, 3.1, 5, 6.4, 7.3, 8.4, 10.2, 11.9, 13.5].map(row);
// For every row: its height at the front, the side and the back, half its width, how far back its widest
// point is, how far it reaches forward and back, and how square it is.
const CUTS: readonly (readonly number[])[] = [
  [-7, -7, -7, 5.7, -2.2, 3.0, -7.6, 1, 1],
  [-3.9, -3.4, -3, 5.3, -2.2, 3.1, -7.2, 1, 1],
  [-.55, 1.5, .4, 5.7, -2, 5.4, -7.1, 1, 1],
  [0, 3, 2.6, 6.1, -.9, 8.2, -7.5, 1.12, .95],
  [1.5, 4.3, 4.6, 6.55, -.7, 9.2, -8.2, 1.08, .95],
  [3.1, 5.6, 6.4, 6.8, -.6, 8.75, -8.9, 1.02, .92],
  [5, 7, 8.2, 6.95, -.5, 9.15, -9.4, 1, .92],
  [6.4, 8.1, 9.7, 7.1, -.4, 9.35, -9.7, .98, .92],
  [7.3, 8.9, 10.8, 7.2, -.4, 9.3, -9.8, .97, .92],
  [8.4, 9.8, 12, 7.3, -.3, 9.2, -9.9, .95, .92],
  [10.2, 11.2, 13.5, 7.4, -.3, 9.1, -9.8, .95, .9],
  [11.9, 12.6, 14.8, 7.4, -.3, 9, -9.5, .95, .9],
  [13.5, 14.2, 16.1, 7.35, -.3, 9.5, -9.1, .95, .86],
  [15.4, 16, 17.6, 7.4, -.4, 9.5, -8.5, .95, .86],
  [17.8, 18.2, 19.3, 7, -.5, 8.7, -7.5, .95, .9],
  [20.2, 20.4, 20.9, 5.7, -.6, 6.7, -5.9, .97, .95],
  [22, 22, 22.1, 3.3, -.7, 3.5, -3.6, 1, 1],
];
const cutAt = (r: number) => Number.isInteger(r) ? CUTS[r] : curve((i) => CUTS[clamp(i, 0, CUTS.length - 1)], r);
/** The joint of the head sits inside the neck, this far below and behind the chin. */
const NECK: Point = [0, -3.5, -1.5];
const bump = (x: number, y: number, cx: number, cy: number, w: number, h: number) => Math.exp(-(((x - cx) / w) ** 2) - (((y - cy) / h) ** 2));

/** From the sculpture to the joint of the head. */
export const seat = (f: Face) => (x: number, y: number, z: number): Point =>
  [(x - NECK[0]) * f.size, (y - NECK[1]) * f.size * f.tall, (z - NECK[2]) * f.size];

/** The bare skull at a row and a column, before nose, lids and lips. `c` is negative on the right. */
function bone(f: Face, r: number, turn: number): Point {
  const [front, side, rear, W, zs, F, B, a, b] = cutAt(r), s = Math.sign(turn) || 1, deg = Math.abs(turn), t = deg * Math.PI / 180;
  const low = clamp((EYE - r) / (EYE - CHIN)), isNeck = r < 3;
  const wide = W * f.wide * (isNeck ? f.neck : mix(1, f.jaw, smooth(low)));
  const drop = f.gape ? f.gape * smooth((MOUTH + .4 - r) / 2) : 0;
  const reach = isNeck ? mix(F, F * f.neck, .5) : F + f.chin[0] * bump(0, front, 0, 1.2, 1, 2.2) * 1.4 - drop * .35;
  let x: number, y: number, z: number;
  if (deg <= 90) {
    const lift = smooth((deg - 20) / 70);
    x = wide * Math.sin(t) ** a;
    z = zs + (reach - zs) * Math.max(0, Math.cos(t)) ** b;
    y = mix(front - f.chin[1] * bump(0, front, 0, .4, 1, 1.6) - drop * (1 - lift * .75), side, lift);
  } else {
    const lift = smooth((deg - 90) / 90);
    x = wide * Math.sin(t) ** .9;
    z = zs + (B * (isNeck ? mix(1, f.neck, .6) : f.deep) - zs) * Math.abs(Math.cos(t)) ** .88;
    y = mix(side, rear, lift);
  }
  if (isNeck) return [x * s, y, z];
  // The planes of a face: cheekbones out, the hollow under them in, temples in, brow forward.
  const push = f.cheek * bump(x, front, 5.5, 9.9, 1.7, 1.5) - f.hollow * bump(x, front, 5.1, 6.1, 1.6, 1.8)
    - .3 * bump(x, front, 7, 15.2, 1.4, 1.8) + .28 * bump(x, front, 6.3, 2.6, 1.3, 1.6) * f.jaw;
  const len = Math.hypot(x, z + 1) || 1;
  x += push * x / len;
  z += push * (z + 1) / len;
  if (deg < 80) {
    z += f.brow * bump(x, front, 2.9, 13.9, 3, .9) - (.75 * f.socket + (f.sunk ?? 0)) * bump(x, front, 3.3, 11.9, 1.7, 1.15)
      - .5 * bump(x, front, 1.7, 12.1, .7, 1) - .12 * bump(x, front, 2.5, 7, .7, 1.2);
    if (f.torn && s > 0) z -= f.torn * bump(x, front, 4.4, 5.4, 1.5, 1.6);
  }
  return [x * s + f.skew * bump(0, front, 0, 6, 1, 5) * Math.cos(t), y + f.skew * .4 * Math.sin(t) * s, z];
}

/** Where on the wrap a point of the sculpture is painted: its turn from the front, and its row. */
const turnAt = (x: number) => Math.asin(clamp(x / 7.1, -1, 1)) * 180 / Math.PI;
export type Wrap = (turn: number, height: number) => Pair;
/** The painted head of a hero, on the free part of its picture. */
export const wrapped: Wrap = (turn, height) => {
  const { x, y, width, height: tall, pad } = data.wrap, top = HIGH[HIGH.length - 1], bottom = HIGH[0];
  return [x + pad + (turn + 180) / 360 * (width - 2 * pad), y + pad + (top - height) / (top - bottom) * (tall - 2 * pad)];
};

export interface Cut {
  /** Which columns of the half head and which rows to use. All of them unless told otherwise. */
  columns?: readonly number[]; rows?: readonly number[];
  /** Leave out what a hood, a helmet or a mask covers. */
  hide?: (turn: number, height: number) => boolean;
  /** Without these the face is one smooth surface, for the back of a crowd and under a mask. */
  lids?: boolean; mouth?: boolean; ears?: boolean;
}

/**
 * One skin from the collar to the crown. Loops run round the eyes and the mouth, the lids lie on the
 * eyeballs and the lips turn in on themselves. Whatever is inside the mouth of the infected is left open.
 */
export function head(f: Face, wrap: Wrap, { columns = TURN.map((_, i) => i), rows = CUTS.map((_, i) => i), hide, lids = true, mouth = true, ears = true }: Cut = {}) {
  const clay = new Clay();
  const place = new Map<number, Pair>();
  const put = (p: Point, turn: number, height: number) => {
    const i = clay.spot(...p);
    place.set(i, [turn, height]);
    return i;
  };
  // Faces that cross the back of the skull read the wrap from the side they are on.
  const inks = (ids: readonly number[]) => {
    const at = ids.map((i) => place.get(i)!), left = at.some(([t]) => t < -90);
    return at.map(([t, h]) => wrap(left && t > 90 ? t - 360 : t, h));
  };
  const face = (...ids: number[]) => {
    const [a, b, c, d] = inks(ids);
    if (ids.length === 4) clay.quad(ids[0], ids[1], ids[2], ids[3], a, b, c, d);
    else clay.tri(ids[0], ids[1], ids[2], a, b, c);
  };

  const [long, broad, rise, bridge] = f.nose, gone = f.broken ?? 0;
  /** The nose is laid out by hand: bridge, tip, wings and the plane under them. */
  const point = (r: number, c: number): Point => {
    const s = Math.sign(c) || 1, k = Math.abs(c), base = bone(f, r, (c < 0 ? -1 : 1) * TURN[k]);
    if (k > 3 || r < SUBNASAL || r > BROW) return base;
    const [x, y, z] = base, out = long * (1 - gone * .62);
    const middle = x - (k ? s * Math.abs(bone(f, r, TURN[k])[0]) : 0);
    const shape: Record<number, readonly (readonly [number, number, number])[]> = {
      [SUBNASAL]: [[0, .05, .3], [.72 * broad, -.05, .2], [1.55 * broad, .1, .02], [2.45, 0, -.12]],
      [TIP]: [[0, rise, out], [.74 * broad, rise * .5 - .1, out * .84], [1.62 * broad, -.22, out * .4], [2.3, -.1, -.08]],
      [BELOW]: [[0, 0, out * .56 + bridge], [.6 * broad, 0, out * .47 + bridge * .5], [1.25, 0, .32], [2.15, 0, -.12]],
      [EYE]: [[0, 0, .4], [.56, 0, .22], [1.15, 0, -.25], [2.2, 0, 0]],
      [BROW]: [[0, -.1, .22 + f.brow * .5], [.8, -.1, .24 + f.brow * .4], [1.6, 0, .1], [2.35, 0, 0]],
    };
    const [dx, dy, dz] = shape[r][k];
    const crooked = gone * .5 * (r === BELOW ? 1 : r === TIP ? .7 : 0);
    return [middle + s * dx + crooked, y + dy, z + dz - (gone && r === TIP && k < 2 ? .5 : 0)];
  };

  const cols = columns.filter((c) => c < LAST), signed = [...cols.slice(1).map((c) => -c).reverse(), ...cols];
  const ids = new Map<string, number>();
  const id = (r: number, c: number) => ids.get(`${r},${c}`)!;
  for (const r of rows) {
    for (const c of signed) ids.set(`${r},${c}`, put(point(r, c), turnOf(c), heightAt(r)));
    ids.set(`${r},${LAST}`, put(bone(f, r, 180), 180, heightAt(r)));
  }
  const ringed = [...signed, LAST];
  const eyeHole = (r: number, c: number, next: number) => lids && r >= BELOW && r < BROW && Math.min(Math.abs(c), Math.abs(next)) >= 2 && Math.max(Math.abs(c), Math.abs(next)) <= 6;
  const mouthHole = (r: number, c: number, next: number) => mouth && r >= LIP && r < PHILTRUM && Math.abs(c) <= 4 && Math.abs(next) <= 4;
  const hidden = (list: readonly number[]) => !!hide && list.every((i) => hide(...(place.get(i) as [number, number])));
  const draw = (...list: number[]) => { if (!hidden(list)) face(...list); };
  rows.forEach((r, j) => {
    const over = rows[j + 1];
    if (over === undefined) return;
    ringed.forEach((c, k) => {
      const next = ringed[(k + 1) % ringed.length];
      if (eyeHole(r, c, next) || mouthHole(r, c, next)) return;
      draw(id(r, c), id(r, next), id(over, next), id(over, c));
    });
  });
  const crown = put([0, 22.9, -.6], 0, HIGH[HIGH.length - 1]), topRow = rows[rows.length - 1];
  ringed.forEach((c, k) => {
    const next = ringed[(k + 1) % ringed.length], list = [id(topRow, c), id(topRow, next)];
    if (hidden([...list, crown])) return;
    const [a, b] = inks(list);
    clay.tri(list[0], list[1], crown, a, b, [(a[0] + b[0]) / 2, wrap(0, HIGH[HIGH.length - 1])[1]]);
  });

  /** Join two loops of the same length, both counterclockwise seen from the front. */
  const band = (outer: readonly number[], inner: readonly number[]) => outer.forEach((_, i) => {
    const j = (i + 1) % outer.length;
    face(outer[i], outer[j], inner[j], inner[i]);
  });
  const balls: { at: Point; r: number; s: number }[] = [];
  if (lids) for (const s of [-1, 1]) {
    const list = s > 0 ? [2, 3, 4, 5, 6] : [-6, -5, -4, -3, -2];
    const outer = [...list.map((c) => id(BELOW, c)), id(EYE, list[4]), ...[...list].reverse().map((c) => id(BROW, c)), id(EYE, list[0])];
    const [open, tilt, size] = f.eyes, cx = 3.22 * mix(1, f.wide, .7), cy = 11.75, deep = 6.85 - .55 * (f.socket - .9) - (f.sunk ?? 0) * .7 + f.brow * .3;
    const across = [-.74, -.38, 0, .38, .74];
    const loop = (half: number, up: number, down: number, ball: number, lift = 0) => outer.map((_, i) => {
      const k = i < 5 ? across[i] : i === 5 ? 1 : i < 11 ? across[10 - i] : -1;
      const dx = k * half, arch = Math.max(0, 1 - Math.abs(k) ** 2.3);
      const dy = (i < 5 ? -down : i > 5 && i < 11 ? up : 0) * arch + tilt * k * s * half * .7;
      const z = deep + Math.sqrt(Math.max(.12, ball * ball - dx * dx * .82 - dy * dy)) + lift - .42 * Math.max(0, k * s) ** 2 * half / 1.5;
      return put([s * cx + dx, cy + dy, z], turnAt(s * 3.22 + dx), 11.9 + dy);
    });
    const crease = loop(1.95 * size, 1.12, .95, 1.72 * size, -.02), rim = loop(1.5 * size, .58 * open, .46 * open, 1.43 * size, .02);
    band(outer, crease);
    band(crease, rim);
    // The lid turns in, so the eye sits behind an edge instead of behind a sheet of paper.
    band(rim, loop(1.4 * size, .5 * open, .4 * open, 1.22 * size, -.1));
    balls.push({ at: [s * cx, cy, deep], r: 1.24 * size, s });
  }
  const jaws: { upper: number[]; lower: number[] } = { upper: [], lower: [] };
  if (mouth) {
    const list = [-4, -3, -2, -1, 0, 1, 2, 3, 4], n = list.length;
    const outer = [...list.map((c) => id(LIP, c)), id(MOUTH, 4), ...[...list].reverse().map((c) => id(PHILTRUM, c)), id(MOUTH, -4)];
    const [half, high, low, full] = f.lips, gape = f.gape ?? 0, shift = clay.points[id(PHILTRUM, 0)][0] * .7;
    const across = [-.93, -.7, -.42, -.2, 0, .2, .42, .7, .93];
    // Lips follow the turn of the teeth behind them.
    const lip = (k: number, y: number, out: number): Point => [shift + k * half, y, 9.12 + f.chin[0] * .3 - .135 * (k * half) ** 2 + out];
    const loop = (up: (k: number) => number, down: (k: number) => number, corner: number, out: readonly [number, number], shrink = 1) => outer.map((_, i) => {
      const k = (i < n ? across[i] : i === n ? 1 : i < 2 * n + 1 ? across[2 * n - i] : -1), top = i > n && i < 2 * n + 1;
      const y = i === n || i === 2 * n + 1 ? corner : top ? up(k) : down(k);
      const p = lip(k * shrink, y - (top ? 0 : gape * (i === n || i === 2 * n + 1 ? .5 : 1)), i === n || i === 2 * n + 1 ? -.18 : out[top ? 0 : 1] - (top ? 0 : gape * .3));
      return put(p, turnAt(k * 2.5), clamp(top ? Math.max(5.02, up(k)) : i === n || i === 2 * n + 1 ? 5 : Math.min(4.98, down(k)), 3.2, 6.3));
    });
    const smile = (k: number) => f.smile * Math.abs(k) ** 1.6;
    const bow = (k: number) => 5.05 + high * (.86 - .22 * Math.max(0, 1 - Math.abs(k) / .16) - .84 * Math.abs(k) ** 1.8) + smile(k);
    const under = (k: number) => 4.95 - low * (1 - Math.abs(k) ** 2.2) + smile(k);
    const edge = loop(bow, under, 5 + f.smile, [.2, .12]);
    const plump = loop((k) => mix(5.05, bow(k), .5) + smile(k) * .5, (k) => mix(4.95, under(k), .52) + smile(k) * .5, 5 + f.smile, [.2 + full * .62, .12 + full * .7]);
    const line = loop((k) => 5.05 + smile(k) + gape * .12, (k) => 4.95 + smile(k), 5 + f.smile, [full * .15 - .1, full * .1 - .1], .97);
    band(outer, edge);
    band(edge, plump);
    band(plump, line);
    const upper = line.slice(n + 1, 2 * n + 1).reverse(), lower = line.slice(0, n);
    const strip = (a: readonly number[], b: readonly number[]) => a.forEach((_, i) => { if (i) face(a[i - 1], a[i], b[i], b[i - 1]); });
    if (gape) {
      // A mouth with a roof, a floor and a throat.
      const back = loop(() => 4.9, () => 4.2, 4.6, [-2.6, -2.2], .8), dark = (i: number) => { place.set(i, [180, HIGH[0]]); return i; };
      back.forEach(dark);
      // The gums start a fresh edge, so that the paint of the lips does not run down the throat.
      band(line.map((i) => dark(clay.spot(...clay.points[i]))), back);
      strip(back.slice(0, n), back.slice(n + 1, 2 * n + 1).reverse());
      face(back[2 * n + 1], back[0], back[2 * n]);
      face(back[n - 1], back[n], back[n + 1]);
      jaws.upper = upper;
      jaws.lower = lower;
    } else strip(lower, upper);
  }
  if (ears) for (const s of [-1, 1]) {
    if (hide?.(s * 95, 10.8)) continue;
    const side = Math.abs(bone(f, TIP + 1, 92)[0]);
    const rim = [[-.3, -2.3], [.5, -2.6], [1.4, -1.5], [1.9, .3], [1.8, 1.7], [.9, 2.7], [-.3, 2.4], [-.6, .6]] as const;
    const ring = (scale: number, out: (i: number) => number) => rim.map(([back, up], i) =>
      put([s * (side + out(i)), 10.9 + up * scale, -1.5 - back * scale], s * clamp(92 + back * scale * 7, 60, 125), 10.4 + up * scale * .8));
    const wing = [.15, .35, .8, 1.25, 1.25, .85, .4, .15];
    const root = ring(.82, () => -.5), out = ring(1, (i) => wing[i]), fold = ring(.76, (i) => wing[i] * .92 + .12), cup = ring(.44, () => .12);
    const join = (a: readonly number[], b: readonly number[]) => a.forEach((_, i) => {
      const j = (i + 1) % a.length;
      // The rim runs from the lobe up the back, which is clockwise from outside on the left.
      if (s > 0) face(a[i], a[j], b[j], b[i]); else face(a[j], a[i], b[i], b[j]);
    });
    join(root, out);
    join(out, fold);
    join(fold, cup);
    for (let i = 1; i < cup.length - 1; i++) if (s > 0) face(cup[0], cup[i], cup[i + 1]); else face(cup[0], cup[i + 1], cup[i]);
  }
  const place3 = seat(f);
  clay.bend(place3);
  return { clay, balls: balls.map((b) => ({ ...b, at: place3(...b.at), r: b.r * f.size })), jaws };
}

export interface Coat {
  thick: (turn: number, height: number) => number;
  columns?: readonly number[]; rows?: readonly number[]; crown?: boolean;
  hide?: (turn: number, height: number) => boolean;
}
/** Hair or a beard: the skin again, further out by `thick`. Where that is below zero there is none. */
export function over(f: Face, wrap: Wrap, { thick, columns: half = TURN.map((_, i) => i), rows = CUTS.map((_, i) => i).slice(3), crown = false, hide }: Coat) {
  const clay = new Clay(), to = seat(f), columns = [...half.filter((c) => c && c < LAST).map((c) => -c).reverse(), ...half];
  const grid = rows.map((r) => columns.map((c) => {
    const turn = turnOf(c), height = heightAt(r), [x, y, z] = bone(f, r, turn), t = thick(turn, height);
    const d = Math.hypot(x, z + .5) || 1, up = clamp((y - 12) / 11) ** 1.5;
    return { id: clay.spot(...to(x + x / d * t * (1 - up * .6), y + up * t, z + (z + .5) / d * t * (1 - up * .6))), turn, height, t };
  }));
  const ink = (p: { turn: number; height: number }, left: boolean) => wrap(left && p.turn > 90 ? p.turn - 360 : p.turn, p.height);
  const thin = (list: readonly { turn: number; height: number; t: number }[]) => list.every((p) => p.t < 0) || !!hide && list.every((p) => hide(p.turn, p.height));
  for (let j = 1; j < rows.length; j++) for (let k = 0; k < columns.length; k++) {
    const n = (k + 1) % columns.length, q = [grid[j - 1][k], grid[j - 1][n], grid[j][n], grid[j][k]], left = q.some((p) => p.turn < -90);
    if (thin(q)) continue;
    const [a, b, c, d] = q.map((p) => ink(p, left));
    clay.quad(q[0].id, q[1].id, q[2].id, q[3].id, a, b, c, d);
  }
  if (crown) {
    const last = grid[grid.length - 1], t = last.reduce((n, p) => n + p.t, 0) / last.length;
    const peak = clay.spot(...to(0, 22.8 + t * .9, -.6));
    last.forEach((p, k) => {
      const n = last[(k + 1) % last.length];
      if (thin([p, n])) return;
      const left = p.turn < -90 || n.turn < -90, a = ink(p, left), b = ink(n, left);
      clay.tri(p.id, n.id, peak, a, b, [(a[0] + b[0]) / 2, a[1] - 6]);
    });
  }
  return clay;
}
