import { IcosahedronGeometry, Vector3 } from 'three';
import type { HeroId } from '../../../shared/types';
import { ARM, between, Clay, cord, creased, cuffed, faceOf, FORE, head, limb, over, raised, round, seat, shell, SHIN, shoe, surface, THIGH, torso, TRUNK, trunk, wrapped, type Build, type Pair, type Ring, type Shell } from './anatomy';
import limbs from './limbs.json';
import { block, joints, oval, ring, texel, tube, type Finish, type Joint, type Lay, type Point, type Tailor } from './rig';

interface Pattern {
  height:number;
  // Centres of the two orthographic views in the sheet, and half the width of the drawn chest.
  front:number; back:number; girth:number;
  coat:number; pants:number; glove:number; face:number; hair:number;
  build:Build;
}
export const patterns:Record<HeroId,Pattern> = {
  pella:   { height:184,front:292,back:772,girth:57,coat:0x2b2a2b,pants:0x2b2a2b,glove:0x5b3a24,face:0xca916f,hair:0x1c1512,
    build:{shoulder:16.4,hip:8.8,chest:[.89,.92],waist:[.84,.86],hips:[.97,.96],arm:.87,leg:.93,neck:.86,bust:1,belly:0} },
  sivra:   { height:178,front:288,back:741,girth:70,coat:0x1e2a44,pants:0x1e2a44,glove:0x3e7fc1,face:0xa46f55,hair:0xb9bcbd,
    build:{shoulder:18,hip:9.3,chest:[1.04,1.08],waist:[1.08,1.12],hips:[1.1,1.08],arm:1.04,leg:1.07,neck:.95,bust:.9,belly:1} },
  brontel: { height:198,front:288,back:797,girth:92,coat:0x3b4148,pants:0x3b4148,glove:0x17181b,face:0xa0725a,hair:0xa9a49c,
    build:{shoulder:25.5,hip:12.4,chest:[1.42,1.52],waist:[1.46,1.56],hips:[1.36,1.36],arm:1.56,leg:1.46,neck:1.25,bust:0,belly:2} },
  ombru:   { height:194,front:302,back:760,girth:84,coat:0xc9ced3,pants:0x39393d,glove:0x9b9b99,face:0x9a6c52,hair:0xc9ced3,
    build:{shoulder:21.5,hip:10,chest:[1.26,1.36],waist:[1.27,1.4],hips:[1.22,1.24],arm:1.32,leg:1.1,neck:1.15,bust:0,belly:2.6} },
  kestil:  { height:182,front:295,back:767,girth:56,coat:0xe23b3b,pants:0x17181b,glove:0x17181b,face:0xe9b090,hair:0x8d4526,
    build:{shoulder:15.8,hip:8.6,chest:[.87,.9],waist:[.8,.82],hips:[.93,.94],arm:.84,leg:.9,neck:.84,bust:.85,belly:0} },
  dorrum:  { height:206,front:309,back:770,girth:92,coat:0xf5c518,pants:0x5b432c,glove:0xc98f70,face:0xdead8f,hair:0x9a9894,
    build:{shoulder:25,hip:11.6,chest:[1.4,1.38],waist:[1.38,1.42],hips:[1.28,1.24],arm:1.46,leg:1.32,neck:1.3,bust:0,belly:3.6} },
  veskir:  { height:196,front:266,back:800,girth:62,coat:0x34373b,pants:0x3a3d40,glove:0x4a3022,face:0xae8167,hair:0x171210,
    build:{shoulder:17.4,hip:8.8,chest:[.94,.94],waist:[.86,.88],hips:[.94,.95],arm:.88,leg:.93,neck:.86,bust:.7,belly:0} },
  nacreth: { height:176,front:303,back:753,girth:72,coat:0xe6e4dc,pants:0x3a434d,glove:0x27272a,face:0xdf9f7a,hair:0x141418,
    build:{shoulder:17.6,hip:8.9,chest:[1.08,1.1],waist:[1.08,1.1],hips:[1.04,1.04],arm:1.1,leg:.95,neck:.86,bust:.5,belly:0} },
  tullo:   { height:158,front:318,back:755,girth:62,coat:0x6e757b,pants:0x6e757b,glove:0x1b1c1f,face:0xdc9c76,hair:0x93401f,
    build:{shoulder:16.6,hip:9,chest:[.96,.97],waist:[.94,.95],hips:[1.04,1.02],arm:.94,leg:1,neck:.88,bust:.8,belly:0} },
  torven:  { height:192,front:253,back:831,girth:74,coat:0x4b5240,pants:0x4b5240,glove:0x242323,face:0x232427,hair:0x28292b,
    build:{shoulder:20.8,hip:9.6,chest:[1.14,1.16],waist:[1.1,1.12],hips:[1.08,1.08],arm:1.18,leg:1.1,neck:1.08,bust:0,belly:.4} },
};
/** Where the arms, the legs and the head hang. The pose reads these. */
export const frame = (id:HeroId) => {
  const {build:b} = patterns[id];
  return { shoulder:[b.shoulder,45.5,-1.2] as Point, hip:b.hip, neck:[0,52.4,-.6] as Point, wide:Math.max(.92,b.shoulder/19.5) };
};

const mix = (a:number,b:number,k:number) => a+(b-a)*k;
const both = [-1,1];
const smooth = (v:number) => { const t = Math.min(1,Math.max(0,v)); return t*t*(3-2*t); };
/** The chest and back that straps, plates and packs have to follow. */
export const cloaked = (id:HeroId) => surface(torso(patterns[id].build,TRUNK.map(r=>r[0]),{brontel:3.2,ombru:2.4,nacreth:2.6,sivra:1.4}[id as string]??1));

/** Quilting: rolls of padding held by seams. */
const quilted = (deep:number,every:number,seed=0) => (angle:number,y:number) =>
  deep*(Math.abs(Math.sin((y+Math.sin(angle*2+seed)*1.1)*Math.PI/every))-.55);

/** The outer edge of a drawn sleeve stays on the outside of either arm. */
function sleeveLay(id:HeroId,s:number,part:0|1,top:number,bottom:number):Lay {
  const arms:readonly number[][][] = id==='torven'||id==='veskir' ? limbs[id][s>0?'left':'arms']! : limbs[id].arms;
  return (view,height,across) => {
    const rows = arms[part*2+view];
    const at = Math.min(rows.length-1.001,Math.max(0,(top-height)/(top-bottom)*(rows.length-1))), i = Math.floor(at);
    const [inner,outer,y] = rows[i].map((v,j)=>mix(v,rows[i+1][j],at-i));
    return [mix(inner,outer,.5+across*s*.49),y];
  };
}
/** Each leg carries its drawing from edge to edge. */
export function legLay(id:HeroId,s:number,part:'thigh'|'shin'|'boot'):Lay {
  const from = {thigh:356,shin:513,boot:668}[part];
  return (view,height,across) => {
    const y = from-3.7*height, rows = limbs[id].legs[view][(s>0)===(view===0)?1:0];
    const at = Math.min(rows.length-1.001,Math.max(0,(y-360)/20)), i = Math.floor(at);
    const lo = mix(rows[i][0],rows[i+1][0],at-i), hi = mix(rows[i][1],rows[i+1][1],at-i);
    return [(lo+hi)/2+(view?-across:across)*(hi-lo)*.48,Math.min(y,702)];
  };
}
/** The trunk is drawn at 3.75 pixels to the centimetre. */
const PX = 3.75;
export const chestLay = (id:HeroId,half:(y:number)=>number):Lay => (view,y,x) => {
  const {front,back,girth} = patterns[id], u = Math.min(PX*half(y),girth*1.12);
  return [view?back-x*u:front+x*u,356.5-PX*y];
};
const halfOf = (rings:readonly Ring[]) => (y:number) => between(rings.map(r=>[r.y,r.at[2][0]]),y)[1];

export interface Dressed { bare?:boolean }

/** Dress one hero. `bare` leaves off whatever covers the head, so that the head itself can be checked. */
export function dress(t:Tailor,id:HeroId,{bare=false}:Dressed={}) {
  const {coat,pants,glove,face,build} = patterns[id];
  const k = build.arm, leg = build.leg;
  const skinny = {color:face,print:0,shine:.05,kind:'skin'} as const;

  /** Cloth over the trunk, with a hem and a neck that turn in. */
  const top = (bone:Joint,heights:readonly number[],loose:number|((y:number)=>number),finish:Finish={},more:Shell={},edge:'top'|'bottom'|'both'='both',sides=20) => {
    const rings = torso(patterns[id].build,heights,loose);
    return t.wear(bone,shell(cuffed(rings,edge),sides,chestLay(id,halfOf(rings)),more),{shine:.06,...finish});
  };
  const sleeve = (side:'L'|'R',part:'arm'|'sleeve',heights:readonly number[],loose:number|((y:number)=>number),finish:Finish,more:Shell={},edge?:'top'|'bottom'|'both',sides=12) => {
    const s = side==='L'?1:-1, upper = part==='arm';
    const rings = limb(upper?ARM:FORE,s,heights,k,loose);
    return t.wear(`${part}${side}`,shell(edge?cuffed(rings,edge,.8,2):rings,sides,sleeveLay(id,s,upper?0:1,upper?6:3,upper?-35:-29),more),finish);
  };

  // Legs ------------------------------------------------------------------------------------------
  const tight = id==='kestil', padded = id==='brontel', long = id==='ombru';
  const slack = tight ? .15 : padded ? 1.9 : 1.15;
  const wrinkle = tight ? undefined : padded ? quilted(1.5,8.2) : creased(1.5,[-40,-6],1);
  if (!long) {
    const rings = torso(patterns[id].build,[-15,-10.5,-5,2,8,12],tight?.3:padded?2:1);
    t.wear('hips',shell(rings,16,chestLay(id,halfOf(rings)),{cap:'bottom',fold:tight?undefined:creased(.7,[-10],2)}),{color:pants});
  }
  for (const side of ['R','L'] as const) {
    const s = side==='L'?1:-1, coated = long || id==='nacreth' || id==='pella';
    t.wear(`thigh${side}`,shell(limb(THIGH,s,coated?[-48,-46,-42.5,-37,-27,-14,2]:[-48,-46,-42.5,-38,-31,-22,-12,-3,3,7],leg,coated?y=>slack-2.6*smooth((y+40)/14):slack),coated?10:12,legLay(id,s,'thigh'),
      {fold:wrinkle,cap:coated?'bottom':'both'}),{});
    // The pants blouse over the boot. Below that the leg of the boot turns with the shin.
    const cuff = {kestil:-41,sivra:-30,brontel:-31,pella:-30,dorrum:-31,torven:-30,tullo:-30,veskir:-23,nacreth:-24,ombru:-28}[id];
    const heights = [cuff,cuff+3,cuff+8,-15,-8,-3,1,4.5].filter((y,i,all)=>!i||y>all[i-1]+1.5);
    const blouse = (y:number)=>tight?.15:slack+1.5*Math.exp(-(((y-cuff-3.5)/4)**2));
    t.wear(`shin${side}`,shell(cuffed(limb(SHIN,s,heights,leg,blouse,-.4),'bottom',.9,3),12,legLay(id,s,'shin'),
      {fold:tight?undefined:padded?quilted(1.4,8.2,1):creased(1.5,[-1,cuff+4],s),cap:'top'}),{});
    if (tight) t.wear(`shin${side}`,shell(limb(SHIN,s,[-43,-40],leg),8,legLay(id,s,'shin')),{color:face,print:0,kind:'skin'});
    else {
      const wide = id==='nacreth'?1.5:.9;
      t.wear(`shin${side}`,shell(cuffed(limb(SHIN,s,[-43,-40,-35,cuff+3.5,cuff+5],Math.max(1,leg*.96),y=>wide+(y>cuff+2?.4:0),-.6),'top',.7,2),12,legLay(id,s,'shin')),{shine:.24});
    }
    foot(t,id,s,side);
  }

  // Trunk -----------------------------------------------------------------------------------------
  const chest = [16,23,30,36,41,45,48.5,51.5];
  const silver = id==='ombru';
  if (id==='pella') {
    top('spine',[-2,3,9,...chest],.8,{},{fold:creased(.55,[4],1)});
    skirt(t,id);
  } else if (id==='nacreth') {
    top('spine',[-3,3,9,...chest],2.4,{},{fold:creased(.9,[4,30],1)});
    skirt(t,id);
  } else if (silver) {
    top('spine',[-2,3,9,...chest],y=>2.2+1.6*Math.exp(-(((y-4)/5)**2)),{shine:.46},{fold:creased(1.5,[6,20,34],1)});
    skirt(t,id);
  } else if (padded) {
    top('spine',[-5,0,5,10,16,21,26,31,36,41,45,48.5,51.5],3.1,{},{fold:quilted(1.2,9.5)});
  } else if (id==='dorrum') {
    // A torn work shirt, and the vest over it with its own thickness round the ribs.
    top('spine',[30,36,41,45,48.5,51.5,53.5],.3,{color:0x533927,print:0,shine:.04},{fold:creased(.5,[42],1)},'top');
    top('spine',[-5,-1,4,10,16,23,30,36,41,45,48,50],2,{shine:.05},{fold:creased(.5,[0,16],2)});
  } else {
    const hem = id==='kestil'?3:-4;
    top('spine',[hem,hem+3.5,9,...chest],id==='torven'?1.4:id==='sivra'?1.3:id==='veskir'?.7:id==='kestil'?1.5:1,{},{fold:creased(tight?.9:.75,[hem+6,30],1)});
  }
  // The root of the neck and the collar bones, for whoever wears an open collar.
  if (['pella','tullo','dorrum','veskir'].includes(id)) {
    const n = build.neck, w = build.chest[0];
    t.wear('spine',shell([trunk(44.5,9,[8.4*w,7.4],[12*w,-1],[8*w,-8],-9),trunk(48.6,7.2,[5.6*n,4.9],[9.4*n,-1.6],[7*n,-7.6],-8.6),
      trunk(51.4,4.9*n,[4.7*n,2.9],[6.9*n,-1.9],[5.4*n,-6.4],-7.4*n-1),trunk(55,4.5*n,[4.4*n,2.6],[5.9*n,-1.7],[4.5*n,-5.4],-6.6*n-.7)],14,(view,_,x)=>wrapped(view?180-90*x-(x<0?360:0):90*x,-5.4)),{shine:.05,kind:'skin'});
  }
  if (id==='pella'||id==='tullo'||id==='dorrum') collar(t,id,id==='dorrum'?{color:0x533927,print:0}:{color:id==='tullo'?0x5b5650:0x2b2a2b,print:0},id==='dorrum'?1.24:1);
  if (id==='sivra'||id==='torven') {
    // A stand collar with a gap at the throat, and the dark roll neck under it.
    const n = build.neck;
    t.wear('spine',shell(cuffed([trunk(49,8,[8*n,5.6],[10.6*n,-2.4],[8.4*n,-9.6],-10.6),raised([5.6,6.6*n,8.2*n,6.8*n,10.6],[51,55,57,58,58.5],[4.6,-1.8,-8,-9.8])],'top',1,4),16,(_,y,x)=>[patterns[id].front+x*34,356.5-PX*Math.min(y,53)]),{color:id==='torven'?0x3c3a30:coat,print:id==='torven'?0:.7});
    t.wear('spine',shell([trunk(49,5.6,[5.6*n,4],[7.4*n,-2],[6*n,-7.4],-8.4),trunk(56.5,4.9*n,[4.9*n,2.8],[6.5*n,-1.8],[5*n,-6.4],-7.4*n)],14,()=>[0,0]),{color:0x222227,print:0,shine:.03});
  }

  // Arms ------------------------------------------------------------------------------------------
  for (const side of ['R','L'] as const) {
    const s = side==='L'?1:-1;
    const room = {kestil:1.3,nacreth:2,brontel:1.9,ombru:2,sivra:1.2,torven:1.3}[id as string]??.9;
    const heap = padded ? quilted(1.4,7.4,s) : creased(silver?1.9:1.15,[-32,-4],s*2);
    const finish = {shine:silver?.42:.07};
    if (id==='dorrum') {
      // The sleeves are torn off above the elbow.
      sleeve(side,'arm',[-13,-9,-4,0,2.6,4.7],1.3,{color:0x533927,print:0,shine:.04},{fold:(a,y)=>(y<-10?1.1*Math.sin(a*5+s):0)+creased(.7,[-4],s)(a,y),cap:'top'},'bottom');
      sleeve(side,'arm',[-36,-34.4,-31,-26,-19,-12,-8],0,skinny,{cap:'bottom'});
    } else if (id==='pella'||id==='tullo') {
      const roll = id==='pella'?-18:-24;
      sleeve(side,'arm',[roll,roll+1.6,roll+5,roll+7,-6,-1,2.6,4.7],y=>room+(y<roll+6?.9:0),{},{fold:creased(.8,[-6],s),cap:'top'},'bottom');
      sleeve(side,'arm',[-36,-34.4,-31,-26,-19,-14].filter(y=>y<roll+3),0,skinny,{cap:'bottom'});
    } else sleeve(side,'arm',[-36,-34.4,-31,-25,-18,-11,-5,-.5,2.6,4.7],room,finish,{fold:heap,cap:'both'},undefined,padded?14:12);

    if (id==='pella') {
      // Welding gauntlets flare over the forearm, and skin shows above them.
      sleeve(side,'sleeve',[-13,-8,-4,0,2.9],0,skinny,{cap:'top'});
      sleeve(side,'sleeve',[-29,-25,-19,-13,-10.4],y=>.7+(y>-15?1.5:0),{shine:.14},{fold:creased(.6,[-26],s)},'top');
    } else if (id==='dorrum') sleeve(side,'sleeve',[-32,-29,-24,-17,-10,-4,0,2.9],.1,{...skinny,cavity:1.4},{fold:(a,y)=>.28*Math.sin(a*3+y*.3),cap:'both'});
    else if (id==='tullo') {
      sleeve(side,'sleeve',[-32,-29,-24,-17,-10,-4,0,2.9],0,skinny,{cap:'both'});
      sleeve(side,'sleeve',[-28.5,-25,-22.5],.9,{color:glove,print:0,shine:.12},{},'top');
    } else if (id==='veskir'&&s<0) {
      sleeve(side,'sleeve',[-32,-29,-24,-17,-10,-6],0,skinny,{cap:'bottom'});
      sleeve(side,'sleeve',[-9,-6,-2,1,2.9],1,{},{cap:'top',fold:creased(.7,[-4],s)},'bottom');
    } else {
      const wrist = id==='veskir'?-25:-27;
      sleeve(side,'sleeve',[wrist,wrist+2.5,-20,-14,-8,-3,0,2.9],y=>room+(y<wrist+3?-room*.5:0),{...finish,shine:id==='veskir'?.2:finish.shine},{fold:padded?quilted(1.4,7.4,s):creased(silver?1.7:1.1,[-3,wrist+5],s),cap:'top'},'bottom');
      if (wrist>-26||id==='kestil') sleeve(side,'sleeve',[-32,-29,-24,-22],0,skinny,{cap:'bottom'});
    }
    hand(t,id,side);
  }

  // Head ------------------------------------------------------------------------------------------
  headOf(t,id,bare);
}

/** An open shirt collar: it rises round the back of the neck and falls into two points in front. */
function collar(t:Tailor,id:HeroId,finish:Finish,k=1) {
  const n = k*patterns[id].build.neck/.86;
  t.wear('spine',shell(cuffed([
    raised([8.8,7.4*n,9.8*n,7.6*n,0],[46,48.6,50.4,51.4,51.6],[5.4,-2,-9,-10.4]),
    raised([7.6,7*n,8.6*n,6.6*n,0],[45.4,51.2,54.2,55.6,56],[4.8,-2,-8.6,-10]),
  ],'top',.9,3.4),16,()=>[0,0]),finish);
}

/** What hangs from the waist: rows of height, half width and depth, and how deep it ripples. */
const SKIRTS:Partial<Record<HeroId,{rows:readonly Pair3[];waves:number;sides:number;split:number;shine:number}>> = {
  pella:{rows:[[-39,20.5,14],[-29,19.6,13.4],[-19,18.6,12.8],[-9,18.2,12.4],[-1,17.4,11.9],[6,15.4,10.6],[10,14.2,10]],waves:.9,sides:18,split:0,shine:.08},
  // The coat hangs open in front, down to the trousers under it.
  nacreth:{rows:[[-46,23,16.6],[-36,22.2,16],[-25,21.4,15.4],[-13,20.6,14.6],[-4,19.6,13.6],[3,17.8,12.4],[7,16.8,11.8]],waves:.7,sides:20,split:-8,shine:.08},
  ombru:{rows:[[-66,31,23],[-54,29,21.6],[-41,26.6,20],[-27,24,18.4],[-13,21.8,17],[-3,20.6,16.2],[4,20,15.8]],waves:1.8,sides:20,split:0,shine:.5},
};
const hanging = (id:HeroId) => {
  const {rows,split} = SKIRTS[id]!;
  return rows.map(([y,w,d],j)=>trunk(y,d+split*smooth((5-j)/3),[w*.72,d*.8],[w,-.6],[w*.74,-d*.84],-d*1.03));
};
/** The hips, or the skirt over them, for whatever is carried on the belt. */
export const girded = (id:HeroId) => surface(SKIRTS[id] ? hanging(id) : torso(patterns[id].build,[-15,-10.5,-5,2,8,12],id==='brontel'?2.4:id==='kestil'?.3:1.3));

/** Cloth that swings with the thighs. */
function skirt(t:Tailor,id:HeroId) {
  const {hip} = patterns[id].build, {waves,sides,shine} = SKIRTS[id]!, rings = hanging(id), low = rings[0].y;
  const clay = shell(cuffed(rings,'bottom',1,4),sides,chestLay(id,halfOf(rings)),{fold:(a,y)=>waves*(y/low)*(Math.sin(5*a+.7)*.7+Math.sin(8*a+y*.04)*.45)});
  const g = t.wear('hips',clay,{shine});
  // The hem follows both thighs. A point is moved into the frame each of them would hold it in, so
  // that at rest it stays where it was cut.
  const {position:p,skinIndex,skinWeight} = g.attributes;
  for (let i=0;i<p.count;i++) {
    const m = .66*smooth(-p.getY(i)/-low*1.1), left = smooth((p.getX(i)+9)/18);
    skinIndex.setXYZ(i,joints.indexOf('hips'),joints.indexOf('thighL'),joints.indexOf('thighR'));
    skinWeight.setXYZ(i,1-m,m*left,m*(1-left));
    p.setX(i,p.getX(i)-m*hip*(2*left-1));
  }
}
type Pair3 = readonly [number,number,number];

/** How big the boots are. The toes reach 20.4 cm of this ahead of the ankle. */
export const bootSize = (id:HeroId) => .94+.22*(patterns[id].build.leg-1)+(id==='brontel'?.1:0);

/** A boot with its sole, or a running shoe. */
function foot(t:Tailor,id:HeroId,s:number,side:'L'|'R') {
  const k = bootSize(id), run = id==='kestil';
  const rings = shoe(s,k,run), upper = shell(rings.upper,12,legLay(id,s,'boot'),{cap:'top'});
  t.wear(`boot${side}`,upper,{shine:run?.08:.26});
  const sole = shell(rings.sole,12,()=>[0,0],{cap:'bottom'});
  t.wear(`boot${side}`,sole,{color:run?0x9a8f86:id==='nacreth'?0x8d8f8a:0x1c1917,print:0,shine:.08});
}

/** What a hand closes round, as the direction of the bar in its frame. An open hand holds nothing. */
const grips:Record<HeroId,readonly ['x'|'y'|'z'|'open',boolean?]> = {
  pella:['y'],sivra:['z'],brontel:['x'],ombru:['open'],kestil:['open'],dorrum:['open'],veskir:['y'],nacreth:['z'],tullo:['open'],torven:['z'],
};
/** Palm, four jointed fingers and a thumb. */
function hand(t:Tailor,id:HeroId,side:'L'|'R') {
  const s = side==='L'?1:-1, {glove,face,build} = patterns[id], k = mix(.86,1,(build.arm-.84)/.6)*1.02;
  const hold = side==='L'?grips[id][0]:id==='kestil'||id==='brontel'||id==='ombru'?'z':id==='veskir'?'open':'y';
  const bareHand = id==='dorrum'||id==='veskir', tips = bareHand||id==='kestil'?face:glove;
  const skin = {color:bareHand?face:glove,print:0,shine:bareHand?.05:.13,kind:bareHand?'skin':'cloth'} as const;
  const clay = new Clay(), nails = new Clay();
  /** A finger is a bent tube: four sides, so that it reads as a finger and costs next to nothing. */
  const finger = (into:Clay,path:readonly Point[],r:number,wide:Point,from=0,to=path.length-1) =>
    cord(into,path.slice(from,to+1),share=>{ const at = from+share*(to-from); return r*(1-.1*at)*(at===path.length-1?.6:1); },4,()=>new Vector3(...wide));
  if (hold==='open') {
    // At rest the fingers curl a little toward the thigh.
    const palm = shell([[-9.4,1.4,4.1],[-6,1.7,4.4],[-1,1.9,3.7],[3,2.2,2.9]].map(([y,thin,wide])=>round(s,y*k,wide*k,thin*k,wide*k,thin*k,0,0)),8,()=>[0,0],{cap:'both'});
    t.wear(`hand${side}`,palm,skin);
    for (let f=0;f<4;f++) {
      const z = (2.9-f*1.95)*k, long = [3,3.5,3.2,2.5][f]*k, w:Point = [0,0,1];
      const path:Point[] = [[0,-8.2*k,z],[-s*.7*k,-8.8*k-long,z*1.02],[-s*2*k,-9*k-long*1.8,z],[-s*3.6*k,-9*k-long*2.2,z*.96]];
      finger(clay,path,1.05*k,w,0,2);
      finger(nails,path,1.05*k,w,2,3);
    }
    finger(clay,[[-s*.4,-1*k,3*k],[-s*1.6*k,-4.4*k,5*k],[-s*2.6*k,-7.6*k,4.9*k]],1.25*k,[0,.5,-.86]);
  } else {
    // A fist round a bar along y, turned to the bar it holds.
    const palm = shell([[-4.5,2.1,2.6],[-2.6,2.8,3.6],[2,2.8,3.7],[4.3,2.1,2.7]].map(([y,thin,wide])=>round(s,y*k,wide*k,thin*k,wide*k,thin*k,s*2.3*s*k,-1.2*k)),8,()=>[0,0],{cap:'both'});
    const bars = [palm,clay,nails];
    for (let f=0;f<4;f++) {
      const y = (3.35-f*2.2)*k, R = (3.5-.12*Math.abs(f-1.2))*k;
      const path = [.35,1.25,2.2,3.15,3.9].map((a):Point=>[s*Math.cos(a)*R*(a<.5?.9:1),y,Math.sin(a)*R*(a<2.6?1.08:.9)]);
      finger(clay,path,1.16*k,[0,1,0],0,2);
      finger(nails,path,1.16*k,[0,1,0],2,4);
    }
    finger(clay,[[s*1.4*k,4.6*k,-1.6*k],[s*.4*k,5*k,2.4*k],[-s*2.8*k,3.7*k,4.2*k]],1.32*k,[0,1,0]);
    if (hold==='z') for (const c of bars) c.bend((x,y,z)=>[x,-z,y]);
    if (hold==='x') for (const c of bars) c.bend((x,y,z)=>[y,-x*s,z]);
    t.wear(`hand${side}`,palm,skin);
  }
  t.wear(`hand${side}`,clay,skin);
  t.wear(`hand${side}`,nails,{...skin,color:tips,kind:tips===face?'skin':'cloth'});
}

/** Hair that lies on the skull: how thick it is at a turn and a height. Below zero it is not there. */
type Hair = (turn:number,height:number) => number;

function headOf(t:Tailor,id:HeroId,bare:boolean) {
  const f = faceOf(id), at = seat(f), {hair} = patterns[id];
  const put = (p:readonly number[]) => at(p[0],p[1],p[2]);
  const scale = f.size;
  const curl = {pella:pellaHair,sivra:sivraHair,veskir:veskirHair,tullo:tulloHair,nacreth:nacrethHair}[id as string] as Hair|undefined;
  const helmet = !bare && (id==='brontel'||id==='tullo'||id==='torven'), hood = !bare && id==='kestil';
  const masked = id==='torven';
  if (id!=='ombru' || bare) {
    const hide = (turn:number,h:number) => {
      const a = Math.abs(turn);
      if (curl && curl(turn,h)>.35) return true;
      if (helmet && h>15) return true;
      if (helmet && a>85 && h>8) return true;
      if (id==='brontel' && !bare && (a>75 || h<-.5)) return true;
      if (hood && (a>72 || h>17)) return true;
      if (id==='dorrum' && beard(turn,h)>.5) return true;
      return false;
    };
    const {clay,balls} = head(f,wrapped,{hide,ears:!helmet&&!hood&&id!=='nacreth',lids:!masked||bare,mouth:!masked||bare});
    t.wear('head',clay,{shine:masked?.05:.07,kind:masked?'cloth':'skin',cavity:masked?.6:1.15});
    if (!masked || bare) for (const b of balls) eyeball(t,b.at,b.r,b.s,{pella:0x5a4a22,kestil:0x5c7a5c,nacreth:0x5a6672,tullo:0x4d6b3a,dorrum:0x6a7f88}[id as string]??0x3a2618);
  }
  if (curl) t.wear('head',over(f,wrapped,{thick:curl,crown:id!=='tullo'}),{color:hair,print:id==='pella'?.35:.8,shine:id==='nacreth'?.3:.08});
  if (id==='dorrum') t.wear('head',over(f,wrapped,{thick:beard,rows:[2,3,4,5,6,7,8,9,10]}),{color:hair,print:.8,shine:.04});
  const add = (g:Parameters<Tailor['put']>[1],c:number,shine=0,glow=0) => t.put('head',g,c,shine,glow);
  const ball = (p:readonly number[],w:number,h:number,d:number,c:number,n=8,shine=0,glow=0) => { const [x,y,z]=put(p); return add(oval(x,y,z,w*scale,h*scale,d*scale,n),c,shine,glow); };
  const rod = (a:readonly number[],b:readonly number[],r:number,c:number,top=r,n=6,shine=.2) => add(tube(put(a),put(b),r*scale,top*scale,n),c,shine);
  /** A closed band round something, from rings already in the sculpture's own centimetres. */
  const skin = (rings:readonly Ring[],sides:number,finish:Finish,more:Shell={}) => {
    const moved = rings.map(r=>({y:r.y,at:r.at.map(p=>put(p))}));
    return t.wear('head',shell(moved,sides,()=>[0,0],more),{print:0,...finish});
  };
  /** A lock of hair: a tapering strand along a path, `flat` against the head. */
  const strand = (path:readonly Point[],r:number,c:number,tip=.2,flat=.6) =>
    t.wear('head',cord(new Clay(),path.map(p=>put(p) as Point),q=>r*scale*mix(1,tip,q*q)*(q?1:.8),6,
      ([x,y,z],dir)=>new Vector3(x,(y-13*scale)*.4,z).cross(dir),flat),{color:c,print:0,shine:.12});
  const plait = (path:(k:number)=>Point,n:number,r:number,c:number,dark:number) => {
    for (let i=0;i<n;i++) {
      const k = i/(n-1), [x,y,z] = path(k), size = r*(1-.45*k);
      ball([x+(i%2-.5)*size*.62,y,z],size,size*1.35,size*.86,i%2?c:dark,8,.1);
    }
  };

  switch (id) {
    case 'pella': {
      // One cloud of curls, gathered high and to the back. It gives way at the hairline and the nape.
      const g = new IcosahedronGeometry(1,4), p = g.attributes.position, n = g.attributes.normal, v = new Vector3();
      const shade = new Float32Array(p.count);
      for (let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i);
        const lump = Math.sin(v.x*6.4+1)*Math.sin(v.y*5.8-1)*Math.sin(v.z*6.1+.6)+.45*Math.sin(v.x*11+v.y*9-v.z*10);
        const r = 1+.11*lump;
        let [x,y,z] = [v.x*11.2*r,20.6+v.y*(v.y>0?11:13)*r,-4.6+v.z*10*r];
        const turn = Math.abs(Math.atan2(x,z+.8))*180/Math.PI, line = turn<56 ? 18.4 : turn<100 ? 12.4 : 6.6;
        const tuck = smooth((line-y)/2.6)*.62;
        [x,y,z] = [x*(1-tuck),mix(y,13,tuck*.3),mix(z,-1.5,tuck)];
        shade[i] = (1+.46*lump)*(1-tuck*.4);
        n.setXYZ(i,v.x/11.2,v.y/11,v.z/10);
        p.setXYZ(i,...put([x,y,z]));
      }
      g.normalizeNormals();
      // Each side of a triangle reads the painted curls from the same side of the seam.
      const curls = t.put('head',g,0x211814,.03,0,.92), uv = curls.attributes.uv;
      for (let i=0;i<p.count;i+=3) {
        const turns = [0,1,2].map(j=>Math.atan2(n.getX(i+j),n.getZ(i+j))*180/Math.PI), left = turns.some(a=>a<-90);
        turns.forEach((a,j)=>uv.setXY(i+j,...texel(...wrapped(left&&a>90?a-360:a,20+3*n.getY(i+j)))));
      }
      curls.attributes.shade.array.set(shade);
      // One wide goggle, pushed up over the brow. The frame dips over the nose and holds the glass.
      const rim = (out:number,k:number):Ring => {
        const turnOut = (p:Point):Point => { const [x,y,z] = p, up = y-17.4; return put([x,17.4+up*Math.cos(.34)+z*0,z-up*Math.sin(.34)]) as Point; };
        return {y:out,at:([[0,19.7,10],[-4.2,20,8.9],[-7.5,18,5],[-5.2,15.3,8.6],[0,16.7,10.6],[5.2,15.3,8.6],[7.5,18,5],[4.2,20,8.9]] as const).map(([x,y,z])=>turnOut([x*k,17.7+(y-17.7)*k,z+out+.7]))};
      };
      t.wear('head',shell([rim(-2.2,1.1),rim(.3,1.12),rim(1,1.04),rim(1.2,.9),rim(.4,.86)],16,()=>[0,0]),{color:0x5d5650,print:0,shine:.4});
      t.wear('head',shell([rim(.9,.9),rim(1.9,.55)],16,()=>[0,0],{cap:'top'}),{color:0x8d9a9c,print:0,shine:.95});
      for (const s of both) {
        rod([s*7.4,17.8,5.4],[s*8.2,16.8,-.6],1.15,0x3a322d,1.05,6,.2);
        add(ring(0,0,0,1.15,.17,8).rotateY(Math.PI/2).translate(...put([s*7.8,6.9,-1.9])),0xb9a27a,.7);
      }
      break;
    }
    case 'sivra': {
      // A coil of plaits pinned at the back of the head.
      for (const [r,n,z,size] of [[3.7,11,-10.4,1.75],[1.8,6,-12,1.5]] as const) for (let i=0;i<n;i++) {
        const a = i*2*Math.PI/n;
        ball([Math.sin(a)*r,15.4+Math.cos(a)*r,z],size*1.05,size,size*.85,i%2?0xa9acad:0xc3c6c6,7,.1);
      }
      for (const s of both) add(ring(0,0,0,1.25,.24,8).rotateY(Math.PI/2).translate(...put([s*8,6,-1.2])),0xd8d3c6,.85);
      break;
    }
    case 'veskir': {
      // Tight rows gathered at the nape into one thick braid.
      skin([round(1,7,2.2,2.6,2.2,2.6,0,-10.6),round(1,9.4,2.5,2.9,2.5,2.9,0,-10.8)],8,{color:0x4a382c,shine:.2});
      plait(k=>[Math.sin(k*3)*.6,8-19*k,-11.6-1.6*Math.sin(k*2.6)],9,2.9,0x3a2b23,0x2a1f1a);
      for (const s of both) plait(k=>[s*(3.4+k*.9),7-9*k,-9.6-k*.8],5,1.5,0x3a2b23,0x2a1f1a);
      break;
    }
    case 'nacreth': bob(t); break;
    case 'kestil': {
      if (!bare) hoodOf(skin,patterns.kestil.coat);
      // A fringe falls out of the hood over one eye.
      strand([[1.2,18.6,9.6],[3.6,16.6,10],[5.6,13.4,8.8],[6.6,9.4,7.2]],1.7,0x8d4526);
      strand([[-.6,18.8,9.6],[-2.6,17,10.2],[-4.8,14.6,9.2],[-6.2,11,7.6]],1.8,0x7b3a20);
      strand([[.2,18.8,9.8],[.8,17,10.3],[1,14.6,10.2]],1.2,0xa0522e);
      for (const s of both) strand([[s*6,13,7.4],[s*6.7,8.6,6.6],[s*6.2,4.2,6.6]],1.3,s>0?0x7b3a20:0x8d4526);
      break;
    }
    case 'dorrum': {
      // Heavy brows, a moustache over the mouth and a braid hanging from the beard.
      for (const s of both) {
        strand([[s*1.3,13.2,10],[s*3.4,14.1,9.6],[s*5.7,13.7,7.9]],.72,0x77726c,.4,.7);
        strand([[-s*.3,6.9,10.5],[s*1.8,6.4,10.7],[s*3.7,4.9,9.7],[s*4.9,2.6,8.6]],1.5,0xb0ada7,.3,.75);
      }
      plait(k=>[0,-2.4-9*k,8.4-1.4*k],6,1.75,0xa09d97,0x7f7c77);
      ball([0,-12.6,7],.9,1.7,.8,0x8f8c86,6);
      break;
    }
    case 'ombru': if (!bare) furnaceHood(t); break;
    case 'brontel': {
      for (const s of both) strand([[-s*.3,7,10.3],[s*1.7,6.5,10.6],[s*3.3,5,9.8],[s*4,3.4,9]],1.35,0x9d9993,.45,.75);
      for (const s of both) strand([[s*1.4,13.3,10],[s*3.4,14,9.6],[s*5.4,13.5,8.1]],.5,0x4b4540,.4,.7);
      break;
    }
  }
  if (helmet) shellHelmet(id,skin,add,ball,rod);
}

/** The hairline, measured once for the model and for its picture. */
const line = (id:HeroId,turn:number) => between(faceOf(id).hairline,Math.abs(turn))[1];
const pellaHair:Hair = (turn,h) => .9*smooth((h-line('pella',turn))/2)-.3;
// Rolls of hair run back from the brow to the coil.
const sivraHair:Hair = (turn,h) => smooth((h-line('sivra',turn))/1.8)*(1.35+.35*Math.sin(turn*.22))-.35;
const veskirHair:Hair = (turn,h) => smooth((h-line('veskir',turn))/1.4)*(.75+.42*Math.cos(turn*.42))-.3;
const tulloHair:Hair = (turn,h) => h>18 ? -1 : 1.2*smooth((h-line('tullo',turn))/2)-(Math.abs(turn)<56?.7:.3);
const nacrethHair:Hair = (turn,h) => 1.5*smooth((h-line('nacreth',turn))/2.4)-.35;
const beard:Hair = (turn,h) => {
  const a = Math.abs(turn), high = a<17 ? 3.6 : a<34 ? mix(3.6,7.2,(a-17)/17) : mix(7.2,9.6,(a-34)/44);
  if (a>92 || h<-2) return -.6;
  return (2.3+.9*Math.exp(-(((h-.4)/2.4)**2)))*smooth((high-h)/1.6)*smooth((97-a)/38)*(1+.12*Math.sin(turn*.5+h))-.4;
};

type Skin = (rings:readonly Ring[],sides:number,finish:Finish,more?:Shell) => unknown;

/** Straight black hair to the jaw: one curtain round the back that parts over the brow and turns in at the ends. */
function bob(t:Tailor) {
  const at = seat(faceOf('nacreth')), clay = new Clay(), n = 18;
  // Height, half width, how far forward and back it hangs, and where its front edge is, in degrees.
  const rows = [[3.6,7.4,7,-9.4,64],[2.3,8.6,7.8,-10.4,62],[4.4,9.3,8.2,-11,61],[8.4,9.3,8.4,-11.2,57],[12.4,8.9,8.6,-10.9,50],[16,8.5,9.4,-10.2,39],[19.2,7.4,9.2,-8.8,21],[21.8,5.5,6.6,-6.8,4],[23.7,2.9,3.4,-3.8,0]] as const;
  const grid = rows.map(([y,w,f,b,edge])=>Array.from({length:n+3},(_,i)=>{
    // The first and the last column fold back toward the cheek, which gives the edge its thickness.
    const fold = i===0||i===n+2, k = Math.min(n,Math.max(0,i-1))/n, turn = edge+(360-2*edge)*k, a = turn*Math.PI/180;
    const wave = 1+.022*Math.sin(turn*.31+y*.1), in1 = fold ? .82 : 1, c = Math.cos(a);
    return {id:clay.spot(...at(Math.sin(a)*w*wave*in1,y,-.8+c*(c>0?f+.8:-b-.8)*wave*in1)),turn:turn>180?turn-360:turn,y};
  }));
  const ink = (p:{turn:number;y:number},left:boolean) => wrapped(left&&p.turn>90?p.turn-360:p.turn,19+4*p.y/24);
  for (let j=1;j<rows.length;j++) for (let i=0;i<n+2;i++) {
    const q = [grid[j-1][i],grid[j-1][i+1],grid[j][i+1],grid[j][i]], left = q.some(p=>p.turn<-90);
    const [a,b,c,d] = q.map(p=>ink(p,left));
    clay.quad(q[0].id,q[1].id,q[2].id,q[3].id,a,b,c,d);
  }
  const last = grid[grid.length-1], peak = clay.spot(...at(0,24.3,-.6));
  for (let i=0;i<n+2;i++) clay.tri(last[i].id,last[i+1].id,peak,ink(last[i],false),ink(last[i],false),ink(last[i],false));
  t.wear('head',clay,{color:0x1b1b20,print:.9,shine:.3});
}

/** A loop in an upright plane: the edge of a hood or of a helmet window, seen from the front. */
const loop = (z:number,top:number,bottom:number,wide:number,at=.55,lean=0,k=.78,low=k):Ring => {
  const mid = mix(bottom,top,at);
  return {y:mid,at:[[0,top,z+lean],[-wide*k,mix(mid,top,k),z+lean*.7],[-wide,mid,z],[-wide*low,mix(mid,bottom,k),z-lean*.6],[0,bottom,z-lean],[wide*low,mix(mid,bottom,k),z-lean*.6],[wide,mid,z],[wide*k,mix(mid,top,k),z+lean*.7]]};
};

/** A thick hood: domed over the crown, slack where it runs into the collar, its edge rolled and slanting back to the chin. */
function hoodOf(skin:Skin,color:number) {
  const ring = (z:number,top:number,bottom:number,wide:number,at:number,lean:number,low=.64) => loop(z,top,bottom,wide,at,lean,.72,low);
  // From the back round the edge and inside the opening to the nape.
  skin([ring(-12.6,14,-2,3.4,.62,.8),ring(-11.6,18.6,-6.4,6.6,.64,.8),ring(-9,22.6,-8.6,9,.64,.4),ring(-4.8,25,-9.4,10.3,.62,.2),ring(0,25.6,-8.8,10.5,.6,.8),ring(4.4,24.7,-7,9.8,.58,2,.68),
    ring(7.4,23.3,-4.8,9,.57,2.9,.7),ring(8.1,21.8,-3.4,8.1,.58,2.7,.72),ring(6.4,20.8,-2.4,7.6,.58,1.8,.72),ring(1,20.4,-1.6,7.4,.6,0,.72),ring(-1.6,17,0,5,.6,0)],20,
    {color,shine:.05},{cap:'bottom',fold:(a,y)=>.62*Math.sin(a*4+y*1.3)+.3*Math.sin(a*2-y)});
}

/** Aluminized cloth over head and shoulders, with a deep glazed box to look out of. */
function furnaceHood(t:Tailor) {
  const lay = chestLay('ombru',()=>13);
  const hood = shell([
    trunk(-7.5,14,[12.6,10],[18,-1],[13,-10],-12.6),trunk(-3.4,13.6,[11.8,9.6],[15.6,-1],[12,-10],-12.6),trunk(1.4,12.6,[10.6,9.2],[13,-.8],[10.6,-9.6],-12),
    trunk(8,12,[9.8,9],[12,-.6],[9.8,-9.2],-11.6),trunk(16,11.8,[9.6,8.6],[11.8,-.6],[9.6,-9],-11.2),trunk(23,10.6,[8.6,7.2],[10.4,-.8],[8.4,-8],-9.8),trunk(28.4,6.8,[5.6,4.4],[6.8,-1],[5.6,-5.8],-6.8),trunk(30.6,2.6,[2,1.4],[2.6,-1],[2,-2.6],-3)],
    18,(_,y,x)=>lay(1,54+y*.86,x),{cap:'top',fold:(a,y)=>creasedHood(a,y)});
  t.wear('head',hood,{shine:.46});
}
const creasedHood = (a:number,y:number) => (Math.cos(a)>.72&&y>7&&y<22?0:.75)*(Math.sin(3*a+y*.42)*.6+Math.sin(5*a-y*.27)*.5);

type Put = (g:Parameters<Tailor['put']>[1],c:number,shine?:number,glow?:number)=>unknown;
type Ball = (p:readonly number[],w:number,h:number,d:number,c:number,n?:number,shine?:number,glow?:number)=>unknown;
type Rod = (a:readonly number[],b:readonly number[],r:number,c:number,top?:number,n?:number,shine?:number)=>unknown;

function shellHelmet(id:HeroId,skin:Skin,add:Put,ball:Ball,rod:Rod) {
  const f = faceOf(id), at = seat(f);
  const here = (g:Parameters<Tailor['put']>[1],p:Point) => g.scale(f.size,f.size,f.size).translate(...at(...p));
  /** A bowl with a rim that is lower over the ears and the nape. */
  const bowl = (brow:number,ear:number,nape:number,out:number,color:number,shine:number,crest=0) => skin([
    raised([8.6+out,6.2+out*.6,7+out,6+out*.7,0],[brow+1,brow+.6,ear+1,nape+1,nape+.6],[7+out*.6,-.6,-7.4-out*.5,-8.8-out]),
    raised([10+out,7+out*.72,8+out,6.8+out*.76,0],[brow-.5,brow-.7,ear-.5,nape-.4,nape-.6],[7.8+out*.7,-.6,-8-out*.7,-9.8-out]),
    raised([10.2+out,7.2+out*.72,8.2+out,7+out*.76,0],[brow+.9,brow+.8,ear+1.1,nape+1.2,nape+1],[7.9+out*.7,-.6,-8.1-out*.7,-10-out]),
    trunk(18.4,9.7+out,[6.9+out*.7,7.4+out*.68],[7.9+out,-.7],[6.6+out*.72,-7.4-out*.7],-9.1-out),
    trunk(21.6,7.8+out*.9,[5.6+out*.62,5.6+out*.62],[6.4+out*.9,-.7],[5.4+out*.62,-6+out*-.62],-7.3-out*.9),
    trunk(24+out*.5+crest,4.4+out*.6,[3.1+out*.42,3+out*.42],[3.7+out*.6,-.7],[3+out*.42,-3.8-out*.42],-4.6-out*.6),
  ],18,{color,shine},{cap:'top'});
  if (id==='tullo') {
    bowl(14.8,14,11.4,1.7,0xb6e03a,.2,.4);
    // Ribs over the crown, a lamp on a strap, and a chin strap that hugs the jaw.
    for (const x of [-2.6,0,2.6]) skin([[0,8,11.2],[0,23.4,8.4],[0,26,0],[0,23.6,-8.6],[0,17,-11.6]].map((_,i)=>round(1,i,.5,.62,.9,.62,x*(i===0||i===4?1.1:1),0)).map((r,i)=>({y:i,at:r.at.map(([px,,pz])=>{
      const [y,z] = [[17.6,11.6],[22.6,8.8],[25.6,0],[22.8,-8.8],[16.4,-11.9]][i], n = Math.hypot(y-13,z)||1;
      return [px,y+(y-13)/n*pz,z+z/n*pz] as Point;
    })})),6,{color:0x9cc62c,shine:.2});
    skin([raised([12.4,8.8,10.4,8.9,0],[16.4,16.2,16,14.8,14.4],[9.4,-.6,-9.7,-12.4]),raised([12.3,8.7,10.3,8.8,0],[18.4,18.2,18,16.8,16.4],[9.3,-.6,-9.6,-12.2])],16,{color:0x1f1f21,shine:.16});
    add(here(block(0,0,0,7,4.8,3.2,1),[0,17.8,12.6]),0x232326,.3);
    add(here(block(0,0,0,4.9,3.1,.9,.4),[0,17.8,14.4]),0xfff4d7,.5,1.05);
    for (const s of both) {
      rod([s*7.6,13.4,2.2],[s*6.2,3,4],.42,0x232326,.42,5);
      rod([s*6.2,3,4],[s*2.2,-.7,8],.42,0x232326,.42,5);
      const c = [0x8f4826,0x74381d];
      for (let i=0;i<9;i++) {
        const k = i/8, r = 2.1*(1-.42*k);
        ball([s*(6.6+1.3*k+(i%2-.5)*r*.55),6.4-19*k,-5.6-2.4*Math.sin(k*2.2)+3*k],r*.95,r*1.3,r*.84,c[i%2],6);
      }
      ball([s*8,-14,-4.4],.8,1.8,.8,0x7c3c1f,6);
    }
    rod([-2.2,-.7,8],[2.2,-.7,8],.42,0x232326,.42,5);
  } else {
    const police = id==='brontel';
    bowl(police?16.4:15.4,police?12.6:14,police?8:9.4,police?2.5:2,police?0x2e3338:0x2c2d2f,.28);
    if (police) {
      // A window set deep in the shell. The rim is as thick as a thumb.
      const window = [loop(-9.6,14.4,-1.8,7.6,.55),loop(-6,17,-2.8,9.8,.55),loop(2,18,-3.6,10.8,.55),loop(8,18.6,-3.8,10.6,.55),loop(11,18.2,-3.4,9.8,.55,.6),loop(11.6,16.8,-2.2,8.6,.55,.6),loop(9.4,15.6,-1.2,7.9,.55,.4),loop(6,15.2,-.8,7.4,.55),loop(1,14,.4,5.4,.55)];
      skin(window,20,{color:0x24282c,shine:.34},{cap:'bottom'});
      // What is left to see of the glass: two bright curves inside the rim.
      for (const s of both) skin([round(s,1.5,.5,.35,.5,.35,7.9,9.6),round(s,8,.7,.35,.7,.35,8.3,9.4),round(s,14,.5,.35,.5,.35,6.8,10.2)],6,{color:0xa9b7bf,shine:.95});
      add(here(block(0,0,0,6.8,4,3.2,.9),[0,21,11.6]),0x1b1d20,.3);
      add(here(block(0,0,0,5,2.5,.8,.3),[0,21,13.4]),0x3f7dff,.5,1.1);
      for (const s of both) { ball([s*10.4,9,-1],1.5,4.4,4.2,0x202326,8,.3); ball([s*11.6,9,-1],1,2.6,2.6,0x34383d,6,.4); }
    } else {
      // Smoked goggles that bridge the nose, ear cups on rails and a mount for night vision.
      const lens = (z:number,k:number) => ({y:0,at:([[0,13.8,11.2],[-4.6,14,9.6],[-7.2,12,6.2],[-5.6,9.4,8.6],[0,10.4,11.6],[5.6,9.4,8.6],[7.2,12,6.2],[4.6,14,9.6]] as const).map(([x,y,d])=>[x*k,12+(y-12)*k,d+z] as Point)});
      skin([lens(-2.4,1.14),lens(-.2,1.16),lens(.9,1.08)],16,{color:0x1a1b1d,shine:.24});
      skin([lens(.8,1.07),lens(1.1,.92),{y:0,at:lens(1.5,.5).at}],16,{color:0x3c444c,shine:.95},{cap:'top'});
      for (const s of both) {
        ball([s*9.2,9.8,-1],2.1,4.4,3.4,0x26282a,8,.25); ball([s*11,9.8,-1],1.1,3,2.4,0x3a3d3f,6,.3);
        rod([s*9.9,15.6,-6],[s*9.9,16.4,5],.8,0x1c1d1f,.8,5);
      }
      add(here(block(0,0,0,5,5.4,3,.7),[0,19.6,11.4]),0x1c1d1f,.3);
      add(here(block(0,0,0,2.8,2.6,2.6,.4),[0,21,13.4]),0x34373a,.35);
      rod([-9.4,7.2,1.2],[-6.6,4.4,8.4],.36,0x1c1d1f,.36,5); ball([-5.4,4.3,9.6],1.2,.9,.9,0x17181b,6);
    }
  }
}

/** A wet ball with a coloured ring and a pupil, set behind the lids. */
function eyeball(t:Tailor,at:Point,r:number,s:number,iris:number) {
  const clay = [new Clay(),new Clay(),new Clay()], n = 8, o:Pair = [0,0], look = -s*.05;
  const spot = (c:Clay,turn:number,a:number) => {
    const x = Math.sin(turn)*Math.cos(a)+look, y = Math.sin(turn)*Math.sin(a), z = Math.sqrt(Math.max(.02,1-x*x-y*y));
    return c.spot(at[0]+x*r,at[1]+y*r,at[2]+z*r);
  };
  [[0,.28],[.28,.63],[.63,1.35]].forEach(([from,to],j)=>{
    const c = clay[j];
    for (let i=0;i<n;i++) {
      const a = i*2*Math.PI/n, b = (i+1)*2*Math.PI/n;
      if (!j) c.tri(spot(c,0,0),spot(c,to,a),spot(c,to,b),o,o,o);
      else c.quad(spot(c,from,a),spot(c,to,a),spot(c,to,b),spot(c,from,b),o,o,o,o);
    }
  });
  clay.forEach((c,j)=>t.wear('head',c,{color:[0x0a0707,iris,0xc9beb0][j],print:0,shine:.6,kind:'eye',cavity:0}));
}
