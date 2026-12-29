import * as T from 'three';
import type { HeroId } from '../../shared/types';
import { Clay, cuffed, shell, trunk, type Pair } from './characters/anatomy';
import { block, cut, joints, oval, ring, tube, type Point, type Tailor } from './characters/rig';
import { cloaked, frame, girded, patterns, type Dressed } from './characters/wardrobe';

const steel=0x837c74, iron=0x4d4843, black=0x1b1a1b, leather=0x46362b, web=0x2a2a2c;
const pink=0xff5fa2, blue=0x3f7dff, cyan=0x6fe0ff, violet=0xa77bff, amber=0xff7a1a, lime=0xb6e03a;
const both = [-1,1];

const STRIP = 720;

const PX = 3.75, HIP = 356.5;
const none = ():Pair => [0,0];
const circle = (i:number,n:number,r:number):Point => [Math.sin(i*2*Math.PI/n)*r,0,Math.cos(i*2*Math.PI/n)*r];
type Rect = readonly [left:number,top:number,right:number,bottom:number];
type Spot = readonly [x:number,y:number];

const pipe = (a:Point,b:Point,r:number,top=r,n=8) => {
  const p = new T.Vector3(...a), q = new T.Vector3(...b), dir = q.clone().sub(p);
  return new T.CylinderGeometry(top,r,dir.length(),n,1,true)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())).translate(...p.lerp(q,.5).toArray());
};
const lid = (at:Point,r:number,n=10) => new T.CircleGeometry(r,n).translate(...at);

export function outfit(t:Tailor,id:HeroId,ev:boolean,{bare=false}:Dressed={}) {
  const {front,back:rear} = patterns[id];
  const chest = cloaked(id), girdle = girded(id), {shoulder} = frame(id);
  const back = (g:T.BufferGeometry,c:number,m=.2,e=0)=>t.put('spine',g,c,m,e);
  const belt = (g:T.BufferGeometry,c:number,m=.2,e=0)=>t.put('hips',g,c,m,e);
  const right = (g:T.BufferGeometry,c:number,m=.44,e=0)=>t.put('handR',g,c,m,e);
  const left = (g:T.BufferGeometry,c:number,m=.44,e=0)=>t.put('handL',g,c,m,e);
  const on = (bone:'spine'|'hips') => bone==='spine' ? chest : girdle;

  function raise(view:0|1,bone:'spine'|'hips',rects:readonly Rect[],depth:number,shine=.12,glow=0,color=0xffffff,print=1) {
    for (const [l,top,r,bottom] of rects) {
      const middle = (view?rear-(l+r)/2:(l+r)/2-front)/PX, height = HIP-(top+bottom)/2;
      if (bone==='hips' && Math.abs(middle)>widest(height/PX)*.72) { pouch(view,middle,height/PX,[l,top,r,bottom],depth,shine); continue; }
      const clay = new Clay(), n = Math.max(1,Math.round((r-l)/34)), face = on(bone);
      const lay = (x:number,y:number):Pair => [view?rear-x*PX:front+x*PX,HIP-y*PX];
      const x0 = view?(rear-r)/PX:(l-front)/PX, x1 = view?(rear-l)/PX:(r-front)/PX, y0 = (HIP-bottom)/PX, y1 = (HIP-top)/PX;
      const bevel = Math.min(.9,depth*.32), way = view?-1:1;
      const row = (y:number,out:number,cutIn:number) => Array.from({length:n+1},(_,i)=>{
        const x = x0+cutIn+(x1-x0-2*cutIn)*i/n;
        return clay.spot(x,y,face(view,x,y)+way*out);
      });
      const ink = (i:number):Pair => lay(clay.points[i][0],clay.points[i][1]);
      const quad = (a:number,b:number,c:number,d:number) => view ? clay.quad(b,a,d,c,ink(b),ink(a),ink(d),ink(c)) : clay.quad(a,b,c,d,ink(a),ink(b),ink(c),ink(d));
      const f0 = row(y0+bevel,depth,bevel), f1 = row(y1-bevel,depth,bevel);
      for (let i=0;i<n;i++) quad(f0[i],f0[i+1],f1[i+1],f1[i]);

      const g0 = row(y0+bevel,depth,bevel), g1 = row(y1-bevel,depth,bevel), w0 = row(y0,-1.4,0), w1 = row(y1,-1.4,0);
      for (let i=0;i<n;i++) { quad(w0[i],w0[i+1],g0[i+1],g0[i]); quad(g1[i],g1[i+1],w1[i+1],w1[i]); }
      const h0 = row(y0+bevel,depth,bevel), h1 = row(y1-bevel,depth,bevel), v0 = row(y0,-1.4,0), v1 = row(y1,-1.4,0);
      quad(v0[0],h0[0],h1[0],v1[0]); quad(h0[n],v0[n],v1[n],h1[n]);
      t.wear(bone,clay,{shine,glow,color,print,cavity:.4});
    }
  }

  function pouch(view:0|1,x:number,y:number,[l,top,r,bottom]:Rect,depth:number,shine:number) {
    const s = Math.sign(x), half = widest(y), at = Math.min(Math.abs(x),half*.93), z = girdle(view,at,y);
    const way = Math.atan2(at/half**2,(z+.6)/girdle(0,0,y)**2), w = Math.max(9.4,(r-l)/PX), h = (bottom-top)/PX;
    const g = t.print('hips',block(0,0,0,w,h,depth*1.7+2,1),(px,py,pz)=>{
      const wrap = (v:number,size:number) => v-Math.sign(v)*(Math.abs(v)>size*.42 ? Math.max(0,depth*.85+1-pz)*.7 : 0);
      return [(l+r)/2+(view?-1:1)*wrap(px,w)/w*(r-l)*.94,(top+bottom)/2-wrap(py,h)/h*(bottom-top)*.95];
    },shine);
    g.rotateY(s*way).translate(s*(at+Math.sin(way)*(depth*.85-.6)),y,z+Math.cos(way)*(depth*.85-.6));
  }

  function ribbon(bone:'spine'|'hips',path:readonly (readonly [at:Point,out:Point])[],width:number,thick:number,color:number,shine=.14,ink?:(p:Point)=>Pair) {
    const clay = new Clay();
    let last:number[] = [];
    path.forEach(([at,out],i)=>{
      const a = path[Math.max(0,i-1)][0], b = path[Math.min(path.length-1,i+1)][0];
      const dir = new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(), up = new T.Vector3(...out).normalize(), side = dir.clone().cross(up).normalize();
      const now = ([[-.5,-1],[-.5,1],[-.5,1],[.5,1],[.5,1],[.5,-1]] as const).map(([w,h])=>clay.spot(
        at[0]+side.x*w*width+up.x*h*thick,at[1]+side.y*w*width+up.y*h*thick,at[2]+side.z*w*width+up.z*h*thick));
      const o = (n:number):Pair => ink?.(clay.points[n]) ?? [0,0];
      if (i) for (const k of [0,2,4]) clay.quad(last[k],last[k+1],now[k+1],now[k],o(last[k]),o(last[k+1]),o(now[k+1]),o(now[k]));
      last = now;
    });
    t.wear(bone,clay,{color,shine,print:ink?1:0,cavity:0});
  }

  const strap = (view:0|1,path:readonly Spot[],width:number,thick:number,color:number) =>
    ribbon('spine',path.map(([x,y])=>[[x,y,chest(view,x,y)],[x*.35,0,view?-10:10]]),width,thick,color);

  const harness = (fore:readonly Spot[],over:Spot,aft:readonly Spot[],width:number,thick:number,color:number) => {
    const flat = (view:0|1) => ([x,y]:Spot):readonly [Point,Point] => [[x,y,chest(view,x,y)],[x*.3,y>43?9:0,view?-10:10]];
    ribbon('spine',[...fore.map(flat(0)),[[over[0],over[1],1.8],[over[0]*.1,10,4]],[[over[0],over[1]-.2,-4],[over[0]*.1,10,-3]],...aft.map(flat(1))],width,thick,color);
  };

  function girdleBand(low:number,high:number,out:number,shine=.14,color=0xffffff,print=1) {
    const at = (y:number) => {
      const f = girdle(0,0,y)+out, b = girdle(1,0,y)-out, w = widest(y)+out;
      return trunk(y,f,[w*.72,girdle(0,w*.72,y)+out*.9],[w,-.6],[w*.74,girdle(1,w*.74,y)-out*.9],b);
    };
    t.wear('hips',shell(cuffed([at(low),at(high)],'both',out+.5,.1),18,(view,y,x)=>[(view?rear:front)+(view?-1:1)*x*widest(y)*PX,HIP-y*PX]),{shine,color,print});
  }
  const widest = (y:number) => { let x = 8; while (x<40 && Math.abs(girdle(0,x+1,y)-girdle(0,x,y))>.02) x++; return x; };
  function hose(path:readonly Point[],r:number,color:number,ribs:number) {
    const curve = new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    const g = new T.TubeGeometry(curve,ribs,r,7), p = g.attributes.position, middle = new T.Vector3(), at = new T.Vector3();
    for (let i=0;i<p.count;i++) {
      const step = Math.floor(i/8);
      curve.getPointAt(Math.min(1,step/ribs),middle);
      at.fromBufferAttribute(p,i).sub(middle).multiplyScalar(step%2?1.16:.9).add(middle);
      p.setXYZ(i,at.x,at.y,at.z);
    }
    g.computeVertexNormals();
    back(g,color,.32);
  }

  switch(id) {
    case 'pella': {
      raise(0,'spine',[[258,190,326,322]],1.1,.08);
      for (const s of both) {
        harness([[s*7.4,40],[s*8.6,45]],[s*10.2,50.4],[[s*8.6,44],[s*3,32],[-s*4,20],[-s*9,10]],3.2,.8,leather);
        raise(0,'spine',[s<0?[250,166,264,196]:[325,164,340,192]],2,.3);
      }

      strap(0,[[-13.4,15],[-8,22.4],[-1,30.6],[6,38.8],[9.6,43.6]],5.6,1.3,0x2e2824);
      strap(1,[[9.4,43],[5,37.6],[-1,29.6],[-6,23.6]],5,1.3,0x2e2824);
      const flare = (view:0|1,x:number,y:number,lean:number) => {
        const z = chest(view,x,y), way = view?-1:1, a = Math.atan2(1,1)*lean;
        const place = (g:T.BufferGeometry) => g.rotateZ(a).translate(x,y,z+way*2.4);
        back(place(cut([[-3.6,1.5,1.5],[-3.4,1.75,1.75],[1.9,1.75,1.75],[2,1.45,1.45]],5)),0x6b625a,.5);
        back(place(cut([[1.8,1.62,1.62],[4,1.62,1.62],[4.9,.9,.9],[5,.05,.05]],5)),pink,.3,.4);
      };
      for (let i=0;i<7;i++) flare(0,-10.2+i*3.1,18.8+i*3.62,.86);
      for (let i=0;i<6;i++) flare(1,8-i*2.9,41-i*3.45,.86);
      girdleBand(7.2,11.6,.7,.12);
      raise(0,'hips',[[207,322,235,378],[342,322,372,380]],4.4);
      raise(1,'hips',[[738,304,812,362],[684,340,720,404],[831,317,866,384]],5);
      const shaft=(x:number,y:number)=>[162+(99-y)*2.2,STRIP+13+x*3] as const;
      t.print('handR',tube([0,-86,0],[0,99,0],2.2,2.5,7),shaft,.5);
      for(const y of [-86,-39,45,82]) right(pipe([0,y,0],[0,y+4,0],3.2,3.2,7),iron,.5);
      const head=(x:number,y:number)=>[623+x*2.9,STRIP+10+(123-y)*1.65] as const;
      const count=ev?6:3, out=ev?9.6:4.8, bore=ev?4.3:3.8;
      t.print('handR',pipe([0,84,0],[0,102,0],3,ev?12:8.6,10),head,.5);
      if (ev) right(tube([0,101,0],[0,103,0],13,13.6,12),iron,.5);
      for(let i=0;i<count;i++) {
        const [x,,z]=circle(i,count,out);
        t.print('handR',pipe([x,99,z],[x,124,z],bore*.92,bore,8),(px,y)=>head((px-x)*.7,y),.5);
        for (const y of ev?[116]:[104,118]) right(pipe([x,y,z],[x,y+2,z],bore+.5,bore+.5,8),steel,.6);
        right(cut([[119,bore*.8,bore*.8],[124.1,bore*.97,bore*.97]],8),pink,.1,.7).translate(x,0,z);
        right(cut([[120,3.2,3.2],[127,4,4,x*.1,z*.1],[133,2.5,2.5,-x*.12,z*.1],[139+4*(i%3),.1,.1,x*.16,-z*.16]],ev?5:6).translate(x,0,z),pink,0,.95);
      }

      if (ev) right(new T.TorusGeometry(out+bore+.6,1.35,5,18).rotateX(Math.PI/2).translate(0,123,0),0xffd3e4,.3,.75);
      right(cut([[121,3,3],[128,4.6,4.6],[137,3,3,1.2],[ev?151:146,.1,.1,-1.5]],7),ev?0xffd9e8:0xff86b8,0,1.2);
      break;
    }
    case 'sivra': {
      const pack=(x:number,y:number,z:number)=>{
        const over = Math.max(0,z+33)*.8, px = Math.abs(x)>17 ? x-Math.sign(x)*over : x, py = Math.abs(y-33)>22 ? y-Math.sign(y-33)*over : y;
        return [Math.min(808,Math.max(672,rear-px*PX)),Math.min(320,Math.max(110,HIP-py*PX))] as const;
      };
      t.print('spine',block(0,33,-25.4,38,48,18,4),pack,.18);
      t.print('spine',block(0,30,-35.4,33,33,4.4,1.8),pack,.18);
      for(const [x,y] of [[-10,43],[10,43],[-13.4,15],[13.4,15]] as const) t.print('spine',block(x,y,-37.2,5,7,2.6),pack,.3);
      for(const s of both) {
        back(tube([7*s,56,-25],[7*s,61.4,-25],1.3,1.3,6),black);
        harness([[s*13,17],[s*13.2,27],[s*11.8,38]],[s*11.4,50.8],[[s*11,45]],4.6,1.2,0x2c6b3c);
        raise(0,'spine',[s<0?[231,196,250,214]:[326,196,345,214]],2.2,.3);
      }
      back(tube([-7.6,61.4,-25],[7.6,61.4,-25],1.7,1.7,7),black);

      back(new T.TubeGeometry(new T.CatmullRomCurve3([[-8,50.6,3],[-7.4,42,12.6],[-3.4,35,14.8],[-1.6,41,13.6],[1.8,46,11.4]].map(p=>new T.Vector3(...p))),12,.55,4),0x23262c,.5);
      back(tube([1.8,46,11],[2.2,43,13.4],1.7,1.7,8),0xb9bec4,.8);
      girdleBand(2.6,7.8,.8,.16);
      raise(0,'hips',[[337,300,386,352]],4.6);
      raise(1,'hips',[[806,317,854,364]],4.6);
      belt(ring(9.6,-4,14.6,2,.55,8),0xb7bbc0,.8);
      for (const s of both) belt(tube([9.6,-5.6,14.6],[9.6+s*1.4,-13,15],.6,.4,5),0xb7bbc0,.8);
      const gun=(_:number,y:number,z:number)=>[2+(52-z)*3,STRIP+17-(y-9)*2.5] as const;
      t.print('handR',block(0,8,10,9,10,35,2),gun,.5);
      t.print('handR',tube([0,9,23],[0,9,51],3.9,3.9,10),gun,.55);
      right(pipe([0,9,46],[0,9,52],4.6,4.6,10),iron,.5);
      right(block(0,1.4,-3,4,10,6),black,.2);

      const n = ev?9:6, wheel = ev?13.6:9.6, seat = ev?9.8:6.6, vial = ev?2.75:2.5, cy = ev?-4:-1, half = ev?9.4:7.4;
      right(tube([-half,cy,19],[half,cy,19],seat-vial*.6,seat-vial*.6,8),0x2a2826,.4);
      for(const s of both) {
        right(tube([(half-.6)*s,cy,19],[(half+1)*s,cy,19],wheel,wheel,14),iron,.55);
        right(tube([(half+1)*s,cy,19],[(half+2.6)*s,cy,19],2.2,2,7),steel,.6);
      }
      for(let i=0;i<n;i++){
        const [y,,z]=circle(i,n,seat);
        right(pipe([-half,y+cy,z+19],[half,y+cy,z+19],vial,vial,7),0x6fc41c,.7,.4);
        for(const s of both) right(tube([(half+.9)*s,y+cy,z+19],[(half+2.2)*s,y+cy,z+19],vial*.86,vial*.7,6),0x6fc41c,.7,.4);
      }
      if(ev) {
        right(tube([0,17.6,6],[0,17.6,38],3.7,3.7,10),0x7ed321,.5,.62);
        for (const z of [6,21,36]) right(pipe([0,17.6,z],[0,17.6,z+2.6],4.4,4.4,10),iron,.6);
        right(block(0,13.6,21,3,4,24),iron,.4);
        right(tube([0,9,48],[0,9,57],5,14,10),iron,.55);
        for (const x of [-10,0,10]) {
          const end = x===0?88:80;
          right(tube([x,9,55],[x,9,end],4.6,3.8,8),0x7ed321,.45,.55);
          for (const z of [56,end-5]) right(pipe([x,9,z],[x,9,z+5],5,5,8),steel,.65);
          right(lid([x,9,end+.1],3.2,8),black);
        }
        for (const side of both) {
          const x = side*22;
          back(tube([x,32,-25],[x,68,-25],6.5,6.5,8),0x75bb34,.45,.32);
          for (const y of [32,58,66]) back(pipe([x,y,-25],[x,y+3,-25],7,7,8),iron,.6);
        }
      }
      break;
    }
    case 'brontel': {
      t.wear('spine',shell(cuffed([trunk(44,18.6,[16,12.6],[22,-1.4],[16.6,-16.4],-16.6),trunk(49,20.4,[17.4,14],[22.6,-1.6],[17.2,-17],-18.4),
        trunk(56,20,[17.6,13.6],[21.8,-1.8],[17.4,-17],-19.6),trunk(61.5,17.4,[16,12],[20,-2],[16.8,-16.4],-19.6)],'top',2.4,7),18,
        (view,y,x)=>[view?rear-x*84:front+x*80,view?131-(y-43)*2.4:149-(y-43)*2.3]),{shine:.12});
      raise(0,'spine',[[237,176,343,222],[240,226,340,256],[244,260,336,292]],3.4,.24);
      raise(1,'spine',[[738,160,862,284]],3.8,.22);
      girdleBand(6,13,1.4,.2);
      raise(0,'hips',[[252,300,328,352],[190,298,220,340],[360,298,390,340]],4.6);
      raise(1,'hips',[[763,296,834,344],[700,297,742,335],[852,297,894,335]],4.6);
      for (const s of both) harness([[s*11,38]],[s*14,51],[[s*12,42]],5.4,1.4,0x1d1f22);

      const plate=new T.BoxGeometry(68,121,4,8,8,1), p=plate.attributes.position;
      for(let i=0;i<p.count;i++) {
        let x=p.getX(i), y=p.getY(i);
        if(Math.abs(x)>33&&Math.abs(y)>60) { x*=.875; y*=.955; }
        p.setXYZ(i,x*(y<0?1+y*.0009:1),y-7,p.getZ(i)+11-x*x*.0068);
      }
      plate.computeVertexNormals();
      t.print('handL',plate,(x,y,z)=>{
        const px=126+(53.5-y)*3.68, py=136-(x+34)/68*132-Math.max(0,px-150)*.05*(34-x)/68;
        return z+x*x*.0068>11 ? [Math.min(442,Math.max(6,px-126+5)),STRIP+py] : [300,STRIP+70];
      },.34);
      t.print('handL',block(0,34.5,13,46,15,2.4,1),(x,y)=>[(53.5-y)*3.68+5,STRIP+136-(x+34)/68*132],.6);
      left(tube([-9,0,2],[9,0,2],1.8,1.8,7),black);
      for(const s of both) left(block(9*s,0,5,3,14,5),black);
      if(ev) {
        const band = new T.BoxGeometry(69,11,1.6,8,1,1), q = band.attributes.position;
        for (let i=0;i<q.count;i++) q.setZ(i,q.getZ(i)+13.4-q.getX(i)**2*.0068);
        band.translate(0,-15,0).computeVertexNormals();
        left(band,blue,.27,.45);
        for (let i=0;i<4;i++) {
          const x = -25.5+i*17, z = 12-x*x*.0068;
          left(cut([[-9,5.6,4.6],[4,5.2,4.4],[13,2.8,2.6],[14,.1,.1]],6).rotateX(Math.PI/2-.12).translate(x,-54,z),0x9a9288,.65);
          left(block(x,-54,z+1,13,15,3),iron,.5);
        }
        const bent = (w:number,h:number,d:number,y:number,z:number) => {
          const g = new T.BoxGeometry(w,h,d,8,1,1), r = g.attributes.position;
          for (let i=0;i<r.count;i++) r.setXYZ(i,r.getX(i),r.getY(i)+y,r.getZ(i)+z-r.getX(i)**2*.0068);
          g.computeVertexNormals();
          return g;
        };
        left(bent(64,15,8,56,13),steel,.6);
        left(bent(58,3.4,9.4,57,13),blue,.27,.45);
        for (let i=0;i<4;i++) {
          const x = -24+i*16, z = 13-x*x*.0068;
          left(cut([[-3,5.6,4.6],[5,5.2,4.4],[15,2.8,2.6],[16.5,.1,.1]],6).rotateX(.22).rotateZ(-x*.007).translate(x,62,z),0x9a9288,.65);
        }
        for (const s of both) {
          left(cut([[-46,2,1.6],[-38,5.6,2.2],[30,5.6,2.2],[38,2,1.6]],4).rotateY(s*.43).translate(s*34.4,-7,1.6),steel,.5);
          left(block(s*38.4,-11,0,3,64,4),blue,.27,.45);
        }
      }
      const ram=(x:number,_:number,z:number)=>[474+(z+8)*2.45,STRIP+24+x*3.6] as const;

      t.print('handR',tube([0,-9.5,-12],[0,-9.5,38],5.2,6.2,10),(x,y,z)=>ram(x*.86,y,z*.94),.55);
      right(tube([0,-9.5,30],[0,-9.5,41],7,7,10),0x8b857c,.6);
      right(tube([0,0,-8],[0,0,9],1.7,1.7,6),steel);
      for(const z of [-8,9]) right(tube([0,.4,z],[0,-6,z],1.5,1.5,6),steel);
      break;
    }
    case 'ombru': {
      if (!bare) {
        const window=(x:number,y:number)=>[front+x*3.3,130-y*4.2] as const;

        const frameOf = (w:number,h:number,z:number,x=0,y=14.2) => ({y,at:[[0,y+h,z],[-w,y+h,z-.4],[-w,y,z-.6],[-w,y-h,z-.4],[0,y-h,z],[w,y-h,z-.4],[w,y,z-.6],[w,y+h,z-.4]].map(([a,b,c])=>[a+x,b,c] as Point)});
        t.wear('head',shell([frameOf(11,7.6,7),frameOf(11.4,8,14.6),frameOf(10.6,7.2,16.4)],8,none),{color:0x4b4845,print:0,shine:.45});
        t.wear('head',shell([frameOf(10.6,7.2,16.4),frameOf(8.8,5.4,16),frameOf(8.6,5.2,13.4)],8,none),{color:0x2c2a29,print:0,shine:.3});
        t.print('head',new T.PlaneGeometry(18,11,3,2).translate(0,14.2,13.6),window,.5,.9);
        for (const s of both) for (const v of both) t.put('head',oval(s*9.8,14.2+v*6.4,16.2,.8,.8,.5,5),steel,.7);
      }
      const bottle=(x:number,y:number)=>[(64-y)*3.75,STRIP+46+x*3.5] as const;
      t.print('spine',tube([0,8,-25],[0,54,-25],11,11,14),bottle,.5);
      t.print('spine',oval(0,54,-25,11,7,11,12),bottle,.5);
      back(oval(0,8,-25,11,6,11,10),iron,.5);
      for(const y of [15,42]) back(pipe([0,y,-25],[0,y+4.4,-25],11.8,11.8,14),black);
      back(tube([0,59,-25],[0,66,-25],3.5,3.5,8),0xa2824f,.6);
      back(tube([-4.4,65,-25],[4.4,65,-25],1.4,1.4,6),steel,.6);
      hose([[0,64,-26],[-17,58,-26],[-29,28,-16],[-28,9,8],[-15,7,20]],2.1,0x6a625a,18);
      for (const s of both) harness([[s*13.6,16],[s*14,28],[s*13,39]],[s*14,49.6],[[s*13.4,40],[s*11,24]],4.6,1.1,web);
      girdleBand(.4,6.2,1.1,.2,0x2b2a2a,.4);
      raise(0,'hips',[[281,326,324,349]],2.6,.35);
      const rows = ev?2:1, ringed = 11;
      for(let i=0;i<ringed*rows;i++) {
        const high = i>=ringed, a = ((i%ringed)+(high?.5:0))*2*Math.PI/ringed, x = Math.sin(a), z = Math.cos(a), y = high?7.6:-1;
        const rx = high?21.4:22.6, rz = high?16.6:17.8;
        belt(cut([[-4.6,2.5,2.5],[-2,2.7,2.7],[-1.9,2.2,2.2],[5,2.5,2.5],[5.2,.1,.1]],6).rotateX(-z*.28).rotateZ(x*.28).translate(x*rx,y,z*rz),0x5b5049,.6);
        const flame = ev?1.25:1, lean = .9*Math.sin(i*2.6);
        belt(cut([[-10.5*flame,.1,.1,lean],[-6.4*flame,1.3,1.3,lean*.4],[-2.6,2.2,2.2],[0,1.2,1.2]],6).rotateX(-z*.28).rotateZ(x*.28).translate(x*rx*1.05,y-4.4,z*rz*1.05),ev?0xffc56a:amber,0,1);
        if (ev || i%2===0) belt(cut([[-5.4*flame,.1,.1],[-2.6,1.2,1.2],[.2,1,1]],5).rotateX(-z*.28).rotateZ(x*.28).translate(x*rx*1.1,y-4.4,z*rz*1.1),ev?0xfff3d8:0xffb545,0,1);
      }

      const nozzle=(x:number,_:number,z:number)=>[274+(50-z)*1.4,STRIP+38+x*2.6] as const;
      right(block(0,1,0,4,11,5.4,1.2),black,.2);
      t.print('handR',tube([0,7,-13],[0,7,36],3.5,4.2,10),(x,y,z)=>nozzle(x,y,z),.5);
      const mouth = ev?21:10.5, end = ev?58:52;
      right(pipe([0,7,33],[0,7,end],4,mouth,16),0x6b6259,.62);
      for(const z of [2,14,29]) right(pipe([0,7,z],[0,7,z+2.4],5.3,5.3,10),iron,.5);
      right(new T.TorusGeometry(mouth,ev?1.8:1.2,5,18).translate(0,7,end),steel,.6);
      right(tube([0,11,20],[-7,14,20],1.1,1.1,6),iron);
      right(pipe([0,7,34],[0,7,end-1],3.4,mouth-.8,16).scale(-1,1,1),0xd2470e,.1,.7);
      right(lid([0,7,end-7],mouth*.72,14),0xff9a24,.1,1.1);
      right(lid([0,7,end-6.6],mouth*.4,12),ev?0xfff3d8:0xffe08a,.1,1.3);
      break;
    }
    case 'kestil': {
      const bag=(x:number,y:number)=>[rear-x*PX,HIP-y*PX] as const;
      t.print('spine',block(-6.6,21,-16.6,28,22,8,2.4),bag,.12);
      t.print('spine',block(-6.6,26.4,-21.4,27,12,1.8),bag,.14);

      strap(0,[[12.6,46.4],[7,38],[0,29],[-7,20],[-12.4,13]],3.8,1,web);
      harness([[12.4,45]],[12.2,49],[[11,44],[7.6,36],[5,31]],3.8,1,web);
      raise(0,'spine',[[283,252,298,268]],1.8,.4);
      right(tube([0,0,-13],[0,0,8],2,2,8),black);
      for(let j=0;j<5;j++) right(pipe([0,0,j*4-12],[0,0,j*4-10.4],2.3,2.3,7),iron);
      right(block(0,0,9,3.2,10,2.2,.6),iron,.6);

      const len = ev?136:102, deep = ev?5.2:3.9;
      const blade=(_:number,y:number,z:number)=>[5+(z-9)/(len-9)*250,STRIP+17+y*2.5] as const;
      const steelBlade = new Clay();
      const spine = [[9,2.6,-2.8],[20,3,-3.2],[len*.55,3,-3.3],[len-16,2.7,-2.9],[len,2.3,1.9]] as const;
      for (const s of both) for (let i=1;i<spine.length;i++) {
        const [z0,u0,d0] = spine[i-1], [z1,u1,d1] = spine[i], k = deep/3.9;
        const at = (z:number,y:number,x:number) => steelBlade.spot(x*s,y,z);
        const q = [at(z0,u0,.8),at(z0,d0*.1,1.15),at(z1,d1*.1,i===4?.5:1.15),at(z1,u1,i===4?.1:.8)];
        const e = [at(z0,d0*.1,1.15),at(z0,d0*k,.06),at(z1,d1*(i===4?.2:k),.06),at(z1,d1*.1,i===4?.5:1.15)];
        for (const list of [q,e]) {
          const inks = list.map(n=>blade(...steelBlade.points[n])) as Pair[];
          if (s>0) steelBlade.quad(list[0],list[1],list[2],list[3],inks[0],inks[1],inks[2],inks[3]);
          else steelBlade.quad(list[3],list[2],list[1],list[0],inks[3],inks[2],inks[1],inks[0]);
        }
      }
      t.wear('handR',steelBlade,{shine:.85,cavity:0});
      const edge = ev?2.1:.75;
      right(cut([[11,.55,edge*.7],[24,.6,edge],[len-14,.6,edge],[len-1,.12,.2,0,-(ev?3.6:2.6)]],5).rotateX(Math.PI/2).translate(0,-deep*.86,0),ev?0xff2f2a:0xe6e1d8,.8,ev?1.05:.15);
      if (ev) {
        right(block(0,.4,9.8,4.4,13,1.4),0xb02622,.5,.3);
        for (const side of both) {
          const wing = cut([[57,1,2],[82,4,4,side*11,-1],[109,4,6,side*15,-3],[137,.15,.2,side*11,-9]],6);
          right(wing.rotateX(Math.PI/2),steel,.85);
          const bevel = cut([[61,.6,1],[82,1.6,2.3,side*14,-1],[109,1.6,3,side*18,-3],[137,.1,.15,side*11,-9]],5);
          right(bevel.rotateX(Math.PI/2),0xff3027,.6,.9);
        }
      }
      break;
    }
    case 'dorrum': {
      raise(0,'spine',[[238,160,282,212],[348,160,396,212],[227,240,284,292],[347,240,403,292]],2.2);
      for (const s of both) harness([[s*12.4,40]],[s*13.4,51.4],[[s*12.4,40]],5,1,leather);
      girdleBand(5.4,12.4,1.1,.18);
      belt(block(0,8.8,girdle(0,0,8.8)+1.8,9,8,1.6,.8),0x8b857c,.7);
      raise(0,'hips',[[176,334,250,404],[380,322,424,400],[293,330,322,352]],5.4);
      raise(1,'hips',[[748,318,826,374],[694,322,722,390],[660,324,690,398],[858,338,906,394]],5.4);
      belt(ring(11,-9.6,18.6,4.4,1.7,12),0x9a948c,.7);

      belt(tube([-22.6,-6,11],[-23.4,10,10.4],1.5,1.5,6),0xa33b2a,.4); belt(block(-23.4,10.6,10.8,5.4,3,2.4),0xa33b2a,.4);
      for (const x of [20,22,24]) belt(tube([x,-4,12.6-(x-20)*.7],[x+.6,8.4,12.4-(x-20)*.7],.7,.7,5),steel,.6);
      right(tube([0,-40,0],[0,ev?98:86,0],3.4,3.7,9),0x54483f,.5);
      for(const y of [-40,-9,9,62]) right(pipe([0,y,0],[0,y+2.6,0],4.3,4.3,9),0x37302b,.5);

      const heads=ev?[78,111]:[94];
      for(const y of heads) {
        const size=ev?22:30, long=ev?1.24:1.1;
        const beam=(_:number,py:number,z:number)=>[47+(py-y)*(88/size),STRIP+59-z*(2.35/long)] as const;
        t.print('handR',block(0,y,0,15,size*.5,33*long),beam,.4);
        for(const s of both) {
          t.print('handR',block(0,y,s*19.5*long,24,size,8.4,1),beam,.45);
          right(block(0,y,s*(19.5*long+4.3),22,size*.9,.9),0xa29a90,.7);
          for(const h of both) right(tube([-9.6,y+h*size*.13,s*8],[9.6,y+h*size*.13,s*8],ev?2.5:1.9,ev?2.5:1.9,6),ev?0xf5c518:iron,.5,ev?.35:0);
        }
      }
      if (ev) {
        right(block(0,94.5,0,9,12,22),0x0f0e0e,.1);
        for (const s of both) right(tube([0,89,s*13],[0,100,s*13],2.2,2.2,7),0xf5c518,.4,.35);
      } else t.print('handR',block(0,82,0,12,9,14,1),()=>[14,STRIP+59],.5);
      break;
    }
    case 'veskir': {
      const drop = (y:number,w:number,d:number,point:number):Point[] => [[0,y-point,d],[w*.6,y-point*.44,d*.92],[w,y,-.6],[w*.62,y-point*.44,-d*.98],[0,y-point,-d*1.04],[-w*.62,y-point*.44,-d*.98],[-w,y,-.6],[-w*.6,y-point*.44,d*.92]];
      const sheet = [{y:20.4,at:drop(20.4,32,19.4,30)},{y:27,at:drop(27,31.4,18.6,23)},{y:35,at:drop(35,30,16.8,14)},{y:43,at:drop(43,27,14.4,6)},{y:48.6,at:drop(48.6,20,11.4,1.4)},{y:52.6,at:drop(52.6,10,8.6,0)}];

      const cloth = (view:0|1,y:number,x:number):Pair => {
        const k = Math.min(1,Math.max(0,(y-20.4)/32)), wide = view?104:110, low = 222+122*(1-Math.abs(x));
        return [(view?rear-x*wide*(1-.68*k):front+x*wide*(1-.68*k)),(low-7)*(1-k)+124*k];
      };

      const draped = (g:T.BufferGeometry) => {
        const {position:p,skinIndex,skinWeight} = g.attributes;
        for (let i=0;i<p.count;i++) {
          const x = p.getX(i), s = Math.sign(x)||1, m = .8*T.MathUtils.smoothstep(Math.abs(x),13,27);
          skinIndex.setY(i,joints.indexOf(s>0?'armL':'armR'));
          skinWeight.setXY(i,1-m,m);
          p.setXYZ(i,x-m*s*shoulder[0],p.getY(i)-m*shoulder[1],p.getZ(i)-m*shoulder[2]);
        }
      };
      draped(t.wear('spine',shell(cuffed(sheet,'bottom',1,3),24,cloth,{fold:(a,y)=>(1.25*Math.sin(7*a+.5)+.7*Math.sin(11*a))*Math.max(.1,Math.min(1,(52-y)/26))}),{shine:.18}));
      const hem = sheet[0].at.map(([x,y,z])=>[x*1.015,y,z*1.015] as Point);
      draped(t.wear('spine',shell([{y:19.6,at:hem.map(([x,y,z])=>[x,y-.9,z] as Point)},{y:20.4,at:hem.map(([x,y,z])=>[x*1.02,y+.2,z*1.02] as Point)},{y:21.6,at:hem.map(([x,y,z])=>[x*.99,y+1.5,z*.99] as Point)}],24,none,
        {fold:a=>1.25*Math.sin(7*a+.5)+.7*Math.sin(11*a)}),{color:violet,print:0,shine:.1,glow:.2}));

      t.wear('spine',shell([trunk(47,12.6,[10.4,9.4],[13.6,-1.6],[11.4,-12],-14),trunk(50.4,14,[11.6,9.8],[14.8,-2],[13,-13.4],-17.4),trunk(54.6,11.6,[10.4,7.8],[13.2,-2.4],[12.6,-13],-18.6),
        trunk(57,8.8,[8.4,5.4],[10.8,-2.6],[10.4,-11.6],-16),trunk(54.4,6.8,[6.8,3.6],[8.6,-2.6],[8,-9.6],-12.4),trunk(50,6,[6,3],[7.4,-2.4],[6.6,-8],-9.4)],18,none,{fold:(a,y)=>.7*Math.sin(3*a+y)}),{color:0x3a3a3e,print:0,shine:.16});
      t.wear('spine',shell([trunk(50,6.6,[6.2,4],[7.6,-2],[6.2,-7.6],-8.8),trunk(54,6.2,[5.9,3.8],[7,-1.8],[5.8,-7],-8),trunk(57.6,6,[5.7,3.6],[6.7,-1.6],[5.5,-6.4],-7.4),trunk(57,4.6,[4.4,2.6],[5.4,-1.6],[4.4,-5],-6)],14,none,{fold:(a,y)=>.35*Math.sin(2*a+y*1.3)}),{color:0x2b2a2f,print:0,shine:.05});
      for (const s of both) back(tube([s*4.6,48,13.2],[s*4,38,15.4],.45,.45,5),0x6b5a48);
      for (const s of both) back(oval(s*4,37.4,15.6,.95,1.6,.95,6),0x46362b,.3);
      const quiver=(x:number,y:number)=>[(12-y)*3.1,STRIP+20+(x+22)*2.5] as const;
      t.print('hips',tube([-20,-27,1],[-22.6,7,-4],6.2,7.2,10),quiver,.12);
      for (const y of [-20,-4]) belt(pipe([-20.4+(-27-y)*.02,y,0],[-20.6+(-27-y)*.02,y+3,-.4],7.6,7.6,10),leather,.2);
      for(let i=0;i<8;i++) {
        const [x,,z]=circle(i,8,5);
        belt(tube([-22.6+x,5,-4+z],[-24.4+x,20,-6+z],.55,.55,4),iron);
        belt(cut([[0,.1,.1],[1,1.7,.4],[8,1.7,.4],[10,.1,.1]],4).rotateY(i*.8).rotateZ(.11).translate(-24+x,14,-5.6+z),violet,.3,.3);
      }

      for(const s of both) {
        left(tube([0,0,0],[0,16*s,6],2.3,2.7,6),0x2d2b2b,.4);
        left(tube([0,16*s,6],[0,33*s,8],2.5,3,6),0x34312f,.4);
        for(const y of [11,21]) left(block(0,y*s,2+y*.2,2.2,4,8),0x46423f,.4);
        left(cut([[0,2.9,1.5],[14,2.6,1.2],[27,2,1]],6).rotateX(s>0?-.43:Math.PI+.43).translate(0,33*s,8),iron,.5);
        for(const x of ev?[-6.2,0,6.2]:[0]) {
          const big = x?8.6:7.4;
          left(new T.TorusGeometry(big,1.5,5,12).rotateY(Math.PI/2).translate(x,63*s,-6),x?0x5c5290:iron,.5,x?.25:0);
          for(let j=0;j<3;j++) { const [y,,z]=circle(j,3,big); left(pipe([x,63*s,-6],[x,63*s+y,z-6],.7,.7,4),steel); }
        }
        if (ev) left(tube([-7.4,63*s,-6],[7.4,63*s,-6],1.3,1.3,6),steel,.6);

        const g=left(pipe([0,64*s,-14],[0,0,-22],.42,.42,4),0xcfc8bc);
        const {position,skinIndex} = g.attributes;
        for(let i=0;i<position.count;i++) if(Math.abs(position.getY(i))<2) skinIndex.setX(i,joints.indexOf('string'));
      }
      left(tube([0,7,3],[0,7,ev?44:15],ev?2.1:1.6,ev?1.7:1.6,7),violet,.4,.75);
      if (ev) for (const z of [18,32]) left(ring(0,7,z,3.4,.6,10),steel,.6);
      break;
    }
    case 'nacreth': {
      t.wear('spine',shell([trunk(47,5.8,[5.6,4],[7,-2],[6,-7.4],-8.4),trunk(56.8,4.9,[4.8,2.8],[6,-1.6],[4.8,-6],-6.8),trunk(56,3.6,[3.6,1.8],[4.8,-1.6],[3.6,-4.6],-5.2)],14,none),{color:0x2b3038,print:0,shine:.04});
      const fur = (y:[number,number,number,number,number],f:number,[ax,az]:Pair,[sx,sz]:Pair,[cx,cz]:Pair,b:number) => ({y:y[2],at:[[0,y[0],f],[ax,y[1],az],[sx,y[2],sz],[cx,y[3],cz],[0,y[4],b],[-cx,y[3],cz],[-sx,y[2],sz],[-ax,y[1],az]] as Point[]});
      t.wear('spine',shell([fur([36,41,45.4,48,48.6],10.6,[7.4,12.4],[15.6,-2],[11.6,-12.4],-13.4),fur([37,45,50.4,53,53.6],12.4,[9.6,14],[18.4,-2.2],[14,-15],-17),
        fur([39,49.4,55.6,58,58.6],10.6,[8.6,11.6],[15.8,-2.6],[13,-14.6],-17.2),fur([40,50,55,57.4,58],7.4,[6.4,8],[11.4,-2.6],[10,-11.6],-13.4),fur([38,47,50,52,52.6],6,[5.2,6],[9,-2.4],[8,-9.4],-10.6)],24,none,
        {fold:(a,y)=>.95*Math.sin(a*9+y*2.1)+.6*Math.sin(a*5-y*1.7)}),{color:0x9b958d,print:0,shine:0,cavity:1.6});
      for (const s of both) {
        harness([[s*12.6,14],[s*12.8,26],[s*11.6,37]],[s*12.6,50],[[s*12,40]],4.6,1.1,web);
        raise(0,'spine',[s<0?[242,218,262,240]:[344,218,364,240]],2,.45);
      }
      strap(0,[[-11.6,33.6],[0,34],[11.6,33.6]],3.4,1.3,web);
      girdleBand(2.8,7.4,1,.16);
      raise(0,'hips',[[292,331,314,349]],2.2,.5);

      const lidOf=(x:number,y:number)=>[286-x*3.6,STRIP+96-(y-33)*3.6] as const;
      const cold = ev?0xd4ecf4:0x67615a, zc = -17;
      back(tube([0,33,zc],[0,33,zc-22],24,24,20),cold,ev?.75:.5,ev?.12:0);
      t.print('spine',tube([0,33,zc-21.6],[0,33,zc-24.4],25,25,20),lidOf,.42);
      back(new T.TorusGeometry(17.2,1.15,5,22).translate(0,33,zc-24.8),cyan,.3,ev?1.35:1.1);
      t.print('spine',block(0,33,zc-26,4.6,16,3.4),lidOf,.6);
      for(const a of [0,1,2,3]) t.print('spine',block(0,22.4,zc-25,6.6,6.4,2.6).rotateZ(a*Math.PI/2).translate(0,33,0),lidOf,.6);
      back(tube([-8,59.6,zc-11],[8,59.6,zc-11],1.7,1.7,6),iron,.5);
      for(const s of both) back(tube([8*s,56,zc-11],[8*s,59.6,zc-11],1.5,1.5,6),iron,.5);
      for(let i=-4;i<=4;i++) {
        const top = 33-Math.sqrt(576-(i*3.8)**2), long = ev?1.75:1;
        back(pipe([i*3.8,top+1.4,zc-20],[i*3.8,top-(7+7*Math.abs(Math.cos(i*7.5)))*long,zc-21],ev?2.2:1.6,.1,5),0xcfe9f2,.7,ev?.3:.12);
      }
      if (ev) for (let i=0;i<7;i++) { const [x,,y]=circle(i,7,21); back(oval(x,33+y,zc-19,5.6,4.6,5,6),0xe6f6fb,.6,.14); }
      for(const z of [zc-3,zc-18]) back(new T.TorusGeometry(24,1.3,4,20).translate(0,33,z),iron,.6);

      const aiming=new T.Matrix4().fromArray([0.718,0.049,-0.694,0,0.125,0.972,0.197,0,0.685,-0.228,0.692,0,-16,24,28,1]);
      const path=new T.CatmullRomCurve3([[-18,16,-34],[-34,2,-28],[-44,-6,-7],[-41,5,14],[-30,23,20],[-19,31,26]].map(p=>new T.Vector3(...p)));
      const count=30, pipeOf=t.put('spine',new T.TubeGeometry(path,count,2.6,7),0x57524d,.4), {position:at,uv:along,skinIndex,skinWeight}=pipeOf.attributes;
      const middle=new T.Vector3(), rim=new T.Vector3(), blend=new T.Matrix4(), still=new T.Matrix4().elements;
      for(let i=0;i<at.count;i++) {
        const u=along.getX(i), k=T.MathUtils.smoothstep(u,.15,.9);
        path.getPointAt(u,middle);
        rim.fromBufferAttribute(at,i).sub(middle).multiplyScalar(Math.round(u*count)%2?1.18:.88).add(middle);
        rim.applyMatrix4(blend.fromArray(aiming.elements.map((v,j)=>k*v+(1-k)*still[j])).invert());
        at.setXYZ(i,rim.x,rim.y,rim.z);
        skinIndex.setY(i,joints.indexOf('handR'));
        skinWeight.setXY(i,1-k,k);
      }
      pipeOf.computeVertexNormals();

      belt(tube([-26,-10,2],[-19,-10,2],7,7,12),0x6d665e,.5);
      for(const x of [-26,-19]) belt(tube([x-.8,-10,2],[x+.8,-10,2],8.8,8.8,12),iron,.5);
      belt(tube([-27.6,-10,2],[-27.6,-16,7],1.1,1.1,5),steel,.6);
      const gun=(_:number,y:number,z:number)=>[4+(z+10)*2.6,STRIP+42-(y-7)*3] as const;
      t.print('handR',block(0,8,7,13,13,34,2),gun,.45);
      right(block(0,0,-4,4.4,12,6),black,.2);
      right(tube([0,11,2],[0,11,24],7,7,10),cyan,.6,.5);
      for(const z of [1,12,23]) right(pipe([0,11,z],[0,11,z+2.4],8,8,10),iron,.6);
      for(const x of both) right(tube([x*5,18,2],[x*5,21,14],1.2,1.2,5),iron);
      right(tube([-5,21,14],[5,21,14],1.4,1.4,6),black);

      for(const x of ev?[-14.5,14.5]:[0]){
        if (x) right(block(x*.5,8,26,Math.abs(x),9,8),iron,.5);
        const at = (z:number,w:number,h:number):{y:number,at:Point[]} => ({y:z,at:[[0,h,z],[-w,h,z],[-w,0,z],[-w,-h,z],[0,-h,z],[w,-h,z],[w,0,z],[w,h,z]].map(([a,b,c])=>[a+x,b+8,c] as Point)});
        t.wear('handR',shell([at(23,6,6.4),at(31,8,8.4),at(50,ev?11.6:10.6,ev?12:11),at(52,ev?11.6:10.6,ev?12:11),at(51.6,ev?9.4:8.4,ev?9.8:8.8),at(38,5,5)],8,(_,z)=>gun(0,8,z)),{shine:.5,cavity:.3});
        right(new T.PlaneGeometry(13,13).translate(x,8,40),cyan,.3,.95);
      }
      break;
    }
    case 'tullo': {
      for(const s of both) {
        t.put('tail',tube([s*13,44,-12],[s*21,84,-16],.85,.5,5),black);
        t.put('tail',oval(s*21,84,-16,1.3,2,1.3,6),steel);
        t.put('tail',tube([s*12.6,40,-11.8],[s*13.6,47,-12.6],1.7,1.4,6),0x26272a,.3);
        back(tube([s*9.4,24.6,20],[s*9.4,29.6,21.4],.95,.95,6),black);
        back(oval(s*9.4,30,21.6,1.9,1.5,1.9,7),0x2a2a2b,.2);
        harness([[s*11,31],[s*11,38]],[s*11.4,50],[[s*11,42],[s*10.4,34]],4.8,1.2,0x202124);
      }
      raise(0,'spine',[[264,208,372,262]],7.4,.24);
      raise(0,'spine',[[303,211,336,229]],8,.4,.75);
      girdleBand(4.6,9.4,.9,.14);
      raise(0,'hips',[[238,292,267,338],[270,292,298,338],[342,292,370,338],[372,292,398,338]],4.4);
      raise(1,'hips',[[680,296,702,338],[704,296,732,338],[782,296,806,338],[810,296,836,338]],4.4);
      raise(1,'spine',[[710,184,806,274]],3,.12);
      right(tube([0,-35,0],[0,68,0],2.2,2.2,8),0x8b847b,.6);
      for(const y of [-35,-10,17,42,64]) right(pipe([0,y,0],[0,y+5,0],2.9,2.9,8),black,.3);

      const lift:Point = ev ? [12,36,20] : [0,0,0];
      if (ev) {
        right(tube([0,64,0],[12,103,20],3.6,2.8,8),steel,.6);
        right(tube([4,77,6.7],[8,90,13.3],4,4,8),black,.3);
      }
      const clamp = (g:T.BufferGeometry,c:number,m:number,e=0)=>right(g.translate(...lift),c,m,e);
      const claw=(x:number,y:number)=>[Math.max(1,42+x*(ev?1.32:3.2)),STRIP+4+(ev?(126-y)*1.38:(93-y)*2.75)] as const;
      t.print('handR',tube([0,64,0],[0,73,0],4,ev?6:4.4,8),claw,.5).translate(...lift);
      const jaw = ev ? [[3,70],[21,87],[27,110],[14,126]] : [[1,68],[10,77],[9.4,86],[4,93]];
      for(const s of both) for (let i=1;i<jaw.length;i++) {
        const [x0,y0] = jaw[i-1], [x1,y1] = jaw[i], w = (ev?4.2:3.2)*(1-.2*(i-1));
        t.print('handR',cut([[0,w,w*.72],[1,w,w*.72],[Math.hypot(x1-x0,y1-y0)+.8,i===3?.8:w*.86,i===3?.7:w*.62]],7).rotateZ(-s*Math.atan2(x1-x0,y1-y0)).translate(s*x0,y0,0),claw,.55).translate(...lift);
      }
      if(ev) {
        clamp(tube([-21,87,0],[21,87,0],2.7,2.7,8),lime,.3,.95);
        for (const s of both) {
          clamp(cut([[0,1.8,4],[23,1.6,4],[35,.4,1,s*-9]],6).rotateZ(-s*.24).translate(s*19,87,0),lime,.3,.95);
          clamp(oval(s*21,87,0,4.5,4.5,6,8),0x4a5230,.5);
          const hook = cut([[70,4,4],[87,6,5,0,s*17],[109,5,4,0,s*21],[122,.3,.4,0,s*10]],7);
          clamp(hook,iron,.55);
          clamp(tube([0,87,s*17],[0,109,s*21],3,2,7),lime,.3,.85);
        }
      }
      break;
    }
    case 'torven': {
      raise(0,'spine',[[192,152,312,276]],2,.14);
      raise(1,'spine',[[772,146,894,272]],2.6,.14);
      for (const s of both) harness([[s*10.6,42]],[s*12,51],[[s*11,42]],6,1.5,0x1f2022);
      raise(0,'spine',[[205,180,228,227],[231,180,254,227],[257,180,279,227],[282,180,304,227],[307,180,328,227]],5.4);
      raise(0,'spine',[[295,139,323,176]],4.2,.2);
      girdleBand(5,10,1,.16);
      raise(0,'hips',[[148,300,186,350],[302,300,340,350],[232,322,288,344]],4.6);
      raise(1,'hips',[[750,284,842,344],[846,284,880,342],[886,284,930,344]],5.2);
      back(tube([15.4,46,8],[16.4,66,8],.6,.5,5),black);

      // Dark tactical M4 carbine with matte obsidian polymer, dark anodized receiver and full rail attachments.
      const obs=0x15171b, charcoal=0x232730, gunmetal=0x3a414c, bore=0x090a0c;
      const ruby=0xc83232, laserGreen=0x34d16c, torchLens=0xdce6f2;

      // Buffer tube & collapsible SOPMOD tactical buttstock.
      right(tube([0,9.5,-6],[0,9.5,-26],2.1,2.1,7),gunmetal,.55);
      right(block(0,7.2,-25,5.4,8.2,16,.8),charcoal,.24);
      for (const s of both) right(tube([s*2.3,8.5,-19],[s*2.3,8.5,-32],1.4,1.4,6),obs,.2);
      right(block(0,5.2,-33.6,5.6,13.5,2.2),obs,.16);
      right(tube([0,-.5,-31.5],[0,3.8,-18],1.1,1.1,5),obs,.2);

      // M4 upper & lower receiver, deflector, charging handle, trigger guard & angled pistol grip.
      right(block(0,10.6,8,6.4,5.6,28,.8),charcoal,.34);
      right(block(0,5.8,10,6.0,5.2,22),obs,.26);
      right(block(-3.6,9.8,3,1.6,2.6,5.5),gunmetal,.5);
      right(block(0,13.0,-6.5,4.8,1.4,2.4),gunmetal,.55);
      right(block(0,1.4,4.5,2.2,1.2,6.5),obs,.25);
      right(block(0,-2.5,-.5,4.2,13.5,5.6,.7).rotateX(.18),obs,.18);

      // Free-float quad-rail handguard, Picatinny top rail teeth & side rails.
      right(block(0,9.6,41,6.6,7.2,38,.9),charcoal,.34);
      right(block(0,13.7,27.5,3.6,1.2,61),gunmetal,.48);
      for (let i=0;i<8;i++) right(block(0,14.5,22+i*4.6,3.4,.9,1.8),gunmetal,.5);
      for (const s of both) right(block(s*3.6,9.6,41,1.1,2.2,32),gunmetal,.48);

      // Vertical tactical foregrip (aligned with left hand brace).
      right(tube([0,6.2,36],[0,-5.4,36.8],1.9,2.1,7),obs,.2);
      right(block(0,5.6,36,3.4,1.6,4.2),gunmetal,.48);

      // Top-rail optic: EOTech holo + flip magnifier (base) or tactical LPVO scope + piggyback red dot (evolved).
      if (ev) {
        for (const z of [1,17]) right(block(0,15.6,z,4.2,3.4,3.4),gunmetal,.52);
        right(tube([0,18.8,-9],[0,18.8,26],2.7,2.9,9),obs,.36);
        right(tube([0,18.8,24],[0,18.8,30],2.9,3.8,9),charcoal,.42);
        right(lid([0,18.8,30.1],3.4,9),0x2d668c,.85,.28);
        right(block(0,22.8,10,3.8,2.6,6.4),obs,.3);
        right(block(0,22.8,13.3,2.4,1.6,.4),ruby,.85,.38);
      } else {
        right(block(0,16.4,14,5.4,5.0,11),obs,.32);
        right(block(0,19.1,14,5.8,1.3,9.5),gunmetal,.48);
        right(block(0,16.5,19.6,3.6,3.0,.5),ruby,.85,.35);
        right(block(0,16.5,8.4,3.6,3.0,.5),ruby,.85,.35);
        right(tube([0,16.5,-3],[0,16.5,5.2],2.4,2.4,8),charcoal,.42);
        right(block(0,14.5,1,2.8,2.4,5.2),gunmetal,.5);
      }

      // Side rail attachments: PEQ-15 tactical laser box (right-top) & weapon flashlight (left).
      right(block(-2.5,14.9,50,5.0,2.8,10.5),obs,.28);
      right(block(-2.5,16.5,49,1.8,.8,1.8),gunmetal,.5);
      right(lid([-3.5,14.9,55.3],.9,6),laserGreen,.9,.55);
      right(tube([4.7,9.7,43],[4.7,9.7,57.5],1.7,2.0,7),obs,.34);
      right(pipe([4.7,9.7,56],[4.7,9.7,58.2],2.2,2.2,7),gunmetal,.55);
      right(lid([4.7,9.7,58.3],1.7,7),torchLens,.9,.3);

      // Barrel & matte black tactical suppressor.
      right(tube([0,9.6,59],[0,9.6,70],1.8,1.8,7),gunmetal,.55);
      const end = ev ? 116 : 95;
      right(tube([0,9.6,ev?65:68],[0,9.6,end],ev?4.2:3.2,ev?4.2:3.2,10),obs,.32);
      right(pipe([0,9.6,ev?64.5:67.5],[0,9.6,ev?68:71],ev?4.7:3.7,ev?4.7:3.7,10),gunmetal,.55);
      if (ev) for (const z of [76,94,110]) right(pipe([0,9.6,z],[0,9.6,z+2.2],4.6,4.6,10),gunmetal,.5);
      right(lid([0,9.6,end+.1],ev?2.2:1.7,8),bore,.1);

      // Magazine: curved 30-rd tactical PMAG (base) or dark twin-drum C-mag (evolved).
      if (ev) {
        right(tube([-6.4,-10.5,15],[6.4,-10.5,15],11.2,11.2,12),obs,.32);
        for (const s of both) {
          right(tube([s*6.4,-10.5,15],[s*7.5,-10.5,15],8.2,8.2,10),charcoal,.42);
          right(tube([s*7.5,-10.5,15],[s*8.2,-10.5,15],2.6,2.6,6),gunmetal,.5);
        }
        right(block(0,1.2,15,5.0,8.5,7.6),gunmetal,.5);
      } else {
        right(block(0,-6.2,15.5,4.6,17,7.6,.6).rotateX(-.15),obs,.22);
        right(block(0,-14.6,16.8,5.2,1.8,8.2).rotateX(-.15),gunmetal,.44);
      }
      break;
    }
  }
}
