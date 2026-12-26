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
const gel=0xc9736b, bruisedGel=0x7c292b, deepGel=0x5e1e22, hot=0xff5a4a, blood=0x4a181e;
const bile=0xcaf04e, bileDark=0x657428, bileVein=0x4c5820;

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
  // Gel that has grown out of a bite: dark bruised rim, wet crimson tissue and fine tendrils.
  function growth(j:Joint,x:number,y:number,z:number,r:number,side=1) {
    if(far) { add(j,oval(x,y,z,r*.98,r*.98,r*.75,6),bruisedGel,.26); return; }
    add(j,oval(x,y,z-r*.28,r*1.12,r*1.12,r*.65,8),blood);
    add(j,blob(x,y+r*.08,z+r*.04,r*.8,1,1,.68),bruisedGel,.22);
    add(j,oval(x+side*r*.56,y-r*.48,z+r*.06,r*.42,r*.38,r*.34,7),gel,.28);
    add(j,oval(x-side*r*.48,y+r*.54,z+r*.02,r*.32,r*.32,r*.28,6),hot,.36);
    for(const [dx,dy] of [[1.4,-1.3],[-1.4,-.9],[.45,-1.8]] as const)
      add(j,stalk([x+dx*r*.38,y+dy*r*.38,z],[x+dx*r*.95,y+dy*r*.95,z-r*.4],r*.18,.12),bruisedGel,.2);
  }

  const depth=gas?1.55:large?1.3:1;
  const bodySides=large&&!far?12:10;
  wear('spine','torso',scaled([[-9,16,11],[2,17,12],[14,16,11.6],[24,17.6,11.6],[34,20,12.6],[41,20.4,11.6],[46,17,10.4],[52,7,7]],w,depth),bodySides,51,-9,.03);
  wear('hips','skirt',scaled([[-11,12,8.4],[-4,17,11.4],[2,17.6,12],[7,16.4,11.6]],w,w*.94),bodySides,7,-14);
  flesh('spine',stalk([0,44,0],[0,62,5],8*(large?1.3:1),5.4,large&&!far?10:7));
  const skull:Section[]=[[-4,3.4,4.6,0,0,0,4.4],[-1,5.8,7,0,0,0,3.4],[3,7.6,9.2,0,0,0,1.6],[8,9,10.6,0,0,0,.4],[13,9.4,11.2],[18,8.6,10.8,0,0,0,-.6],[21.6,6.6,8.6,0,0,0,-1],[24,3.4,4.4,0,0,0,-1],[24.8,.2,.2,0,0,0,-1]];
  wear('head','face',skull,bodySides,24,-4);
  t.print('head',oval(0,7.4,11.2,1.5,2.6,1.7,6),(x,y)=>at(392+x*3.8,2+(24-y)*3.3));
  for(const s of [-1,1]) {
    if(!far) flesh('head',oval(9.2*s,8,-.4,1.2,2.8,1.9,5));
    add('head',oval(s*3.8,9.6,9.9,1.05,.95,.85,5),hot,.95);
  }
  if(['coat','jogger','office','gown'].includes(look))
    for(let i=0;i<7;i++) add('head',stalk([Math.sin(i*2.4)*5,22,-2+Math.cos(i*2.4)*5],[Math.sin(i*2.4)*11,15+4*Math.cos(i*3),-4+Math.cos(i*2.4)*11],2.6,.3,4),look==='coat'?0x3e3229:look==='office'?0x30281f:0x241d1a);
  const armSides=large&&!far?12:6;
  const legSides=large&&!far?12:8;
  const shinSides=large&&!far?10:6;
  for(const side of ['L','R'] as const){
    const s=side==='L'?1:-1;
    const big=large?1.18:1;
    // Smooth rounded shoulder/bicep profile, 12-sided on brutes so heavy arms never look faceted.
    const armRows:Section[]=large
      ?[[-34,5.4,5.6],[-28,6.2,6.4],[-20,7.3,7.5],[-11,8.3,8.5],[-3,9.0,8.9],[2,8.1,8.0],[5,5.2,5.2],[6.5,.4,.4]]
      :[[-34,5,5.2],[-24,6.4,6.6],[-13,7.4,7.6],[-4,8.6,8.6],[2,7.8,7.8],[6,.3,.3]];
    wear(`arm${side}`,'arm',scaled(armRows,thick),armSides,6,-34,.025);
    // One forearm is torn thin, and on the brute both are heavier than the arms above them.
    const wasted=look==='vest'&&s<0||look==='office'&&s>0?.78:big;
    const foreRows:Section[]=large
      ?[[-31,4.0,4.2],[-25,5.0,5.1],[-17,6.6,6.8],[-9,7.2,7.3],[-2,6.8,7.0],[3,5.0,5.1],[4.5,3.2,3.4]]
      :[[-31,3.7,3.9],[-24,4.8,4.8],[-12,6.9,6.9],[-3,6.7,6.9],[4,4,4]];
    wear(`sleeve${side}`,'fore',scaled(foreRows,thick*wasted*big),armSides,4,-31);
    // Sculpted palm with naturally curled two-segment fingers and tucked thumb (not flat fork paddles).
    const grip=thick*big;
    flesh(`hand${side}`,oval(0,-3.2,.4,4.3*grip,5.0*grip,2.7*grip,7));
    if(far) {
      flesh(`hand${side}`,oval(0,-8.5*grip,2.2*grip,3.8*grip,4.6*grip,2.4*grip,5));
    } else {
      for(let f=0;f<4;f++) {
        const fx=(f-1.5)*2.05*grip;
        const long=(f===1||f===2?5.6:4.5)*grip;
        const knuck:Point=[fx,-6.2*grip,1.3*grip];
        const mid:Point=[fx*1.04,-6.2*grip-long,(3.2+f%2*.3)*grip];
        const tip:Point=[fx*.98,-6.2*grip-long*1.65,(1.6+f%2*.2)*grip];
        flesh(`hand${side}`,stalk(knuck,mid,1.35*grip,1.05*grip,5));
        flesh(`hand${side}`,stalk(mid,tip,1.02*grip,.58*grip,5));
      }
      flesh(`hand${side}`,stalk([-s*3.2*grip,-2.2*grip,1.0*grip],[-s*4.2*grip,-5.8*grip,3.4*grip],1.45*grip,1.1*grip,5));
      flesh(`hand${side}`,stalk([-s*4.2*grip,-5.8*grip,3.4*grip],[-s*2.8*grip,-8.2*grip,3.6*grip],1.08*grip,.65*grip,5));
    }
    wear(`thigh${side}`,'leg',scaled([[-46,6.2,6.4],[-39,7,7.2],[-24,8.6,9.2],[-9,10.2,11],[4,9,10]],thick),legSides,4,-90,.03);
    wear(`shin${side}`,'leg',scaled([[-42,4.7,5],[-32,5.2,5.4],[-20,7,7.6],[-10,7.2,7.8],[0,6.9,7.4],[4,5.4,5.6]],thick),shinSides,46,-42,.02);
    const boot=wear(`boot${side}`,'foot',[[-9,6,12],[-6,6.6,13],[-1,6,11.4,0,0,0,-1.4],[5,5,6.4,0,0,0,-4.4],[9,4.6,5.2,0,0,0,-4.6]],6,9,-9);
    boot.translate(0,0,4).scale(large?1.35:1,1,large?1.2:1);
    if(runner){
      // Shallow organic gel streaks embedded flush into the thigh and shin muscle contours.
      const thighFlush:[number,number,number,number,number][]=[
        [2.2,-11,6.4,2.2,6.8],[1.6,-24,5.7,2.4,7.4],[1.0,-36,4.8,1.9,6.0],
      ];
      for(const [x,y,z,r,h] of thighFlush) add(`thigh${side}`,oval(s*x,y,z,r,h,1.0,6),y<-30?bruisedGel:deepGel,.22);
      const shinFlush:[number,number,number,number,number][]=[
        [.8,-6,4.9,1.9,6.8],[1.1,-18,4.9,1.8,7.2],[.7,-30,4.0,1.4,6.2],
      ];
      for(const [x,y,z,r,h] of shinFlush) add(`shin${side}`,oval(s*x,y,z,r,h,.9,6),y<-22?bruisedGel:deepGel,.24);
      add(`shin${side}`,stalk([s*1.0,-14,5.2],[s*.6,-36,3.7],.75,.32,6),hot,.28);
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
  if(look==='jogger') add('spine',blob(-8,17,10.2,3.8,1,1.15,.5),bruisedGel,.24);
  if(look==='office') {
    // Chartreuse #D7E36A throat sac with wet sheen and organic shader veining (swells before a spit).
    add('tail',blob(0,-1.5,1.2,11.6,1.06,1.18,.96,far?1:2),bile,.025);
    add('tail',blob(0,-7.2,2.6,6.8,1.12,.82,.78,1),0xbadc44,.022);
    add('tail',oval(0,6.5,-2.5,10.2,6.2,7.4,8),0x5a3632,.05);
    if(!far) {
      for(const s of both) {
        add('tail',stalk([s*6.2,6.2,2.0],[s*9.2,-8.5,1.5],.75,.22,5),bileVein,.015);
        add('tail',stalk([s*4.8,3.2,8.0],[s*7.5,-9.5,4.2],.6,.18,5),bileVein,.015);
      }
    }
    add('spine',blob(2.5,13,8.2,7.2,1.12,.92,.4),deepGel,.15);
    add('spine',oval(2.5,13,9.8,4.0,3.4,1.6,6),bileDark,.022);
  } else if(gas) {
    // Weathered mottled bloated belly with subtle embedded bruised gel patches.
    const belly=blob(0,17,10.5,27.5,1.12,1.15,1.0,far?1:2);
    flesh('spine',belly,'bare',.05);
    for(const [x,y,z,r] of [[-12,23,32.5,5.6],[10.5,10,34.2,6.2],[3.5,30.5,30.5,4.0],[-5.5,4,33.2,3.8]] as const)
      add('spine',blob(x,y,z,r,1.15,1.05,.26),deepGel,.14);
    for(const s of both) {
      // Overall straps hug the swollen belly closely.
      const strap=[[s*14,49,5],[s*19,36,27.5],[s*20,16,35.5],[s*16,-5,28]] as Point[];
      for(let i=0;i<3;i++) add('spine',stalk(strap[i],strap[i+1],2.2,2.2,6),0x2b394a);
    }
  } else if(large) {
    // Two bodies fused at the ribs: rounded silhouettes, dark wet bruised tissue seams, weathered ID tags.
    const lean=(g:T.BufferGeometry)=>g.rotateX(.24).rotateZ(.62).translate(-25,17,10);
    const other=wear('spine','torso',scaled([[-16,11,9],[-4,14,11],[9,15.4,12],[22,17,12],[32,17,11],[38,11,9],[41,6,6]],1.06),bodySides,41,-16,.03);
    lean(other);
    lean(wear('spine','face',scaled(skull,1.12),bodySides,24,-4).rotateX(.3).translate(0,42,5));
    for(const s of both) lean(add('spine',oval(s*4.2,10.4,11.4,1.2,1.0,.9,6),hot,.95).rotateX(.3).translate(0,42,5));
    wear('spine','face',scaled(skull,1.06),bodySides,24,-4).rotateY(2.7).rotateX(-.5).translate(15,49,-15);
    // Secondary fused arms with smoother rounded segments and curled hands.
    for(const [x,y,z,hx,hy] of [[-41,26,14,-54,-22],[-13,8,13,-9,-32]] as const) {
      const elbow:Point=[(x+hx)/2-6,(y+hy)/2+4,z+5];
      const seg=far?6:10;
      flesh('spine',oval(x,y,z,6.5,6.5,6.5,7),'hand');
      flesh('spine',stalk([x,y,z],elbow,6.6,5.6,seg),'hand');
      flesh('spine',oval(elbow[0],elbow[1],elbow[2],5.5,5.5,5.5,7),'hand');
      flesh('spine',stalk(elbow,[hx,hy,z+12],5.5,3.8,seg),'hand');
      flesh('spine',oval(hx,hy-4.5,z+13,4.2,5.6,3.0,7),'hand');
      if(!far) for(const f of [-1,0,1]) {
        flesh('spine',stalk([hx+f*2.0,hy-8,z+13.8],[hx+f*2.2,hy-12.5,z+15.4],1.25,.85,5),'hand');
        flesh('spine',stalk([hx+f*2.2,hy-12.5,z+15.4],[hx+f*2.0,hy-15.5,z+14.0],.82,.45,5),'hand');
      }
    }
    // Fused shoulder hump and dark wet bruised gel tissue tucked deeply into the fusion crease.
    flesh('spine',blob(25,40,-8,17,1.05,.92,1,far?1:2),'bare');
    for(const [x,y,z,r] of [[-9,35,12.5,6.8],[-14,20,18.2,5.8],[-7,8,15.5,5.2],[24,45,1.0,5.2],[18,49,-5.0,4.0]] as const)
      add('spine',blob(x,y,z,r,1.15,.95,.38),deepGel,.14);
    for(const [x,y,z,r] of [[-11,28,15.8,3.8],[-10,14,17.2,3.4]] as const)
      add('spine',blob(x,y,z,r,1.3,.7,.34),bruisedGel,.16);
    // Three weathered, slightly angled hospital ID tags lying flush against the chest contour.
    const tags:[number,number,number,number,number][]=[
      [5.5,24,14.8,.12,0x8e897c],[13.8,18.8,15.2,-.16,0x807a6f],[20.5,21.5,14.0,.08,0x898376],
    ];
    for(let i=0;i<tags.length;i++) {
      const [x,y,z,tilt,card]=tags[i];
      add('spine',stalk([x*.62,43,12.2],[x,y+3.8,z-.2],.38,.38,5),0x263440);
      add('spine',block(x,y,z,5.2,7.0,.4).rotateZ(tilt).rotateY(-.18*(i-1)),card);
      add('spine',block(x-.85,y+1.2,z+.22,2.0,2.4,.18).rotateZ(tilt).rotateY(-.18*(i-1)),0x584a40);
      add('spine',block(x,y-2.0,z+.22,3.4,.68,.18).rotateZ(tilt).rotateY(-.18*(i-1)),i===1?0x4d1d20:0x2b6b52);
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
