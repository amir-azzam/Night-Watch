import type { HeroId } from '../../../shared/types';
import { block, cut, joints, oval, ring, tube, type Tailor, type Panel } from './rig';

interface Pattern {
  height:number; width:number;
  // Centres of the two orthographic views in the sheet. Legs splay toward the boots.
  front:number; back:number; stance:number;
  coat:number; pants:number; boots:number; glove:number; crown:number;
  face:number; chin:number; brow:number;
}
export const patterns:Record<HeroId,Pattern> = {
  pella:   { height:184,width:.96,front:292,back:772,stance:54,coat:0x2b2a2b,pants:0x2b2a2b,boots:0x1a1a1b,glove:0x5b3a24,crown:0x15110f, face:0x7a4b32,chin:222,brow:148 },
  sivra:   { height:178,width:1.04,front:288,back:741,stance:69,coat:0x1e2a44,pants:0x1e2a44,boots:0x141416,glove:0x3e7fc1,crown:0xc4c8cc, face:0x5a3a28,chin:192,brow:124 },
  brontel: { height:198,width:1.28,front:288,back:797,stance:77,coat:0x3b4148,pants:0x3b4148,boots:0x141619,glove:0x17181b,crown:0x2e3338, face:0xb7896b,chin:196,brow:140 },
  ombru:   { height:194,width:1.16,front:302,back:760,stance:87,coat:0xc9ced3,pants:0x39393d,boots:0x23262a,glove:0x898986,crown:0xc9ced3, face:0x17181b,chin:214,brow:135 },
  kestil:  { height:182,width:.89,front:295,back:767,stance:69,coat:0xe23b3b,pants:0x17181b,boots:0x272427,glove:0x17181b,crown:0xe23b3b, face:0xe3b393,chin:188,brow:132 },
  dorrum:  { height:206,width:1.22,front:309,back:770,stance:79,coat:0xf5c518,pants:0x5b432c,boots:0x3a2a1c,glove:0xd9b49a,crown:0xd9b49a, face:0xd9b49a,chin:196,brow:127 },
  veskir:  { height:196,width:.94,front:266,back:800,stance:59,coat:0x34373b,pants:0x3a3d40,boots:0x4a3522,glove:0x3b271d,crown:0x0f0d0c, face:0x3b271d,chin:179,brow:120 },
  nacreth: { height:176,width:1,front:303,back:753,stance:64,coat:0xe6e4dc,pants:0x3a434d,boots:0xc9ccc8,glove:0x27272a,crown:0x101012, face:0xc49a74,chin:178,brow:120 },
  tullo:   { height:158,width:.97,front:318,back:755,stance:62,coat:0x6e757b,pants:0x6e757b,boots:0x1b1c1f,glove:0x1b1c1f,crown:0xb6e03a, face:0xe3b797,chin:191,brow:144 },
  torven:  { height:192,width:1.12,front:253,back:831,stance:65,coat:0x4b5240,pants:0x4b5240,boots:0x20231f,glove:0x242323,crown:0x28292b, face:0x17181b,chin:195,brow:137 },
};

const sleeves:Record<HeroId,[number,number,number,number]>={
  pella:[355,710,380,687], sivra:[380,649,394,635],
  brontel:[160,927,137,939], ombru:[394,668,408,654],
  kestil:[367,690,396,665], dorrum:[428,651,442,637],
  veskir:[358,708,372,694], nacreth:[385,673,683,824],
  tullo:[410,663,424,649], torven:[145,745,736,736],
};

export function dress(t:Tailor,id:HeroId) {
  const {front:f,back:b,stance,coat,pants,boots,glove,crown,face,chin,brow} = patterns[id];
  const panel:Panel = [f,b];
  const slim = id==='kestil';
  const armored = id==='brontel' || id==='torven';
  const silver = id==='ombru';
  const vest = id==='dorrum';
  const hem = id==='pella'? 59 : silver ? 28 : id==='nacreth'? 48 : 0;
  const neckline = id==='pella'?37:0;
  const base = id==='torven'?0x272729:coat;
  t.cloth('spine',base,[f,b,id==='torven'||id==='sivra'?.36:id==='nacreth'?.65:.84],[
    [-3,16,11,432,61],[6,15,11,399,58],[10,16,12,376,57],[14,15,11,354,55],
    [24,17,12,309,62],[32,19,13,278,66,0,1],[40,20,12,247,69],[46,20,11,219+neckline*.6,67],
    [50,16,10,205+neckline*.8,56],[53,9,8,192+neckline,32],[54,.1,.1,191+neckline,1],
  ],slim?.026:.034,silver?.48:.06);
  t.cloth('hips',pants,panel,[[-10,11,9,484,50],[-7,16,11,468,62],[2,18,12,434,65],[10,16,11,397,55],[12,.1,.1,396,1]]);
  // Waist and collar hide the joins when the chest counter-rotates.
  t.put('hips',cut([[3,17.4,12],[4,18,12.8],[10,17.8,12.6],[11,16,11]],20),slim?coat:0x302826);
  t.put('hips',block(0,7,12.8,8,5,1.5,.5),0x797774,.55);
  t.put('spine',tube([0,46,0],[0,61,1],8,7),armored||silver||slim?base:face);
  if (!vest && id!=='pella' && id!=='tullo') t.put('spine',cut([[46,11,10],[49,12,11],[54,11.5,10],[55,8,8]],16),base);
  const hood = slim || silver;
  const w = hood?13:armored?12:10.1;
  const u = hood?47:armored?46:id==='pella'?29:id==='nacreth'||id==='sivra'?39:32;
  t.cloth('head',face,[f,b,.97],[
    [-5,.2,.2,chin,1,0,3],[-4,w*.52,7,chin-2,u*.52,0,3],[0,w*.77,10,chin-10,u*.72,0,2],
    [5,w*.97,11.4,chin-24,u*.91,0,1],[10,w,12,brow+11,u,0,.6],[14,w,12,brow-2,u],
    [18,w*.96,11.3,brow-14,u*.91],[22,w*.74,9,105,u*.72],[24,w*.48,6,99,u*.44],[25,.15,.15,95,1]
  ],hood?.022:.003,silver?.46:.06);
  if(id==='pella') t.put('head',oval(0,12,-5,10.6,12,10),crown);
  if(!hood && !armored && id!=='tullo') {
    for(const s of [-1,1]) t.put('head',oval(9.4*s,7,.4,1.3,2.6,1.7,7),face);
    t.put('head',oval(0,6.9,12.5,1.3,2,1.15,7),face);
  }
  if(hood || id==='nacreth') {
    const r = hood?14.3:12.3;
    t.cloth('head',crown,[b,b,.64],[
      [-5,r*.79,9,195,35,0,-4],[1,r,11,172,42,0,-4],[12,r,12,147,41,0,-3],
      [21,r*.84,11,114,36,0,-2],[25,r*.49,7,101,21,0,-2],[26,.2,.2,96,1]
    ],.026,silver?.52:.06);
  }
  if(hem) {
    const wide = silver?37:id==='pella'?24:29;
    const y = silver?681:id==='pella'?575:591;
    const cloth = t.cloth('hips',id==='pella'?0x343434:coat,panel,[
      [hem-94,wide,wide*.7,y,wide*3.45],[hem-92,wide*.99,wide*.7,y-7,wide*3.46],
      [(hem-94)*.66,wide*.88,wide*.61,y-62,wide*3.1],[-9,22,15,478,78],[3,19,13,429,68],[10,17,12,403,57]
    ],.038,silver?.52:.08);
    // Move the hem with each thigh while keeping the waist pinned.
    const {position,skinIndex,skinWeight} = cloth.attributes;
    for(let i=0;i<position.count;i++){
      const mix = Math.min(.67,Math.max(0,-position.getY(i)/(94-hem)));
      skinIndex.setY(i,joints.indexOf(position.getX(i)>0?'thighL':'thighR'));
      skinWeight.setXY(i,1-mix,mix);
    }
  }
  for(const side of ['R','L'] as const) {
    const s = side==='L'?1:-1;
    const thigh = s*(stance*.7), shin = s*stance;
    const leg:Panel = [f+thigh,b-thigh,.74];
    const lower:Panel = [f+shin,b-shin,.81];
    const k = slim?.86:1;
    const top = id==='ombru'||id==='nacreth'? .12:.82;
    t.cloth(`thigh${side}`,pants,[leg[0],leg[1],top],[
      [-46,6*k,7,607,19],[-43,7*k,8,588,21],[-36,7.5*k,8,557,23],
      [-31,8.5*k,9,542,25],[-28,8*k,8.5,525,26],[-17,9*k,10.5,495,28],[-7,10*k,11,463,30],[2,9*k,10,440,29],[5,5,5,425,15],
    ],slim?.008:.04);
    t.cloth(`shin${side}`,pants,lower,[[-42,5.3,6,749,16],[-35,5,6,722,15],[-32,6.4*k,7,713,18],
      [-29,7.2*k,8,702,20],[-26,6*k,7,686,19],[-19,7*k,8.4,660,21,0,-1],
      [-13,7.5*k,8.5,638,22,0,-1],[-8,6.7*k,7,620,20],[0,7*k,7.8,582,20],[4,5,6,572,15]],slim?.01:.037);
    t.cloth(`boot${side}`,boots,lower,[[-9,6.2,12,789,21,0,5],[-8,6.8,13.5,785,22,0,5],[-5,6.9,13.7,773,22,0,5],
      [-2,6.4,12,757,20,0,4],[1,6,9,744,18,0,2],[6,5.7,7,724,15],[10,6,7,715,16],[11,4,5,714,12]]);
    t.put(`boot${side}`,block(0,-8,5,13.5,3.2,26,1.4),0x19181a);
    if(armored||slim||vest||id==='tullo'){
      t.put(`shin${side}`,block(0,-1,6.6,12*k,15,4,1.8),slim?0x6b7075:0x242324,.23);
      t.put(`shin${side}`,block(0,0,8.5,9*k,10,1.8,.9),slim?0x555759:0x393639,.32);
    }
    if(!slim && !hem) {
      t.put(`thigh${side}`,block(s*8,-19,0,5,15,13,2),pants);
      t.put(`thigh${side}`,block(s*9,-14,0,5,5,14,1),pants);
    }
    const sleeve = vest?0x533927:id==='torven'?coat:id==='veskir'?0x3a3d40:coat;
    // Sample the other sleeve where a shield, gun or glove covers the fabric.
    const [front,back,foreFront,foreBack]=sleeves[id];
    const arm:Panel = [front,back,vest||id==='nacreth'?.42:.58];
    t.cloth(`arm${side}`,sleeve,arm,[
      [-34,5.4,6,350,15],[-30,6.7,7,338,19],[-26,7.9,8,325,21],[-24,7,7,315,20],
      [-20,7.7,8.4,305,21],[-13,8.1,8.6,273,22],[-5,8.8,9,270,21],[1,8.3,8.5,267,18],[5,6,6,273,13],[7,.2,.2,278,1]
    ],.041,silver?.46:.08);
    const cuff = id==='pella'?glove:vest||id==='tullo'?face:sleeve;
    t.cloth(`sleeve${side}`,cuff,[foreFront,foreBack,vest||id==='tullo'?.12:.53],[
      [-33,4,4.3,437,12],[-29,5.4,5.4,421,14],[-25,5.8,6,402,17],[-22,5.1,5.6,395,16],
      [-13,6,6.7,375,17],[-7,6.8,7,359,18],[-2,6.7,6.8,341,18],[2,5.7,6,325,15],[4,3,4,319,10]
    ],vest?.008:.03,silver?.41:.09);
    t.put(`hand${side}`,oval(0,0,0,5.2,6.8,5.2),glove);
    for(let j=-1;j<=2;j++) t.put(`hand${side}`,oval(-s*2.6,j*2.1-1,2,2.8,1.4,3.7,6),glove);
    t.put(`hand${side}`,oval(-s*3.5,2,2,2.2,3.2,3.4,7),glove);
    if(id==='sivra'){
      for(const [joint,y,r] of [[`arm${side}`,-19,8.4],[`shin${side}`,-26,7.8]] as const)
        t.put(joint,tube([0,y,0],[0,y+4,0],r,r),0xc9ced3,.27);
    }
  }
  if(armored || id==='tullo') {
    for (const s of [-1,1]) {
      t.put('head',oval(11*s,9,-1,3.3,6,5),0x2b2e2a,.3);
      t.put('head',oval(13*s,9,-1,2,4,3.5),0x17181b,.25);
    }
    t.put('head',cut([[12,13,14],[13,13.5,15],[15,13.2,14.7],[20,12.6,13.6],[24,10,11],[26,7,8],[27,.1,.1]],20),crown,.32);
    t.put('head',tube([0,13,0],[0,15.7,0],13.9,13.7,20).scale(1,1,1.11),0x212125,.21);
    t.put('head',block(0,16,15,9,6,4,1),0x17181b,.27);
    if(id!=='torven') t.put('head',block(0,16,17,6,3.8,1,.4),armored?0x3f7dff:0xfff4d7,.5,1);
  }
  if (id==='pella') {
    t.put('head',oval(0,19,-6,14,13,13,16),crown);
    for(let i=0;i<53;i++){
      const a=i*2.4, y=i/26-1, r=Math.sqrt(1-y*y);
      t.put('head',oval(13*r*Math.cos(a),19+11*y,-6+12*r*Math.sin(a),3.7,3.6,3.9,6),i%3?crown:0x241b18);
    }
    for(const s of [-1,1]) {
      t.put('head',ring(4.6*s,17,10,3.8,1.1,12).scale(1,.98,1),0x332e29,.46);
      t.put('head',oval(s*4.6,16.6,10,3.45,2.94,1.45),0x7b8b94,.83);
    }
  }
  if (id==='veskir'||id==='tullo'||id==='sivra'||vest) {
    const count = id==='tullo'?2:1;
    for(let s=0;s<count;s++) for(let i=0;i<(vest?5:10);i++) {
      const x = (s-(count-1)/2)*15+Math.sin(i*2.7)*1.5;
      const hair = id==='tullo'?0xa8452e:vest?0x8f9294:crown;
      const y = vest?1-i*2:id==='sivra'?10+4*Math.cos(i*1.7):9-i*3.5;
      const z = vest?11:id==='sivra'?-11:Math.min(-7,-7-i*2);
      t.put('head',oval(x,y,z,3.4,4,3,7),hair);
    }
  }
}
