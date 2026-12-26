import type { MapDef } from '../../../shared/data/map';
import { barrier, crate, props } from '../props';
import { type Model, black, Finish as F, iron, noise, sides, steel, timber } from './model';
import { leaves, tree } from './nature';
import { sign } from './materials';
import { sconce } from './buildings';

type CellAt = (x: number, z: number) => Model;

function outerRing(map: MapDef, at: CellAt) {
  const rural=map.id==='farm'||map.id==='camp';
  for(let edge=0;edge<4;edge++) for(let i=0;i<16;i++) {
    const a=edge*Math.PI/2, c=Math.cos(a), s=Math.sin(a), p=i*3-22.5;
    const x=24+c*p-s*24.14,z=24-s*p-c*24.14;
    const m=at(x,z);
    m.at(x,0,z,a,()=>{
      m.box(rural?timber:0x817d70,2.985,.226,.246,0,0,0,rural?F.Wood:F.Concrete);
      for(const j of sides) m.box(iron,.105,.393,.181,1.27*j,0,0);
      if(!rural&&i%2===0) m.at(0,0,-1.13,0,()=>barrier(map.id==='hospital')(m,2.29,.493,i));
      for(let j=0;j<7;j++) {
        const t=noise(i*17+edge*11+j*19);
        leaves(m,j%2?2:3,t*3-1.5,0,-.51-j*.413,.85+t,.51+t*.36,j,.286,0xbdab87);
      }
      if (map.id==='camp' && edge===0 && (i<7||i>8)) {
        m.at(0,0,-.419,0,()=>props.fence(m,3.074,.734,0));
        if(i%2===0) m.at(0,0,-.384,0,()=>props.sandbags(m,1.761,.561,.312));
      }
      if(edge===2) {
        if(rural) for(let j=0;j<4;j++) m.rock(0x786e63,.67,.754,.781,j*.84-1.22,.257,-3.79-noise(i+j));
        else m.at(0,0,-4.6,0,()=>props.container(m,2.931,1.4,noise(i*17)));
        return;
      }
      if(rural||map.id==='railyard'){
        for(let k=0;k<3;k++) m.at(noise(i+k)*2-1,0,-2.31-k*2.5-noise(i)*2.2,0,()=>tree('pine')(m,.42,.42,noise(i*2+k)));
      } else if(i%2===0) {
        m.at(0,0,-6.34,0,()=>props.rooftop_shop_a(m,5.927,4.48,noise(i+edge*14)));
      }
    });
  }
  if(map.id==='camp'){
    const m=at(23.7,-.91);
    m.at(23.7,0,-.91,0,()=>{
      for(const i of sides) {
        m.box(iron,.294,3.608,.344,3.41*i,0,0,F.Iron);
        m.beam(iron,[i*3.41,2.12,0],[i*2.39,3.173,0],.151);
        sconce(m,i*2.18,2.782,.25,0xffc163,1.32);
      }
      for(const y of [2.913,3.662]) m.box(iron,7,.113,.331,0,y,0,F.Iron);
      for(let j=0;j<10;j++) m.beam(iron,[-3.42+j*.683,j%2?3:3.662,0],[-3.42+(j+1)*.683,j%2?3.662:3,0],.071);
      m.box(iron,1.814,1.261,.167,0,2.716,.177,F.Iron);
      sign(m,1,1.653,1.128,0,2.779,.269);
      for(const i of sides) {
        m.at(i*2.823,0,.521,Math.PI/2,()=>barrier(false)(m,.708,.514,0));
        m.box(iron,.161,2.64,.161,i*3,0,.446,F.Paint,0,0,.106*i);
        for(let j=0;j<5;j++) m.box(0xe2d6aa,.169,.241,.174,i*(3.121-j*.056),.11+j*.497,.446,F.Paint,0,0,.106*i);
      }
      m.at(-5.07,0,-.49,0,()=>props.tower(m,2.232,2.752,.5));
      for(const i of sides) {
        m.at(i*3.612,0,.347,0,()=>props.ammo(m,.811,.687,.343));
        m.at(i*4.211,0,.379,0,()=>props.fuel(m,.473,.446,.63));
      }
    });
  }
}

function intersection(at: CellAt) {
  const cx=23.68, cz=24.96;
  // Sidewalks turn at the crossings. The curb is shallow enough for rings and footsteps.
  for(const sx of sides) for(const sz of sides) {
    const x=cx+sx*3.77,z=cz+sz*3.75;
    const m=at(x,z);
    for(let j=0;j<10;j++) {
      const a=(j+.5)*Math.PI/20;
      m.box(0xb2aa9d,.115,.037,.142,x-sx*.614*Math.cos(a),.004,z-sz*.614*Math.sin(a),F.Concrete,0,-sx*sz*a);
    }
    for(let j=0;j<14;j++){
      m.box(j%4?0x9e9585:0xb1aca4,.583,.035,.157,x+sx*(j+.5)*.589,.004,z-sz*.614,F.Concrete);
      m.box(0xa49d8c,.157,.036,.583,x-sx*.614,.004,z+sz*(j+.5)*.589,F.Concrete);
    }
    for(let j=0;j<47;j++) {
      const u=noise(j+sx*31+sz*17),v=noise(j+17);
      const X=x+sx*(u*4-.264),Z=z-sz*(.483+v*.482);
      m.box(j%3?0xab7131:0x766647,.079,.006,.043,X,.028,Z,F.Wood,0,j*7.37);
    }
    m.box(black,.54,.023,.273,x+sx*1.644,.012,z-sz*.854);
    for(let j=-4;j<=4;j++) m.box(iron,.022,.015,.244,x+sx*1.644+j*.056,.025,z-sz*.854);
  }
  for(const s of sides) for(let j=-30;j<=30;j++) {
    if(noise(j*4+s)<.11) continue;
    const m=at(cx,cz+j*.359);
    m.box(0xb08947,.038,.007,.352,cx+s*.056,.019,cz+j*.359,F.Concrete);
  }
}

function roadside(map: MapDef, at: CellAt) {
  const city=map.id==='city', farm=map.id==='farm';
  for(const p of map.props) {
    if(!p.collide || !/rooftop|kiosk|main_block|ward_wing|laundry|clinic|shed|tent|infirmary|command|barracks|barn|silo|crane_leg|boxcar|container|fence|tower|hay/.test(p.image)) continue;
    const [cx,cz,w,d]=p.collide;
    const x=(cx+w/2)*.01,z=(cz+d/2)*.01;
    const m=at(x,z);
    for(let i=0;i<20;i++){
      const s=noise(i+p.y), side=i%2?1:-1;
      const X=x+side*(w*.005+noise(i*6)*.18-.086), Z=z+(s-.5)*(d*.01+.126);
      const r=.18+noise(i+p.x)*.24;
      leaves(m,i%4?2:3,X,.014,Z,r*1.45,r,s*5,r*.65,city?0x9f9049:farm?0xb5a175:0xa1915e);
    }
    if(city) for(const i of sides) {
      m.box(0x7d7367,.257,.042,.327,x+i*w*.004,.001,z+d*.005+.145,F.Concrete);
      for(let j=0;j<8;j++) m.box(0x927866,.027,.03,.264,x+i*w*.004+(j-3.5)*.026,.018,z+d*.005+.125);
    }
  }
  if(map.id==='hospital'){
    for(const z of [37.31,40.2,43.1]) for(const x of [36.2,41.7]){
      const m=at(x,z);
      for(const k of sides) for (let i=0;i<11;i++) m.box(0xb9a270,.282,.008,.044,x+i*.362-1.81,.019,z+.7+k*.894,F.Concrete);
    }
    const m=at(36.2,20.6);
    for(let i=0;i<9;i++) {
      const x=36.2+Math.sin(i*2.3)*1.618,z=20.6+Math.cos(i*2.3)*1.34;
      m.box(0x746960,.174,.026,.047,x,.004,z,F.Iron,0,i);
    }
  }
}

export function dress(map: MapDef, at: CellAt) {
  outerRing(map,at);
  roadside(map,at);
  if(map.id==='city') intersection(at);
  const farm=map.id==='farm', camp=map.id==='camp', rail=map.id==='railyard';
  for(let i=0;i<(farm?6800:camp?3860:3100);i++){
    const x=noise(i*8.751)*48,z=noise(i*2.393)*48, s=noise(i*24);
    if(rail && Math.hypot(x-13.5,z-35)<3.4) continue;
    const m=at(x,z);
    if (farm||camp) {
      const lane=farm ? Math.abs(x-20.8)<1.4 || Math.abs(z-23.6)<1.4 || x>31.9&&x<35.8 : Math.abs(x-23.85)<3.12||Math.abs(z-23.83)<2.125;
      const road=camp ? 23.76+1.18*Math.sin(z*.46)-.31*Math.cos(z*.94) : 6.73+1.04*Math.sin(z*.65)-.67*Math.cos(z*.28);
      if(lane || Math.abs(x-road)<.768) continue;
      for(let j=0;j<3;j++) leaves(m,2,x+noise(j+i*811)*.46,.015,z+noise(i+37*j)*.51,.31+s*.38,.092+s*.224,s*7+j,.139,farm?0x9aa9a6:0xb7956b);
    } else {
      if (i%5===0 && (rail || map.solids.some(b=>x*100>b.x0-55&&x*100<b.x1+55&&z*100>b.y0-55&&z*100<b.y1+55))) {
        leaves(m,2,x,.024,z,.464,.228,s*3,.148,0xab9564);
      }
      const a=s*.056+.015;
      m.quad(i%3?0xb08d58:0x746b54,[x-a,.024,z],[x,.025,z+a*.61],[x+a,.026,z],[x,.025,z-a*.578],F.Wood);
    }
  }
  if(rail){
    for (const track of map.tracks??[]) for(const [x0,z0,x1] of track.lines) {
      const z=z0/100;
      for(let x=x0/100;x<x1/100;x+=3){
        const m=at(x,z), l=Math.min(3,x1/100-x);
        for(let j=0;j<l-.08;j+=.25) m.box(0x926f53,.152,.024,1.251,x+j+.083,.009,z,F.Wood);
        for(const i of sides) m.box(steel,l,.031,.041,x+l/2,.019,z+i*track.gauge/200,F.Iron);
      }
    }
    for (let j=0;j<22;j++) {
      const m=at(49,22);
      const z=11+j*.89;
      m.rock(0x78644e,1.615,1.67+noise(j),1.775,49.29,1.612,z);
      if(j%2===0) m.at(49.13,2.57,z,0,()=>tree('oak')(m,.69,.69,noise(j)));
    }
  }
  if (camp || rail) for (const i of sides) {
    const x=camp?23.62+i*4.926:12+i*3.286;
    const m=at(x,-1.851);
    crate(m,1.278,.852,x,0,-1.851);
    crate(m,.917,.754,x+.13,.517,-1.851);
  }
}
