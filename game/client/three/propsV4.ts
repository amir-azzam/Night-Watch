import { barrier, container, flood, tower } from './props';
import { along, black, type Builder, Finish as F, iron, type Model, noise, rust, sides, steel, timber } from './world/model';
import { hospital, shed, tent } from './world/buildings';
import { bus, car, trailer, van } from './world/vehicles';
import { sign } from './world/materials';
import { leaves } from './world/nature';

const yellow=0xc3913b;
const rollingStock = (kind:'box'|'tank'|'shunter'): Builder => along((m,l,b,s) => {
  m.box(0x4a3830,l,.197,b*.898,0,.239,0,F.Iron);
  for(const i of sides){
    const z=i*b*.404;
    for(const j of [-.402,-.291,.291,.402]) {
      m.pipe(black,[j*l,.214,z*.712],[j*l,.214,z*1.079],.203,F.Iron,12);
      m.pipe(iron,[j*l,.214,z*1.079],[j*l,.214,z*1.132],.094);
    }
    for(const j of sides) m.box(iron,l*.239,.134,.124,l*.346*j,.187,z*1.093,F.Iron);
    m.box(iron,.154,.133,.338,l*.492*i,.185);
  }
  if(kind==='tank'){
    const r=b*.456;
    m.pipe(0x62524a,[-l*.451,1.014,0],[l*.451,1.014,0],r,F.Iron,18);
    for(const i of sides) {
      m.pipe(iron,[i*l*.443,1.014,0],[i*l*.487,1.014,0],r,F.Iron,18,.716);
      for(const a of [.224,.413]) m.pipe(rust,[i*l*a,1.014,0],[i*l*(a+.012),1.014,0],r+.021,F.Paint,18);
      m.post(iron,.021,1.315,i*.182,.384,r);
    }
    m.post(iron,.239,.159,0,1.565);
    m.box(iron,.763,.046,.692,0,1.671,0,F.Iron);
    for(let j=0;j<9;j++) m.box(steel,.373,.021,.032,0,.418+j*.151,r+.007);
  } else if(kind==='box'){
    const color=s>.729?0x637888:s>.361?0xad5232:0x88442c;
    m.box(color,l*.962,1.207,b,0,.433,0,F.Zinc);
    m.hull(color,[[1.641,l*.984,b],[1.767,l*.982,b*.311]],F.Paint);
    for(const i of sides){
      const z=i*b*.5;
      for(let j=-5;j<=5;j++) {
        m.box(0x70402d,.047,1.215,.061,j*l*.094,.413,z,F.Iron);
        if(i===1) m.box(iron,.024,.034,b*.957,j*l*.094,1.739,0,F.Iron);
      }
      for(const y of [.418,1.585]) m.box(0x694636,l*.971,.065,.074,0,y,z);
      m.box(0x392e28,1.209,1.039,.074,0,.505,z,F.Iron);
      m.box(color,1.074,1.018,.088,s>.61?.431:0,.518,z*1.03,F.Wood);
      m.box(iron,1.964,.048,.111,.238,1.521,z);
      m.box(iron,.134,.026,.119,.287,.956,z);
    }
    sign(m,9,.438,.221,-l*.318,1.056,b*.54);
  } else {
    m.box(yellow,l*.978,.137,b,0,.396);
    m.box(yellow,l*.567,.802,b*.683,l*.126,.534,0,F.Paint);
    m.box(0x715f4d,l*.584,.067,b*.699,l*.126,1.336,0,F.Iron);
    m.box(yellow,1.319,1.29,b*.873,-l*.287,.521);
    m.box(iron,1.439,.112,b*.971,-l*.287,1.809,0,F.Iron);
    m.post(black,.079,.503,l*.245,1.396);
    m.post(iron,.146,.226,-.314,1.389);
    for(const i of sides){
      for(const j of sides) m.box(0x303536,.454,.448,.045,-l*.287+j*.275,1.233,i*b*.438,F.Glass);
      for(let j=0;j<9;j++) m.box(black,.09,.436,.036,l*.139+j*.131,.741,i*b*.345,F.Iron);
      for(let j=-4;j<=4;j++) m.post(yellow,.021,.495,j*l*.113,.511,i*b*.481);
      m.box(yellow,l*.895,.038,.036,0,.996,i*b*.481);
      m.box(black,.07,.841,b*.598,l*.427*i,.551,0,F.Zinc);
      m.box(0xffca74,.072,.165,.274,l*.436*i,1.113,0,F.Bulb);
      m.light(l*.45*i,1.182,0,0xffae45,.654);
    }
    sign(m,9,.422,.241,-l*.286,.759,b*.459);
  }
});

const cradle: Builder = (m,w,d) => {
  const r=d*.414;
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16;
    m.at(Math.cos(a)*r,0,Math.sin(a)*r,-a,()=>{
      m.box(0x743f2b,.136,.216,.175,0,.028,0,F.Iron);
      m.box(rust,.235,.042,.185,0,.237);
      if(i%2===0) m.post(steel,.028,.099,.043,.265);
      if(i%8===0) {
        m.beam(iron,[.141,.036,0],[.029,.672,0],.119,.117,F.Iron);
        m.box(rust,.175,.057,.151,.037,.676,0);
      }
    });
  }
  for(const i of sides) {
    m.pipe(iron,[i*w*.49,.156,-.353],[i*r*.97,.156,-.356],.118,F.Iron,12);
    m.pipe(iron,[i*w*.449,.147,-.349],[i*w*.449,.417,-.692],.126,F.Iron,12);
    m.pipe(rust,[i*w*.449,.414,-.691],[i*w*.449,.514,-.793],.157,F.Paint,12);
  }
  for(let i=0;i<8;i++) m.rock(0xb35144,.023+i*.006,.016,.057,noise(i)*.453,.044,.664+noise(i+17)*.314,F.Glass);
};

const portal: Builder = (m,w,d,s) => {
  // The line enters from the west. The arch, reveal and rockfall stay east of its stop line.
  m.at(-w/2,0,0,-Math.PI/2,()=>{
    const r=1.344, y=1.132;
    m.box(0x54514a,d,2.479,w*.5,0,0,-w*.747,F.Rock);
    m.box(0x201b1c,r*2,2.38,.103,0,0,-1.338,F.Rock);
    for(let k=0;k<14;k++) {
      const x=noise(k+47)*1.741-.87, h=noise(k+16)*1.663;
      m.rock(0x6a2525,.352,.338,.263,x,h,-1.23,F.Bulb);
      m.rock(0x483d3a,.381,.331,.209,x+.12,h+.18,-1.095);
    }
    for(const i of sides){
      m.box(0x77634f,d/2-r,2.17,1.391,i*(d/4+r/2),0,-.761,F.Rock);
      for(let j=0;j<4;j++) m.box(0xa38b71,.381,.284,1.472,i*(r+.19),j*.289,-.725,F.Concrete);
    }
    for(let i=0;i<17;i++) {
      const a=(i+.5)*Math.PI/17;
      m.box(i%2?0xa28b73:0x927961,.266,.413,1.535,Math.cos(a)*(r+.191),y+Math.sin(a)*(r+.191)-.206,-.751,F.Rock,0,0,a-Math.PI/2);
    }
    for(let i=0;i<83;i++) {
      const side=i%2?-1:1, a=noise(i+s), b=noise(i+231), size=.188+noise(i+86)*.44;
      const x=side*(1.891+a*1.219), h=b*3.315;
      m.rock(0x887764,size,size*1.788,size,x,h,-.207-b*.49);
      if(i%3===0) leaves(m,3,x,h+.117,-.342-b*.52,1,.842,i,.25,0xad9846);
    }
    for(let i=0;i<29;i++){
      const x=(noise(i+89)-.5)*2.365,r=.174+noise(i)*.33;
      m.rock(i%3?0x937762:0x625042,r,r*1.15,r,x,noise(i+292)*(.49+Math.abs(x)*.78),-.384-noise(i+27)*.425);
    }
    for(let i=0;i<29;i++) {
      const a=noise(80+i)*Math.PI, x=Math.cos(a)*(1.91+noise(i)*.594), y=Math.sin(a)*.961+1.77;
      m.rock(0x876f59,.436,.588,.645,x,y,-.39);
      if(i%3===0) leaves(m,3,x,y,.034,.912,.766,i,.274,0x91833e);
    }
    m.light(0,.89,-.21,0xff4e3f,2.15);
    sign(m,11,.734,.297,0,2.501,.049);
  });
};

const tank: Builder = (m,w,d,s) => {
  const r=Math.min(w,d)*.489;
  m.post(0xb2aba1,r,1.813,0,0,0,F.Paint,18);
  m.post(steel,r,.298,0,1.808,0,F.Iron,18,.51);
  for(const h of [.123,.528,1.632]) m.post(h===.528?0x48756c:iron,r+.019,.074,0,h,0,F.Paint,18);
  m.post(iron,.089,.192,0,2.106);
  m.post(rust,.106,.048,0,2.296);
};

const stack: Builder = (m,w,d,s) => {
  container(m,w,d,s);
  m.at(0,1.174,0,0,()=>container(m,w,d,1-s));
};
export const v4: Record<string, Builder> = {
  main_block:hospital('main'), ward_wing:hospital('ward'), clinic:hospital('clinic'), laundry:hospital('laundry'),
  ambulance:van(true), triage_tent:tent(true,true), oxygen_tank:tank, waste_cradle:cradle, car, bus_nine:bus,
  morgue_trailer:trailer, boxcar:rollingStock('box'), tank_car:rollingStock('tank'), locomotive:rollingStock('shunter'),
  signal_tower:tower, goods_shed:shed('goods'), container_stack:stack, engine_shed:shed('engine'), tunnel_portal:portal,
  light_mast:flood, fuel_tank:tank,
  cable_reel:(m,w)=>{
    m.post(black,w*.353,.879,0,.058,0,F.Iron);
    for(const h of [0,.892]) m.post(timber,w/2,.092,0,h,0,F.Wood,14);
    m.post(iron,.127,.062,0,.984);
  },
  sleeper_stack:(m,w,d)=>{
    for(let i=0;i<3;i++) for(let j=-1;j<=1;j++) m.box(timber,w,.187,d*.308,0,i*.196,j*d*.332,F.Wood);
    for(const i of sides) m.box(iron,.035,.598,d,i*w*.342,0,0,F.Iron);
  },
  water_tower:(m,w,d,s)=>{tower(m,w,d,s);m.post(0x907456,w*.476,1.226,0,2.496,0,F.Wood,16);m.post(iron,w/2,.412,0,3.719,0,F.Zinc,16,.17);},
  crane_leg:(m,w,d)=>{
    m.box(iron,w,.259,d,0,0,0,F.Concrete);
    for (const i of sides) m.box(yellow,w*.754,3.811,.088,0,.259,i*d*.276);
    m.box(yellow,.096,3.817,d*.554,0,.259);
  },
};
export const orangeBarrier=barrier(true);

export function turntable(m: Model, r: number) {
  m.post(0x7c7470,r,.12,0,-.941,0,F.Tar,64);
  for(let i=0;i<64;i++) {
    const a=i*Math.PI/32;
    m.at(0,0,0,a,()=>{
      m.box(0xddd1c3,.339,.85,.186,0,-.846,r-.045,F.Concrete);
      m.box(0xd1ba92,.313,.05,.222,0,-.017,r-.089);
      m.box(iron,.326,.041,.046,0,-.736,r-.271);
      m.post(steel,.022,.037,0,.009,r-.1,F.Paint,6);
      if(i%6===0) {
        m.box(0xa45637,.102,.071,r*.94,0,-.811,r*.47,F.Paint);
        m.box(rust,.119,.667,.074,0,-.73,r-.181,F.Iron);
      }
    });
  }
  m.post(iron,.386,.779,0,-.813);
  m.at(0,0,0,.412,()=>{
    for(const i of sides) {
      m.box(0x624638,r*1.96,.447,.181,0,-.461,i*.61,F.Iron);
      m.box(steel,r*2,.07,.061,0,-.034,i*.341);
      m.box(yellow,r*1.94,.039,.054,0,.003,i*.716);
    }
    for(let i=-14;i<=14;i++) m.box(timber,.177,.106,1.354,i*.212,-.104,0,F.Wood);
  });
  // The whole boss arena is traversable. A flush open grid carries feet and warnings above the pit.
  for(let i=-14;i<=14;i++) {
    const t=i*r/15,l=2*Math.sqrt(r*r-t*t);
    m.box(0x474443,.006,.021,l,t,-.017,0,F.Iron);
    m.box(0x474443,l,.021,.006,0,-.015,t,F.Iron);
  }
}
