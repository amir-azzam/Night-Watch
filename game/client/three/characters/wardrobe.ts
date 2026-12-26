import { Color, IcosahedronGeometry, Vector3 } from 'three';
import type { HeroId } from '../../../shared/types';
import limbs from './limbs.json';
import { block, cut, joints, oval, ring, tube, type Lay, type Tailor, type Panel } from './rig';

interface Pattern {
  height:number; width:number;
  // Centres of the two orthographic views in the sheet, and half the width of the drawn chest.
  front:number; back:number; girth:number;
  coat:number; pants:number; boots:number; glove:number; crown:number;
  face:number; chin:number; brow:number;
}
export const patterns:Record<HeroId,Pattern> = {
  pella:   { height:184,width:.96,front:292,back:772,girth:57,coat:0x2b2a2b,pants:0x2b2a2b,boots:0x1a1a1b,glove:0x5b3a24,crown:0x15110f, face:0x7a4b32,chin:206,brow:166 },
  sivra:   { height:178,width:1.04,front:288,back:741,girth:76,coat:0x1e2a44,pants:0x1e2a44,boots:0x141416,glove:0x3e7fc1,crown:0xc4c8cc, face:0x5a3a28,chin:188,brow:130 },
  brontel: { height:198,width:1.38,front:288,back:797,girth:96,coat:0x3b4148,pants:0x3b4148,boots:0x141619,glove:0x17181b,crown:0x2e3338, face:0xb7896b,chin:190,brow:145 },
  ombru:   { height:194,width:1.16,front:302,back:760,girth:88,coat:0xc9ced3,pants:0x39393d,boots:0x23262a,glove:0x898986,crown:0xc9ced3, face:0x17181b,chin:214,brow:135 },
  kestil:  { height:182,width:.89,front:295,back:767,girth:56,coat:0xe23b3b,pants:0x17181b,boots:0x272427,glove:0x17181b,crown:0xe23b3b, face:0xe3b393,chin:186,brow:134 },
  dorrum:  { height:206,width:1.36,front:309,back:770,girth:98,coat:0xf5c518,pants:0x5b432c,boots:0x3a2a1c,glove:0xb88b6e,crown:0xd9b49a, face:0xd9b49a,chin:180,brow:121 },
  veskir:  { height:196,width:.94,front:266,back:800,girth:62,coat:0x34373b,pants:0x3a3d40,boots:0x4a3522,glove:0x3b271d,crown:0x0f0d0c, face:0x3b271d,chin:178,brow:123 },
  nacreth: { height:176,width:1,front:303,back:753,girth:75,coat:0xe6e4dc,pants:0x3a434d,boots:0xc9ccc8,glove:0x27272a,crown:0x101012, face:0xc49a74,chin:174,brow:125 },
  tullo:   { height:158,width:.97,front:318,back:755,girth:64,coat:0x6e757b,pants:0x6e757b,boots:0x1b1c1f,glove:0x1b1c1f,crown:0xb6e03a, face:0xe3b797,chin:192,brow:141 },
  torven:  { height:192,width:1.12,front:253,back:831,girth:74,coat:0x4b5240,pants:0x4b5240,boots:0x20231f,glove:0x242323,crown:0x28292b, face:0x17181b,chin:189,brow:137 },
};

const mix = (a:number,b:number,k:number) => a+(b-a)*k;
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
function legLay(id:HeroId,s:number,py:(height:number)=>number):Lay {
  return (view,height,across) => {
    const y = py(height), rows = limbs[id].legs[view][(s>0)===(view===0)?1:0];
    const at = Math.min(rows.length-1.001,Math.max(0,(y-360)/20)), i = Math.floor(at);
    const lo = mix(rows[i][0],rows[i+1][0],at-i), hi = mix(rows[i][1],rows[i+1][1],at-i);
    return [(lo+hi)/2+(view?-across:across)*(hi-lo)*.49,Math.min(y,702)];
  };
}

export function dress(t:Tailor,id:HeroId) {
  const {front:f,back:b,girth,coat,pants,boots,glove,crown,face,chin,brow} = patterns[id];
  const panel:Panel = [f,b];
  const slim = id==='kestil';
  const armored = id==='brontel' || id==='torven';
  const silver = id==='ombru';
  const vest = id==='dorrum';
  const hem = id==='pella'? 59 : silver ? 28 : id==='nacreth'? 48 : 0;
  const neckline = id==='pella'?37:0;
  const base = id==='torven'?0x272729:coat;
  const g = girth/66;
  t.cloth('spine',base,panel,[
    [-3,16,11,432,61*g],[6,15,11,399,58*g],[10,16,12,376,57*g],[14,15,11,354,55*g],
    [24,17,12,309,62*g],[32,19,13,278,66*g,0,1],[40,20,12,247,69*g],[46,20,11,219+neckline*.6,67*g],
    [50,16,10,205+neckline*.8,56*g],[53,9,8,192+neckline,32*g],[54,.1,.1,191+neckline,1],
  ],slim?.026:.034,silver?.48:.06);
  t.cloth('hips',pants,panel,[[-10,11,9,484,50*g],[-7,16,11,468,62*g],[2,18,12,434,65*g],[10,16,11,397,55*g],[12,.1,.1,396,1]]);
  // Waist and collar hide the joins when the chest counter-rotates.
  t.cloth('hips',slim?coat:0x302826,panel,[[3,17.4,12,427,61*g],[4,18,12.8,423,62*g],[10,17.8,12.6,397,61*g],[11,16,11,393,58*g]]);
  t.put('spine',tube([0,46,0],[0,61,1],8,7),armored||silver||slim?base:face);
  // His hood ends in a cape over the shoulders. Its folds are drawn just under the window.
  if (silver) t.cloth('spine',base,(view,y,x)=>[(view?b-x*52:f+x*52),(view?128:122)-(y-48)*3.4],[[45,17.5,14.5],[48,16.5,14],[53,13.4,12],[58,11.5,10.6],[61,9,9]],.03,.46);
  else if (!vest && id!=='pella' && id!=='tullo') t.put('spine',cut([[46,11,10],[49,12,11],[54,11.5,10],[55,8,8]],16),base);
  const hood = slim || silver;
  const w = hood?13:armored?12:10.1;
  const u = hood?47:armored?46:id==='pella'?29:id==='nacreth'||id==='sivra'?39:32;
  // The eyes are drawn on row brow+11 and sit 10 cm above the neck joint.
  const row = (y:number) => id==='ombru' ? 202-5*y : y<10 ? mix(chin,brow+11,(y+4)/14) : mix(brow+11,96,(y-10)/15);
  const jawW = id==='pella'?.65:.77;
  const jawU = id==='pella'?.48:.72;
  const cheekU = id==='pella'?.64:.91;
  t.cloth('head',face,panel,([[-5,.2,.2,1,3],[-4,w*.52,7,u*(id==='pella'?.36:.52),3],[0,w*jawW,10,u*jawU,2],
    [5,w*.95,11.4,u*cheekU,1],[10,w,12,u,.6],[14,w,12,u,0],[18,w*.96,11.3,u*.91,0],[22,w*.74,9,u*.72,0],[24,w*.48,6,u*.44,0],[25,.15,.15,1,0]] as const)
    .map(([y,wide,deep,half,z])=>[y,wide,deep,row(y),half,0,z]),hood?.022:.003,silver?.46:.06);
  if(id==='pella') t.put('head',oval(0,12,-5,10.6,12,10),crown);
  if(!hood && !armored && id!=='tullo') {
    for(const s of [-1,1]) t.put('head',oval(9.4*s,7,.4,1.3,2.6,1.7,7),face);
    t.print('head',oval(0,7,12.2,1.5,2.4,1.5,8),(x,y)=>[f+x*u/w,row(y)-84],.08);
  }
  if(hood || id==='nacreth') {
    const r = hood?14.3:12.3;
    t.cloth('head',crown,[b,b,silver?1:.64],[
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
    const k = slim?.86:1;
    t.cloth(`thigh${side}`,pants,legLay(id,s,y=>363-3.48*y),[
      [-46,6*k,7,607,19],[-43,7*k,8,588,21],[-36,7.5*k,8,557,23],
      [-31,8.5*k,9,542,25],[-28,8*k,8.5,525,26],[-17,9*k,10.5,495,28],[-7,10*k,11,463,30],[2,9*k,10,440,29],[5,5,5,425,15],
    ],slim?.008:.04);
    t.cloth(`shin${side}`,pants,legLay(id,s,y=>498-3.97*y),[[-42,5.3,6,749,16],[-35,5,6,722,15],[-32,6.4*k,7,713,18],
      [-29,7.2*k,8,702,20],[-26,6*k,7,686,19],[-19,7*k,8.4,660,21,0,-1],
      [-13,7.5*k,8.5,638,22,0,-1],[-8,6.7*k,7,620,20],[0,7*k,7.8,582,20],[4,5,6,572,15]],slim?.01:.037);
    t.cloth(`boot${side}`,boots,legLay(id,s,y=>670-3.95*y),[[-9,6.2,12,789,21,0,5],[-8,6.8,13.5,785,22,0,5],[-5,6.9,13.7,773,22,0,5],
      [-2,6.4,12,757,20,0,4],[1,6,9,744,18,0,2],[6,5.7,7,724,15],[10,6,7,715,16],[11,4,5,714,12]]);
    t.put(`boot${side}`,block(0,-8,5,13.5,3.2,26,1.4),0x211d1b);
    const shin = legLay(id,s,y=>498-3.97*y), thigh = legLay(id,s,y=>363-3.48*y);
    if(armored||slim||vest||id==='tullo')
      t.print(`shin${side}`,block(0,{kestil:4,torven:-1.8,dorrum:-3.2,tullo:1.5}[id as string]??-11,6.4,12.6*k,17,4.4,1.8),(x,y)=>shin(0,y,x/8.6),.26);
    if(id==='brontel') {
      t.print(`shin${side}`,block(0,-25,6.6,11.4,9,4,1.4),(x,y)=>shin(0,y,x/8.6),.26);
      t.print(`thigh${side}`,block(0,-22.5,7.4,14,21,4.6,1.8),(x,y)=>thigh(0,y,x/10.4),.26);
    }
    // Cargo pockets sit on the outside of the thigh, so they take the outer edge of the leg.
    if(!slim && !hem) t.print(`thigh${side}`,block(s*8.4,-17,.6,4.4,17,13,1.8),(x,y,z)=>thigh(z>0?0:1,y,s*(.95-Math.abs(z-.6)*.075)));
    const sleeve = vest?0x533927:id==='torven'?coat:id==='veskir'?0x3a3d40:coat;
    t.cloth(`arm${side}`,sleeve,sleeveLay(id,s,0,6,-34),[
      [-34,5.4,6,350,15],[-30,6.7,7,338,19],[-26,7.9,8,325,21],[-24,7,7,315,20],
      [-20,7.7,8.4,305,21],[-13,8.1,8.6,273,22],[-5,8.8,9,270,21],[1,8.3,8.5,267,18],[5,6,6,273,13],[7,.2,.2,278,1]
    ],.041,silver?.46:.08);
    const cuff = id==='pella'?glove:vest||id==='tullo'?face:sleeve;
    t.cloth(`sleeve${side}`,cuff,sleeveLay(id,s,1,3,-33),[
      [-33,4,4.3,437,12],[-29,5.4,5.4,421,14],[-25,5.8,6,402,17],[-22,5.1,5.6,395,16],
      [-13,6,6.7,375,17],[-7,6.8,7,359,18],[-2,6.7,6.8,341,18],[2,5.7,6,325,15],[4,3,4,319,10]
    ],vest?.008:.03,silver?.41:.09);
    // A darker palm shows as a line between the curled fingers.
    const palm=new Color(glove).multiplyScalar(.6).getHex();
    t.put(`hand${side}`,oval(0,0,0,4.9,6.4,4.9),palm);
    t.put(`hand${side}`,oval(s*1.4,.4,-1,4.4,6,4.6),glove);
    for(let j=-1;j<=2;j++) t.put(`hand${side}`,oval(-s*2.6,j*2.5-1.2,2,3.1,1.12,4.1,6),glove);
    t.put(`hand${side}`,oval(-s*3.5,2,2,2.2,3.2,3.4,7),glove);
  }
  if(armored || id==='tullo') {
    for (const s of [-1,1]) {
      t.put('head',oval(11*s,9,-1,3.3,6,5),0x2b2e2a,.3);
      t.put('head',oval(13*s,9,-1,2,4,3.5),0x17181b,.25);
    }
    // The shell carries the drawn straps, seams and lamp mount from its rim to its crown.
    const rim = id==='brontel'?55:id==='tullo'?58:52;
    const topY = id==='tullo'?16:11;
    const shell = (view:0|1,y:number,x:number) => [(view?b-x*50:f+x*(id==='brontel'?52:44)),mix(view?rim+22:rim,topY,(y-12)/15)] as const;
    // Blend Tullo's vivid #B6E03A safety-lime pigment into her helmet shell so lighting never washes it pale yellow.
    t.cloth('head',crown,shell,[[12,13,14],[13,13.7,15.2],[15,13.3,14.8],[20,12.6,13.6],[24,10,11],[26,7,8],[27,.1,.1]],0,id==='tullo'?.14:.3,0,id==='tullo'?.58:1);
    t.put('head',tube([0,12.2,0],[0,13.6,0],14,13.8,20).scale(1,1,1.11),0x1e1d1d,.25);
    t.print('head',block(0,17,14.6,9.4,6.4,4.4,1),(x,y)=>[f+x*3.4,mix(rim,topY,(y-12)/15)],.3);
    if(id!=='torven') t.put('head',block(0,17.2,16.7,6,3.6,1,.4),armored?0x3f7dff:0xfff4d7,.5,1);
  }
  if (id==='pella') {
    // Sculpted layered afro silhouette with organic matte curl undulation (no discrete black beads).
    const puff=(cx:number,cy:number,cz:number,wx:number,hy:number,dz:number,detail:number,phase:number)=>{
      const g=new IcosahedronGeometry(1,detail), p=g.attributes.position, v=new Vector3();
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);
        const ripple=1
          +.075*Math.sin(v.x*6.5+phase)*Math.cos(v.y*6.2-phase*.7)
          +.055*Math.sin(v.z*7.4+v.y*5.8+phase*1.3)
          +.038*Math.cos(v.x*11.5-v.z*10.2+v.y*9.6);
        p.setXYZ(i,cx+v.x*wx*ripple,cy+v.y*hy*ripple,cz+v.z*dz*ripple);
      }
      g.computeVertexNormals();
      return g;
    };
    t.put('head',puff(0,20.0,-5.4,14.8,12.6,14.0,3,0),0x1c1512,0);
    t.put('head',puff(0,24.2,-6.0,11.6,8.8,11.0,2,1.7),0x241b17,0);
    t.put('head',puff(-9.0,17.8,-6.6,8.2,8.8,8.4,2,3.1),0x201814,0);
    t.put('head',puff(9.0,17.8,-6.6,8.2,8.8,8.4,2,4.4),0x201814,0);
    t.put('head',puff(0,11.8,-9.8,9.8,7.2,7.8,2,5.6),0x1a1310,0);
    for(const s of [-1,1]) {
      t.put('head',ring(4.9*s,20.4,9.4,3.7,1.1,12).rotateX(-.12),0x4a423b,.5);
      t.put('head',oval(s*4.9,20.6,8.2,3.45,3.3,1.45),0x6d7a80,.9);
    }
  }
  // The coiled bun is in the drawing of her back.
  if (id==='sivra') t.print('head',oval(0,13,-13.2,6,6,4.6,14),(x,y)=>[741-x*3.9,57-(y-13)*3.9],.08);
  if (id==='veskir'||id==='tullo') {
    const count = id==='tullo'?2:1;
    for(let s=0;s<count;s++) for(let i=0;i<10;i++) {
      const x = (s-(count-1)/2)*15+Math.sin(i*2.7)*1.5;
      const hair = id==='tullo'?(i%2?0x5e2616:0x763520):i%2?crown:0x2a211c;
      // A plait: the tufts swing from side to side and shrink toward the tip.
      const r = 1.06-i*.05;
      t.put('head',oval(x+(i%2-.5)*1.7,8-i*3.1,-9.5-Math.min(i,3)*1.1,3*r,3.6*r,2.8*r,7),hair);
    }
  }
}
