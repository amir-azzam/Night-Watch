import * as T from 'three';
import type { HeroId } from '../../../shared/types';
import { type Boot, type HeroMotion, smooth } from './motion';
import { joints, type Joint, type Point, type Rig } from './rig';
import { bootSize, frame, patterns } from './wardrobe';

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

const trunk = joints.filter(name => !/^(arm|sleeve|hand)|string|tail/.test(name));
const probe = new V(), part = new V();
/** How far the lowest point of these joints is above the ground. */
function lowest(rig:Rig, names:readonly Joint[]) {
  let low = Infinity;
  const {firm,soft} = rig.hull, turn = rig.pivot.quaternion, base = rig.pivot.position.y;
  const place = (at:T.Vector3,j:number,out:T.Vector3) => {
    const bone = rig.skeleton.bones[j];
    return out.copy(at).multiply(bone.scale).applyQuaternion(bone.quaternion).add(bone.position);
  };
  for (const name of names) {
    const j = joints.indexOf(name);
    for (const p of firm[j]) low = Math.min(low,place(p,j,probe).applyQuaternion(turn).y+base);
  }
  if (names.length > 1) for (const {at,on} of soft) {
    probe.set(0,0,0);
    for (const {joint,share} of on) probe.addScaledVector(place(at,joint,part),share);
    low = Math.min(low,probe.applyQuaternion(turn).y+base);
  }
  return low;
}

// How things lie on the ground, as the directions of their x, y and z axes. A pole and a bow point
// along the body, a gun and a blade lie on their side, and the shield lies on its back.
const lying = {
  pole: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new V(0,1,0),new V(0,0,1),new V(1,0,0))),
  gun: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new V(0,1,0),new V(-1,0,0),new V(0,0,1))),
  shield: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new V(1,0,0),new V(0,0,-1),new V(0,1,0))),
};
const poles = new Set<HeroId>(['pella','tullo','dorrum']);

function castEnvelopes(m:HeroMotion) {
  if (m.cast >= 1) return { cast: 0, ult: 0 };
  if (m.heavyCast) {
    return { cast: 0, ult: smooth(m.cast / .2) * (1 - smooth((m.cast - .7) / .3)) };
  }
  return { cast: smooth(m.cast / .24) * (1 - smooth((m.cast - .48) / .52)), ult: 0 };
}

function arms(id:HeroId, rig:Rig, m:HeroMotion, tuck:number, fall:number, help:number) {
  const {spine,handL,handR,string} = rig.bones;
  const hit = pulse(m.attack), victory = smooth(m.win*2.2);
  const { cast, ult } = castEnvelopes(m);
  const sway = Math.sin(m.stride*tau)*m.run;
  const {shoulder,wide} = frame(id);
  const right = new V(-26,-14,9+27*sway), left = new V(26,-14,9-27*sway);
  let pitch = .35, yaw = 0, roll = .05;
  let leftAngle:Point = [0,0,0];
  let brace:Point|undefined;
  let bowDraw = 0;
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
      // Angle the blade outward and forward so it reads clearly from front and 3/4 views without clipping during rolls.
      right.set(-31+hit*m.swing*22,4+hit*23,18+hit*30);
      yaw=-.95+(m.swing>0?1:-1)*hit*2.2;
      pitch=.36-hit*.48-1.37*victory;
      break;
    case 'dorrum': {
      const drive=smooth(Math.min(m.attack/.48,(1-m.attack)/.52));
      right.set(-33,51+hit*9,13+hit*26);
      pitch=-1.5+2.95*drive; yaw=-.94*(1-drive); roll=.09;
      break;
    }
    case 'veskir': {
      bowDraw = smooth(m.attack/.6)*(1-smooth((m.attack-.64)/.16));
      left.set(22,18+26*hit,44+hit*14);
      leftAngle=[.08,.22,-.92+.72*hit];
      // Rest the right hand outside the poncho beside the quiver; raise to draw when firing.
      right.set(-28+14*hit-14*bowDraw,-4+38*hit,14+14*hit-12*bowDraw);
      pitch=.25-.2*hit; yaw=-.18;
      break;
    }
    case 'tullo':
      // At rest the pole stands nearly upright, so the high camera sees all of it from any side.
      right.set(-35+4*hit,19+11*hit,22+25*hit); roll=.12+.18*hit;
      pitch=-.17+hit*1.48;
      left.set(12,22,25);
      break;
    case 'ombru':
      right.set(-27-10*hit,18,33+hit*12);
      pitch=.25-.41*hit; yaw=-.28;
      break;
    case 'torven': {
      // Keep the dark M4 shouldered and steady while engaged; each shot kicks cleanly straight back into the shoulder.
      const ready = smooth(m.engage);
      const kick = m.attack < 1 ? (m.attack < .28 ? smooth(m.attack / .28) : 1 - smooth((m.attack - .28) / .72)) : 0;
      const runBob = sway * (1.8 - ready * .9);
      right.set(-14.5 + ready * .8, 25 + ready * 5.5 + runBob, 25 - ready * 1.5 - kick * 4.8);
      pitch = .14 * (1 - ready) - .02 * ready - kick * .085;
      yaw = .28 * (1 - ready) + .05 * ready;
      roll = -.04 * ready;
      brace = [0.5, -1, 35.5];
      break;
    }
    default: {
      const aim = smooth(Math.min(m.attack/.13,(1-m.attack)/.56));
      const kick = pulse(smooth(m.attack/.48))*(id==='nacreth'?1.7:1);
      right.set(-16,24+aim*11+sway*2,28-kick*6);
      pitch=.23-.26*aim-.13*kick;
      yaw=.78-.65*aim;
      brace=[7,-2,23];
    }
  }
  if( brace ) {
    left.copy(new V(...brace).applyEuler(new T.Euler(pitch,yaw,roll,'YXZ')).add(right));
    leftAngle = [pitch,yaw,roll];
  } else left.x *= wide;
  right.x *= brace ? 1 : wide;
  // An ability that carries the hero forward: the weapon trails, then swings through as the feet land.
  const dash = smooth(m.dash)*(1-tuck)*(1-fall), after = m.follow<1 ? pulse(m.follow) : 0;
  if (dash>0 || after>0) {
    const back = dash, through = after*(1-dash);
    if (id==='kestil') {
      right.lerp(new V(-34,8,-26),back).lerp(new V(18,20,46),through);
      yaw = yaw*(1-Math.max(back,through))-2.75*back+1.15*through;
      pitch = pitch*(1-Math.max(back,through))+.12*back-.16*through;
      left.lerp(new V(24,16,34),back).lerp(new V(30,4,-14),through);
    } else if (!brace) {
      right.lerp(new V(-30*wide,2,-12),back*.8).lerp(new V(-14*wide,24,46),through*.8);
      left.lerp(new V(26*wide,12,30),back*.7);
    }
  }
  // Readable cast: purposeful forward off-hand thrust and weapon brace/lunge.
  if (cast > 0) {
    if (id === 'brontel') {
      left.lerp(new V(34, 22, 54), cast);
      leftAngle = [leftAngle[0] - .18 * cast, leftAngle[1] - .2 * cast, leftAngle[2]];
      right.lerp(new V(-24, 38, 46), cast);
      pitch += -.55 * cast;
    } else if (poles.has(id)) {
      left.lerp(new V(24, 48, 56), cast);
      right.lerp(new V(-20, 32, 46), cast);
      pitch = pitch * (1 - cast) + .24 * cast;
      roll = roll * (1 - cast) + (-.22) * cast;
    } else {
      left.lerp(new V(24, 46, 58), cast);
      leftAngle = [leftAngle[0] - .3 * cast, leftAngle[1], leftAngle[2] * (1 - cast * .5)];
      right.lerp(new V(-26, 26, 36), cast);
      pitch = pitch * (1 - cast) + (-.12) * cast;
      yaw = yaw * (1 - cast) + (-.38) * cast;
    }
  }
  // Dramatic heavy ultimate: both arms raised high in a channeling pose.
  if (ult > 0) {
    left.lerp(new V(38, 86, 30), ult);
    right.lerp(new V(-36, 82, 32), ult);
    leftAngle = [-.35 * ult, 0, -.2 * ult];
    pitch = pitch * (1 - ult) + (poles.has(id) ? -.18 : -.52) * ult;
    yaw = yaw * (1 - ult) + (-.15) * ult;
    roll = roll * (1 - ult) + (-.22) * ult;
  }
  // Victory celebration.
  left.lerp(new V(32,89,31),victory);
  right.lerp(new V(-33,67,30),victory);
  // Crouched revive-helper pose: both hands reaching forward to tend a downed ally.
  if (help > 0) {
    const tend = Math.sin(m.time * 6.5) * 4;
    // The free hand goes to the teammate. The other one lays the weapon low and out of the way.
    left.lerp(new V(9 * wide, 6 + tend * .5, 50 + tend), help);
    right.lerp(new V(-21 * wide, 1, 34 - tend * .3), help);
    leftAngle = leftAngle.map((v, i) => v * (1 - help) + [.5, .2, -.3][i] * help) as Point;
    pitch = pitch * (1 - help) + (poles.has(id) ? .1 : .3) * help;
    yaw = yaw * (1 - help) + (-.95) * help;
    roll = roll * (1 - help) + (poles.has(id) ? -1.32 : .1) * help;
  }
  for(const side of ['R','L'] as const) {
    const s=side==='L'?1:-1;
    const target=side==='L'?left:right;
    target.lerp(new V(s*17*wide,31,22),tuck);
    const hand=side==='L'?handL:handR;
    const start=point(spine,s*shoulder[0],shoulder[1],shoulder[2]);
    hand.position.copy(target).applyQuaternion(spine.quaternion).add(spine.position);
    hand.rotation.set(...(side==='L'?leftAngle:[pitch,yaw,roll] as Point),'YXZ');
    hand.quaternion.premultiply(spine.quaternion);
    const upright = side==='R' ? poles.has(id) : id==='brontel'||id==='veskir';
    // Turn long weapons parallel to the roll axis before the shoulders invert.
    if (tuck>0) hand.quaternion.slerp(new T.Quaternion().setFromEuler(upright?new T.Euler(0,0,-s*Math.PI/2):new T.Euler(0,s*Math.PI/2,0)),smooth(tuck*2.5));
    const still = rig.pivot.quaternion.clone().invert();
    if (fall>0) {
      // On the ground a hand and what it holds lie flat beside the body, whichever way that has turned.
      const flat = side==='L' && id==='brontel' ? lying.shield : upright ? lying.pole : lying.gun;
      const spot = new V(s*(side==='L'&&id==='brontel'?58:42),8,s*7-6).sub(rig.pivot.position).applyQuaternion(still);
      hand.position.lerp(spot,fall);
      hand.quaternion.slerp(still.clone().multiply(flat),smooth(fall*1.3));
    }
    // Whatever the arm was doing, the weapon stays above ground.
    const under = lowest(rig,[`hand${side}`]);
    if (under<0) hand.position.add(new V(0,-under,0).applyQuaternion(still));
    limb(rig.bones[`arm${side}`],rig.bones[`sleeve${side}`],start,hand.position,
      new V(.67*s,-.8,-.72).applyQuaternion(spine.quaternion),32);
  }
  // Keep the bowstring taut between the cams when idle, and pull it back with the drawing hand when firing.
  const restString = new V(0,0,-22).applyQuaternion(handL.quaternion).add(handL.position);
  string.position.copy(restString).lerp(handR.position, bowDraw * (1 - help) * (1 - ult) * (1 - tuck) * (1 - fall));
  string.quaternion.identity();
  // The bow's nock is authored 22 cm behind its grip.
  string.position.z+=22;
}

/** A boot of a hero who stands steps no faster than this over the ground, in units per second. */
const STEP = 190;
/**
 * Hold a boot where it came down until it steps off. The gait asks for a place in the hero's own
 * frame. The boot answers in the world, so neither a stop, a turn nor a correction can slide it.
 */
function stand(m:HeroMotion, side:'L'|'R', other:Boot|undefined, foot:T.Vector3, turn:number, contact:boolean, scale:number, rest:number, dt:number, moved:number): Boot {
  const c = Math.cos(m.facing), s = Math.sin(m.facing);
  // Forward is +z and the hero's left is +x.
  const wx = m.x+(foot.x*s+foot.z*c)*scale, wy = m.y+(foot.z*s-foot.x*c)*scale, way = m.facing-turn;
  const lift = Math.max(0,foot.y-rest);
  let boot = m.boots?.[side];
  if (!boot) boot = { x:wx, y:wy, turn:way, lift, down:lift<.4 };
  const gap = Math.hypot(wx-boot.x,wy-boot.y);
  if (boot.down) {
    const settling = m.run<.3 && gap>4.5 && (!other || other.down || gap>16);
    if (lift>=.4 && m.run>.12 || settling || gap>26) boot.down = false;
  }
  if (!boot.down) {
    // Walk it over: straight to its place, lifted for as long as there is some way to go. It has to
    // come off the ground before it travels.
    const reach = Math.min(gap,(STEP*Math.min(dt,1/45)+moved*3.4)*Math.min(1,.15+boot.lift*.18));
    if (gap>1e-6) { boot.x += (wx-boot.x)/gap*reach; boot.y += (wy-boot.y)/gap*reach; }
    const left = gap-reach;
    boot.lift += (Math.max(lift,Math.min(7,left*.7))-boot.lift)*(1-Math.exp(-34*dt));
    boot.turn += Math.atan2(Math.sin(way-boot.turn),Math.cos(way-boot.turn))*(1-Math.exp(-22*dt));
    if (left<.01 && lift<.4 && (contact || m.run<.3)) { boot.down = boot.lift<.6; }
  } else boot.lift += (0-boot.lift)*(1-Math.exp(-40*dt));
  const dx = (boot.x-m.x)/scale, dy = (boot.y-m.y)/scale;
  foot.set(dx*s-dy*c,rest+boot.lift,dx*c+dy*s);
  return boot;
}
/** Height of the ankle over a sole that lies flat, for boots of size one. */
const REST = 9.6;

export function pose(rig:Rig,id:HeroId,m:HeroMotion) {
  const {bones:b,pivot} = rig, {hip,neck} = frame(id);
  const {hips,spine,head,tail}=b;
  const fall=smooth(m.down), rolling=m.roll<1, tuck=pulse(m.roll)**2;
  const help=smooth(m.help)*(1-fall)*(1-tuck), dash=smooth(m.dash)*(1-fall)*(1-tuck);
  const { cast, ult } = castEnvelopes(m);
  const run=m.run*(1-fall)*(1-tuck)*(1-help), cycle=m.stride*tau;
  const twist=Math.sin(cycle)*run, breathe=Math.sin(m.time*2.62);
  const hurt=pulse(m.hurt), strike=pulse(m.attack);
  const yaw=Math.atan2(Math.sin(m.facing-m.heading),Math.cos(m.facing-m.heading));
  const legYaw = (yaw-Math.sign(yaw)*Math.PI*(Math.abs(yaw)>Math.PI*.57?1:0))*run;
  const walking = new V(Math.sin(yaw),0,Math.cos(yaw));
  const scale = patterns[id].height/180, size = bootSize(id), rest = REST*size;
  const hipY = (92.5-4*run+3*Math.cos(2*cycle)*run-21*tuck-4.5*cast-3*ult-7*dash)*(1-help)+(id==='ombru'?66:57)*help; // his coat reaches almost to the ground
  hips.position.set(1.8*twist,hipY,5*help);
  hips.rotation.set(.18*help+.2*dash,legYaw+.1*twist,-.045*twist);
  spine.position.copy(hips.position);
  const cut=(id==='kestil'?m.swing*.85:id==='dorrum'?-.45:0)*strike+(id==='kestil'&&m.follow<1?.7*pulse(m.follow):0);
  spine.rotation.set(
    .03+.17*run+.013*breathe-.2*hurt+1.02*tuck+.15*fall+.26*cast-.22*ult+.4*help+.52*dash,
    .13*twist+cut-.34*cast-(id==='kestil'?.5*dash:0),
    .04*twist+.13*hurt+.08*cast,
  );
  spine.position.y+=.5*breathe;
  head.position.copy(point(spine,...neck));
  // The head stays level over a leaning back, so a runner and a helper look where they are going.
  head.rotation.set(.02-.02*run-.18*hurt+.75*tuck+.28*fall-.12*cast-.28*ult-.02*help-.1*dash,.04*Math.sin(m.time)+cut*.45+.2*cast,-.12*fall);
  tail.position.copy(spine.position);
  tail.rotation.copy(spine.rotation); tail.rotation.z+=.1*twist;
  const held = !rolling && fall===0, dt = m.elapsed, stance = {} as Record<'L'|'R',Boot>;
  const moved = m.boots ? Math.hypot(m.x-rig.at.x,m.y-rig.at.y) : 0;
  m.elapsed = 0;
  rig.at.set(m.x,m.y);
  for(const side of ['R','L'] as const) {
    const s = side==='L'?1:-1;
    const phase = (m.stride+(s>0?.5:0))%1;
    // Contact lasts 28% of the cycle. Move exactly as far back as the root
    // advances, then lift the heel and recover the foot under the pelvis.
    const k = Math.max(0,(phase-.28)/.72);
    const step = k>0 ? smooth(k)-.5 : .5-phase/.28;
    const lift = pulse(k);
    const foot=b[`boot${side}`], apart = hip+4.6;
    const from = point(hips,s*hip,0,0);
    foot.position.set(s*(apart-3*run),rest+30*lift*run,s*4*(1-run)).applyAxisAngle(up,legYaw);
    foot.position.addScaledVector(walking,step*252*.28*run/scale);
    foot.position.lerp(new V(s*(apart+1),rest,s>0?27:-25),help);
    // An ability dash is one long lunge.
    foot.position.lerp(new V(s*apart*.8,s>0?rest+3:rest+9,s>0?34:-40),dash);
    let turn = legYaw+s*.13;
    if (held) {
      stance[side] = stand(m,side,side==='R'?m.boots?.L:stance.R,foot.position,turn,k===0,scale,rest,dt,moved);
      turn = Math.atan2(Math.sin(m.facing-stance[side].turn),Math.cos(m.facing-stance[side].turn));
    }
    foot.position.lerp(new V(s*(hip+3),51,-15),tuck).lerp(new V(s*(hip+8),10+s*2,s*13),fall);
    const tip=.9*lift*run+.9*tuck+(s<0?.8*help+.5*dash:0);
    // A foot that tips forward stands on its toes, so its ankle is as high as they reach down.
    if (held) foot.position.y=Math.max(foot.position.y,size*(20.4*Math.sin(tip)+REST*Math.cos(tip)));
    foot.rotation.set(tip,turn*(1-tuck)*(1-fall),s*.36*fall,'YXZ');
    limb(b[`thigh${side}`],b[`shin${side}`],from,foot.position,new V(.12*s,0,1).applyAxisAngle(up,legYaw),42.5);
  }
  m.boots = held ? stance as {L:Boot;R:Boot} : null;
  pivot.rotation.set(tau*smooth(m.roll)-1.44*fall-.1*smooth(m.fallen*2),0,.16*fall);
  pivot.position.set(0,93-46*tuck-77*fall,0).sub(new V(0,93,0).applyQuaternion(pivot.quaternion));
  // Roll and fall on the hero's own outline: a backpack lifts the body, and nothing sinks or floats.
  const weight=rolling?1:fall, low=weight>0?lowest(rig,trunk):0;
  if(Number.isFinite(low)) pivot.position.y-=low<0?low:low*weight;
  arms(id,rig,m,tuck,fall,help);
  if(weight>0) {
    // An elbow or a barrel can reach lower than the back does.
    const sunk=lowest(rig,joints);
    if(sunk<0) pivot.position.y-=sunk;
  }
}
