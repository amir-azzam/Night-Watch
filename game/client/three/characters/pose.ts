import * as T from 'three';
import type { HeroId } from '../../../shared/types';
import { type HeroMotion, smooth } from './motion';
import type { Point, Rig } from './rig';
import { patterns } from './wardrobe';

const V = T.Vector3;
const up = new V(0,1,0), down = new V(0,-1,0);
const tau = 2*Math.PI;
const pulse = (k:number) => Math.sin(k*Math.PI);
export const point = (joint:T.Bone,x:number,y:number,z:number) => new V(x,y,z).applyQuaternion(joint.quaternion).add(joint.position);

// Solve two equal links. The bend plane points at the elbow or knee pole.
// Small stretches absorb the end of a step without moving the contact point.
export function limb(a:T.Bone,b:T.Bone,from:T.Vector3,to:T.Vector3,pole:T.Vector3,length:number) {
  const axis = to.clone().sub(from);
  const half = axis.length()*.5;
  axis.normalize();
  const bend = Math.sqrt(Math.max(0,length*length-half*half));
  const mid = from.clone().lerp(to,.5).addScaledVector(pole.addScaledVector(axis,-axis.dot(pole)).normalize(),bend);
  a.position.copy(from); b.position.copy(mid);
  a.quaternion.setFromUnitVectors(down,mid.clone().sub(from).normalize());
  b.quaternion.setFromUnitVectors(down,to.clone().sub(mid).normalize());
  a.scale.y = b.scale.y = Math.max(1,half/length);
}

function arms(id:HeroId, rig:Rig, m:HeroMotion, tuck:number, fall:number) {
  const {spine,handL,handR,string} = rig.bones;
  const hit = pulse(m.attack), cast = pulse(m.cast), victory = smooth(m.win*2.2);
  const sway = Math.sin(m.stride*tau)*m.run;
  const right = new V(-27,-15,10+28*sway), left = new V(27,-15,10-28*sway);
  let pitch = .35, yaw = 0, roll = .05;
  let leftAngle:Point = [0,0,0];
  let brace:Point|undefined;
  switch(id) {
    case 'pella':
      right.set(-10,3+hit*15,33+hit*11);
      pitch=.11-hit*.13; roll=-.62+hit*.24; brace=[0,45,0];
      break;
    case 'brontel':
      left.set(33,3+hit*13,35+hit*26); leftAngle=[-.08+hit*.1,.53,0];
      right.set(-29,3,18+sway*14);
      pitch=.78;
      break;
    case 'kestil':
      right.set(-31+hit*m.swing*22,2+hit*23,14+hit*30);
      yaw=-2.77+(m.swing>0?1:-1)*hit*2.72;
      pitch=.44-hit*.53-1.37*victory;
      break;
    case 'dorrum': {
      const drive=smooth(Math.min(m.attack/.48,(1-m.attack)/.52));
      right.set(-33,51+hit*9,13+hit*26);
      pitch=-1.5+2.95*drive; yaw=-.94*(1-drive); roll=.09;
      break;
    }
    case 'veskir': {
      const draw = smooth(m.attack/.6)*(1-smooth((m.attack-.64)/.16));
      left.set(17,22+24*hit,42+hit*16);
      leftAngle=[.08,0,-.98+.8*hit];
      right.set(3-16*draw,21+hit*25,20-13*draw+hit*10);
      break;
    }
    case 'tullo':
      right.set(-29,17+13*hit,23+24*hit); roll=.3;
      pitch=.27+hit*1.04;
      left.set(12,22,25);
      break;
    case 'ombru':
      right.set(-27-10*hit,18,33+hit*12);
      pitch=.25-.41*hit; yaw=-.28;
      break;
    default: {
      const aim = smooth(Math.min(m.attack/.13,(1-m.attack)/.56));
      const kick = pulse(smooth(m.attack/.48))*(id==='nacreth'?1.7:1);
      right.set(-16,24+aim*11+sway*2,28-kick*6);
      pitch=.23-.26*aim-.13*kick;
      yaw=.78-.65*aim;
      brace=id==='torven'?[4,4,29]:[7,-2,23];
    }
  }
  const salute = Math.max(cast,victory);
  if( brace ) left.copy(new V(...brace).applyEuler(new T.Euler(pitch,yaw,roll,'YXZ')).add(right));
  left.lerp(new V(32,89,31),salute);
  right.lerp(new V(-33,67,30),victory);
  for(const side of ['R','L'] as const) {
    const s=side==='L'?1:-1;
    const target=side==='L'?left:right;
    target.lerp(new V(s*19,31,21),tuck).lerp(new V(s*30,-3,s*7),fall);
    const hand=side==='L'?handL:handR;
    const start=point(spine,s*20,42,0);
    hand.position.copy(target).applyQuaternion(spine.quaternion).add(spine.position);
    hand.rotation.set(...(side==='L'?leftAngle:[pitch,yaw,roll] as Point),'YXZ');
    hand.quaternion.premultiply(spine.quaternion);
    // Turn long weapons parallel to the roll axis before the shoulders invert.
    if (tuck>0) {
      const upright=id==='pella'||id==='tullo'||id==='dorrum'||(side==='L'&&(id==='brontel'||id==='veskir'));
      const along = upright? new T.Euler(0,0,-s*Math.PI/2) : new T.Euler(0,s*Math.PI/2,0);
      hand.quaternion.slerp(new T.Quaternion().setFromEuler(along),smooth(tuck*2.5));
    }
    // Let long weapons lie alongside the body on the ground.
    hand.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(
      id==='pella'||id==='tullo'||id==='dorrum' ? 0 : -Math.PI/2,0,s*.24
    )),fall);
    limb(rig.bones[`arm${side}`],rig.bones[`sleeve${side}`],start,hand.position,
      new V(.67*s,-.8,-.72).applyQuaternion(spine.quaternion),32);
  }
  string.position.copy(handR.position);
  string.quaternion.identity();
  // The bow's nock is authored 22 cm behind its grip.
  string.position.z+=22;
}

export function pose(rig:Rig,id:HeroId,m:HeroMotion) {
  const {bones:b,pivot} = rig;
  const {hips,spine,head,tail}=b;
  const fall=smooth(m.down), tuck=pulse(m.roll)**2;
  const run=m.run*(1-fall)*(1-tuck), cycle=m.stride*tau;
  const twist=Math.sin(cycle)*run, breathe=Math.sin(m.time*2.62);
  const hurt=pulse(m.hurt), strike=pulse(m.attack);
  const yaw=Math.atan2(Math.sin(m.facing-m.heading),Math.cos(m.facing-m.heading));
  const legYaw = (yaw-Math.sign(yaw)*Math.PI*(Math.abs(yaw)>Math.PI*.57?1:0))*run;
  const walking = new V(Math.sin(yaw)/patterns[id].width,0,Math.cos(yaw));
  const scale = patterns[id].height/180;
  hips.position.set(1.8*twist,92.5-4*run+3*Math.cos(2*cycle)*run-21*tuck,0);
  hips.rotation.set(0,legYaw+.1*twist,-.045*twist);
  spine.position.copy(hips.position);
  const cut=(id==='kestil'?m.swing*.85:id==='dorrum'?-.45:0)*strike;
  spine.rotation.set(.035+.19*run+.013*breathe-.2*hurt+1.02*tuck+.15*fall,.13*twist+cut,.04*twist+.13*hurt);
  spine.position.y+=.5*breathe;
  head.position.copy(point(spine,0,57.4,2));
  head.rotation.set(-.045+.045*run-.18*hurt+.75*tuck+.28*fall,.04*Math.sin(m.time)+cut*.45,-.12*fall);
  tail.position.copy(spine.position);
  tail.rotation.copy(spine.rotation); tail.rotation.z+=.1*twist;
  for(const side of ['R','L'] as const) {
    const s = side==='L'?1:-1;
    const phase = (m.stride+(s>0?.5:0))%1;
    // Contact lasts 28% of the cycle. Move exactly as far back as the root
    // advances, then lift the heel and recover the foot under the pelvis.
    const k = Math.max(0,(phase-.28)/.72);
    const step = k>0 ? smooth(k)-.5 : .5-phase/.28;
    const lift = pulse(k);
    const foot=b[`boot${side}`];
    const from = point(hips,s*9,0,0);
    foot.position.set(s*14,9.6+30*lift*run,s*4).applyAxisAngle(up,legYaw);
    foot.position.addScaledVector(walking,step*252*.28*run/scale);
    foot.position.lerp(new V(s*12,51,-15),tuck).lerp(new V(s*17,10+s*2,s*13),fall);
    foot.rotation.set(.9*lift*run+.9*tuck,legYaw+s*.13,s*.36*fall,'YXZ');
    limb(b[`thigh${side}`],b[`shin${side}`],from,foot.position,new V(.12*s,0,1).applyAxisAngle(up,legYaw),42.5);
  }
  arms(id,rig,m,tuck,fall);
  pivot.rotation.set(tau*smooth(m.roll)-1.37*fall-.16*smooth(m.fallen*2),0,.22*fall);
  pivot.position.set(0,93-46*tuck-77*fall,0).sub(new V(0,93,0).applyQuaternion(pivot.quaternion));
}
