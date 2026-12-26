import * as T from 'three';
import type { EnemyTypeId } from '../../../shared/types';
import { BURST, RUSH, SLAM, SPIT } from '../../../shared/data/enemies';
import { smooth } from './motion';
import { limb, point } from './pose';
import { block, cut, makeRig, oval, Tailor, tube, type Joint, type Rig } from './rig';

export type Walker = Exclude<EnemyTypeId,'nest'|'pod'|'hive_mother'>;
const clothes = {
  gown:[0x889898,0x867765], vest:[0xb37330,0x3f4448], coat:[0x584b41,0x394250],
  jogger:[0x4e5763,0x303137], barefoot:[0x897f77,0x87786e], office:[0x96918a,0x343337],
  overalls:[0x49464a,0x393639], joined:[0x655653,0x433838],
};
export type Variant = keyof typeof clothes;
const gel=0xc9736b, hot=0xff5a4a, skin=0x9a8779, bone=0xc9b59e, blood=0x662832;
const black=0x221c1c;
const lump=(x:number,y:number,z:number,r:number) => new T.IcosahedronGeometry(r).translate(x,y,z);

export function infected(look:Variant) {
  const t=new Tailor();
  const [shirt,pants]=clothes[look];
  const large=look==='joined', gas=look==='overalls', runner=look==='jogger'||look==='barefoot';
  const bare=look==='gown'||look==='barefoot';
  const w=large?1.62:gas?1.57:runner?.86:1;
  const thick=large?1.62:runner?.83:1;
  function add(j:Joint,g:T.BufferGeometry,c:number,glow=0) {
    t.put(j,g,c,0,glow,c===shirt||c===pants?1:0);
  }
  function wound(j:Joint,x:number,y:number,z:number,r:number) {
    add(j,lump(x,y,z,r).scale(1,1,.92),blood);
    add(j,lump(x+.13*r,y+.3*r,z+.24*r,r*.88),gel,.22);
    add(j,lump(x-.31*r,y+.21*r,z+.88*r,r*.4),hot,.72);
  }
  const depth=gas?1.75:large?1.38:1;
  add('spine',cut([[-9,16,11],[0,17,12],[9,16,12],[14,15,11],[22,16,11],[34,19,13],[41,20,12],[48,16,10],[51,6,6]],10,undefined,.05).scale(w,1,depth),shirt);
  add('hips',cut([[-10,13,8],[0,17,12],[5,16,12]],8).scale(w,1,1),pants);
  add('spine',tube([0,44,0],[0,61,4],7,5,6),skin);
  const skull=()=>cut([[-3,3,5,0,0,0,3],[0,6,8,0,0,0,2],[6,8.5,10],[10,9.5,11],
    [17,9,11],[21,7,9],[24,.1,.1]],10,undefined,.027);
  add('head',skull(),skin);
  for(const s of [-1,1]){
    add('head',oval(s*3.8,9,9.6,3.7,2.5,1.5,5),0x382326);
    add('head',lump(s*3.8,9,10.8,1.05),hot,.32);
  }
  add('head',block(0,2.8,10,9,3.8,2).rotateZ(-.1),0x351619);
  add('head',block(0,4,11,6,1,1),bone);
  add('head',lump(.3,6.6,10.3,1.8),skin);
  if(['coat','jogger','office','gown'].includes(look)) add('head',cut([[9,9,9],[14,10,11],[20,9,10],[24,6,7],[25,.1,.1]],8,undefined,.08).translate(0,0,-2),look==='gown'?0x514947:black);
  for(const side of ['L','R'] as const){
    const s=side==='L'?1:-1;
    const bareArm=runner||large||gas;
    add(`arm${side}`,cut([[-34,5,5],[-24,6,6],[-13,7,7],[-4,8,8],[2,7,7],[6,.1,.1]],6,undefined,.05).scale(thick,1,thick),bareArm?skin:look==='vest'?0x4e5154:shirt);
    add(`sleeve${side}`,cut([[-31,3,4],[-24,4,4],[-10,6.3,6],[0,5.7,6],[3,3,4]],6).scale(thick,1,thick),look==='coat'?shirt:skin);
    add(`hand${side}`,oval(0,-3,1,4.6*thick,7,3.3*thick,5),skin);
    add(`hand${side}`,tube([s*2,-6,1],[s*2,-12,4],2.6,1,4),blood);
    add(`thigh${side}`,cut([[-46,6,6],[-39,6.8,7],[-24,8.3,9],[-8,10,11],[4,9,10]],8,undefined,.05).scale(thick,1,thick),pants);
    add(`shin${side}`,cut([[-42,4.6,5],[-32,4.7,5],[-22,6.5,7],[-13,7,7.6],[0,6.6,7],[3,5,5]],6,undefined,.04).scale(thick,1,thick),runner||bare?skin:pants);
    add(`boot${side}`,cut([[-9,6,12],[-6,6.5,13],[0,6,11],[5,4.6,6,0,0,0,-4]],6).translate(0,0,4),bare?0x756359:black);
    if(runner){
      add(`shin${side}`,tube([s*4,-3,3],[s*3,-35,4],3.4,1.7,5),gel,.51);
      add(`thigh${side}`,tube([s*7,-7,5],[s*5,-41,2],3.5,2,5),hot,.43);
      wound(`shin${side}`,s*4,-12,3,5);
    }
    if(large){
      add('spine',skull().rotateZ(s*-.45).translate(s*18,41,-9),s>0?skin:bone);
      add('spine',tube([s*22,29,-7],[s*40,14,-16],9,6,6),skin);
      add('spine',tube([s*40,14,-16],[s*44,-10,2],6,4,6),skin);
      add('spine',oval(s*44,-11,3,5,9,6,6),skin);
      wound('spine',s*21,32,9,10);
      add('spine',tube([s*13,45,12],[s*3,8,17],3.3,1.6,6),gel,.39);
    }
  }
  if(bare || look==='coat'){
    const skirt=cut([[-28,22,15],[-21,21,15],[-5,18,13],[6,17,12]],10,undefined,.069);
    const p=skirt.attributes.position;
    for(let i=0;i<p.count;i++) if(p.getY(i)<-27) p.setY(i,-28+Math.sin(p.getX(i)*8)*6);
    add('hips',skirt,shirt);
  }
  if(look==='vest') {
    for(const y of [9,21]) add('spine',tube([0,y,0],[0,y+4,0],18,18.2,10).scale(1,1,.73),0xc7bd9f);
    add('spine',block(0,23,12,3,41,2),black);
  }
  if(look==='office') {
    add('spine',block(0,26,13,5,36,2).rotateZ(.14),0x4d2527);
    add('tail',oval(0,0,0,12,14,13,8),gel,.12);
    wound('tail',-4,-2,9,6);
    wound('spine',6,14,11,7);
  } else if(gas) {
    add('spine',oval(0,19,10,32,35,30,10),0xaa7666);
    add('spine',oval(0,17,19,25,26,24,8),gel,.19);
    for(const s of [-1,1]) {
      wound('spine',13*s,21+s*8,37,7);
      add('spine',tube([s*15,49,7],[s*25,2,30],3,3,5),shirt);
    }
  } else if(large) {
    for(let i=0;i<5;i++){
      const x=-18+i*9,y=12+(i%3)*7;
      add('spine',tube([x*.5,42,16],[x,y,19],.85,.85,4),black);
      add('spine',block(x,y,19,6,9,1).rotateZ(Math.sin(i)*.18),0xe9e5d7,.13);
    }
  } else if(!runner) wound('spine',look==='vest'?-15:14,42,6,9);
  const g=t.finish();
  const {skinIndex,surface}=g.attributes;
  const rig=new T.BufferAttribute(new Float32Array(3*skinIndex.count),3);
  for(let i=0;i<rig.count;i++) rig.setXYZ(i,skinIndex.getX(i),surface.getX(i),surface.getZ(i));
  for(const name of ['skinIndex','skinWeight','uv','surface']) g.deleteAttribute(name);
  g.setAttribute('rig',rig);
  return g;
}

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
