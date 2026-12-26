import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Centimetres in the joint's frame. Forward is +z, the character's right is -x.
// Positions are joint-local, so the inverse bind matrices are identities.
export const joints = ['hips','spine','head','thighL','shinL','bootL','thighR','shinR','bootR',
  'armL','sleeveL','handL','armR','sleeveR','handR','string','tail'] as const;
export type Joint = typeof joints[number];
export type Point = [number,number,number];
export type Section = [height:number, width:number, depth:number, v?:number, halfU?:number, x?:number, z?:number];
export type Panel = [front:number, back:number, amount?:number];
/** Where a point of a section lies on the drawings: `across` runs from -1 to 1 toward +x. */
export type Lay = (back:0|1, height:number, across:number) => readonly [px:number, py:number];
/** The drawings and, under them, the weapons, in pixels. */
export const SHEET = {width:1056,height:1024};
const texel = (px:number,py:number):[number,number] => [px/SHEET.width,1-py/SHEET.height];

export function makeRig() {
  const bones = Object.fromEntries(joints.map(name => {
    const bone = new T.Bone();
    bone.name = name;
    return [name,bone];
  })) as Record<Joint,T.Bone>;
  const skeleton = new T.Skeleton(Object.values(bones), joints.map(() => new T.Matrix4()));
  const pivot = new T.Group();
  pivot.add(...skeleton.bones);
  /** The outermost points of what each joint carries, so a pose can rest on the ground. */
  const hull: T.Vector3[][] = joints.map(() => []);
  return { bones, skeleton, pivot, hull };
}
export type Rig = ReturnType<typeof makeRig>;

const compass: T.Vector3[] = [];
for (const x of [-1,0,1]) for (const y of [-1,0,1]) for (const z of [-1,0,1]) if (x||y||z) compass.push(new T.Vector3(x,y,z));
export function hullOf(g:T.BufferGeometry): T.Vector3[][] {
  const {position,skinIndex} = g.attributes, v = new T.Vector3();
  const reach = joints.map(() => compass.map(() => -Infinity));
  const found: T.Vector3[][] = joints.map(() => compass.map(() => new T.Vector3()));
  for (let i=0;i<position.count;i++) {
    const j = skinIndex.getX(i);
    v.fromBufferAttribute(position,i);
    compass.forEach((way,k) => {
      const d = v.dot(way);
      if (d > reach[j][k]) { reach[j][k] = d; found[j][k].copy(v); }
    });
  }
  return found.map((points,j) => reach[j][0] === -Infinity ? [] : [...new Map(points.map(q => [q.toArray().join(),q])).values()]);
}

// Contour rings describe tailored cross sections, from bottom to top. Each
// half has its own seam and samples the matching drawing in the texture.
export function cut(rows: Section[], sides: number, panel?: Panel|Lay, pleat = 0, fall = 0) {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const half = sides/2;
  for (const back of [0,1] as const) {
    const start = pos.length/3;
    rows.forEach(([y,w,d,v=0,u=0,x=0,z=0],j) => {
      for (let k=0;k<=half;k++) {
        const a = Math.PI * (k/half - .5 + back);
        const dx = Math.sin(a), dz = Math.cos(a);
        const r = 1 + pleat * (Math.cos(7*a+.19*j) + .45*Math.sin(11*a-.6*j));
        pos.push(x+w*dx*r,y-fall*Math.abs(dz)**3*Math.max(0,1-j/3),z+d*dz*r);
        // The figures were cut out of the full sheet 84 pixels from its top.
        uv.push(...(!panel ? [0,0] : typeof panel==='function' ? texel(...panel(back,y,dx)) : texel(panel[back]+(back?-dx:dx)*u,v-84)));
        if (k && j) {
          const at = start+j*(half+1)+k, below = at-half-1;
          index.push(below-1,below,at,below-1,at,at-1);
        }
      }
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  const n = g.attributes.normal, off = rows.length*(half+1);
  for(let j=0;j<rows.length;j++) for(const side of [0,half]){
    const a = j*(half+1)+side, b = a+off+half-2*side;
    const normal = new T.Vector3().fromBufferAttribute(n,a).add(new T.Vector3().fromBufferAttribute(n,b)).normalize();
    for(const i of [a,b]) n.setXYZ(i,normal.x,normal.y,normal.z);
  }
  return g;
}

export function tube(a:Point,b:Point,r:number,top=r,n=9) {
  const p = new T.Vector3(...a), q = new T.Vector3(...b);
  const dir = q.clone().sub(p);
  const axis = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize());
  return new T.CylinderGeometry(top,r,dir.length(),n).applyQuaternion(axis).translate(...p.lerp(q,.5).toArray());
}
export const oval = (x:number,y:number,z:number,w:number,h:number,d:number,n=10) =>
  new T.SphereGeometry(1,n,Math.max(4,Math.round(n/1.6))).scale(w,h,d).translate(x,y,z);
export const block = (x:number,y:number,z:number,w:number,h:number,d:number,r=0) =>
  (r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d)).translate(x,y,z);
export const ring = (x:number,y:number,z:number,r:number,s:number,n=16) =>
  new T.TorusGeometry(r,s,5,n).translate(x,y,z);

export class Tailor {
  private parts:T.BufferGeometry[] = [];

  put(bone:Joint, g:T.BufferGeometry, color:number, shine=0, glow=0, fabric=0) {
    const piece = g.index ? g.toNonIndexed() : g;
    const n = piece.attributes.position.count, dye = new T.Color(color);
    const colors = new Float32Array(n*3), surface = new Float32Array(n*3);
    const weights = new Float32Array(n*4), indices = new Uint16Array(n*4);
    const id = joints.indexOf(bone);
    for(let i=0;i<n;i++) {
      dye.toArray(colors,i*3);
      surface[i*3]=fabric; surface[i*3+1]=shine; surface[i*3+2]=glow;
      indices[i*4]=id; weights[i*4]=1;
    }
    piece.setAttribute('color',new T.BufferAttribute(colors,3));
    piece.setAttribute('surface',new T.BufferAttribute(surface,3));
    piece.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
    piece.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    this.parts.push(piece);
    return piece;
  }

  cloth(bone:Joint, color:number, panel:Panel|Lay, rows:Section[], pleat=.018, shine=.06, fall=0, fabric?:number) {
    return this.put(bone,cut(rows,20,panel,pleat,fall),color,shine,0,fabric ?? (typeof panel==='function'?1:panel[2] ?? 1));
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
