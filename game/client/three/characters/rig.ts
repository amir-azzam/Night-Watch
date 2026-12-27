import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Clay } from './anatomy';

// Centimetres in the joint's frame. Forward is +z, the character's right is -x.
// Positions are joint-local, so the inverse bind matrices are identities.
export const joints = ['hips','spine','head','thighL','shinL','bootL','thighR','shinR','bootR',
  'armL','sleeveL','handL','armR','sleeveR','handR','string','tail'] as const;
export type Joint = typeof joints[number];
export type Point = [number,number,number];
export type Section = readonly [height:number, width:number, depth:number, x?:number, z?:number];
/** Where a point of a section lies on the drawings: `across` runs from -1 to 1 toward +x. */
export type Lay = (back:0|1, height:number, across:number) => readonly [px:number, py:number];
/** The drawings and, under them, the weapons, in pixels. */
export const SHEET = {width:1056,height:1024};
export const texel = (px:number,py:number):[number,number] => [px/SHEET.width,1-py/SHEET.height];

export function makeRig() {
  const bones = Object.fromEntries(joints.map(name => {
    const bone = new T.Bone();
    bone.name = name;
    return [name,bone];
  })) as Record<Joint,T.Bone>;
  const skeleton = new T.Skeleton(Object.values(bones), joints.map(() => new T.Matrix4()));
  const pivot = new T.Group();
  pivot.add(...skeleton.bones);
  /** The outermost points of what the joints carry, so a pose can rest on the ground. */
  const hull: Hull = { firm: joints.map(() => []), soft: [] };
  /** Where the last pose stood. */
  return { bones, skeleton, pivot, hull, at: new T.Vector2() };
}
export type Rig = ReturnType<typeof makeRig>;
export interface Hull {
  /** Points that belong to one joint, in its own frame. */
  firm: T.Vector3[][];
  /** Points of a hem or a hose that several joints share. */
  soft: { at: T.Vector3; on: { joint: number; share: number }[] }[];
}

/** The convex outline of what each joint carries, and every point that bends with more than one. */
export function hullOf(g:T.BufferGeometry): Hull {
  const {position,skinIndex,skinWeight} = g.attributes, seen = new Set<string>();
  const cloud = joints.map((): T.Vector3[] => []), soft: Hull['soft'] = [];
  for (let i=0;i<position.count;i++) {
    const at = new T.Vector3().fromBufferAttribute(position,i), j = skinIndex.getX(i), key = `${j},${at.x},${at.y},${at.z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (skinWeight.getX(i) > .999) cloud[j].push(at);
    else soft.push({ at, on: [0,1,2,3].map(c => ({ joint: skinIndex.getComponent(i,c), share: skinWeight.getComponent(i,c) })).filter(o => o.share > 0) });
  }
  return { soft, firm: cloud.map(points => {
    if (points.length < 5) return points;
    const corners = new Set<T.Vector3>();
    for (const face of new ConvexHull().setFromPoints(points).faces) {
      let edge = face.edge;
      do { corners.add(edge.head().point); edge = edge.next; } while (edge !== face.edge);
    }
    return [...corners];
  }) };
}

/** Rings with a waist and a lean, for flames, blades and barrels. */
export function cut(rows: readonly Section[], sides: number, pleat = 0) {
  const pos: number[] = [], index: number[] = [];
  rows.forEach(([y,w,d,x=0,z=0],j) => {
    for (let k=0;k<sides;k++) {
      const a = 2*Math.PI*k/sides, r = 1 + pleat * Math.cos(7*a+.19*j);
      pos.push(x+w*Math.sin(a)*r,y,z+d*Math.cos(a)*r);
      if (!j) continue;
      const here = j*sides+k, next = j*sides+(k+1)%sides;
      index.push(here-sides,next-sides,next,here-sides,next,here);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function tube(a:Point,b:Point,r:number,top=r,n=9) {
  const p = new T.Vector3(...a), q = new T.Vector3(...b);
  const dir = q.clone().sub(p);
  const axis = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize());
  return new T.CylinderGeometry(top,r,dir.length(),n).applyQuaternion(axis).translate(...p.lerp(q,.5).toArray());
}
export const oval = (x:number,y:number,z:number,w:number,h:number,d:number,n=10) =>
  new T.SphereGeometry(1,n,Math.max(3,Math.round(n/1.8))).scale(w,h,d).translate(x,y,z);
export const block = (x:number,y:number,z:number,w:number,h:number,d:number,r=0) =>
  (r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d)).translate(x,y,z);
export const ring = (x:number,y:number,z:number,r:number,s:number,n=16) =>
  new T.TorusGeometry(r,s,5,n).translate(x,y,z);

/** How a surface answers the light. Skin and eyes take no relief from the ink of the drawing. A spur is gel that lights up in a sprint. */
export const KIND = { cloth: 0, skin: 1, eye: 2, spur: 3 } as const;
export interface Finish { color?: number; shine?: number; glow?: number; print?: number; kind?: keyof typeof KIND; cavity?: number }

export class Tailor {
  private parts:T.BufferGeometry[] = [];

  put(bone:Joint, g:T.BufferGeometry, color:number, shine=0, glow=0, fabric=0, kind:keyof typeof KIND='cloth') {
    const piece = g.index ? g.toNonIndexed() : g;
    const n = piece.attributes.position.count, dye = new T.Color(color);
    const colors = new Float32Array(n*3), surface = new Float32Array(n*4);
    const weights = new Float32Array(n*4), indices = new Uint16Array(n*4);
    const id = joints.indexOf(bone);
    for(let i=0;i<n;i++) {
      dye.toArray(colors,i*3);
      surface.set([fabric,shine,glow,KIND[kind]],i*4);
      indices[i*4]=id; weights[i*4]=1;
    }
    piece.setAttribute('color',new T.BufferAttribute(colors,3));
    piece.setAttribute('surface',new T.BufferAttribute(surface,4));
    piece.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
    piece.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    if(!piece.attributes.shade) piece.setAttribute('shade',new T.BufferAttribute(new Float32Array(n).fill(1),1));
    this.parts.push(piece);
    return piece;
  }

  /** A sculpted piece. Its places on the drawing are in pixels until here. */
  wear(bone:Joint, clay:Clay, {color=0xffffff,shine=.06,glow=0,print=1,kind='cloth',cavity=1}:Finish={}) {
    const g = clay.solid(cavity), uv = g.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,...texel(uv.getX(i),uv.getY(i)));
    return this.put(bone,g,color,shine,glow,print,kind);
  }

  /** A piece of gear that carries its own part of the drawing. `lay` turns a point of it into pixels. */
  print(bone:Joint, g:T.BufferGeometry, lay:(x:number,y:number,z:number)=>readonly [number,number], shine=.2, glow=0) {
    const piece = this.put(bone,g,0x77726c,shine,glow,1);
    const {position,uv} = piece.attributes;
    for(let i=0;i<position.count;i++) uv.setXY(i,...texel(...lay(position.getX(i),position.getY(i),position.getZ(i))));
    return piece;
  }

  /** The big pieces come first. `userData.bulk` is where the studs, straps and curls start. */
  finish() {
    const bulky = (p:T.BufferGeometry) => { p.computeBoundingSphere(); return p.boundingSphere!.radius>7; };
    const big = this.parts.filter(bulky), small = this.parts.filter(p=>!big.includes(p));
    const g = mergeGeometries([...big,...small],false)!;
    g.userData.bulk = big.reduce((n,p)=>n+p.attributes.position.count,0);
    this.parts.forEach(p=>p.dispose());
    this.parts.length=0;
    return g;
  }
}
