import * as T from 'three';
import type { HeroId } from '../../shared/types';
import { block, cut, joints, oval, ring, tube, type Point, type Tailor } from './characters/rig';

const steel=0x8a9096, iron=0x4a4f55, black=0x17181b, leather=0x4a3522;
const pink=0xff5fa2, blue=0x3f7dff, cyan=0x6fe0ff, violet=0xa77bff, amber=0xff7a1a;
const both = [-1,1];
const circle = (i:number,n:number,r:number):Point => [Math.sin(i*2*Math.PI/n)*r,0,Math.cos(i*2*Math.PI/n)*r];

export function outfit(t:Tailor,id:HeroId,ev:boolean) {
  const back = (g:T.BufferGeometry,c:number,m=.2,e=0)=>t.put('spine',g,c,m,e);
  const belt = (g:T.BufferGeometry,c:number,m=.2,e=0)=>t.put('hips',g,c,m,e);
  const right = (g:T.BufferGeometry,c:number,m=.44,e=0)=>t.put('handR',g,c,m,e);
  const left = (g:T.BufferGeometry,c:number,m=.44,e=0)=>t.put('handL',g,c,m,e);
  function hose(from:Point,to:Point){
    const curve = new T.CatmullRomCurve3([from, new T.Vector3(-27,19,-13).toArray(),[-25,7,9],to].map(p=>new T.Vector3(...p)));
    back(new T.TubeGeometry(curve,18,2,7),black);
    for(let i=0;i<20;i++) {
      const p = curve.getPoint(i/20);
      back(tube(p.toArray(),p.addScaledVector(curve.getTangent(i/20),.8).toArray(),2.2,2.2,6),iron);
    }
  }
  if(['torven','sivra','ombru','nacreth','tullo'].includes(id)) for(const s of both){
    back(block(12*s,32,10.5,5,38,3,1).rotateZ(-s*.03),0x29282a);
    back(block(s*13,48,0,5.3,5,23,2),0x363332);
    back(block(s*13,39,12.5,5.6,6,1.8,.6),steel,.62);
    back(block(s*13,39,13.6,4,4.7,.8),black);
  }
  if(id!=='ombru' && id!=='kestil') for(const s of both) {
    belt(block(17*s,4,-2,8,12,12,1.7),id==='dorrum'?leather:0x29272a);
    belt(block(18*s,8,-2,8.5,5,13,1.4),id==='dorrum'?0x6e4e35:0x403c39);
  }
  switch(id) {
    case 'pella': {
      for(let i=0;i<8;i++){
        const x=-12+i*3.6, y=19+i*3.4, z=14-Math.abs(x)*.21;
        back(tube([x-2,y+2,z],[x+3,y-3,z],1.6),iron,.54);
        back(tube([x-3,y+3,z],[x-1.5,y+1.5,z],1.7),pink,.3,.55);
      }
      right(tube([0,-86,0],[0,99,0],2.1,2.5),steel);
      for(const y of [-86,-39,-7,7,45,82,96]) right(tube([0,y,0],[0,y+4,0],3.2),black);
      right(tube([0,85,0],[0,102,0],3,8),iron);
      const count=ev?6:3;
      for(let i=0;i<count;i++) {
        const [x,,z]=circle(i,count,ev?7.5:4.8);
        right(tube([x,99,z],[x,123,z],3.7,4.1),iron);
        for (const y of [102,119]) right(tube([x,y,z],[x,y+2,z],4.3),steel);
        right(tube([x,122,z],[x,124,z],3.6),pink,.35,1);
        right(tube([x,124,z],[x*.7+2,128+7*(i%3),z*.6],2.9,.1,6),pink,0,1.6);
      }
      right(oval(0,128,0,4,11,4),ev?0xffe3eb:pink,0,2);
      break;
    }
    case 'sivra': {
      for(const s of both) {
        back(tube([9*s,53,6],[6*s,44,14],.95),black);
        back(tube([6*s,44,14],[1,36,16],1),black);
      }
      back(tube([1,36,16],[1,36,18],2.7),steel,.57);
      back(block(0,29,-19,42,50,24,5),0x24552e);
      back(block(0,28,-29,39,44,12,4),0x4cc46a);
      back(block(0,43,-32,39,10,9,2),0x38763a);
      for(const y of [13,44]) back(block(0,y,-36,35,1.4,1.3),0x1e3721);
      for(const x of [-14,14]) back(block(x,54,-20,4,2.5,19),0x242a28);
      back(block(0,26,-35,23,7,1),0xfff9de);
      back(block(0,26,-35,7,23,1),0xfff9de);
      for(const s of both){
        back(block(15*s,28,-36,3,43,2,.8),0x242a28);
        back(block(s*15,40,-37,5,4,1),steel);
        back(block(s*20,31,-20,6,31,15,2),0x38763a);
        back(block(s*5,55,-19,2,6,3),black);
      }
      back(block(0,58,-19,12,2,3),black);
      back(tube([0,27,0],[0,31,0],19.5,20,20).scale(1,.99,.72),0xc9ced3);
      right(block(0,8,10,9,10,35,2),iron);
      right(tube([0,9,23],[0,9,51],3.7),steel);
      right(tube([0,9,45],[0,9,52],4),black);
      right(tube([-9,-1,19],[9,-1,19],10,10,14),black);
      const n = ev?9:6;
      for(let i=0;i<n;i++){
        const [y,,z]=circle(i,n,9.5);
        right(tube([-8,y-1,z+19],[8,y-1,z+19],2.3),0x4cc46a,.33,.39);
      }
      if(ev) right(tube([0,15,15],[0,15,37],2.8),0x4cc46a,.2,.66);
      break;
    }
    case 'brontel': {
      back(cut([[43,17,15],[48,20,17],[57,21,18],[59,21,18],[60,17,15],[53,16,14]],24),0x2e3338);
      for(let i=0;i<3;i++) back(block(0,22+10*i,11,33,10,7,2),0x141619);
      for(const s of both) t.put(s<0?'armR':'armL',block(s*7,-9,0,6,16,15,2),0x141619);
      left(block(0,-7,8,64,121,7,3.4),0x16181b);
      for(let i=0;i<35;i++){
        const x=Math.sin(i*37.5)*25,y=-13+Math.cos(i*7.1)*39;
        left(tube([x,y,11.52],[x+Math.cos(i*3.5)*3,y+Math.sin(i*2.4)*6,11.54],.18,.04,4),0x796655);
      }
      for(const s of both) {
        left(block(s*30,-7,9,3.6,115,9,1.6),iron);
        for(let i=0;i<6;i++) left(oval(27*s,-57+i*20,12.3,1.3,1.3,.7,6),steel);
      }
      left(block(0,34,12,42,16,3,1.4),iron);
      left(block(0,34,14,37,11,2,.9),0x40494d,.84);
      left(block(0,16,12,59,13,1),blue,.27,.13);
      if(ev) {
        left(block(0,5,12,59,5,1),blue,.27,.33);
        for(let i=0;i<4;i++) left(block(-22+i*15,-50,17,8,10,14,1.8),steel);
      }
      right(tube([0,0,-8],[0,0,40],4,5),iron);
      right(tube([0,0,37],[0,0,41],5.6),steel);
      break;
    }
    case 'ombru': {
      t.put('head',block(0,8,13,22,15,4,1.8),iron,.41);
      t.put('head',block(0,8,15,19,12,1),black,.8);
      t.put('head',block(0,4,15.6,17,2,.6),amber,.35,.5);
      back(tube([0,8,-22],[0,57,-22],11,11,14),iron,.6);
      for(const y of [8,57]) back(oval(0,y,-22,11,6,11),iron,.6);
      for(const y of [12,32,51]) back(tube([0,y,-22],[0,y+4,-22],11.7,11.7,14),black);
      back(tube([0,61,-22],[0,67,-22],3.5),steel);
      hose([0,66,-22],[-19,17,22]);
      for(let i=0;i<(ev?24:12);i++) {
        const [x,,z]=circle(i,12,23), y=i<12?4:13;
        belt(tube([x*.8,y+5,z*.65],[x,y-3,z*.8],3.5,2.6,7),0x2b2e33,.6);
        belt(tube([x,y-3,z*.8],[x*1.1,y-10,z*.9],2.6,.2,6),i>=12?0xffdaa0:amber,.1,1);
      }
      right(tube([0,0,-11],[0,0,37],3.5,4.2),iron);
      right(tube([0,0,34],[0,0,52],4,ev?16:10,14),steel);
      for(const z of [0,12,27,31,36]) right(tube([0,0,z],[0,0,z+2],5.3),black);
      right(ring(0,0,52,ev?16:10,1.2),iron);
      right(block(0,6,24,4,3,14),iron);
      right(tube([0,0,52],[0,0,53],ev?14:9),0x962b09,.3,.42);
      right(tube([0,0,53],[0,0,53.5],ev?8:5),amber,.3,.77);
      break;
    }
    case 'kestil': {
      back(block(0,15,-13,35,24,11,3).rotateZ(-.18),0x201f21);
      back(block(0,20,-19,35,12,3,1.3).rotateZ(-.18),0x353032);
      for(const s of both) back(block(11*s,14,-21,3,7,1).rotateZ(-.18),0x806758);
      back(tube([-14,11,9],[14,50,10],2.7,2.7,6),0x17181b);
      right(tube([0,0,-12],[0,0,10],2),black);
      for(let j=0;j<7;j++) right(tube([0,0,j*3-11],[0,0,j*3-10],2.15),iron);
      const len = ev?132:102;
      right(cut([[9,1.4,3],[18,1.5,3.8],[len-18,1.4,3.4],[len,.15,.2,0,0,0,2]],8).rotateX(Math.PI/2),0x5a6067,.79);
      right(tube([0,-3.6,11],[0,-3.3,len-15],.8,.75,5),ev?0xff3530:0xe8eef2,.72,ev?1:.16);
      break;
    }
    case 'dorrum': {
      for(const y of [14,22]) back(tube([0,y,0],[0,y+4,0],18,18.5,18).scale(1,1,.76),0xb9bec2,.26);
      for(const s of both) {
        back(block(s*10,36,12,13,10,4,1.6),0xe3ad16);
        back(block(s*10,40,14,13,3,2),0xf5c518);
        belt(block(s*13,0,11,10,15,6,1.5),leather);
      }
      belt(ring(13,-4,15,4.3,1.6),steel);
      right(tube([0,-40,0],[0,101,0],3.4,3.7),iron);
      for(const y of [-40,-34,-9,9,65,71]) right(tube([0,y,0],[0,y+2.2,0],4.1),0x312825);
      for(let i=0;i<(ev?2:1);i++){
        const y=ev?86+i*23:97;
        right(block(0,y,0,8,22,44),0x7a4a32);
        for(const z of [-19,19]) right(block(0,y,z,9,21,3),0x42281c);
        for(const s of both){
          right(block(0,y+s*10,0,25,5,46,1),0x794531);
          right(block(0,y+s*10,23,25,5,1),steel);
          right(block(0,y+s*10,-23,25,5,1),steel);
          right(tube([-6,y,s*10],[6,y,s*10],2.4),ev?0xf5c518:iron);
        }
      }
      break;
    }
    case 'veskir': {
      const edge = [[22,34,19],[24,33,18.5],[34,29,16],[46,24,14],[53,13,12],[56,9,9]] as const;
      t.cloth('spine',0x34373b,[266,800,.83],edge.map(([y,w,d])=>[y,w,d,390-(y-22)*5.6,w*3.1]),.053,.17,29);
      const trim=cut([[20.8,34,19],[22.2,34,19]],20,undefined,.053);
      const pos=trim.attributes.position;
      for(let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)-29*Math.min(1,Math.abs(pos.getZ(i)/19))**3);
      back(trim,violet);
      belt(tube([-20,-25,1],[-24,10,-5],7,8),leather);
      for(let i=0;i<10;i++) {
        const [x,,z]=circle(i,10,6);
        belt(tube([-24+x,8,-5+z],[-26+x,23,-7+z],.7),iron);
        belt(tube([-26+x,20,-7+z],[-27+x,26,-8+z],1.5,.6,5),violet,.4,.3);
      }
      for(const s of both) {
        left(tube([0,0,0],[0,32*s,9],2.3,2.7),black);
        left(tube([0,32*s,9],[0,58*s,-3],2.6,1.7),iron);
        left(tube([0,58*s,-3],[0,70*s,-16],1.9,1.4),black);
        for(const x of ev?[-3,3]:[0]){
          left(ring(16,70*s,x,7.5,1.5,14).rotateY(Math.PI/2),iron);
          for(let j=0;j<3;j++) {
            const [y,,z]=circle(j,3,7);
            left(tube([x,70*s,-16],[x,70*s+y,z-16],.65),steel);
          }
        }
        // The middle of the bowstring belongs to the drawing hand.
        const g=left(tube([0,70*s,-22],[0,0,-22],.48,.48,5),0xe2d9cd);
        const {position,skinIndex} = g.attributes;
        for(let i=0;i<position.count;i++) if(Math.abs(position.getY(i))<2) skinIndex.setX(i,joints.indexOf('string'));
      }
      left(tube([0,6,2],[0,6,ev?29:15],1.6),violet,.4,.6);
      break;
    }
    case 'nacreth': {
      back(ring(0,0,52,15,5,18).rotateX(-Math.PI/2),0x8e9498);
      back(tube([0,33,-11],[0,33,-38],24,24,24),ev?0xe1edf1:0xaeb6bc,.54);
      back(tube([0,33,-36],[0,33,-39],21,21,24),iron);
      back(ring(0,33,-39,21,2,24),steel,.73);
      back(ring(0,33,-40,18,1.3,24),cyan,.48,1);
      back(block(0,33,-41,4,17,4,1),steel);
      back(block(0,56,-29,17,6,4,1.8),iron);
      for(let i=0;i<8;i++){
        const [x,,y]=circle(i,8,21);
        back(oval(x,33+y,-40,1.6,1.6,1.3,6),black);
        back(oval(x,33+y,-41,1,1,.8,6),steel);
      }
      for(let i=-3;i<=3;i++) back(tube([i*4,15,-39],[i*4,7+3*Math.cos(i*7.5),-40],1.6,.12,5),0xd0f1ff,.52);
      back(block(0,31,12,23,24,5,1.6),0x3a434d);
      for(let i=0;i<4;i++) back(block(0,23+i*5,15,23,1.3,1),0x212124);
      for(const s of both) belt(block(s*13,-14,13,10,12,4,1),0xa79e90);
      belt(tube([17,0,-4],[25,0,-4],9),iron,.52);
      hose([-16,29,-26],[-17,18,25]);
      for(const z of [-18,-32]) back(ring(0,33,z,23.6,1.5,24),iron,.6);
      back(tube([-8,58,-29],[-8,63,-29],1.7),iron);
      back(tube([8,58,-29],[8,63,-29],1.7),iron);
      back(tube([-8,63,-29],[8,63,-29],1.7),black);
      right(block(0,5,7,14,16,34,2),iron);
      right(tube([0,15,-3],[0,15,24],3.6),cyan,.5,.36);
      for(const z of [-3,4,20]) right(tube([0,15,z],[0,15,z+2],4.2),black);
      right(block(0,-1,11,8,5,20,1),black);
      right(tube([0,10,13],[0,10,35],5),cyan,.33,.55);
      for(const x of ev?[-9,9]:[0]){
        right(block(x,7,40,18,19,20,3.3),steel);
        for(const s of both) for(const z of [34,39,44])
          right(block(x+8.9*s,8,z,1,9,1.8),iron);
        for(const s of both) right(oval(x+7*s,14,49.9,.9,.9,.9,6),black);
        right(block(x,7,50,14,14,2,1),black);
        right(block(x,7,51,9,9,1),cyan,.3,.65);
      }
      break;
    }
    case 'tullo': {
      t.put('head',oval(0,13,5,15,1.4,15),0xb6e03a,.3);
      for(const s of both) {
        t.put('tail',tube([s*14,39,-10],[s*22,79,-14],1,.7),black);
        t.put('tail',oval(s*22,79,-14,1.3,2,1.3,6),steel);
        back(tube([s*12,19,20],[s*12,26,20],1.5),black);
        back(oval(s*12,26,20,2,2,2,6),steel);
      }
      back(block(0,18,18,34,8,17,2),0x17181b);
      back(block(0,22,20,13,1,8),0x84b6a8,.32,.31);
      right(tube([0,-35,0],[0,68,0],2.2),steel);
      for(const y of [-35,-10,17,42,64]) right(tube([0,y,0],[0,y+4,0],2.8),black);
      for(const s of both) {
        right(tube([0,68,0],[s*10,77,0],2.8,2.6,6),iron);
        right(tube([s*10,77,0],[s*6,88,0],2.6,1.2,6),steel);
        if(ev) right(tube([s*10,77,0],[s*11,93,0],1.9,.6),0xb6e03a,.33,.8);
      }
      break;
    }
    case 'torven': {
      back(block(0,30,11,34,32,8,3),0x262525);
      for(let i=0;i<4;i++) back(block(0,24+i*5,15,33,2,2),0x3c3934);
      for(let i=-1;i<=1;i++){
        back(block(i*10,22,16,9,16,6,1.4),0x6a6248);
        back(block(i*10,27,20,9,5,2),0x4c4936);
      }
      back(block(16,41,12,8,14,6,1),black);
      t.put('head',tube([-13,7,0],[-12,2,8],.87),iron);
      t.put('head',tube([-12,2,8],[-5,1,13],.87),iron);
      t.put('head',oval(-5,1,13,2.3,1.7,1.8),black);
      t.put('head',block(0,9,11,19,6,3,1.4),black,.75);
      for(const s of both) t.put('head',block(4.5*s,9,12.6,7.6,4.2,1,.5),0x333636,.77);
      for(let j=0;j<4;j++)back(block(16,39+j*1.4,15,6,.5,.8),iron);
      back(tube([17,46,12],[17,68,12],.75),black);
      t.put('armL',block(8,-8,0,3,12,11,1),0x242326);
      for(const s of both) t.put('armL',tube([10,-11,0],[10,-4,s*4],2,1,5),0x9aa0a3);
      const tan=0xc9b48a;
      right(block(0,8,8,7,10,30,1),tan);
      for(let j=0;j<7;j++) right(block(0,8,25+j*4,7.6,3,1.9),black);
      for(const x of [-4,4]) right(block(x,8,4,1.1,5,13),0x796b52);
      right(block(0,0,0,4,14,6,1),black);
      right(tube([0,9,-5],[0,9,-28],2.6),iron);
      right(block(0,6,-24,6,11,17,1),tan);
      right(block(0,5,-33,6,14,3,.8),black);
      right(block(0,9,39,7,8,36,1.4),tan);
      for(let i=0;i<10;i++) right(block(0,13,20+i*3.7,8,1.6,1.4),iron);
      right(tube([0,9,56],[0,9,87],2),black);
      right(tube([0,9,65],[0,9,ev?105:92],3.5),tan);
      right(tube([0,9,ev?105:92],[0,9,ev?106:93],2),black);
      right(block(0,14,6,5,4,9),black);
      right(tube([0,18,-6],[0,18,16],3.3),tan);
      right(tube([0,18,13],[0,18,17],4.1),iron);
      if(ev) right(tube([-8,-5,13],[8,-5,13],9,9,14),iron);
      else right(block(0,-5,13,6,17,9,1).rotateX(-.14),tan);
      break;
    }
  }
}
