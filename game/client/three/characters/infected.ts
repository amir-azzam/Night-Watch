import * as T from 'three';
import type { EnemyTypeId } from '../../../shared/types';
import { BURST, RUSH, SLAM, SPIT } from '../../../shared/data/enemies';
import { along, ARM, Clay, cord, creased, cuffed, faceOf, FORE, head, limb as cuts, over, raised, shell, SHIN, shoe, surface, THIGH, torso, trunk, type Build, type Pair, type Ring, type Shell, type Who, type Wrap } from './anatomy';
import { smooth } from './motion';
import { limb, point } from './pose';
import { block, joints, makeRig, oval, SHEET, Tailor, type Finish, type Joint, type Lay, type Point, type Rig } from './rig';

export type Walker = Exclude<EnemyTypeId,'nest'|'pod'|'hive_mother'>;
/** The squares of infected.webp, four to a row. tools/blender/characters/infected.mjs paints them. */
const looks = ['gown','vest','coat','jogger','barefoot','office','overalls','joined'] as const;
export type Variant = typeof looks[number];
const patches = {
  torso:[0,0,176,224,176], arm:[352,96,80,128,0], fore:[432,96,80,128,0],
  leg:[0,224,128,288,128], skirt:[256,224,128,144,128], hand:[256,368,64,64,0], foot:[320,368,64,96,0], bare:[384,368,128,144,0],
} as const;
/** The painted head, unrolled from the back of the skull, with an edge that repeats what is next to it. */
export const wrapPatch = {x:352,y:0,width:160,height:96,pad:4} as const;
type Patch = keyof typeof patches;
const gel=0xc9736b, bruisedGel=0x7c292b, deepGel=0x5e1e22, hot=0xff5a4a, blood=0x4a181e;
const bile=0xb6ec40, bileVein=0x4c5820, bone=0xb3a88a;
const both=[-1,1];

const plain = {bust:0,belly:0};
/** What is left of eight people. */
const builds:Record<Variant,Build> = {
  gown:    {...plain,shoulder:17.6,hip:9,chest:[.92,.9],waist:[.78,.74],hips:[.9,.86],arm:.8,leg:.82,neck:.84},
  vest:    {...plain,shoulder:18.4,hip:9,chest:[1.02,1],waist:[.95,.94],hips:[.98,.96],arm:.98,leg:.98,neck:1},
  coat:    {...plain,shoulder:18.2,hip:9,chest:[1,.98],waist:[.92,.9],hips:[.97,.94],arm:.94,leg:.94,neck:.94},
  jogger:  {...plain,shoulder:17.2,hip:9,chest:[.95,.96],waist:[.76,.76],hips:[.9,.95],arm:.84,leg:1,neck:.86},
  barefoot:{...plain,shoulder:16.8,hip:9,chest:[.88,.9],waist:[.72,.72],hips:[.88,.92],arm:.78,leg:.94,neck:.8},
  office:  {...plain,shoulder:18.4,hip:9,chest:[.99,1.02],waist:[.92,.94],hips:[.95,.95],arm:.92,leg:.95,neck:1.05},
  overalls:{...plain,shoulder:23,hip:12,chest:[1.3,1.36],waist:[1.7,1.62],hips:[1.54,1.42],arm:1.2,leg:1.3,neck:1.24,belly:8.5},
  joined:  {...plain,shoulder:28,hip:13,chest:[1.62,1.56],waist:[1.34,1.36],hips:[1.26,1.26],arm:1.5,leg:1.4,neck:1.5},
};
/** Where the arms, the legs and the head hang, per kind. The baked poses read these. */
const hung:Record<Walker,{shoulder:number;hip:number;neck:Point;slump:number}> = {
  shambler:{shoulder:17,hip:9,neck:[-.8,51.6,.6],slump:2.4}, runner:{shoulder:16.4,hip:9,neck:[0,50.6,3.6],slump:0},
  spitter:{shoulder:17.6,hip:9,neck:[0,51.8,.4],slump:-1}, bloater:{shoulder:22,hip:12,neck:[0,52,-.4],slump:0}, brute:{shoulder:27,hip:13,neck:[6,51,2.4],slump:0},
};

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
/** Columns and rows of the head for a zombie close by, and for one in the back of the crowd. */
const NEAR = {columns:[0,1,2,3,4,5,6,8,10,12,13],rows:[0,3,4,5,6,7,8,9,10,11,12,13.5,15,16]};
const FAR = {columns:[0,3,7,10,13],rows:[0,3,4,6,9,11,12,14,16]};

/** `far` is the same person with fewer sides, no fingers and a painted mouth, for the back of the crowd and for corpses. */
export function infected(look:Variant,far=false) {
  const t=new Tailor(), cell=looks.indexOf(look), build=builds[look];
  const large=look==='joined', gas=look==='overalls', runner=look==='jogger'||look==='barefoot', shambler=look==='gown'||look==='vest'||look==='coat';
  const slump=shambler?hung.shambler.slump:look==='office'?hung.spitter.slump:0;
  const at=(px:number,py:number):Pair=>[(cell%4*512+px)/2048*SHEET.width,((cell>>2)*512+py)/1024*SHEET.height];
  /** Lay one painted patch over a piece, from its top to its bottom. */
  function lay(patch:Patch,top:number,bottom:number):Lay {
    const [x,y,wide,tall,back]=patches[patch];
    return (view,height,across)=>at(x+(view?back:0)+wide*(.5+(view?-across:across)*.462),y+2+(tall-4)*Math.min(1,Math.max(0,(top-height)/(top-bottom))));
  }
  const wrap:Wrap=(turn,height)=>{
    const {x,y,width,height:tall,pad}=wrapPatch;
    return at(x+pad+(turn+180)/360*(width-2*pad),y+pad+(23.4-height)/30.4*(tall-2*pad));
  };
  const add=(j:Joint,g:T.BufferGeometry,c:number,glow=0)=>t.put(j,g,c,0,glow,0);
  const skin:Finish={kind:'skin',cavity:1.3}, none=():Pair=>[0,0];
  /** Skin over a round piece that has no seam of its own. */
  function flesh(j:Joint,g:T.BufferGeometry,patch:'hand'|'foot'|'bare'='hand',glow=0) {
    const piece=t.put(j,g,0xffffff,0,glow,1,'skin'), {position:p,uv}=piece.attributes;
    piece.computeBoundingBox();
    const {min,max}=piece.boundingBox!, [x,y,wide,tall]=patches[patch];
    for(let i=0;i<p.count;i++) {
      const [px,py]=at(x+3+(wide-6)*(p.getX(i)-min.x)/(max.x-min.x),y+3+(tall-6)*(max.y-p.getY(i))/(max.y-min.y));
      uv.setXY(i,px/SHEET.width,1-py/SHEET.height);
    }
    return piece;
  }
  // The spine sags to one side, and the collar bone goes with it.
  const sag=(x:number,y:number,z:number):Point=>{
    // Where the skin is bare it runs up into the neck, which does not always stand in the middle.
    const up=large?smooth((y-43)/9):0;
    return [x+6*up,y+slump*x/18*smooth((y-24)/20),z+2.4*up];
  };
  // A swollen belly hangs over the belt and starts under the ribs.
  const swollen=(x:number,y:number,z:number):Point=>gas&&z>0?[x*(1+.05*Math.exp(-(((y-8)/14)**2))),y,z+8.5*Math.exp(-(((y-6)/15)**2))*Math.min(1,z/9)]:[x,y,z];
  /** Threads hang from a torn edge: the points below `y` drop by uneven lengths. */
  const frayed=(clay:Clay,y:number,by:number)=>clay.bend((x,h,z)=>[x,h<y?h+by*(.5+.5*Math.sin(x*1.7+z*2.3))*(.6+.4*Math.sin(x*4.1-z*3)):h,z]);

  // Head ------------------------------------------------------------------------------------------
  /** A skull with everything that sits in it: sunken eyes, two rows of teeth and what hair is left. */
  function skull(who:Who,bone_:Joint,place:(c:Clay)=>Clay=c=>c) {
    const f=faceOf(who), haired=f.hairline[0][1]<30;
    const line=(turn:number)=>{ const h=f.hairline, a=Math.abs(turn); let i=1; while(i<h.length-1&&h[i][0]<a) i++; return h[i-1][1]+(h[i][1]-h[i-1][1])*Math.min(1,(a-h[i-1][0])/(h[i][0]-h[i-1][0])); };
    const {clay,balls,jaws}=head(f,wrap,{...far?{...FAR,lids:false,mouth:false,ears:false}:NEAR,hide:haired?(turn,h)=>h>line(turn)+3.4:undefined});
    const teeth=new Clay();
    if(!far) for(const [row,down] of [[jaws.upper,-1],[jaws.lower,1]] as const) for(let i=1;i<row.length;i++) {
      // Some are long, some are broken off and some are gone.
      const [a,b]=[clay.points[row[i-1]],clay.points[row[i]]], k=Math.abs(Math.sin(i*12.9+cell*7.7+down*3.1)), long=(k<.2?0:.35+k*.75)*f.size*(down<0?1:.8);
      if(!long) continue;
      const spot=(m:number,y:number,z:number)=>teeth.spot(a[0]+(b[0]-a[0])*m,a[1]+(b[1]-a[1])*m-down*.35+down*y,a[2]+(b[2]-a[2])*m-z);
      const q=down<0?[spot(.24,long,.5),spot(.76,long*.8,.5),spot(.95,0,.35),spot(.05,0,.35)]:[spot(.05,0,.35),spot(.95,0,.35),spot(.78,long,.5),spot(.2,long*.85,.5)];
      teeth.quad(q[0],q[1],q[2],q[3],[0,0],[0,0],[0,0],[0,0]);
    }
    t.wear(bone_,place(clay),{...skin,cavity:1.5});
    if(!far) t.wear(bone_,place(teeth),{color:bone,print:0,cavity:0});
    for(const [part,color,glow,from,to] of far?[]:[['white',0x8d8468,.04,.46,1.3],['iris',hot,.8,0,.46]] as const) {
      const eyes=new Clay(), n=6;
      for(const b of balls) {
        const spot=(turn:number,a:number)=>eyes.spot(b.at[0]+Math.sin(turn)*Math.cos(a)*b.r,b.at[1]+Math.sin(turn)*Math.sin(a)*b.r,b.at[2]+Math.cos(turn)*b.r);
        for(let i=0;i<n;i++) {
          const a=i*2*Math.PI/n, c=(i+1)*2*Math.PI/n;
          if(part==='iris') eyes.tri(spot(0,0),spot(to,a),spot(to,c),[0,0],[0,0],[0,0]);
          else eyes.quad(spot(from,a),spot(to,a),spot(to,c),spot(from,c),[0,0],[0,0],[0,0],[0,0]);
        }
      }
      t.wear(bone_,place(eyes),{color,glow,print:0,cavity:0,kind:'eye'});
    }
    if(haired) {
      // Matted, and torn out in places.
      const hair=over(f,wrap,{columns:far?FAR.columns:[0,2,4,6,8,10,12,13],rows:far?[9,11,12,14,16]:[7,9,11,12,13.5,15,16],crown:true,
        thick:(turn,h)=>1.35*smooth((h-line(turn))/2.2)*(.75+.5*Math.sin(turn*.13+cell)*Math.sin(h*.9+cell*2))-.35});
      t.wear(bone_,place(hair),{cavity:1.4});
      if(!far) {
        const locks=new Clay();
        for(const [x,z,long] of [[-7.4,1.5,9],[7.4,-3.4,11],[-6.6,-6.5,13],[6,-7.6,12],[6.6,4.6,7]] as const)
          cord(locks,[[x*.88*f.size,18.6*f.size,z*.88*f.size],[x*1.12*f.size,(17-long*.4)*f.size,z*1.1*f.size+1],[x*1.08*f.size,(17-long)*f.size,z*1.12*f.size+1]],k=>.3+2.4*k*(1.02-k),3,(p,dir)=>new T.Vector3(p[0],0,p[2]).cross(dir),.35,(k,j)=>wrap(150+j*2,20-k*4));
        t.wear(bone_,place(locks),{cavity:0});
      }
    }
  }

  // Trunk -----------------------------------------------------------------------------------------
  const sides=far?8:large?16:14;
  const heights=far?[-9,8,24,38,46,52]:gas||large?[-9,-3,4,10,16,22,28,34,40,45,49,52.5,56]:[-9,-1,7,14,21,28,35,41,46,49.5,52.5];
  const clothed=!large&&!gas, loose=clothed?1.1:0;
  // Bones show through what covers them: ribs down the sides, a pit under the last one, the breast bone.
  const ribs=(angle:number,y:number)=>{
    const front=Math.cos(angle), side=Math.abs(Math.sin(angle)), cage=smooth((y-13)/4)*smooth((41-y)/6);
    return cage*side*.75*Math.sin((y+side*4-front*1.5)*2*Math.PI/5.4)-2.2*Math.max(0,front*.8+side*.4)*Math.exp(-(((y-9)/5.5)**2));
  };
  const hurt:Partial<Record<Variant,readonly [angle:number,y:number,wide:number,tall:number]>>={gown:[-1.02,20,.62,10.5],vest:[.95,13.5,.5,7.5],coat:[-.2,19,.4,12],jogger:[.72,9,.42,6.5],barefoot:[-.86,17,.56,10]};
  const tear=hurt[look];
  const torn=(angle:number,y:number,grow=0)=>{
    if(!tear||far) return false;
    const a=Math.atan2(Math.sin(angle-tear[0]),Math.cos(angle-tear[0]));
    return (a/(tear[2]+grow*.4))**2+((y-tear[1])/(tear[3]+grow*6))**2<1+.35*Math.sin(angle*9+y*.7);
  };
  const coated=torso(build,look==='gown'?heights.filter(y=>y>0):heights,loose);
  const pleats=clothed?creased(.9,[3,30],cell):large||gas?ribs:undefined;
  const opts:Shell={fold:gas?(a,y)=>ribs(a,y)*smooth((y-20)/6):pleats,cap:clothed?undefined:'top',keep:(a,y)=>!torn(a,y),lip:1.3};
  t.wear('spine',shell(far||!clothed?coated:cuffed(coated,'bottom',.9,3),sides,lay('torso',52,-9),opts).bend(sag).bend(swollen),clothed?{}:skin);
  if(tear&&!far) {
    // Under the tear lies skin over ribs, a hand's breadth further than the hole.
    const rows=Array.from({length:Math.ceil((tear[3]*2+12)/3.4)+1},(_,i)=>tear[1]-tear[3]-6+i*3.4);
    t.wear('spine',shell(torso(build,rows,-.9),20,lay('bare',tear[1]+16,tear[1]-16),{fold:ribs,keep:(a,y)=>torn(a,y,1)}).bend(sag),{...skin,cavity:1.8});
  }
  t.wear('hips',shell(torso(build,far?[-15,-9,4]:[-15,-10.5,-4,4,11],gas?.6:1),far?8:12,lay('skirt',12,-15),{cap:'bottom',fold:far?undefined:creased(.8,[-10],cell)}).bend(swollen));
  // The root of the neck, so that no head stands on an open collar.
  if(!far) {
    const n=build.neck, w=build.chest[0];
    t.wear('spine',shell([trunk(45,8.6,[8*w,7],[11.4*w,-1.2],[8*w,-8],-9),trunk(49,6.6*n,[5.6*n,4.6],[8.8*n,-1.6],[6.8*n,-7.4],-8.6*n),trunk(53.6,4.6*n,[4.6*n,2.8],[6.1*n,-1.6],[4.8*n,-5.6],-7*n)],12,(view,_,x)=>wrap(view?(x<0?-180-90*x:180-90*x):90*x,-5.6)).bend(sag),skin);
  }

  // Limbs -----------------------------------------------------------------------------------------
  const round=far?5:8, k=build.arm, leg=build.leg;
  const sleeved=look==='vest'||look==='coat'||look==='office';
  for(const side of ['L','R'] as const){
    const s=side==='L'?1:-1;
    // One forearm is torn thin.
    const wasted=look==='vest'&&s<0||look==='office'&&s>0||look==='gown'&&s<0?.8:1;
    const arm=(heights:readonly number[],room:number,finish:Finish,more:Shell,n=round)=>{
      const clay=shell(more.lip?cuffed(cuts(ARM,s,heights,k,room),'bottom',.8,2.4):cuts(ARM,s,heights,k,room),n,lay('arm',5,-36),more);
      t.wear(`arm${side}`,more.lip?frayed(clay,heights[0]+1,2.6):clay,finish);
    };
    const upper=[-36,-33,-26,-17,-8,0,4.7];
    if(far) arm([-36,-25,-9,1,4.7],sleeved?.9:0,sleeved?{}:skin,{cap:'top'});
    else if(sleeved) arm(upper,1,{},{cap:'both',fold:creased(1.1,[-32,-4],s+cell)});
    else {
      arm(look==='gown'?upper.filter(y=>y<-9):look==='barefoot'?upper.filter(y=>y<0):upper,0,skin,{cap:'both'});
      if(look==='gown') arm([-17,-10,-3,2,4.7],1,{},{cap:'top',lip:1,fold:creased(1,[-15,-4],s)});
      if(look==='barefoot') arm([-8,-3,2,4.7],1,{},{cap:'top',lip:1});
    }
    const fore=(heights:readonly number[],room:number,finish:Finish,more:Shell)=>{
      const clay=shell(more.lip?cuffed(cuts(FORE,s,heights,k*wasted,room),'bottom',.7,2):cuts(FORE,s,heights,k*wasted,room),round,lay('fore',3,-32),more);
      t.wear(`sleeve${side}`,more.lip?frayed(clay,heights[0]+1,3.4):clay,finish);
    };
    if(far) fore([-32,-20,-7,2.9],sleeved?.5:0,sleeved?{}:skin,{cap:'top'});
    else {
      // Two bones and the groove between them.
      fore(sleeved?[-32,-28,-21,-16]:[-32,-28,-21,-13,-5,0,2.9],0,skin,{cap:sleeved?'bottom':'both',fold:(a,y)=>-.45*Math.max(0,Math.cos(2*a))*smooth((-6-y)/12)});
      if(sleeved) fore([-19,-12,-5,0,2.9],1,{},{cap:'top',lip:1,fold:creased(1,[-3,-16],s)});
    }
    claw(side,s,k*(large?1.02:1.06)*(gas?.94:1.04));

    const pants=!(look==='gown'||look==='barefoot'||look==='jogger'), room=pants?1.2:0;
    t.wear(`thigh${side}`,shell(cuts(THIGH,s,far?[-48,-42,-22,-3,6]:[-48,-44,-37,-26,-14,-2,6],leg,room),far?5:9,lay('leg',6,-90),{cap:'both',fold:pants&&!far?creased(1.2,[-40,-6],s):undefined}),pants?{}:skin);
    if(look==='jogger'&&!far) t.wear(`thigh${side}`,frayed(shell(cuffed(cuts(THIGH,s,[-24,-16,-6,0,7],leg,1.6),'bottom',.8,2.4),10,lay('leg',6,-90),{cap:'top',fold:creased(1,[-10],s)}),-23,3),{});
    // The calf stands out behind, with the tendon under it and the edge of the bone in front.
    const calf=runner?1.12:1, shank=(heights:readonly number[],more:number)=>cuts(SHIN,s,heights,leg*calf,more,-.4);
    const cordy=(a:number,y:number)=>-.7*Math.max(0,-Math.cos(a))*Math.abs(Math.sin(a*2))*smooth((-22-y)/10)*2+.35*Math.max(0,Math.cos(a))**6;
    t.wear(`shin${side}`,shell(shank(far?[-43,-32,-15,0,4.5]:[-43,-38,-30,-21,-12,-3,4.5],room),far?5:9,lay('leg',46,-43),{cap:'top',fold:far?undefined:pants?creased(1.1,[-1,-36],s):cordy}),pants?{}:skin);
    const size=(.94+.2*(leg-1))*(large?1.14:1), bare=look==='gown'||look==='barefoot';
    const {upper:foot,sole}=shoe(s,bare?size*.94:size,bare||runner);
    if(bare) foot.unshift({y:-9.4,at:foot[0].at.map(([x,,z])=>[x*.9,-9.4,z*.95] as Point)});
    t.wear(`boot${side}`,shell((far?[0,2,foot.length-1]:foot.map((_,i)=>i)).map(i=>foot[i]),far?6:bare?12:8,lay('foot',5.4,-9),{cap:far||bare?'both':'top',
      // Toes, where nothing covers them.
      fold:bare&&!far?(a,y)=>Math.cos(a)>.8&&y<-4?.8*Math.cos(a*14)-.4:0:undefined}),bare?skin:{});
    if(!bare&&!far) t.wear(`boot${side}`,shell([sole[1],sole[2]],10,none,{cap:'bottom'}),{color:look==='jogger'?0x77736a:0x191614,print:0});

    if(runner) {
      // Gel has eaten into the shin and lies flush with it. It lights up in a sprint.
      const streak=(bone_:Joint,ringAt:(y:number)=>Ring,[top,low]:Pair,wide:number,out:number,finish:Finish)=>{
        const clay=new Clay(), n=far?4:8, m=far?2:4;
        for(let i=0;i<=n;i++) {
          const q=i/n, y=low+(top-low)*q, w=wide*Math.sin(Math.PI*(.04+q*.92))**.6*(1+.22*Math.sin(y*.9+s)), ring=ringAt(y);
          for(let c=0;c<=m;c++) {
            const u=2*c/m-1, a=.18*s-.25*s*Math.sin(y*.42)+w*u, [x,,z]=along(ring,((a/(2*Math.PI))%1+1)%1*8), d=Math.hypot(x,z), up=out*(1-u*u)-.2;
            clay.spot(x+x/d*up,y,z+z/d*up);
            const k=i*(m+1)+c;
            if(i&&c) clay.quad(k-m-2,k-m-1,k,k-1,[0,0],[0,0],[0,0],[0,0]);
          }
        }
        t.wear(bone_,clay,{print:0,cavity:.4,...finish});
      };
      const shin=(y:number)=>shank([y],0)[0];
      streak(`shin${side}`,shin,[1,-39],.62,.75,{color:deepGel,glow:.24,kind:'spur'});
      if(!far) {
        streak(`shin${side}`,shin,[-5,-33],.22,1.05,{color:hot,glow:.3,kind:'spur'});
        streak(`thigh${side}`,y=>cuts(THIGH,s,[y],leg,0)[0],[-27,-46],.44,.6,{color:bruisedGel,glow:.18});
      }
    }
  }
  /** A palm with knuckles, four bent fingers and a thumb. */
  function claw(side:'L'|'R',s:number,k:number) {
    const j:Joint=`hand${side}`, inkOf=(p:number,q:number)=>at(256+8+48*p,368+6+52*q);
    if(far) {
      t.wear(j,shell([[-14,1,2.2],[-7,1.9,3.8],[2.4,1.6,2]].map(([y,deep,wide])=>({y:y*k,at:trunk(y*k,deep*k-(y<-9?2.4*k:0),[wide*k*.7,deep*k*.8-(y<-9?2.4*k:0)],[wide*k,(y<-9?-2.4*k:0)],[wide*k*.7,-deep*k*.8-(y<-9?2.4*k:0)],-deep*k-(y<-9?2.4*k:0)).at})),4,(_,y,x)=>inkOf(.5+x*.45,-y/(16*k)),{cap:'bottom'}),skin);
      return;
    }
    t.wear(j,shell([trunk(-8.6*k,1.5*k,[2.7*k,1.2*k],[3.8*k,0],[2.7*k,-1.2*k],-1.4*k),trunk(-5*k,2*k,[2.9*k,1.5*k],[4.1*k,0],[2.9*k,-1.5*k],-1.7*k),trunk(-.4*k,1.8*k,[2.2*k,1.4*k],[3*k,0],[2.2*k,-1.4*k],-1.7*k),trunk(2.4*k,1.5*k,[1.7*k,1.1*k],[2.4*k,0],[1.7*k,-1.1*k],-1.5*k)],8,(_,y,x)=>inkOf(.5+x*.42,(2.4*k-y)/(20*k)),{cap:'bottom'}),skin);
    const fingers=new Clay(), flat=()=>new T.Vector3(1,0,0);
    for(let f=0;f<4;f++) {
      const x=(f-1.5)*1.95*k, long=[4.6,5.4,5,4][f]*k, spread=1+.12*Math.sin(f*2+s);
      cord(fingers,[[x,-7.6*k,.2*k],[x*1.16*spread,-8.4*k-long*.72,1.1*k],[x*1.2*spread,-8.6*k-long*1.4,-.9*k],[x*1.1,-8.4*k-long*1.75,-3.4*k]],q=>k*(1.12-.72*q),3,flat,1,(q,j)=>inkOf(.2+f*.2+j*.03,.5+q*.5));
    }
    cord(fingers,[[-s*2.4*k,-1.4*k,-.4*k],[-s*5*k,-5*k,-1.2*k],[-s*4.8*k,-8.8*k,-3*k]],q=>k*(1.4-.85*q),3,()=>new T.Vector3(0,0,1),1,(q,j)=>inkOf(.1+j*.03,.3+q*.6));
    t.wear(j,fingers,skin);
  }

  // Clothes that hang -----------------------------------------------------------------------------
  const tatter=(low:number,wide:number,deep:number,rip:number)=>{
    const rows=(far?[0,.55,1]:[0,.25,.52,.8,1]).map(q=>{
      const y=low+(9-low)*q;
      let w=wide+(build.waist[0]*15.6-wide)*q**2.6, d=deep+(build.waist[1]*11.4-deep)*q**2.2;
      // It hangs clear of the tops of the thighs.
      const seat=smooth((8-y)/9), room=q<.99?1:0;
      w=Math.max(w,room*seat*(build.hip+9.7*build.leg+2.6)); d=Math.max(d,room*seat*(9.7*build.leg+3));
      return trunk(y,d,[w*.72,d*.8],[w,-.6],[w*.74,-d*.84],-d*1.03);
    });
    const clay=shell(far?rows:cuffed(rows,'bottom',.8,3),far?8:14,lay('skirt',9,low),{fold:(a,y)=>(1-(y-low)/(9-low))*(1.5*Math.sin(5*a+cell)+.9*Math.sin(8*a+y*.05))});
    const {position:p,skinIndex}=t.wear('hips',frayed(clay,low+2.5,rip),{}).attributes;
    // Below the seat the cloth goes with the thigh on its side, so that no knee comes through it.
    for(let i=0;i<p.count;i++) {
      if(p.getY(i)>low*.3||low>-20) continue;
      const x=p.getX(i), s=x>=0?1:-1;
      skinIndex.setX(i,joints.indexOf(s>0?'thighL':'thighR'));
      p.setX(i,x-s*build.hip);
    }
  };
  if(look==='gown') tatter(-44,20,15.5,15);
  if(look==='barefoot') tatter(-27,20.5,15,10);
  if(look==='coat') tatter(-47,22,17,8);
  if(look==='office') tatter(-13,17,12.4,6);

  // Gel that has grown out of a bite: a dark bruised rim, wet tissue in it and tendrils under the skin.
  const chest=surface(torso(build,[-9,-4,3,9,15,21,27,33,39,44.5,48.5,52.5],loose));
  function growth(x:number,y:number,r:number) {
    const z=chest(0,Math.abs(x),y)-r*.2, hump=sag(x,y,z);
    add('spine',blob(hump[0],hump[1],hump[2],r,1.1,1,.62,far?0:1),far?bruisedGel:blood,far?.2:.05);
    if(far) return;
    add('spine',blob(hump[0]*.98,hump[1]+r*.2,hump[2]+r*.22,r*.72,1,1,.62,1),bruisedGel,.24);
    add('spine',oval(hump[0]-Math.sign(x)*r*.5,hump[1]-r*.42,hump[2]+r*.36,r*.36,r*.34,r*.3,7),gel,.28);
    const roots=new Clay();
    for(const [dx,dy] of [[-2.1,-.7],[-1.7,-1.9],[-.5,-2.3],[.5,-1.7]] as const) {
      const path=[.4,.8,1.2,1.6].map((q,i):Point=>{ const px=x+Math.sign(x)*dx*r*q*.8+(i%2?.8:-.5), py=y+dy*r*q*.8; return sag(px,py,chest(0,Math.abs(px),py)+.2); });
      cord(roots,path,q=>r*.12*(1-.75*q),3,(_,dir)=>dir.clone().cross(new T.Vector3(0,0,1)),.5);
    }
    t.wear('spine',roots,{color:blood,glow:.1,print:0,cavity:0});
  }
  if(look==='gown') growth(12.4,41,6.4);
  if(look==='vest') growth(-13,41,6.2);
  if(look==='coat') growth(12.8,40.5,6);

  if(large) joined(); else skull(look,'head');
  if(look==='office') {
    // Between the stretched jaw and the breast bone hangs a chartreuse sac. It swells before a spit.
    add('tail',blob(0,-3.4,1.2,8,1.04,1.2,.9,far?0:2),bile,.025);
    if(!far) {
      add('tail',blob(0,-9,2.4,5,1.15,.85,.85,1),0xbadc44,.022);
      const veins=new Clay();
      for(const s of both) for(const [x,z] of [[4.4,6.2],[7.4,2.2]] as const)
        cord(veins,[[s*x*.7,5,z*.7],[s*x*1.08,-2,z*1.24],[s*x*.94,-9,z*1.1],[s*x*.4,-13,z*.9]],q=>.55*(1-.6*q),4,(_,dir)=>dir.clone().cross(new T.Vector3(s,0,1)),.7);
      t.wear('tail',veins,{color:bileVein,glow:.015,print:0,cavity:0});
      // Skin of the throat stretches down over the top of it.
t.wear('tail',shell([trunk(.5,7.4,[5.8,5.4],[7.8,.6],[5,-3.6],-4.4),trunk(4,4.6,[5,3.2],[7,-1.4],[4.8,-6],-7.6),trunk(7.4,.4,[3.6,-.4],[5.2,-3.6],[3.8,-7],-8.4)],10,(view,_,x)=>wrap(view?170:60*x,-5.4),{cap:'top'}),skin);
    }
    add('spine',blob(2.5,14,chest(0,2.5,14)-1.4,6.4,1.12,.92,.36,far?0:1),deepGel,.15);
  } else if(gas) {
    // The belly starts under the ribs. Straps and cloth are stretched round it.
    const belly=surface(coated), hang=(x:number,y:number,out=.5):Point=>{ const p=swollen(x,y,belly(0,Math.abs(x),y)); return [p[0],y,p[2]+out]; };
    for(const [x,y,r] of [[-9,25,4],[8,18,5],[2.5,30,3.2],[-4,12,3.4]] as const) {
      const [,,z]=hang(x,y,-.9);
      add('spine',blob(x,y,z,r,1.15,1.05,.4,far?0:1),deepGel,.14);
    }
    const straps=new Clay();
    for(const s of both) {
      const path:Point[]=[[s*13,51,-2],[s*13.6,49.4,6],hang(s*14,42),hang(s*13.6,33),hang(s*12.6,24),hang(s*11.8,15),hang(s*11.4,6)];
      cord(straps,far?path.filter((_,i)=>i%2===0):path,()=>2.5,4,(p,dir)=>dir.clone().cross(new T.Vector3(p[0]*.4,p[1]>46?14:0,10)),.34);
    }
    t.wear('spine',straps,{color:0x2f4054,print:0,cavity:0});
    // The bib gapes and its upper edge cuts into the swollen skin.
    const bib=torso(build,far?[-9,6,18]:[-9,-3,3,9,14,18],.9);
    t.wear('spine',frayed(shell(far?bib:cuffed(bib,'top',1,2),sides,lay('torso',52,-9),{fold:far?undefined:creased(1.4,[4,16],3)}).bend(swollen),-99,0),{});
  }

  /** Two bodies grown into one: a second chest leans out of the first, with its own head and one arm. */
  function joined() {
    skull('joined','head');
    const lean=new T.Matrix4().makeRotationFromEuler(new T.Euler(.22,.3,.6)).setPosition(-15.5,8,5), v=new T.Vector3();
    const tilt=(clay:Clay)=>clay.bend((x,y,z)=>v.set(x,y,z).applyMatrix4(lean).toArray() as Point);
    const other:Build={...builds.vest,chest:[1.22,1.24],waist:[1.05,1.1],neck:1.3};
    const nod=new T.Matrix4().makeRotationFromEuler(new T.Euler(-.12,-.34,-.22)).setPosition(0,51.6,1.6);
    const collar=[raised([8,6.8,10.4,8.6,-11.4],[-8.6,-8.3,-5.6,-5.2,-5.2],[6.2,-1.4,-8.8,-11.4]),raised([6,5,7.4,5.4,-8],[-4.4,-4.2,-1,0,0],[4.4,-1,-6,-8])]
      .map(({y,at:ring})=>({y:51.6+y,at:ring.map(p=>v.set(...p).applyMatrix4(nod).toArray() as Point)}));
    const facets=far?6:14;
    t.wear('spine',tilt(shell(torso(other,far?[8,26,36]:[6,14,21,28,35]),facets,lay('torso',52,-9),{fold:ribs,cap:'bottom'})),skin);
    t.wear('spine',tilt(shell([...torso(other,far?[36,44]:[35,41]),...collar],facets,lay('bare',54,34),{fold:ribs,cap:'top'})),skin);
    skull('twin','spine',clay=>tilt(clay.bend((x,y,z)=>v.set(x,y,z).applyMatrix4(nod).toArray() as Point)));
    // One mass of shoulder carries both necks.
    flesh('spine',blob(17,41.5,-6.5,15,1.24,.72,.86,1),'bare');
    flesh('spine',blob(-9,46,-7,11,1.3,.66,.8,far?0:1),'bare');
    // The lower arm comes out between the ribs. Its root stays inside the chest in every pose.
    const down=new T.Vector3(0,-1,0), root=new T.Vector3(-17,17,7), elbow=new T.Vector3(-37,-7,17), wrist=new T.Vector3(-30,-30,34);
    const segment=(from:T.Vector3,to:T.Vector3)=>{
      const m=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(down,to.clone().sub(from).normalize())).setPosition(from);
      return (clay:Clay)=>clay.bend((x,y,z)=>v.set(x,y,z).applyMatrix4(m).toArray() as Point);
    };
    const n=far?5:8, a=1.18;
    t.wear('spine',segment(root,elbow)(shell(cuts(ARM,-1,far?[-36,-25,-9,4.7]:[-36,-33,-26,-17,-8,4.7],a),n,lay('arm',5,-36),{cap:'both'})),skin);
    t.wear('spine',segment(elbow,wrist)(shell(cuts(FORE,-1,far?[-32,-15,2.9]:[-32,-28,-21,-13,-5,2.9],a),n,lay('fore',3,-32),{cap:'both'})),skin);
    const palm=new Clay(), h=1.24;
    for(let f=0;f<(far?2:4);f++) { const x=(far?(f-.5)*3.4:(f-1.5)*2)*h; cord(palm,[[x*.8,-1,0],[x,-7*h,.6],[x*1.2,-12*h,-.4],[x*1.15,-16*h,-3.4]],q=>(far?1.9:1.25)*h*(1.2-.75*q),3,()=>new T.Vector3(1,0,0),1,(q,j)=>at(270+f*9+j,376+q*44)); }
    if(!far) cord(palm,[[2,-1,0],[5.6*h,-4*h,-1],[5.4*h,-8.6*h,-2.6]],q=>1.5*h*(1-.6*q),4,()=>new T.Vector3(0,0,1),1,(q,j)=>at(262+j,376+q*40));
    t.wear('spine',segment(wrist,wrist.clone().add(new T.Vector3(5,-12,7)))(palm),skin);
    if(!far) t.wear('spine',segment(wrist,wrist.clone().add(new T.Vector3(5,-12,7)))(shell([trunk(-9*h,1.6,[3.2,1.3],[4.4,0],[3.2,-1.3],-1.6),trunk(-4*h,2.3,[3.4,1.8],[4.7,0],[3.4,-1.8],-2.2),trunk(3,2,[2.4,1.6],[3.2,0],[2.4,-1.6],-2)],8,(_,y,x)=>at(284+x*20,376-y*3),{cap:'both'})),skin);
    // Wet tissue fills the crease between the two chests.
    for(const [x,y,r] of [[-6,33,6],[-9.5,23,5.6],[-8,12,5],[-3,41,4.6]] as const) add('spine',blob(x,y,chest(0,Math.abs(x),y)+.6,r,1.05,1.05,.42,far?0:1),x<-9?bruisedGel:deepGel,.15);
    // Hospital tags lie against the skin.
    for(const [i,[x,y,turn,card]] of ([[7,29,.1,0x8e897c],[14.5,24,-.14,0x807a6f],[9.6,18.4,.07,0x898376]] as const).entries()) {
      const z=chest(0,x,y)+.35, slope=Math.atan2(chest(0,x-1.5,y)-chest(0,x+1.5,y),3);
      const place=(g:T.BufferGeometry)=>g.rotateZ(turn).rotateY(slope).translate(x,y,z);
      add('spine',place(block(0,0,0,5.4,7,.5)),card);
      if(far) continue;
      add('spine',place(block(-.8,1.3,.3,2.1,2.4,.16)),0x584a40);
      add('spine',place(block(0,-2,.3,3.6,.7,.16)),i===1?0x4d1d20:0x2b6b52);
    }
    if(!far) {
      const cords=new Clay();
      for(const x of [7,14.5]) cord(cords,[45,40,34].map((y):Point=>[x*(y>44?.8:1),y,chest(0,x*(y>44?.8:1),y)+.3]),()=>.45,4,(_,dir)=>dir.clone().cross(new T.Vector3(0,0,1)));
      t.wear('spine',cords,{color:0x263440,print:0,cavity:0});
    }
  }

  const g=t.finish();
  const {skinIndex,surface:finish,shade,color}=g.attributes;
  const rig=new T.BufferAttribute(new Float32Array(4*skinIndex.count),4);
  for(let i=0;i<rig.count;i++) {
    rig.setXYZW(i,skinIndex.getX(i),finish.getX(i),finish.getZ(i),finish.getW(i));
    // Sockets, armpits and folds see less of the sky.
    const open=shade.getX(i);
    color.setXYZ(i,color.getX(i)*open,color.getY(i)*open,color.getZ(i)*open);
  }
  for(const name of ['skinIndex','skinWeight','surface','shade']) g.deleteAttribute(name);
  g.setAttribute('rig',rig);
  return g;
}

/** `girth` is how wide the soft shadow under one is, next to an ordinary person's. */
export const kinds:Record<Walker,{height:number;girth:number;bodies:Variant[];walk:'walk'|'run';warn:number}> = {
  shambler:{height:1.62,girth:1,bodies:['gown','vest','coat'],walk:'walk',warn:.45},
  runner:{height:1.58,girth:.95,bodies:['jogger','barefoot'],walk:'run',warn:RUSH.crouch},
  spitter:{height:1.74,girth:1,bodies:['office'],walk:'walk',warn:SPIT.warn},
  bloater:{height:1.7,girth:1.45,bodies:['overalls'],walk:'walk',warn:BURST.swell},
  brute:{height:3.16,girth:1.4,bodies:['joined'],walk:'walk',warn:SLAM.warn},
};
export const seconds={idle:2,walk:1,run:.65,sprint:.5,attack:.58,windup:.45,hit:.18,die:.64};
export type Clip=keyof typeof seconds;
export const loops = (c:Clip) => c==='idle'||c==='walk'||c==='run'||c==='sprint'||c==='attack';
export const strideLength = (clip:Clip) => clip==='sprint'?330:clip==='run'?250:155;

function poseInfected(rig:Rig,type:Walker,clip:Clip,k:number) {
  const {bones:b,pivot}=rig;
  const {spine,hips,head,tail}=b;
  const big=type==='brute', gas=type==='bloater', runner=type==='runner', sprint=clip==='sprint';
  const {shoulder,hip,neck,slump}=hung[type];
  const walk=clip==='run'||clip==='walk'||sprint, t=k*Math.PI*2;
  const fall=clip==='die'?smooth(k):0;
  const wind=clip==='windup'?smooth(k):0;
  const hit=clip==='hit'?Math.sin(Math.PI*k):0;
  const bite=clip==='attack'?Math.sin(Math.PI*k)**2:0;
  const sway=walk?Math.sin(t):0;
  const stoop=sprint?.74:runner?.46:big?.3:gas?-.1:type==='spitter'?.22:.3;
  const tilt=stoop+.08*Math.sin(t)-hit*.34+wind*(runner?.44:gas?-.1:-.58)+bite*.41;
  hips.position.set(sway*(gas?6:2),91-(walk?4:1)+Math.sin(2*t)*2-17*wind*Number(runner)-fall*6,0);
  spine.position.copy(hips.position);
  spine.rotation.set(tilt*(1-fall),.1*sway+.15*hit,(gas?.15:.07)*Math.sin(t)+.18*fall);
  head.position.copy(point(spine,...neck));
  // The neck bends back against the stoop, so that the face stays on whoever it is after.
  head.rotation.set(.05+(tilt-stoop)*.55+stoop*.12-.5*wind+1.1*fall*(gas?.4:.2),.15*Math.cos(t),type==='shambler'?.24:big?-.1:-.08);
  tail.position.copy(point(spine,0,47,11.5));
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
    limb(b[`thigh${side}`],b[`shin${side}`],point(hips,s*hip,0,0),boot.position,new T.Vector3(.16*s,0,1),42);
    const start=point(spine,shoulder*s,43.4+s*slump,-1.6);
    const reach=sprint?-8+s*sway*52:runner?13+s*sway*47:gas?16:s>0?50:24;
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
