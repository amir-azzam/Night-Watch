import { along, black, type Builder, Finish as F, iron, type Model, noise, rust, sides, steel, timber } from './world/model';
import { pane, pitched, sconce, shed, storefront, tent } from './world/buildings';
import { bus, car, jeep, van } from './world/vehicles';
import { boulder, tree, tuft } from './world/nature';
import { sign } from './world/materials';

export const lamp: Builder = (m,w,d,s) => {
  const r=Math.min(w,d)/2;
  m.post(0x544b3c,r,.23);
  m.post(iron,r*.72,.51,0,.14,0,F.Iron,9,.42);
  m.post(0x696352,.041,2.28,0,.48,0,F.Paint,9,.72);
  for(const y of [.592,2.369,2.659]) m.post(0x96784b,.069,.056,0,y);
  m.at(0,0,0,s>.5?0:Math.PI,()=>{
    m.pipe(iron,[0,2.576,0],[.35,2.851,0],.034);
    m.pipe(iron,[.35,2.851,0],[.59,2.746,0],.033);
    m.post(0x63584b,.178,.116,.59,2.64,0,F.Iron,10,.37);
    m.post(0xffc16a,.112,.079,.59,2.57,0,F.Bulb);
    m.light(.59,2.581,.033,0xffac40,1.23);
  });
};

export const flood: Builder = (m,w,d) => {
  m.box(iron,w,.264,d,0,0,0,F.Iron);
  m.post(iron,.058,3);
  for(const s of sides) {
    m.pipe(iron,[0,1,0],[s*w*.4,.22,0],.032);
    m.box(black,.385,.246,.173,s*.207,2.754,0,F.Iron,.34);
    m.box(0xffdfa0,.344,.176,.021,s*.207,2.727,.091,F.Bulb,.34);
  }
  m.light(0,2.85,.158,0xffd085,1.53);
};

export const container: Builder = along((m,l,b,s) => {
  const c=[0x845442,0x44637a,0x626761][Math.floor(s*3)];
  m.box(c,l,1.116,b,0,.033,0,F.Zinc);
  for(const i of sides) {
    for(const y of [.02,1.104]) m.box(c,l,.086,.068,0,y,i*b*.485);
    for(const j of sides) {
      m.box(iron,.108,1.187,.075,i*l*.482,0,j*b*.491);
      m.box(steel,.046,1,.041,i*l*.5,.09,j*b*.209);
    }
    m.box(iron,.033,.992,.055,i*l*.5,.083,0);
  }
  sign(m,3,.79,.224,-l*.227,.725,b/2+.008);
});

export function crate(m: Model,w: number,d: number,x: number,y: number,z: number,h=.48) {
  m.box(0x8e815f,w,h,d,x,y,z,F.Wood);
  for(const i of sides){
    m.box(0x5b513b,.054,h+.018,d+.023,x+w*.34*i,y,z,F.Iron);
    m.box(0x827659,w+.016,.052,d+.027,x,y+h*(i>0?.86:.043),z);
  }
  m.box(iron,.132,.07,.034,x,y+h*.68,z+d*.514);
}

export const rubble: Builder = (m,w,d,s) => {
  m.box(0x736c61,w,.083,d,0,0,0,F.Rock);
  for(let i=0;i<Math.min(24,2+w*d*11);i++){
    const r=Math.min(w*.45,d*.45,.092+noise(i*4+s)*.171);
    m.rock(i%2?0x8e8073:0x857160,r,.106,r,(noise(i+s)-.5)*(w-2*r),.081,(noise(i*2+s)-.5)*(d-2*r));
  }
};

export const sandbags: Builder = along((m,l,b,s) => {
  const n=Math.max(2,Math.round(l/.56));
  for(let row=0;row<3;row++) {
    const count=n+row%2, width=l/count;
    for(let i=0;i<count;i++) {
      const x=(i-(count-1)*.5)*width, y=row*.176, z=noise(i+s+row)*.035;
      m.hull(i%2?0xaf926e:0x9f876b,[[y,width*.918,b*.723,x,z],[y+.077,width,b*.986,x,z],[y+.158,width*.951,b*.881,x,z],[y+.203,width*.781,b*.686,x,z]],F.Cloth);
      m.box(0x74604c,.024,.029,b*.776,x+width*.253,y+.186,z,F.Cloth);
    }
  }
});

export const barrier = (orange: boolean): Builder => along((m,l,b) => {
  m.hull(orange?0xce6229:0xa9a18e,[[0,l,b],[.107,l,b],[.329,l*.975,b*.425],[.618,l*.956,b*.417]],F.Concrete);
  for(let i=-2;i<=2;i++) m.box(orange?0xf3c985:0x873a29,l*.086,.223,b*.437,i*l*.168,.367,0,F.Paint,0,0,-.394);
  for(const i of sides) m.box(black,.151,.062,b+.008,i*l*.313,.015);
});

export const signal: Builder = (m,w,d,s) => {
  lamp(m,w,d,s);
  m.post(0x675440,.048,.583,0,2.68);
  m.pipe(iron,[0,3.179,0],[1.109,3.179,0],.037);
  m.pipe(iron,[0,2.864,0],[.86,3.162,0],.022);
  m.box(0xc78e32,.249,.711,.241,1.042,2.447,0);
  for(let i=0;i<3;i++){
    m.pipe(black,[1.038,2.591+i*.214,.088],[1.038,2.591+i*.214,.226],.089,F.Iron,9);
    m.pipe(i===1?0xd28326:black,[1.038,2.591+i*.214,.219],[1.038,2.591+i*.214,.238],.067,i===1?F.Bulb:F.Iron);
  }
};
const wire: Builder = (m,w,d) => {
  for(let i=0;i<48;i++) {
    const p = (k: number): [number,number,number] => [w*(k/48-.5),.239+.193*Math.cos(k*.982),d*.406*Math.sin(k*.982)];
    m.pipe(steel,p(i),p(i+1),.012,F.Iron,3);
  }
};

const fence = (military: boolean): Builder => (m,w,d,s) => {
  for(const i of sides){
    m.box(military?iron:timber,.107,military?1.718:1.022,.119,i*w*.467,0,0,military?F.Iron:F.Wood);
    m.box(military?iron:timber,w,.077,.085,0,military?.796+i*.61:.627+i*.205,0,F.Wood);
  }
  if(military){
    for(let j=-5;j<=5;j++) for(const i of sides){
      const x=j*w/11;
      const end=Math.min(w*.5,Math.max(-w*.5,x+i*.61));
      m.pipe(steel,[x,.189,0],[end,1.378,0],.009,F.Iron,3);
    }
    m.at(0,1.295,0,0,()=>wire(m,w,.441,s));
  } else m.beam(timber,[-w*.456,.251,.078],[w*.456,.884,.078],.079);
};

export const tower: Builder = (m,w,d,s) => {
  const z=Math.min(w,d)*.452;
  for(const i of sides){
    for(const j of sides) m.box(timber,.122,2.418,.128,i*w*.415,0,j*z,F.Wood);
    m.beam(timber,[i*w*.406,.22,-z],[-i*w*.406,2.031,-z],.082);
    m.beam(timber,[i*w*.406,.22,-z],[i*w*.406,2.031,z],.08);
  }
  m.box(timber,w,.133,z*2.22,0,2.094,0,F.Wood);
  m.box(0x806646,w*.942,.99,z*2,0,2.193,0,F.Wood);
  pane(m,0,2.661,z,w*.777,.419,0xa47744);
  pitched(m,w,z*2.24,3.191,.341,0x97765d);
  for(const i of sides) m.beam(timber,[i*.236,.041,d*.489],[i*.236,2.21,z+.076],.059);
  for(let i=0;i<10;i++) m.box(timber,.53,.043,.118,0,.174+i*.206,d*.489+(z+.076-d*.489)*i/10,F.Wood);
  sconce(m,w*.448,2.261,z+.11);
};

export const generator: Builder = (m,w,d) => {
  m.box(black,w,.151,d,0,.088,0,F.Iron);
  m.box(0xb19548,w*.898,.648,d*.887,0,.243);
  for(let i=0;i<7;i++) m.box(black,w*.423,.031,.028,-w*.193,.356+i*.057,d*.449);
  m.box(iron,w*.311,.279,.047,w*.226,.417,d*.46,F.Iron);
  m.post(black,.052,.356,w*.307,.896,-d*.26);
  for(const i of sides) {
    m.box(iron,.051,.857,d*.946,i*w*.426,.166,0,F.Iron);
    m.pipe(black,[w*.17,.195,d*.398*i],[w*.17,.195,d*.499*i],.193,F.Iron,11);
  }
};

export const drum: Builder = (m,w,d,s) => {
  const r=Math.min(w,d)*.488;
  m.post(s>.5?rust:0x48636a,r,.794,0,0,0,F.Paint,14);
  for(const h of [.014,.26,.568,.777]) m.post(iron,r*1.029,.026,0,h);
  m.post(black,.052,.045,r*.41,.789);
};

const silo: Builder = (m,w,d) => {
  const r=w*.492;
  m.post(0xafaaa2,r,3.146,0,0,0,F.Zinc,24);
  m.post(0x977b6b,r,.461,0,3.146,0,F.Paint,24,.33);
  m.post(iron,r*.32,.112,0,3.607);
  for(let i=0;i<7;i++) m.post(iron,r*1.016,.037,0,.11+i*.506,0,F.Paint,24);
  for(const x of sides) m.post(iron,.029,3.563,x*.17,0,r+.05);
  for(let i=0;i<18;i++) m.box(iron,.371,.029,.036,0,.171+i*.19,r+.05);
  m.box(timber,w*.821,.424,d*.237,0,0,-d*.377,F.Wood);
};

const well: Builder = (m,w,d) => {
  m.post(0xb6ac98,w/2,.683,0,0,0,F.Rock,14);
  m.post(black,w*.383,.018,0,.689);
  for(const i of sides) m.box(timber,.069,1.479,.083,i*w*.418,0,0,F.Wood);
  pitched(m,w,d*.81,1.422,.384,0x855b48);
};

const mill: Builder = (m,w,d) => {
  for(const i of sides) for(const j of sides) m.beam(iron,[i*w*.44,0,j*d*.424],[i*.122,2.656,j*.119],.096);
  m.post(rust,.269,.259,0,2.581);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    m.box(steel,.163,.642,.041,.549*Math.sin(a),2.368+.549*Math.cos(a),.247,F.Zinc,0,0,-a);
  }
};

const scarecrow: Builder = m=>{
  m.post(timber,.043,1.56);
  m.box(timber,.821,.068,.05,0,1.07,0,F.Wood);
  m.hull(0x91543d,[[.481,.543,.294],[1.169,.373,.185]],F.Cloth);
  m.rock(0xe7c888,.184,.221,.197,0,1.32,0,F.Straw);
  m.post(0x876643,.293,.169,0,1.48,0,F.Straw,10,.414);
};

const hay: Builder = (m,w,d,s) => {
  for(let i=0;i<3;i++){
    const x=i===2?0:(i-.5)*w*.49, y=i===2?.472:0;
    m.box(0xdfbd78,w*.486,.463,d,x,y,0,F.Straw,0,s*.089);
    for(const j of sides) m.box(0x97774a,.025,.474,d*1.01,x+j*w*.151,y,0,F.Wood);
  }
};

const radio: Builder = (m,w,d,s) => {
  generator(m,w,d,s);
  m.post(iron,.037,3.6);
  for(let i=0;i<4;i++) m.box(steel,1-i*.16,.027,.027,0,3+i*.164,0,F.Iron);
};

export const props: Record<string, Builder> = {
  lamp_post:lamp, street_tree:tree('oak'), street_tree_angled:tree('oak'), sandbag_wall:sandbags, sandbags,
  jersey_barrier_h:barrier(false), jersey_barrier_v:barrier(false), road_barricade:barrier(true),
  car_wreck_h:car, car_wreck_v:car, car_rusted_h:car, van_wreck_h:van(false), bus_wreck_h:bus, bus_wreck_angled:bus,
  kiosk_booth:storefront('kiosk'), kiosk_booth_angled:storefront('kiosk'), rooftop_apt:storefront('block'),
  rooftop_shop_a:storefront('shop'), rooftop_shop_b:storefront('shop'), shipping_container:container, shipping_container_angled:container,
  container, fence:fence(true), farmFence:fence(false), wire, tower, fuel:drum, floodlight:flood, radio, generator,
  gate:(m,w,d,s)=>{ fence(true)(m,w,d,s); sign(m,1,.48,.517,0,.739,.076); },
  ammo:(m,w,d)=>{crate(m,w,d,0,0,0);crate(m,w*.827,d*.873,0,.491,0,.371);},
  command:tent(false), barracks:tent(false), infirmary:tent(true), jeep:jeep(), truck:jeep(true),
  pine:tree('pine'), snag:tree('snag'), oak:tree('oak'), hay, rocks:(m,w,d,s)=>{for(let i=0;i<w*d*3;i++) boulder(m,(noise(i+s)-.5)*w,(noise(i*3+s)-.5)*d,.3,i+s);}, barn:shed('barn'), house:shed('house'),
  well, mill, scarecrow, silo, tractor:jeep(false,true),
  cart:(m,w,d)=>{crate(m,w,d*.79,0,.248,0,.292);for(const j of sides) m.pipe(iron,[0,.247,j*d*.383],[0,.247,j*d*.49],.247);},
  planter:(m,w,d,s)=>{
    m.box(0x8a8b7e,w,.474,d,0,0,0,F.Concrete);
    m.box(0x382e24,w*.887,.016,d*.89,0,.474);
    for(let i=0;i<5;i++) tuft(m,.3*Math.sin(i*2),.3*Math.cos(i*2),.8,i+s*9);
  },
};
