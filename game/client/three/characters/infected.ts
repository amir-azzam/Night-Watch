import * as T from 'three';
import type { EnemyTypeId } from '../../../shared/types';
import { BURST, RUSH, SLAM, SPIT } from '../../../shared/data/enemies';
import { smooth } from './motion';
import { limb, point } from './pose';
import { block, cut, makeRig, oval, SHEET, Tailor, tube, type Joint, type Lay, type Point, type Rig, type Section } from './rig';

export type Walker = Exclude<EnemyTypeId,'nest'|'pod'|'hive_mother'>;
/** The squares of infected.webp, four to a row. tools/blender/characters/infected.mjs paints them. */
const looks = ['gown','vest','coat','jogger','barefoot','office','overalls','joined'] as const;
export type Variant = typeof looks[number];
const patches = {
  torso:[0,0,176,224,176], face:[352,0,80,96,80], arm:[352,96,80,128,0], fore:[432,96,80,128,0],
  leg:[0,224,128,288,128], skirt:[256,224,128,144,128], hand:[256,368,64,64,0], foot:[320,368,64,96,0], bare:[384,368,128,144,0],
} as const;
type Patch = keyof typeof patches;
const gel=0xc9736b, hot=0xff5a4a, bone=0xc9b59e, blood=0x5c1f26, black=0x1c1716;

// A wet lump: a ball pushed out of shape, but with round normals, so it never shows an edge.
function blob(x:number,y:number,z:number,r:number,wide=1,tall=1,deep=1,fine=1) {
  const g=new T.IcosahedronGeometry(1,fine), {position:p,normal:n}=g.attributes, v=new T.Vector3();
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i);
    n.setXYZ(i,v.x/wide,v.y/tall,v.z/deep);
    const swell=1+.16*Math.sin(v.x*3.1+x)*Math.cos(v.y*2.7+y)+.09*Math.sin(v.z*5.3+r+v.x*2);
    p.setXYZ(i,x+v.x*r*wide*swell,y+v.y*r*tall*swell,z+v.z*r*deep*swell);
  }
  g.normalizeNormals();
  return g;
}

/** A tapered piece with open ends. There are 200 of these people, so nothing hidden is modelled. */
const stalk=(a:Point,b:Point,r:number,tip:number,n=4)=>{
  const p=new T.Vector3(...a), q=new T.Vector3(...b), dir=q.clone().sub(p);
  return new T.CylinderGeometry(tip,r,dir.length(),n,1,true)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())).translate(...p.lerp(q,.5).toArray());
};

/** `far` is the same person with fewer sides and no fingers, for the back of the crowd and for corpses. */
export function infected(look:Variant,far=false) {
  const t=new Tailor(), cell=looks.indexOf(look);
  const large=look==='joined', gas=look==='overalls', runner=look==='jogger'||look==='barefoot';
  const bare=look==='gown'||look==='barefoot';
  const w=large?1.5:gas?1.5:runner?.88:1;
  const thick=large?1.5:gas?.92:runner?.84:1;
  const at=(px:number,py:number)=>[(cell%4*512+px)/2048*SHEET.width,((cell>>2)*512+py)/1024*SHEET.height] as const;
  /** Lay one painted patch over a piece, from its top to its bottom. */
  function lay(patch:Patch,top:number,bottom:number):Lay {
    const [x,y,wide,tall,back]=patches[patch];
    return (view,height,across)=>at(x+(view?back:0)+wide*(.5+(view?-across:across)*.485),y+2+(tall-4)*Math.min(1,Math.max(0,(top-height)/(top-bottom))));
  }
  const wear=(j:Joint,patch:Patch,g:Section[],sides:number,top:number,bottom:number,pleat=0)=>{
    const rows=far?g.filter((_,i)=>i===g.length-1||i%2===0):g;
    return t.put(j,cut(rows,far?Math.max(6,sides-2):sides,lay(patch,top,bottom),pleat),0xffffff,0,0,1);
  };
  const add=(j:Joint,g:T.BufferGeometry,c:number,glow=0)=>t.put(j,g,c,0,glow,0);
  /** Skin over a piece that has no seam of its own. */
  function flesh(j:Joint,g:T.BufferGeometry,patch:'hand'|'foot'|'bare'='hand',glow=0) {
    const piece=t.put(j,g,0xffffff,0,glow,1), {position:p,uv}=piece.attributes;
    piece.computeBoundingBox();
    const {min,max}=piece.boundingBox!, [x,y,wide,tall]=patches[patch];
    for(let i=0;i<p.count;i++) {
      const [px,py]=at(x+3+(wide-6)*(p.getX(i)-min.x)/(max.x-min.x),y+3+(tall-6)*(max.y-p.getY(i))/(max.y-min.y));
      uv.setXY(i,px/SHEET.width,1-py/SHEET.height);
    }
    return piece;
  }
  const scaled=(rows:Section[],wide:number,deep=wide):Section[]=>rows.map(([y,a,b,v,u,x=0,z=0])=>[y,a*wide,b*deep,v,u,x*wide,z*deep]);
  // Gel that has grown out of a bite: one large lump, small ones around it and threads into the skin.
  function growth(j:Joint,x:number,y:number,z:number,r:number,side=1) {
    if(far) { add(j,oval(x,y,z,r*1.05,r*1.05,r*.95,6),gel,.36); return; }
    add(j,oval(x,y,z-r*.3,r*1.14,r*1.14,r*.8,7),blood);
    add(j,blob(x,y+r*.1,z+r*.08,r*.84),gel,.3);
    add(j,oval(x+side*r*.62,y-r*.55,z+r*.1,r*.46,r*.42,r*.46,6),gel,.42);
    add(j,oval(x-side*r*.55,y+r*.62,z+r*.05,r*.36,r*.36,r*.36,5),hot,.6);
    for(const [dx,dy] of [[1.5,-1.4],[-1.5,-1],[.5,-2]] as const)
      add(j,stalk([x+dx*r*.4,y+dy*r*.4,z],[x+dx*r,y+dy*r,z-r*.42],r*.2,.15),gel,.3);
  }

  const depth=gas?1.55:large?1.3:1;
  wear('spine','torso',scaled([[-9,16,11],[2,17,12],[14,16,11.6],[24,17.6,11.6],[34,20,12.6],[41,20.4,11.6],[46,17,10.4],[52,7,7]],w,depth),10,51,-9,.03);
  wear('hips','skirt',scaled([[-11,12,8.4],[-4,17,11.4],[2,17.6,12],[7,16.4,11.6]],w,w*.94),10,7,-14);
  flesh('spine',stalk([0,44,0],[0,62,5],8*(large?1.3:1),5.4,7));
  const skull:Section[]=[[-4,3.4,4.6,0,0,0,4.4],[-1,5.8,7,0,0,0,3.4],[3,7.6,9.2,0,0,0,1.6],[8,9,10.6,0,0,0,.4],[13,9.4,11.2],[18,8.6,10.8,0,0,0,-.6],[21.6,6.6,8.6,0,0,0,-1],[24,3.4,4.4,0,0,0,-1],[24.8,.2,.2,0,0,0,-1]];
  wear('head','face',skull,10,24,-4);
  t.print('head',oval(0,7.4,11.2,1.5,2.6,1.7,6),(x,y)=>at(392+x*3.8,2+(24-y)*3.3));
  for(const s of [-1,1]) {
    if(!far) flesh('head',oval(9.2*s,8,-.4,1.2,2.8,1.9,5));
    add('head',oval(s*3.8,9.6,9.9,1.15,1.05,.9,4),hot,1.1);
  }
  if(['coat','jogger','office','gown'].includes(look))
    for(let i=0;i<7;i++) add('head',stalk([Math.sin(i*2.4)*5,22,-2+Math.cos(i*2.4)*5],[Math.sin(i*2.4)*11,15+4*Math.cos(i*3),-4+Math.cos(i*2.4)*11],2.6,.3,4),look==='coat'?0x3e3229:look==='office'?0x30281f:0x241d1a);
  for(const side of ['L','R'] as const){
    const s=side==='L'?1:-1;
    const big=large?1.18:1;
    wear(`arm${side}`,'arm',scaled([[-34,5,5.2],[-24,6.4,6.6],[-13,7.4,7.6],[-4,8.6,8.6],[2,7.8,7.8],[6,.3,.3]],thick),large?8:6,6,-34,.03);
    // One forearm is torn thin, and on the brute both are heavier than the arms above them.
    const wasted=look==='vest'&&s<0||look==='office'&&s>0?.78:big;
    wear(`sleeve${side}`,'fore',scaled([[-31,3.7,3.9],[-24,4.8,4.8],[-12,6.9,6.9],[-3,6.7,6.9],[4,4,4]],thick*wasted*big),large?8:6,4,-31);
    const grip=thick*big;
    flesh(`hand${side}`,oval(0,-3.4,.6,4.4*grip,5.4*grip,2.8*grip,6));
    if(far) flesh(`hand${side}`,stalk([0,-6*grip,1.4*grip],[0,-15*grip,3*grip],4*grip,2*grip));
    else for(let f=0;f<4;f++) {
      const fx=(f-1.5)*2.3*grip, long=(f===1||f===2?11.4:8.8)*grip;
      flesh(`hand${side}`,stalk([fx,-6.4*grip,1.4*grip],[fx*1.4,-6.4*grip-long,(3+f%2)*grip],1.5*grip,.25));
    }
    if(!far) flesh(`hand${side}`,stalk([-s*3.6*grip,-2,1],[-s*5.8*grip,-9*grip,4*grip],1.6*grip,.4));
    wear(`thigh${side}`,'leg',scaled([[-46,6.2,6.4],[-39,7,7.2],[-24,8.6,9.2],[-9,10.2,11],[4,9,10]],thick),8,4,-90,.03);
    wear(`shin${side}`,'leg',scaled([[-42,4.7,5],[-32,5.2,5.4],[-20,7,7.6],[-10,7.2,7.8],[0,6.9,7.4],[4,5.4,5.6]],thick),large?8:6,46,-42,.02);
    const boot=wear(`boot${side}`,'foot',[[-9,6,12],[-6,6.6,13],[-1,6,11.4,0,0,0,-1.4],[5,5,6.4,0,0,0,-4.4],[9,4.6,5.2,0,0,0,-4.6]],6,9,-9);
    boot.translate(0,0,4).scale(large?1.35:1,1,large?1.2:1);
    if(runner){
      // The gel runs from hip to ankle along the front of both legs, in lumps that thin to threads.
      const run:[number,number,number,number][]=[[5.2,-8,7.8,2.9],[4.2,-21,8,3.5],[2.7,-35,6.5,2.9]];
      for(const [x,y,z,r] of run) add(`thigh${side}`,oval(s*x,y,z-.6,r,r*2.7,r*.8,5),y<-30?hot:gel,.24);
      for(const [x,y,z,r] of [[1.6,-4,6.2,2.9],[2.3,-17,6.3,2.7]] as const) add(`shin${side}`,oval(s*x,y,z-.4,r,r*2.8,r*.8,5),gel,.24);
      add(`shin${side}`,stalk([s*2.4,-22,6],[s*1.6,-38,4.2],1.9,.6,5),hot,.32);
    }
  }
  const tatter=(long:number,wide:number,sides=14)=>{
    const rows:Section[]=[[-long,wide,wide*.72],[-long*.72,wide*.97,wide*.7],[-long*.3,wide*.87,wide*.68],[4,17.4,12.4]];
    const cloth=wear('hips','skirt',rows,sides,5,-long,.07), {position:p}=cloth.attributes;
    for(let i=0;i<p.count;i++) if(p.getY(i)<-long+1) p.setY(i,-long+Math.abs(Math.sin(p.getX(i)*1.9+p.getZ(i)))*long*.38);
  };
  if(look==='gown') tatter(44,22);
  if(look==='barefoot') tatter(27,18.6,12);
  if(look==='coat') tatter(47,23);
  if(look==='office') tatter(13,18.6,12);
  if(look==='gown') growth('spine',14,43,8,8.4);
  if(look==='vest') growth('spine',-14.5,44,7,8.2,-1);
  if(look==='coat') growth('spine',14.5,42,9,8);
  if(look==='jogger') add('spine',blob(-8,17,11,4,1,1.2,.6),gel,.3);
  if(look==='office') {
    // The sac swells on its own joint before a spit.
    add('tail',oval(0,-1,1,12.4,13.8,11.7,10),0xb98472,.16);
    for(const [x,y,r] of [[-7,5,3.6],[6,-6,4.2],[2,8,2.8]] as const) add('tail',oval(x,y,9,r,r,r,6),gel,.42);
    for(const s of both) add('tail',stalk([s*7,7,2],[s*13,-15,-3],1.9,.4,5),gel,.34);
    add('spine',blob(3,13,9,9,1.2,1,.7),gel,.28);
  } else if(gas) {
    // A belly stretched until it lets the light through.
    const belly=blob(0,17,11,28,1.12,1.16,1.02,2);
    flesh('spine',belly,'bare',.16);
    for(const [x,y,z,r] of [[-13,23,35,6.4],[11,9,37,7.6],[4,31,33,4.6],[-6,3,36,4.4]] as const) add('spine',blob(x,y,z,r,1,1,.62),gel,.5);
    for(const s of both) {
      const strap=[[s*14,50,4],[s*20,37,30],[s*21,14,40],[s*17,-8,31]] as Point[];
      for(let i=0;i<3;i++) add('spine',stalk(strap[i],strap[i+1],2.6,2.6,5),0x33455c);
    }
  } else if(large) {
    // Two people grown together. The second hangs off the right shoulder, the third looks behind.
    const lean=(g:T.BufferGeometry)=>g.rotateX(.24).rotateZ(.62).translate(-25,17,10);
    const other=wear('spine','torso',scaled([[-16,11,9],[-4,14,11],[9,15.4,12],[22,17,12],[32,17,11],[38,11,9],[41,6,6]],1.06),10,41,-16,.03);
    lean(other);
    lean(wear('spine','face',scaled(skull,1.12),10,24,-4).rotateX(.3).translate(0,42,5));
    for(const s of both) lean(add('spine',oval(s*4.2,10.4,11.4,1.3,1.1,1,6),hot,1.1).rotateX(.3).translate(0,42,5));
    wear('spine','face',scaled(skull,1.06),10,24,-4).rotateY(2.7).rotateX(-.5).translate(15,49,-15);
    // Its own two arms dangle from the ribs.
    for(const [x,y,z,hx,hy] of [[-41,26,14,-54,-22],[-13,6,24,-8,-34]] as const) {
      const elbow:Point=[(x+hx)/2-7,(y+hy)/2+4,z+7];
      flesh('spine',stalk([x,y,z],elbow,6.6,5.4,7),'hand');
      flesh('spine',stalk(elbow,[hx,hy,z+13],5.6,3.6,7),'hand');
      flesh('spine',oval(hx,hy-5,z+14,4.4,7,3.4,6));
      for(const f of [-1,0,1]) add('spine',stalk([hx+f*2.4,hy-9,z+15],[hx+f*3.4,hy-17,z+18],1.4,.2,4),blood);
    }
    // A hump over the left shoulder, and gel where the bodies meet.
    flesh('spine',blob(25,40,-8,17,1.05,.92,1,2),'bare');
    for(const [x,y,z,r] of [[-9,37,17,8],[-15,20,24,6.6],[-7,6,20,6],[28,48,2,6.4],[20,52,-6,4.6]] as const) add('spine',blob(x,y,z,r),gel,.4);
    for(const [a,z] of [[42,12],[30,17],[16,20],[4,19]] as const) add('spine',stalk([-3,a,z],[-20,a-7,z+4],2.3,1.7,5),hot,.42);
    for(let i=0;i<5;i++) {
      const x=4+i*6.2,y=16+((i*7)%4)*4.4,z=20.5-Math.abs(i-1)*.9;
      add('spine',stalk([x*.55,45,14],[x,y+6,z],.8,.8,4),0x2c4a63);
      add('spine',block(x,y,z+.6,7.4,10,1).rotateZ(Math.sin(i*2)*.05),0xcfcabb);
      add('spine',block(x-1.4,y+1.8,z+1.2,3,3.6,.5),0x6d5a4e);
      add('spine',block(x,y-2.8,z+1.2,5,1,.5),0x2f8f6b);
    }
  }
  const g=t.finish();
  const {skinIndex,surface}=g.attributes;
  const rig=new T.BufferAttribute(new Float32Array(3*skinIndex.count),3);
  for(let i=0;i<rig.count;i++) rig.setXYZ(i,skinIndex.getX(i),surface.getX(i),surface.getZ(i));
  for(const name of ['skinIndex','skinWeight','surface']) g.deleteAttribute(name);
  g.setAttribute('rig',rig);
  return g;
}
const both=[-1,1];

export const kinds:Record<Walker,{height:number;width:number;bodies:Variant[];walk:'walk'|'run';warn:number}> = {
  shambler:{height:1.62,width:1.06,bodies:['gown','vest','coat'],walk:'walk',warn:.45},
  runner:{height:1.58,width:.93,bodies:['jogger','barefoot'],walk:'run',warn:RUSH.crouch},
  spitter:{height:1.74,width:1.02,bodies:['office'],walk:'walk',warn:SPIT.warn},
  bloater:{height:1.7,width:1.21,bodies:['overalls'],walk:'walk',warn:BURST.swell},
  brute:{height:3.16,width:1.07,bodies:['joined'],walk:'walk',warn:SLAM.warn},
};
export const seconds={idle:2,walk:1,run:.65,attack:.58,windup:.45,hit:.18,die:.64};
export type Clip=keyof typeof seconds;
export const loops = (c:Clip) => c==='idle'||c==='walk'||c==='run'||c==='attack';
export const strideLength = (clip:Clip) => clip==='run'?250:155;

function poseInfected(rig:Rig,type:Walker,clip:Clip,k:number) {
  const {bones:b,pivot}=rig;
  const {spine,hips,head,tail}=b;
  const big=type==='brute', gas=type==='bloater', runner=type==='runner';
  const walk=clip==='run'||clip==='walk', t=k*Math.PI*2;
  const fall=clip==='die'?smooth(k):0;
  const wind=clip==='windup'?smooth(k):0;
  const hit=clip==='hit'?Math.sin(Math.PI*k):0;
  const bite=clip==='attack'?Math.sin(Math.PI*k)**2:0;
  const sway=walk?Math.sin(t):0;
  const stoop=runner?.49:big?.34:gas?-.13:.21;
  const tilt=stoop+.08*Math.sin(t)-hit*.34+wind*(runner?.44:gas?-.1:-.58)+bite*.41;
  hips.position.set(sway*(gas?6:2),91-(walk?4:1)+Math.sin(2*t)*2-17*wind*Number(runner)-fall*6,0);
  spine.position.copy(hips.position);
  spine.rotation.set(tilt*(1-fall),.1*sway+.15*hit,(gas?.15:.07)*Math.sin(t)+.18*fall);
  head.position.copy(point(spine,0,57,5));
  head.rotation.set(.12+tilt*.48-.58*wind,.15*Math.cos(t),type==='shambler'?.35:-.12);
  tail.position.copy(point(spine,0,50,15));
  tail.scale.setScalar(1+wind*.48);
  for(const side of ['L','R'] as const) {
    const s=side==='L'?1:-1;
    const phase=(k+(s>0?.5:0))%1, contact=runner?.28:.43;
    const lift=Math.max(0,(phase-contact)/(1-contact));
    const distance=(lift>0?smooth(lift)-.5:.5-phase/contact)*strideLength(clip)*contact;
    const boot=b[`boot${side}`];
    boot.position.set(s*(big?19:gas?17:12),9.5+(walk?Math.sin(lift*Math.PI)*(runner?32:s===1?13:8):0),walk?distance:s*9);
    boot.position.lerp(new T.Vector3(s*21,s>0?27:8,s>0?9:0),fall);
    boot.rotation.set((walk?Math.sin(lift*Math.PI)*.68:0)+fall*.45,s*.17,s*fall*.56);
    limb(b[`thigh${side}`],b[`shin${side}`],point(hips,s*(big?13:9),0,0),boot.position,new T.Vector3(.16*s,0,1),42);
    const start=point(spine,(big?28:gas?31:19)*s,42,0);
    const reach=runner?13+s*sway*47:gas?16:s>0?50:24;
    const hand=b[`hand${side}`];
    const length=big?38:31;
    const end=new T.Vector3(s*(big?24:gas?12:8),runner?-39:gas?-55:s>0?-20:-46,reach-9*s*sway);
    end.lerp(new T.Vector3(s*5,2,63),bite);
    end.lerp(new T.Vector3(s*19,big?66:-12,runner?-55:big?14:-32),wind);
    end.lerp(new T.Vector3(10*s,-52,s>0?4:16),fall);
    end.lerp(new T.Vector3(s*18,-39,-19),hit);
    hand.position.copy(start).add(end);
    limb(b[`arm${side}`],b[`sleeve${side}`],start,hand.position,new T.Vector3(s*.6,-1,-.6),length);
    hand.quaternion.copy(b[`sleeve${side}`].quaternion);
    b[`arm${side}`].scale.y*=length/32;
    b[`sleeve${side}`].scale.y*=length/31;
  }
  pivot.rotation.set(-1.53*fall,0,fall*(runner?-.46:.28));
  pivot.position.set(0,91-75*fall,0).sub(new T.Vector3(0,91,0).applyQuaternion(pivot.quaternion));
  pivot.updateMatrixWorld(true);
}

interface Range {from:number;frames:number;seconds:number}
export function bake() {
  const rig=makeRig();
  const width=rig.skeleton.bones.length*3;
  const rows:number[]=[];
  const clips={} as Record<Walker,Record<Clip,Range>>;
  for(const type of Object.keys(kinds) as Walker[]) {
    clips[type]={} as Record<Clip,Range>;
    for(const clip of Object.keys(seconds) as Clip[]){
      const duration=clip==='windup'?kinds[type].warn:seconds[clip];
      const frames=Math.ceil(30*duration);
      clips[type][clip]={from:rows.length/(width*4),frames,seconds:duration};
      for(let i=0;i<frames;i++){
        poseInfected(rig,type,clip,i/(loops(clip)?frames:frames-1));
        for(const joint of rig.skeleton.bones){
          const e=joint.matrixWorld.elements;
          rows.push(e[0],e[4],e[8],e[12], e[1],e[5],e[9],e[13], e[2],e[6],e[10],e[14]);
        }
      }
    }
  }
  const texture=new T.DataTexture(new Float32Array(rows),width,rows.length/(4*width),T.RGBAFormat,T.FloatType);
  texture.needsUpdate=true;
  return {texture,clips};
}
