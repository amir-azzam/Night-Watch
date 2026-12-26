import { black, type Builder, Finish as F, iron, type Model, noise, rust, sides, steel, timber } from './model';
import { sign } from './materials';

const dark = 0x23272b, sill = 0x989289;
export function pane(m: Model, x: number,y: number,z: number,w: number,h: number, color: number, boarded = false) {
  m.box(dark,w+.087,h+.092,.055,x,y-.046,z,F.Iron);
  m.box(color || 0x202f39,w,h,.064,x,y,z+.018,color ? F.Blinds : F.Cracked);
  m.box(iron,.027,h,.034,x,y,z+.059);
  m.box(iron,w,.032,.042,x,y+h*.56,z+.059);
  m.box(sill,w+.126,.056,.15,x,y-.063,z+.04,F.Concrete);
  if (boarded) for (const side of sides) m.box(timber,w*1.06,.13,.045,x,y+h*.35+side*.11,z+.089,F.Wood,0,0,side*.252);
}

function flatRoof(m: Model,w: number,d: number,h: number) {
  m.box(0x565964,w,.117,d,0,h,0,F.Tar);
  for(const s of sides){
    m.box(sill,w,.16,.118,0,h+.105,s*(d/2-.06),F.Concrete);
    m.box(sill,.118,.16,d,s*(w/2-.06),h+.105,0,F.Concrete);
    m.box(0x7f8081,.78,.36,.71,s*w*.243,h+.123,-d*.235,F.Iron);
    m.post(black,.262,.041,s*w*.243,h+.48,-d*.235);
    for(let i=-2;i<=2;i++) m.box(iron,.412,.02,.022,s*w*.243,h+.527,-d*.235+i*.082);
    m.box(steel,.22,.165,d*.38,s*w*.243,h+.117,-d*.015,F.Zinc);
    m.post(iron,.118,.433,s*w*.33,h+.11,d*.297);
    m.post(steel,.168,.164,s*w*.33,h+.47,d*.297,F.Zinc,12,.74);
  }
  m.box(iron,w*.49,.136,.2,0,h+.116,d*.156);
}

export function sconce(m: Model,x: number,y: number,z: number, color = 0xffc073, size = .74) {
  m.box(black,.274,.079,.178,x,y+.112,z);
  m.box(color,.21,.105,.101,x,y,z+.02,F.Bulb);
  m.light(x,y+.021,z+.087,color,size);
}

export const storefront = (kind: 'block'|'shop'|'kiosk'): Builder => (m,w,d,seed) => {
  const kiosk = kind==='kiosk', shop=kind==='shop', h=kiosk?1.52:shop?3.14:4.16;
  const brick = seed>.54 ? 0xc7a296 : 0xdbaa92;
  m.box(kiosk?0x6d837d:brick,w,h,d,0,0,0,kiosk?F.Wood:F.Brick);
  m.box(0x716860,w+.023,.27,d+.023,0,0,0,F.Concrete);
  if (kiosk) {
    m.box(0x46524e,w+.082,.123,d+.08,0,h);
    m.box(0x416a62,w+.105,.23,d*.55,0,1.28,d*.354,F.Zinc,.33);
    pane(m,0,.52,d/2,w*.74,.566,seed>.5?0x9f784a:0);
    m.box(timber,w*.93,.066,.23,0,.433,d/2+.038,F.Wood);
    for(const s of sides) m.box(iron,.062,h,.052,s*w*.461,0,d/2);
    return;
  }
  flatRoof(m,w,d,h);
  for(const y of [1.61,h-.14]) m.box(0x998b7d,w+.044,.138,d+.045,0,y,0,F.Concrete);
  for (const s of sides) {
    for(let i=0;i<h/.245;i++) m.box(sill,.244,.225,.207,s*(w/2-.096),i*.245,d/2-.084,F.Concrete);
    m.post(iron,.045,h,s*(w/2-.26),0,d/2+.053);
    m.at(s*w/2,0,0,s*Math.PI/2,()=>{
      for(let i=-1;i<=1;i++) {
        pane(m,i*d*.292,1.952,0,.565,.758,noise(i+seed)>.84?0xb5783c:0,i===0);
        m.box(0x726966,d*.27,1.32,.028,i*d*.292,.11,0,F.Zinc);
      }
    });
  }
  for(let row=0;row<(shop?1:2);row++) for(let i=0;i<4;i++) {
    const a=noise(seed+i*2+row*33);
    pane(m,(i-1.5)*w*.225,1.918+row*1.039,d/2,w*.155,.71,a>.71?0xc3874b:0,a<.32);
  }
  for (const s of sides) {
    pane(m,s*w*.292,.344,d/2,w*.301,.837,s===1&&seed>.28?0xb2834b:0,s<0);
    if(s===1&&seed>.28) m.light(s*w*.292,.77,d/2+.162,0xffb052,.87);
  }
  m.box(dark,.694,1.36,.059,0,.038,d/2,F.Wood);
  m.box(0x644935,.591,1.194,.041,0,.048,d/2+.051,F.Wood);
  m.box(0x413833,.713,.095,.309,0,0,d/2);
  if(shop) {
    m.box(0x326055,w*.85,.098,.62,0,1.254,d/2+.243,F.Cloth,.49);
    for(let i=0;i<13;i++) m.box(0x476e66,w*.064,.132,.056,(i-6)*w*.065,1.147,d/2+.502,F.Cloth);
    sign(m,seed>.45?14:15,w*.74,.285,0,1.418,d/2+.061);
  } else sconce(m,0,1.425,d/2+.104);
};

export const hospital = (kind: 'main'|'ward'|'clinic'|'laundry'): Builder => (m,w,d,s) => {
  const main=kind==='main', h=main?3.39:kind==='ward'?2.99:2.26, z=d/2;
  m.box(0xd2d0c6,w,h,d,0,0,0,F.Concrete);
  m.box(0x767771,w+.02,.25,d+.02,0,0,0,F.Concrete);
  flatRoof(m,w,d,h);
  const columns=Math.floor(w/1.15);
  for(const side of sides){
    for(let i=0;i<3;i++) m.at(side*w/2,0,(i-1)*d*.296,side*Math.PI/2,()=>{
      pane(m,0,.766,0,.826,.608,noise(i+s)>.55?0x729687:0);
      if (h>2.5) pane(m,0,1.932,0,.826,.61,i===1?0x749987:0);
    });
  }
  for(let i=0;i<columns;i++) {
    const x=(i-(columns-1)/2)*w/columns;
    if(!main || Math.abs(x)>3.4) {
      if(Math.abs(x)>.87) pane(m,x,.654,z,.814,.643,noise(i+s)>.51?0x7d9c87:0);
      if(h>2.6) pane(m,x,1.947,z,.814,.621,noise(i+s*21)>.7?0x81a893:0);
      m.box(0x83847d,.024,h,.04,x-w/columns/2,0,z,F.Concrete);
    }
  }
  if(main) {
    m.box(0x343d3e,6.81,1.874,.133,0,.023,z,F.Iron);
    for(let i=-4;i<=4;i++) {
      const x=i*.735;
      m.box(i%3===0?0xe5dbc0:0xa7c6af,.724,1.52,.072,x,.106,z+.085,Math.abs(i)<2?F.Lobby:F.Blinds);
      m.box(iron,.029,1.596,.051,x,.077,z+.132);
      for(const y of [.298,1.272]) m.box(iron,.726,.054,.063,x,y,z+.139);
    }
    m.box(0xcccac0,6.881,.867,.29,0,2.4,z,F.Concrete);
    sign(m,0,4.211,.626,.446,2.481,z+.158);
    for(const i of sides) m.box(0x39af79,i>0?.567:.215,i>0?.215:.567,.14,-2.182,i>0?2.701:2.528,z+.212,F.Bulb);
    // Suspended canopy. Its back ties and all ground supports are inside the main block.
    for(let i=-5;i<=5;i++) {
      m.box(0x485251,.053,.079,1.801,i*.691,2.109,z+.847,F.Iron,.132);
      if(i<5) m.box(0x537078,.654,.045,1.796,(i+.5)*.691,2.121,z+.847,F.Cracked,.132);
    }
    for(let i=0;i<=3;i++) m.box(0x414948,6.96,.078,.058,0,2.221-i*.079,z+i*.578,F.Iron);
    for(const i of [-3,-1.5,0,1.5,3]){
      m.box(0xffe0af,.574,.055,.123,i,1.954,z+1.767,F.Bulb);
      m.light(i,1.985,z+1.861,0xffdb9e,1.15);
    }
    for(const i of sides) m.beam(iron,[i*3.425,.85,z],[i*3.425,2,z+1.597],.108);
  } else {
    m.box(0x2f4642,1.23,1.45,.102,0,.035,z);
    for(const i of sides) m.box(0x597463,.54,1.352,.043,i*.282,.053,z+.071);
    sconce(m,0,1.506,z+.119,0xfbd699);
    sign(m,kind==='laundry'?6:5,1.454,.243,0,1.744,z+.068);
    if(kind==='laundry') {
      m.box(steel,.609,.466,.977,w*.34,.992,z+.363,F.Zinc,.53);
      m.box(iron,.685,.524,.538,w*.34,.19,z+.163,F.Iron);
    }
  }
};

export function pitched(m: Model, w: number, d: number, y: number, rise: number, c: number, surface = F.Zinc) {
  const width=Math.hypot(w*.51,rise);
  for(const s of sides) m.box(c,width,.072,d+.094,s*w*.25,y+rise*.5,0,surface,0,0,-s*Math.atan2(rise,w*.5));
  m.box(steel,.14,.09,d+.125,0,y+rise,0,F.Iron);
}

export const shed = (kind: 'barn'|'house'|'engine'|'goods'): Builder => (m,w,d,s) => {
  const barn=kind==='barn', rail=kind==='engine'||kind==='goods', house=kind==='house';
  const h=barn?2.27:2.05, rise=barn?1.26:.941, z=d/2;
  const wall=barn?0x924d43:rail?0x899396:0xb5a78a;
  m.hull(wall,[[0,w,d],[h,w,d],[h+rise,.063,d]],rail?F.Zinc:F.Wood);
  m.box(0x766b5d,w+.02,.24,d+.016,0,0,0,F.Rock);
  pitched(m,w,d,h,rise,rail?0x98796c:0xafafb0);
  for(const i of sides){
    m.box(timber,.119,h,.135,i*w*.48,0,z,F.Wood);
    m.beam(steel,[0,h+rise,z+.029],[i*w/2,h,z+.029],.087,.092,F.Wood);
    m.at(i*w/2,0,0,i*Math.PI/2,()=>{
      for(let j=-1;j<=1;j++) pane(m,j*d*.275,.65,0,.653,.77,rail?0xb97431:0);
    });
  }
  m.box(timber,w,.123,.102,0,h-.081,z,F.Wood);
  const door=house?.81:rail?2.68:w*.504;
  m.box(0x2c251f,door,1.87,.061,0,0,z,F.Wood);
  if (barn) {
    for (const i of sides) {
      for(let j=0;j<4;j++) m.box(0x8f6754,.045,h,.042,i*w*(.284+j*.063),0,z+.045,F.Wood);
      m.box(0x593d2e,.051,.819,.091,i*.239,.38,z+.071,F.Wood);
    }
    for(let i=0;i<5;i++) m.box(0x705746,door*(1.-i*.083),.014,.099,0,.041-i*.009,z+.347-i*.084,F.Wood);
  }
  if(!house) {
    for(const i of sides) {
      const x=i*door*.553, wd=door*.461;
      m.box(wall,wd,1.793,.083,x,.032,z+.065,rail?F.Zinc:F.Wood);
      for(const a of sides) {
        m.box(timber,wd,.075,.076,x,.883+a*.803,z+.123,F.Wood);
        m.box(timber,.074,1.746,.076,x+a*wd*.465,.035,z+.125,F.Wood);
      }
      m.beam(timber,[x-wd*.44,.113,z+.145],[x+wd*.44,1.682,z+.145],.085,.064);
      if (rail) {
        pane(m,i*w*.385,.551,z,.827,1.1,0xc28239);
        sconce(m,i*1.462,1.919,z+.173);
      }
    }
    m.box(black,door*1.719,.052,.196,0,1.855,z+.055);
    if(barn) {
      pane(m,0,h+.13,z,.524,.533,0);
      sign(m,4,.92,.234,0,1.887,z+.111);
    } else {
      sign(m,kind==='engine'?3:12,1.895,.311,0,h+.146,z+.09);
      m.post(iron,.149,1.37,w*.303,h,-d*.188);
      m.post(black,.188,.083,w*.303,h+1.33,-d*.188);
    }
  } else {
    for(const i of sides) pane(m,i*w*.283,.534,z,.728,.894,i>0?0x97683e:0,true);
    sconce(m,0,1.751,z+.118);
    m.box(0x9e725b,.318,1.437,.42,-w*.267,h,-.824,F.Brick);
  }
};

export const tent = (medical: boolean, pale=false): Builder => (m,w,d,s) => {
  const canvas=medical?(pale?0xf0f1f3:0xe4d6b8):s>.5?0x889063:0x87815e;
  const z=d*.5;
  m.hull(canvas,[[.04,w,d],[1.07,w*.871,d*.968],[1.841,w*.107,d*.957]],F.Cloth);
  for (const i of sides) {
    m.box(0x766949,.069,1.083,.067,i*w*.437,.017,z,F.Wood);
    m.beam(0x847357,[i*w*.443,1.065,z],[i*w*.05,1.864,z],.043);
    for(const j of [-1,0,1]) m.pipe(0xa49371,[i*w*.495,.026,j*z],[i*w*.435,1.092,j*z*.949],.017);
  }
  m.box(timber,w*.134,.043,d,0,1.837,0,F.Cloth);
  m.box(0x352e26,w*.4,1.105,.066,0,.034,z-.011,F.Cloth);
  for(const i of sides) m.box(canvas,.144,1.16,.123,i*w*.219,.028,z+.023,F.Cloth,0,0,-i*.127);
  for (const i of sides) {
    for (let j=-1;j<=1;j++) m.beam(0x9e8b69,[i*w*.429,1.082,j*d*.458],[i*w*.052,1.866,j*d*.458],.031,.032,F.Cloth);
    m.pipe(0x8c734c,[i*w*.213,.142,z+.067],[i*w*.278,.961,z+.075],.022,F.Cloth);
  }
  m.pipe(timber,[-w*.246,1.166,z+.025],[w*.246,1.166,z+.025],.07,F.Cloth);
  m.box(0xb5a17e,w*.32,.047,.236,0,.048,z,F.Wood);
  sconce(m,-w*.293,.879,z+.094,0xf8c170,.49);
  if(medical) for (const i of sides) {
    const a = Math.atan2(.771,w*.382);
    for(const j of sides) m.box(0x286247,j>0?.618:.19,.026,j>0?.19:.617,i*w*.236,1.491,0,F.Paint,0,0,-i*a);
  }
};
