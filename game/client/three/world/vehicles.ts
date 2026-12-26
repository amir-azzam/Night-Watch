import { along, black, type Builder, Finish as F, iron, type Model, noise, rust, sides, steel } from './model';
import { sign } from './materials';

const glass = 0x23323b, white = 0xe0ded4, green = 0x287562, rubber = 0x242022;
function axle(m: Model, x: number, width: number, r: number, hub = iron) {
  for (const s of sides) {
    const z = s*width/2;
    m.pipe(rubber,[x,r,z-s*r*.78],[x,r,z],r,F.Iron,14);
    m.pipe(hub,[x,r,z],[x,r,z+s*.015],r*.65,F.Paint,12);
    m.pipe(black,[x,r,z+s*.015],[x,r,z+s*.032],r*.34,F.Iron,8);
  }
}

function nose(m: Model, l: number, b: number, y: number, color: number) {
  m.box(iron,.085,.12,b*.98,l/2-.04,y-.14);
  m.box(black,.024,.17,b*.48,l/2,y,0,F.Iron);
  for (let i=-2;i<=2;i++) m.box(steel,.03,.15,.019,l/2+.006,y+.01,b*.082*i);
  for (const s of sides) {
    m.box(color,.044,.11,b*.15,l/2,y+.03,s*b*.36,F.Bulb);
    m.box(0xa4371b,.04,.12,b*.12,-l/2,y+.06,s*b*.38);
  }
}

export const car: Builder = along((m,l,b,s) => {
  const paint = [0x819299,0xb7b1a1,0x5a716c,0xa3603c,0x586880][Math.floor(s*5)];
  m.box(black,l*.89,.23,b*.78,0,.12,0,F.Iron);
  m.hull(paint,[[.23,l*.93,b*.93],[.39,l,b],[.57,l*.93,b*.94], [.62,l*.69,b*.89,-l*.06]]);
  m.hull(glass,[[.58,l*.69,b*.89,-l*.06],[.89,l*.41,b*.75,-l*.09]],F.Cracked);
  m.hull(paint,[[.88,l*.44,b*.79,-l*.09],[.94,l*.38,b*.71,-l*.09]]);
  for (const z of sides) {
    for (const i of [-1,0,1]) m.beam(paint,[(.337*i-.06)*l,.59,z*b*.445],[(.204*i-.09)*l,.9,z*b*.38],.04,.04,F.Paint);
    m.box(black,l*.5,.03,.018,0,.38,b*.5*z);
    m.box(iron,.114,.025,.028,-l*.12,.517,b*.485*z);
    m.box(paint,.085,.055,b*.1,l*.205,.625,z*b*.46);
    axle(m,l*.32*z,b,.205);
  }
  nose(m,l,b,.355,0x9d7c4b);
  m.box(rust,l*.42,.018,.034,-l*.08,.938,0,F.Iron,0,.15);
});

export const bus: Builder = along((m,l,b,s) => {
  const teal = 0x3b7675;
  m.box(black,l*.94,.25,b*.84,0,.12,0,F.Iron);
  m.hull(white,[[.24,l*.98,b*.95],[.36,l,b],[.83,l,b],[1.39,l*.985,b*.97],[1.49,l*.955,b*.91]]);
  m.box(teal,l,.16,b*1.006,0,.52);
  m.box(black,l*.993,.54,b*1.01,0,.777,0,F.Cracked);
  for (const z of sides) {
    for (let i=0;i<=10;i++) {
      const x=l*(i/10-.5)*.983;
      m.box(i===1||i===9 ? white : iron,.053,.56,.043,x,.765,z*b*.497);
      if (noise(i+s) < .24) {
        m.beam(steel,[x,.81,z*b*.51],[x-.24,1.18,z*b*.51],.014);
      }
    }
    for (const h of [.29,.72,1.15,1.31]) m.box(iron,l,.027,.04,0,h,z*b*.497);
    m.box(black,.42,1.02,.04,l*.29,.265,z*b*.507,F.Cracked);
    m.box(iron,.03,.98,.04,l*.29,.28,z*b*.52);
    m.box(teal,l*.975,.068,.064,0,1.37,z*b*.46);
    m.box(iron,.23,.06,.065,l*.457,1.14,z*b*.53);
    m.box(black,.072,.17,.052,l*.435,1.02,z*b*.566);
    axle(m,z*l*.335,b,.25);
  }
  nose(m,l,b,.39,0xba9149);
  m.box(glass,.04,.51,b*.889,l*.497,.794,0,F.Cracked);
  m.box(iron,.04,.57,.026,l*.502,.76);
  for (let i = -1; i <= 1; i++) {
    m.box(steel,.54,.08,b*.63,i*l*.26,1.488,0,F.Iron);
    m.box(black,.4,.026,b*.5,i*l*.26,1.57);
    for(let j=-2;j<=2;j++) m.box(iron,.022,.027,b*.48,i*l*.26+j*.072,1.599);
  }
  m.at(l*.506,0,0,Math.PI/2,()=>sign(m,2,.41,.19,0,1.22,0));
  sign(m,7,.66,.16,l*.339,1.15,b*.537);
});

export function cross(m: Model, size: number, x: number, y: number, z: number, color = green, lit = false) {
  for (const i of [0,1]) m.box(color,i ? size : size*.34,.018,i ? size*.34 : size,x,y+i*.006,z,lit ? F.Bulb : F.Paint);
}

export const van = (medical: boolean): Builder => along((m,l,b) => {
  const paint = medical ? white : 0x938c75;
  m.box(black,l*.88,.26,b*.76,0,.13);
  m.hull(paint,[[.24,l*.96,b*.95],[.46,l,b],[.73,l*.99,b*.97]]);
  m.hull(glass,[[.71,l*.37,b*.95,l*.22],[1.13,l*.258,b*.87,l*.177]],F.Cracked);
  m.box(paint,l*.31,.086,b*.908,l*.165,1.125);
  m.box(paint,l*.605,1.09,b,-l*.189,.283);
  m.box(steel,l*.62,.045,b,-l*.19,1.372);
  m.box(iron,.31,.032,.43,-l*.28,1.424,0,F.Zinc);
  for(const z of sides){
    m.box(medical ? green : iron,l*.91,.117,.019,-l*.038,.473,z*b/2);
    m.box(iron,l*.33,.225,.021,-l*.22,.906,z*b/2,F.Cracked);
    m.beam(paint,[l*.4,.705,z*b*.47],[l*.302,1.15,z*b*.436],.06,.055,F.Paint);
    m.box(black,.13,.084,.082,l*.28,.85,z*b*.511);
    m.box(medical ? 0xd3812a : iron,.094,.072,b*.27,l*.114,1.377,z*b*.3,medical ? F.Bulb : F.Paint);
    axle(m,l*.32*z,b,.236);
  }
  if(medical) cross(m,.53,-l*.064,1.425,0);
  nose(m,l,b,.469,0xe3c794);
});

export const jeep = (truck = false, tractor = false): Builder => along((m,l,b,s) => {
  const paint = tractor ? 0xac4730 : 0x777449;
  m.box(black,l*.91,.22,b*.73,0,.18,0,F.Iron);
  m.box(paint,l*.91,.1,b*.94,-l*.03,.351);
  m.hull(paint,[[.412,l*.45,b*.74,l*.246],[.696,l*.437,b*.71,l*.246],[.751,l*.418,b*.62,l*.245]]);
  for(const side of sides){
    axle(m,l*.295*side,b,tractor && side<0 ? .36 : .235,tractor ? rust : paint);
    m.box(paint,l*.32,.043,b*.19,l*.286,.513,side*b*.403);
    m.box(paint,l*.35,.276,.075,-l*.29,.421,side*b*.417);
    m.box(0x51402c,.14,.356,b*.31,-l*.23,.469,side*b*.19,F.Cloth,0,0,.12);
    m.box(0x63533b,.31,.088,b*.33,-l*.11,.47,side*b*.194,F.Cloth);
  }
  if(tractor) {
    m.post(iron,.043,.5,.34,.719,.12);
    m.post(black,.056,.11,.34,1.15,.12);
    m.pipe(iron,[.05,.47,.12],[-.09,.79,.12],.019);
    m.post(black,.13,.023,-.09,.795,.12);
  } else {
    m.box(glass,.034,.404,b*.86,l*.042,.706,0,F.Cracked,0,0,.184);
    for(const i of [-1,0,1]) m.box(paint,.048,.444,.035,l*.047,.685,i*b*.42,F.Paint,0,0,.184);
    m.box(paint,.062,.047,b*.88,l*.024,1.096);
    if(truck) m.hull(0x868051,[[.59,l*.53,b*.941,-l*.229],[1.023,l*.532,b*.941,-l*.229],[1.22,l*.53,b*.67,-l*.229]],F.Cloth);
    else m.pipe(rubber,[-l*.453,.677,0],[-l*.51,.677,0],.218,F.Iron,12);
    for(let j=0;j<5;j++) {
      const a=j*2*Math.PI/5;
      m.box(steel,.148,.012,.056,.24*l+.063*Math.cos(a),.755,.063*Math.sin(a),F.Paint,0,-a);
    }
  }
  nose(m,l,b,.507,0xae8e58);
});

export const trailer: Builder = along((m,l,b) => {
  m.box(black,l*.97,.18,b*.84,0,.18);
  m.box(0xc7c8c5,l,1.12,b,0,.35,0,F.Concrete);
  m.box(0xbac0c5,l,.057,b,0,1.47,0,F.Concrete);
  for(let k=-2;k<=2;k++) m.box(steel,.043,.015,b,k*l*.19,1.528,0);
  m.box(0x90969b,.45,.093,.636,-l*.364,1.527,0,F.Zinc);
  for (const i of sides) {
    axle(m,l*i*.348,b,.225);
    const z = i*b*.5;
    for(let j=-4;j<=4;j++) m.box(steel,.035,1.15,.034,j*l*.12,.341,z);
    for(const h of [.333,1.418]) m.box(iron,l,.045,.045,0,h,z);
    m.box(steel,.12,1,b*.89,l*.5*i,.409,0,F.Iron);
    for(const t of sides) m.box(iron,.051,.91,.038,l*.525*i,.431,t*b*.251);
    for(let j=0;j<4;j++) m.box(black,.08,.035,b*.452,l*.522*i,1.156+j*.062);
  }
  sign(m,8,.92,.19,0,.952,b*.519);
});
