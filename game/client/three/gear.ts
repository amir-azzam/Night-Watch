import * as T from 'three';
import type { HeroId } from '../../shared/types';
import { block, cut, joints, oval, ring, tube, type Point, type Tailor } from './characters/rig';
import { patterns } from './characters/wardrobe';

const steel=0x837c74, iron=0x4d4843, black=0x1b1a1b, leather=0x46362b;
const pink=0xff5fa2, blue=0x3f7dff, cyan=0x6fe0ff, violet=0xa77bff, amber=0xff7a1a;
const both = [-1,1];
// The first row of the atlas that holds weapons.
const STRIP = 720;
const circle = (i:number,n:number,r:number):Point => [Math.sin(i*2*Math.PI/n)*r,0,Math.cos(i*2*Math.PI/n)*r];
type Rect = readonly [left:number,top:number,right:number,bottom:number];

export function outfit(t:Tailor,id:HeroId,ev:boolean) {
  const {front,back:rear,girth} = patterns[id];
  // Pixels of the drawing per centimetre across the trunk. Down the trunk it is the same for everyone.
  const wide = girth/19, tall = 4.35;
  const waist = {spine:335,hips:356.5};
  const back = (g:T.BufferGeometry,c:number,m=.2,e=0)=>t.put('spine',g,c,m,e);
  const belt = (g:T.BufferGeometry,c:number,m=.2,e=0)=>t.put('hips',g,c,m,e);
  const right = (g:T.BufferGeometry,c:number,m=.44,e=0)=>t.put('handR',g,c,m,e);
  const left = (g:T.BufferGeometry,c:number,m=.44,e=0)=>t.put('handL',g,c,m,e);
  const across = (view:0|1,x:number) => view ? rear-x*wide : front+x*wide;

  // Raise a part of the drawing off the cloth: a pouch, a plate, a radio. The rectangle is in pixels
  // of the drawing, so what is printed on the piece meets what is printed around it.
  function raise(view:0|1,bone:'spine'|'hips',rects:readonly Rect[],depth:number,shine=.12,glow=0) {
    for(const [l,top,r,bottom] of rects) {
      const w=(r-l)/wide, h=(bottom-top)/tall, mid=(l+r)/2;
      const x=view?(rear-mid)/wide:(mid-front)/wide, y=(waist[bone]-(top+bottom)/2)/tall;
      const g=new T.BoxGeometry(w,h,depth,Math.max(1,Math.round(w/6)),1,1);
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++) {
        const face=p.getZ(i)>0, edge=face?.9:1.04;
        const px=x+p.getX(i)*edge;
        const curve=12.4*Math.sqrt(Math.max(.06,1-(px/21)**2));
        p.setXYZ(i,(view?2*x-px:px),y+p.getY(i)*(face?.93:1),(curve+(face?depth:-3))*(view?-1:1));
      }
      g.computeVertexNormals();
      t.print(bone,g,(px,py)=>[across(view,px),waist[bone]-py*tall],shine,glow);
    }
  }
  function hose(from:Point,to:Point){
    const curve = new T.CatmullRomCurve3([from, new T.Vector3(-27,19,-13).toArray(),[-25,7,9],to].map(p=>new T.Vector3(...p)));
    back(new T.TubeGeometry(curve,18,2,7),0x5d564e,.3);
    for(let i=0;i<20;i++) {
      const p = curve.getPoint(i/20);
      back(tube(p.toArray(),p.addScaledVector(curve.getTangent(i/20),.8).toArray(),2.3,2.3,6),iron,.4);
    }
  }
  switch(id) {
    case 'pella': {
      // Seven flares across the chest and six across the back, on top of the drawn ones.
      const shells=[[252,249,20,26,12.4,-10.3,7,0],[750,187,-15,22,10.6,11.4,6,1]] as const;
      for(const [x,y,dx,dy,sx,sy,n,view] of shells) for(let i=0;i<n;i++) {
        const at=(k:number):Point=>{
          const px=x+sx*i+dx*k, py=y+sy*i+dy*k;
          const u=view?(rear-px)/wide:(px-front)/wide;
          return [u,(waist.spine-py)/tall,(12.6*Math.sqrt(Math.max(.1,1-(u/21)**2))+1.4)*(view?-1:1)];
        };
        back(tube(at(.3),at(1),1.75,1.75,8),0x625a52,.5);
        back(tube(at(.05),at(.34),1.8,1.8,8),pink,.3,.35);
      }
      raise(0,'hips',[[207,322,235,378],[342,322,372,380]],5);
      raise(1,'hips',[[738,304,812,362],[684,340,720,404],[831,317,866,384]],6);
      const shaft=(x:number,y:number)=>[162+(99-y)*2.2,STRIP+13+x*3] as const;
      t.print('handR',tube([0,-86,0],[0,99,0],2.2,2.5),shaft,.5);
      for(const y of [-86,-39,-7,7,45,82,96]) right(tube([0,y,0],[0,y+4,0],3.2),iron,.5);
      const head=(x:number,y:number)=>[623+x*2.9,STRIP+10+(123-y)*1.65] as const;
      t.print('handR',tube([0,85,0],[0,102,0],3,8.4),head,.5);
      const count=ev?6:3;
      for(let i=0;i<count;i++) {
        const [x,,z]=circle(i,count,ev?7.5:4.8);
        t.print('handR',tube([x,99,z],[x,123,z],3.7,4.1),head,.5);
        for (const y of [104,119]) right(tube([x,y,z],[x,y+1.6,z],4.4),steel,.6);
        right(tube([x,122,z],[x,123.6,z],3.4),pink,.1,1);
        right(cut([[122,3.4,3.4],[127,4.2,4.2,0,0,x*.12,0],[133,2.7,2.7,0,0,-x*.2,z*.1],[139+4*(i%3),.1,.1,0,0,x*.2,-z*.2]],8,undefined,.09).translate(x,0,z),pink,0,.95);
      }
      right(cut([[122,3,3],[128,4.6,4.6],[136,3,3,0,0,1.2],[146,.1,.1,0,0,-1.5]],8,undefined,.07),ev?0xffa9cb:0xff86b8,0,1.2);
      break;
    }
    case 'sivra': {
      const pack=(x:number,y:number)=>[Math.min(808,Math.max(672,rear-x*wide)),Math.min(320,Math.max(110,waist.spine-y*tall))] as const;
      t.print('spine',block(0,27.4,-22,38.5,51,21,4),pack,.18);
      t.print('spine',block(0,22.4,-33,34.5,33,4,1.6),pack,.18);
      for(const [x,y] of [[-10,34],[10,34],[-13.5,8],[13.5,8]] as const) t.print('spine',block(x,y,-34.8,5,7.4,2.4,.6),pack,.3);
      for(const s of both) back(tube([7*s,52,-21],[7*s,57,-21],1.3),black);
      back(tube([-7,57,-21],[7,57,-21],1.6),black);
      raise(0,'hips',[[337,293,386,351]],5);
      raise(1,'hips',[[806,317,854,364]],5);
      const gun=(_:number,y:number,z:number)=>[2+(52-z)*3,STRIP+17-(y-9)*2.5] as const;
      t.print('handR',block(0,8,10,9,10,35,2),gun,.5);
      t.print('handR',tube([0,9,23],[0,9,51],3.9),gun,.55);
      right(tube([0,9,46],[0,9,52],4.4),iron,.5);
      // Glass rounds sit in an open drum, held by a steel plate at each end.
      right(tube([-8,-1,19],[8,-1,19],4.6,4.6,10),0x2a2826,.4);
      for(const s of both) {
        right(tube([7*s,-1,19],[8.6*s,-1,19],10,10,16),iron,.55);
        right(ring(0,0,0,9.9,.8,16).rotateY(Math.PI/2).translate(8*s,-1,19),steel,.6);
        right(tube([8.4*s,-1,19],[10*s,-1,19],2.2,2,8),steel,.6);
      }
      const n = ev?9:6;
      for(let i=0;i<n;i++){
        const [y,,z]=circle(i,n,6.9), r=ev?2:2.5;
        right(tube([-7.4,y-1,z+19],[7.4,y-1,z+19],r),0x6fc41c,.7,.34);
        for(const s of both) right(tube([8*s,y-1,z+19],[9.4*s,y-1,z+19],r*.92,r*.7),0x6fc41c,.7,.34);
      }
      if(ev) right(tube([0,15,15],[0,15,37],2.8),0x7ed321,.5,.6);
      break;
    }
    case 'brontel': {
      t.cloth('spine',0x35312f,(view,y,x)=>[(view?rear-x*84:front+x*80),(view?131-(y-43)*3.6:149-(y-43)*(2.1+2.3*Math.min(1,Math.abs(x)*1.15)))],
        [[43,17,15],[48,20,17],[57,21,18],[59,21,18],[60,17,15],[53,16,14]]);
      raise(0,'spine',[[237,178,343,222],[236,226,344,253],[241,257,339,292]],4,.2);
      raise(0,'hips',[[252,300,328,356],[186,298,220,340],[360,298,394,340]],5);
      raise(1,'spine',[[738,157,862,284]],5,.2);
      raise(1,'hips',[[763,293,834,344],[696,297,742,335],[852,297,898,335]],5);
      // The shield bends around its bearer. Its corners are cut off.
      const plate=new T.BoxGeometry(64,121,4,8,10,1), p=plate.attributes.position;
      for(let i=0;i<p.count;i++) {
        let x=p.getX(i), y=p.getY(i);
        if(Math.abs(x)>31&&Math.abs(y)>60) { x*=.875; y*=.955; }
        p.setXYZ(i,x*(y<0?1+y*.0009:1),y-7,p.getZ(i)+10-x*x*.0062);
      }
      plate.computeVertexNormals();
      t.print('handL',plate,(x,y,z)=>{
        const px=126+(53.5-y)*3.68, py=136-(x+32)/64*132-Math.max(0,px-150)*.05*(32-x)/64;
        return z+x*x*.0062>10 ? [Math.min(442,Math.max(6,px-126+5)),STRIP+py] : [300,STRIP+70];
      },.34);
      t.print('handL',block(0,34.5,12,44,15,2.4,1),(x,y)=>[(53.5-y)*3.68+5,STRIP+136-(x+32)/64*132],.6);
      left(tube([-9,0,4],[9,0,4],1.8),black);
      for(const s of both) left(block(9*s,0,6,3,14,4),black);
      if(ev) {
        left(block(0,4,11.8,61,5,1.2),blue,.27,.42);
        for(let i=0;i<4;i++) left(block(-22+i*15,-50,16,8,10,14,1.8),steel,.6);
      }
      const ram=(x:number,_:number,z:number)=>[474+(z+8)*2.45,STRIP+24+x*3.6] as const;
      t.print('handR',tube([0,0,-8],[0,0,40],4.6,5.6,12),ram,.55);
      right(tube([0,0,31],[0,0,41],5.9,5.9,12),0x8b857c,.6);
      for(const s of both) right(tube([4*s,0,-6],[5*s,5,4],1.1),steel);
      break;
    }
    case 'ombru': {
      const window=(x:number,y:number)=>[front+x*3.55,118-y*5] as const;
      t.print('head',block(0,9.4,13.2,20.5,12.6,4,1),window,.45);
      t.print('head',block(0,9.6,15.1,16,8.6,.8),window,.5,.95);
      const bottle=(x:number,y:number)=>[(64-y)*3.75,STRIP+46+x*3.5] as const;
      t.print('spine',tube([0,8,-22],[0,56,-22],11,11,16),bottle,.5);
      t.print('spine',oval(0,56,-22,11,7,11,14),bottle,.5);
      back(oval(0,8,-22,11,6,11,14),iron,.5);
      for(const y of [15,45]) back(tube([0,y,-22],[0,y+4.4,-22],11.7,11.7,16),black);
      back(tube([0,61,-22],[0,67,-22],3.5),0xa2824f,.6);
      back(tube([-4,66,-22],[4,66,-22],1.4),steel,.6);
      hose([0,66,-22],[-19,17,22]);
      raise(0,'hips',[[281,322,324,349]],4,.3);
      for(let i=0;i<(ev?24:12);i++) {
        const [x,,z]=circle(i,12,23), y=i<12?4:13;
        belt(tube([x*.86,y+6,z*.69],[x*.98,y-2,z*.78],2.7,2.3,7),0x57504a,.6);
        belt(tube([x*.98,y-2,z*.78],[x*1.01,y-4.4,z*.8],2.7,2.5,7),0x8a5f3c,.55);
        // A small flame: wide at the shoulder, drawn out to a point, with a pale heart.
        const lean=.9*Math.sin(i*2.6), high=1+.18*Math.sin(i*1.9);
        belt(cut([[-9.5*high,.1,.1,0,0,lean,0],[-6*high,1.15,1.15,0,0,lean*.4,0],[-2.6,2,2],[0,1.3,1.3]],8).translate(x*1.02,y-4.2,z*.81),amber,0,1);
        belt(cut([[-5*high,.1,.1,0,0,lean*.4,0],[-2.4,1.1,1.1],[.2,1,1]],6).translate(x*1.065,y-4.2,z*.85),i>=12?0xffe2a8:0xffb545,0,1);
      }
      const nozzle=(x:number,_:number,z:number)=>[274+(50-z)*1.4,STRIP+38+x*2.6] as const;
      t.print('handR',tube([0,0,-11],[0,0,37],3.5,4.2),nozzle,.5);
      right(tube([0,0,34],[0,0,52],4,ev?16:10.5,16),0x6b6259,.62);
      for(const z of [0,12,27,31,36]) right(tube([0,0,z],[0,0,z+2],5.3),iron,.5);
      right(ring(0,0,52,ev?16:10.5,1.2),steel,.6);
      right(block(0,6,24,4,3,14),iron);
      right(tube([0,0,52],[0,0,52.8],ev?14.6:9.4,ev?14.6:9.4,16),0xd2470e,.1,.8);
      right(tube([0,0,52.8],[0,0,53.3],ev?10:6.4,ev?10:6.4,14),0xff9a24,.1,1.2);
      right(tube([0,0,53.3],[0,0,53.7],ev?5:3.3,ev?5:3.3,12),0xffe08a,.1,1.3);
      break;
    }
    case 'kestil': {
      const bag=(x:number,y:number)=>[rear-x*wide,waist.spine-y*tall] as const;
      t.print('spine',block(-7.6,20.6,-17,35,25,9,2.4).rotateZ(0),bag,.12);
      t.print('spine',block(-7.6,26,-22,34,13,1.8,.7),bag,.12);
      right(tube([0,0,-12],[0,0,10],2),black);
      for(let j=0;j<7;j++) right(tube([0,0,j*3-11],[0,0,j*3-10],2.2),iron);
      right(block(0,0,9.5,3.4,9,2,.6),iron,.6);
      const len = ev?132:102;
      const blade=(_:number,y:number,z:number)=>[5+(z-9)/(len-9)*250,STRIP+17+y*2.5] as const;
      t.print('handR',cut([[9,1.4,3],[18,1.5,3.8],[len-18,1.4,3.4],[len,.15,.2,0,0,0,2]],8).rotateX(Math.PI/2),blade,.85);
      right(tube([0,-3.6,11],[0,-3.3,len-15],.7,.65,5),ev?0xff3530:0xded9d0,.8,ev?1:.12);
      break;
    }
    case 'dorrum': {
      raise(0,'spine',[[238,160,282,212],[348,160,396,212],[227,240,284,295],[347,240,403,295]],2.6);
      raise(0,'hips',[[174,330,252,404],[378,318,426,400],[293,316,337,350]],6);
      raise(1,'hips',[[748,314,826,374],[692,316,722,390],[660,318,690,398],[858,336,906,394]],6);
      belt(ring(9.3,-8.4,17,4.6,1.7),0x9a948c,.7);
      // The braided beard hangs over the collar.
      t.cloth('head',0x9a9894,(view,y,x)=>[front+(view?-x:x)*(y>-3?34:y>-8?17:11),94-4.3*y],
        [[-13,.8,.8,0,0,0,9],[-11.5,2.1,2,0,0,0,9],[-7,2.6,2.5,0,0,0,8.4],[-5,5,4,0,0,0,6.4],[-1,7.8,6,0,0,0,5],[3,8.8,7,0,0,0,4.4],[6,8.6,6.6,0,0,0,3.6]],.03);
      right(tube([0,-40,0],[0,88,0],3.4,3.7,10),0x54483f,.5);
      for(const y of [-40,-34,-9,9,65,71]) right(tube([0,y,0],[0,y+2.2,0],4.2,4.2,10),0x37302b,.5);
      // A cut of rail beam. The flanges are the two faces it hits with.
      const heads=ev?[84,111]:[96];
      for(const y of heads) {
        const size=ev?25:30;
        const beam=(_:number,py:number,z:number)=>[47+(py-y)*(88/size),STRIP+59-z*2.35] as const;
        t.print('handR',block(0,y,0,17,size*.5,33),beam,.4);
        for(const s of both) {
          t.print('handR',block(0,y,s*19.5,24,size,8.4,1),beam,.45);
          right(block(0,y,s*23.6,22,size*.9,.8),0xa29a90,.7);
          for(const h of both) right(tube([-9.4,y+h*size*.13,s*8],[9.4,y+h*size*.13,s*8],1.9,1.9,6),ev?0xa9801c:iron,.6);
        }
        t.print('handR',block(0,y-size*.36,0,14,11,15,1),()=>[14,STRIP+59],.5);
      }
      break;
    }
    case 'veskir': {
      const edge = [[22,34,19],[24,33,18.5],[34,29,16],[46,24,14],[53,13,12],[56,9,9]] as const;
      t.cloth('spine',0x34373b,[266,800],edge.map(([y,w,d])=>[y,w,d,390-(y-22)*5.6,w*3.1]),.053,.1,29);
      const trim=cut([[20.8,34,19],[22.2,34,19]],20,undefined,.053);
      const pos=trim.attributes.position;
      for(let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)-29*Math.min(1,Math.abs(pos.getZ(i)/19))**3);
      back(trim,violet,.1,.18);
      // The rolled hood behind the neck.
      t.cloth('spine',0x3a3738,(view,y,x)=>[(view?rear-x*62:front+x*44),(view?152:130)-(y-46)*3],
        [[46,15,14],[50,16.5,15,0,0,0,-1],[55,15,14,0,0,0,-2],[58,11.5,11,0,0,0,-2],[56,9,9]],.05);
      const quiver=(x:number,y:number)=>[(12-y)*3.1,STRIP+20+(x+22)*2.5] as const;
      t.print('hips',tube([-20,-25,1],[-24,10,-5],7,8,12),quiver,.12);
      for(let i=0;i<10;i++) {
        const [x,,z]=circle(i,10,6);
        belt(tube([-24+x,8,-5+z],[-26+x,23,-7+z],.7),iron);
        belt(tube([-26+x,17,-7+z],[-27+x,26,-8+z],1.7,.7,5),violet,.3,.25);
      }
      for(const s of both) {
        left(tube([0,0,0],[0,32*s,9],2.6,3.1),0x2d2b2b);
        for(const y of [9,17,25]) left(block(0,y*s,2.2+y*.27,2,4,7,.6).rotateX(-s*.1),0x3d3a39);
        left(tube([0,32*s,9],[0,58*s,-3],2.8,1.8),iron);
        left(tube([0,58*s,-3],[0,70*s,-16],1.9,1.4),black);
        for(const x of ev?[-3,3]:[0]){
          left(ring(16,70*s,x,7.5,1.5,14).rotateY(Math.PI/2),iron);
          for(let j=0;j<3;j++) {
            const [y,,z]=circle(j,3,7);
            left(tube([x,70*s,-16],[x,70*s+y,z-16],.65),steel);
          }
        }
        // The middle of the bowstring belongs to the drawing hand.
        const g=left(tube([0,70*s,-22],[0,0,-22],.42,.42,5),0xb9b2a6);
        const {position,skinIndex} = g.attributes;
        for(let i=0;i<position.count;i++) if(Math.abs(position.getY(i))<2) skinIndex.setX(i,joints.indexOf('string'));
      }
      left(tube([0,6,2],[0,6,ev?29:15],1.6),violet,.4,.6);
      break;
    }
    case 'nacreth': {
      // A thick fur collar, open at the throat.
      t.cloth('spine',0x918d88,(view,y,x)=>[(view?rear-x*84:front+x*78),(view?118:126)-(y-45)*(view?2.6:3.1)],
        [[44,15,13],[46.5,19,17],[50,20.4,18.4],[54,19,17,0,0,0,-.6],[57,15.4,13.6,0,0,0,-1.4],[56,12.5,11,0,0,0,-1.4]],.055,0);
      for(let i=0;i<17;i++) {
        const a=(i/16-.5)*4.9+Math.PI, r=17.4+Math.sin(i*5.1)*1.2;
        back(oval(Math.sin(a)*r,53.6+Math.cos(i*3.7)*1.1,Math.cos(a)*r*.9,3.1+Math.sin(i*2.3)*.6,2.6,3,6),i%3?0x7d7873:0x98938d,0);
      }
      const lid=(x:number,y:number)=>[286-x*3.6,STRIP+96-(y-30)*3.6] as const;
      back(tube([0,30,-12],[0,30,-37],25,25,28),ev?0x8f989b:0x615b54,.5);
      t.print('spine',tube([0,30,-36.6],[0,30,-39.4],26,26,28),lid,.42);
      back(ring(0,30,-39.6,17.8,1.05,32),cyan,.3,1.15);
      t.print('spine',block(0,30,-41,4.6,17,3.4,1),lid,.6);
      for(const a of [0,1,2,3]) t.print('spine',block(0,23.4,-40.2,6.6,6.4,2.6,.7).rotateZ(a*Math.PI/2).translate(0,30,0),lid,.6);
      back(block(0,57.5,-27,17,4,4,1.6),iron,.5);
      for(const s of both) back(block(8*s,54,-27,3,7,4,1),iron,.5);
      for(let i=-4;i<=4;i++) back(tube([i*3.6,30-Math.sqrt(610-(i*3.6)**2),-37],[i*3.6,-3+5*Math.abs(Math.cos(i*7.5))-Math.abs(i),-38],1.8,.12,5),0xcfe9f2,.7,.12);
      for(const z of [-18,-32]) back(ring(0,30,z,25,1.4,28),iron,.6);
      // The hose from the flask to the cannon hangs between the spine and the hand. It is shaped as it
      // looks when she aims, with the hand held at `aiming`. Each point is then moved to where the
      // blend of both joints puts it back on that shape, so it stays joined to both in every pose.
      const aiming=new T.Matrix4().fromArray([0.718,0.049,-0.694,0,0.125,0.972,0.197,0,0.685,-0.228,0.692,0,-16,24,28,1]);
      const path=new T.CatmullRomCurve3([[-19,15,-34],[-34,1,-27],[-45,-7,-6],[-42,4,14],[-31,22,19],[-20,30,25]].map(p=>new T.Vector3(...p)));
      const pipe=t.put('spine',new T.TubeGeometry(path,34,2.6,8),0x57524d,.4), {position:at,uv:along,skinIndex,skinWeight}=pipe.attributes;
      const middle=new T.Vector3(), rim=new T.Vector3(), blend=new T.Matrix4(), still=new T.Matrix4().elements;
      for(let i=0;i<at.count;i++) {
        const u=along.getX(i), k=T.MathUtils.smoothstep(u,.15,.9);
        path.getPointAt(u,middle);
        rim.fromBufferAttribute(at,i).sub(middle).multiplyScalar(Math.round(u*34)%2?1.18:.88).add(middle);
        rim.applyMatrix4(blend.fromArray(aiming.elements.map((v,j)=>k*v+(1-k)*still[j])).invert());
        at.setXYZ(i,rim.x,rim.y,rim.z);
        skinIndex.setY(i,joints.indexOf('handR'));
        skinWeight.setXY(i,1-k,k);
      }
      pipe.computeVertexNormals();
      raise(0,'hips',[[240,358,254,372]],1);
      // A winch at the belt.
      belt(tube([-25,-10,2],[-17,-10,2],8.4,8.4,16),0x6d665e,.5);
      for(const x of [-25,-17]) belt(tube([x-.8,-10,2],[x+.8,-10,2],10,10,16),iron,.5);
      belt(tube([-27,-10,2],[-27,-16,7],1.1),steel,.6);
      const gun=(_:number,y:number,z:number)=>[4+(z+10)*2.6,STRIP+42-(y-7)*3] as const;
      t.print('handR',block(0,5,7,13,15,34,2),gun,.45);
      right(tube([0,9,2],[0,9,24],7.4,7.4,12),cyan,.6,.5);
      for(const z of [1,12,23]) right(tube([0,9,z],[0,9,z+2.4],8.2,8.2,12),iron,.6);
      right(tube([-5,17,2],[-5,20,14],1.2),iron); right(tube([5,17,2],[5,20,14],1.2),iron);
      right(tube([-5,20,14],[5,20,14],1.4),black);
      for(const x of ev?[-9,9]:[0]){
        t.print('handR',cut([[25,6,6.6],[31,8,8.6],[50,10.4,11.4],[51,10,11]],8).rotateY(Math.PI/8).rotateX(Math.PI/2).translate(x,7,0),gun,.5);
        right(tube([x,7,50.6],[x,7,51.4],8.6,8.6,8),0x17191b);
        right(tube([x,7,51.4],[x,7,51.9],5.6,5.6,8),cyan,.3,.7);
      }
      break;
    }
    case 'tullo': {
      for(const s of both) {
        t.put('tail',tube([s*14,39,-10],[s*22,79,-14],.9,.6),black);
        t.put('tail',oval(s*22,79,-14,1.3,2,1.3,6),steel);
        back(tube([s*9.6,24,21],[s*9.6,30,22],1.2),black);
        back(oval(s*9.6,30,22,2.1,1.7,2.1,7),0x2a2a2b);
      }
      raise(0,'spine',[[266,206,376,262]],8,.2);
      raise(0,'spine',[[303,211,336,229]],8.8,.4,.75);
      raise(0,'hips',[[238,287,267,338],[270,287,300,338],[342,287,370,338],[372,287,398,338]],5);
      raise(1,'hips',[[680,292,702,338],[704,292,732,338],[782,292,806,338],[810,292,836,338]],5);
      raise(1,'spine',[[710,184,806,274]],3.4);
      right(tube([0,-35,0],[0,68,0],2.2),0x8b847b,.6);
      for(const y of [-35,-10,17,42,64]) right(tube([0,y,0],[0,y+5,0],2.9),black,.3);
      const claw=(x:number,y:number)=>[42+x*3.2,STRIP+4+(93-y)*2.75] as const;
      t.print('handR',tube([0,64,0],[0,72,0],4,4.4),claw,.5);
      for(const s of both) {
        t.print('handR',tube([0,68,0],[s*10,77,0],3.2,3,7),claw,.55);
        t.print('handR',tube([s*10,77,0],[s*9,85,0],3,2.4,7),claw,.55);
        t.print('handR',tube([s*9,85,0],[s*4,92,0],2.4,.9,7),claw,.55);
        if(ev) right(tube([s*10,77,0],[s*11,95,0],1.9,.6),0xb6e03a,.33,.8);
      }
      break;
    }
    case 'torven': {
      raise(0,'spine',[[205,180,228,227],[231,180,254,227],[257,180,279,227],[282,180,304,227],[307,180,328,227]],4.4);
      raise(0,'spine',[[295,139,323,176]],5,.2);
      raise(1,'spine',[[772,140,896,270]],3.6);
      raise(0,'hips',[[148,295,186,350],[302,296,340,350],[232,318,288,344]],5);
      raise(1,'hips',[[750,281,842,344],[846,281,880,342],[886,276,936,344]],6);
      back(tube([17.6,45,14],[18.4,64,14],.7),black);
      t.put('head',tube([-13,7,0],[-12,2,8],.87),iron);
      t.put('head',tube([-12,2,8],[-5,1,13],.87),iron);
      t.put('head',oval(-5,1,13,2.3,1.7,1.8),black);
      const face=(x:number,y:number)=>[front+x*3.7,107-y*4.2] as const;
      t.print('head',block(0,10,11.4,19,6.4,3,1.2),face,.7);
      const tan=0xc9b48a;
      const gun=(_:number,y:number,z:number)=>[12+(z+36)*2.62,STRIP+47-(y-9)*2.7] as const;
      t.print('handR',block(0,8,8,7,10,30,1),gun,.25);
      for(const x of [-4,4]) right(block(x,8,4,1.1,5,13),0x8d7b5c);
      right(block(0,0,0,4,14,6,1),black);
      right(tube([0,9,-5],[0,9,-28],2.6),iron);
      t.print('handR',block(0,6,-24,6,11,17,1),gun,.2);
      right(block(0,5,-33.4,6,14,2.4,.8),black);
      t.print('handR',block(0,9,39,7,8,36,1.4),gun,.25);
      for(let i=0;i<10;i++) right(block(0,13,20+i*3.7,6,1.4,1.5),0x9c8965);
      right(tube([0,9,56],[0,9,87],2),0x7d6e54,.4);
      t.print('handR',tube([0,9,65],[0,9,ev?105:92],3.6,3.6,10),gun,.25);
      right(tube([0,9,ev?105:92],[0,9,ev?106:93],2),black);
      right(block(0,14,6,5,4,9),0x5b5140);
      t.print('handR',tube([0,18,-6],[0,18,16],3.3),gun,.35);
      right(tube([0,18,15],[0,18,17],4),iron,.6);
      right(tube([0,18,17],[0,18,17.4],3.1),0x35506b,.9,.2);
      if(ev) right(tube([-8,-5,13],[8,-5,13],9,9,14),iron);
      else {
        t.print('handR',block(0,-5,14,5.4,17,8,1).rotateX(-.14),gun,.2);
        right(block(0,-13.6,15.2,6,1.8,8.8,.5).rotateX(-.14),0x8d7b5c);
      }
      right(block(-3.7,9,7,.4,4,8),tan);
      break;
    }
  }
}
