import * as T from 'three';
import { ENEMY_TYPES, type HeroId } from '../../../shared/types';
import { Horde } from '../horde';
import { costume } from '../heroMesh';
import { pose } from './pose';
import { hullOf, joints, makeRig } from './rig';
import { bootSize, patterns } from './wardrobe';
import { HeroView } from '../heroes';
import { infected, type Variant } from './infected';
import { expect, it } from 'vitest';
import { HeroMotion } from './motion';
import type { PlayerSnap } from '../../../shared/protocol';

/** The snapshot of a player who is rolling. The server leaves the flag out the rest of the time. */
const rolling=(p:PlayerSnap)=>({...p,dsh:true,dodging:true as const});
const heroes=Object.keys(patterns) as HeroId[];

const start: PlayerSnap = { id: 1, n: 'Scout', h: 'pella', x: 0, y: 0, hp: 100, mhp: 100, sh: 0, ls: 0,
  lt: 0, rv: 0, inv: false, aim: 0, aura: 0, c: 0, pg: 0, dsh: false, ev: false, away: false, au: 0 };

it('does not restart the rim on repeated hits, even when a shield breaks', () => {
  const motion = new HeroMotion({ ...start, sh: 10 });
  motion.update(start, .01, null, false);
  expect(motion.flash).toBeGreaterThan(0);
  for (let i = 1; i <= 9; i++) motion.update({ ...start, hp: 100-i }, .05, null, false);
  expect(motion.flash).toBe(0);
  motion.update({ ...start, hp: 89 }, .06, null, false);
  expect(motion.flash).toBeGreaterThan(0);
});

it.each(heroes)('changes the geometry when %s evolves', id => {
  const base = costume(id, false);
  const evolved = costume(id, true);
  const a=base.attributes.position.array, b=evolved.attributes.position.array;
  expect(a.length !== b.length || a.some((v,i) => b[i] !== v)).toBe(true);
  for(const mesh of [base,evolved]){
    mesh.computeBoundingSphere();
    expect(Number.isFinite(mesh.boundingSphere!.radius)).toBe(true);
    mesh.dispose();
  }
});

it('plants the leading boot for a full contact interval through a shot and a cast',()=>{
  const p={...start, aim: Math.PI/2};
  const m=new HeroMotion(p), rig=makeRig();
  const contacts:number[]=[];
  for(let i=1;i<96;i++){
    p.y+=6;
    if(i===85) m.fire(p.aim);
    if(i===89) m.spell(p.aim);
    m.update(p,1/60,p.aim,false);
    pose(rig,p.h,m);
    if(i>=85) {
      expect(m.state).toBe(i<89?'attack':'cast');
      contacts.push(p.y+rig.bones.bootR.position.z*patterns.pella.height/180);
    }
  }
  expect(Math.max(...contacts)-Math.min(...contacts)).toBeLessThan(.01);
});

it('keeps the evolved sword tip off the ground all the way through a dodge',()=>{
  const p:PlayerSnap={...start,h:'kestil'};
  const m=new HeroMotion(p), rig=makeRig();
  for(let frame=0;frame<22;frame++){
    m.update(frame===0?rolling(p):p,1/60,p.aim,false);
    pose(rig,p.h,m);
    expect(rig.bones.handR.localToWorld(new T.Vector3(0,0,132)).y).toBeGreaterThan(0);
  }
  expect(m.state).toBe('idle');
});

it('keeps Torven M4 steady downrange with axial recoil during rapid fire', () => {
  const p: PlayerSnap = { ...start, h: 'torven' };
  const m = new HeroMotion(p), rig = makeRig();
  const yaws: number[] = [];
  const zPos: number[] = [];
  for (let frame = 0; frame < 40; frame++) {
    if (frame % 12 === 0) m.fire(0);
    m.update(p, 1 / 60, 0, false);
    pose(rig, 'torven', m);
    if (frame >= 6) {
      const euler = new T.Euler().setFromQuaternion(rig.bones.handR.quaternion, 'YXZ');
      yaws.push(euler.y);
      zPos.push(rig.bones.handR.position.z);
    }
  }
  expect(Math.max(...yaws) - Math.min(...yaws)).toBeLessThan(0.15);
  expect(Math.max(...zPos) - Math.min(...zPos)).toBeGreaterThan(2);
});

const everyone=heroes.flatMap(id=>[[id,'base',false],[id,'evolved',true]] as const);

/** Every corner of a body and its gear once, with all the joints it hangs on. */
function skinned(body:T.BufferGeometry) {
  const {position:p,skinIndex:j,skinWeight:w}=body.attributes, seen=new Set<string>(), corners:{at:T.Vector3;on:[number,number][]}[]=[];
  for(let i=0;i<p.count;i++) {
    const key=[p.getX(i).toFixed(3),p.getY(i).toFixed(3),p.getZ(i).toFixed(3),j.getX(i),w.getX(i).toFixed(3)].join();
    if(seen.has(key)) continue;
    seen.add(key);
    const on=[0,1,2,3].map(c=>[j.getComponent(i,c),w.getComponent(i,c)] as [number,number]).filter(o=>o[1]>0);
    corners.push({at:new T.Vector3().fromBufferAttribute(p,i),on});
  }
  return corners;
}
/** How high the lowest corner stands, in centimetres. */
function ground(corners:ReturnType<typeof skinned>,rig:ReturnType<typeof makeRig>) {
  rig.pivot.updateMatrixWorld(true);
  const world=joints.map(j=>rig.bones[j].matrixWorld.elements);
  let low=Infinity;
  for(const {at,on} of corners) {
    let y=0;
    for(const [j,w] of on) { const e=world[j]; y+=w*(e[1]*at.x+e[5]*at.y+e[9]*at.z+e[13]); }
    if(y<low) low=y;
  }
  return low;
}

it.each(everyone)('keeps %s (%s) and what they carry above the ground in every action',(id,_,ev)=>{
  const body=costume(id,ev), corners=skinned(body), hull=hullOf(body);
  const actions={idle:1,run:40,fire:30,cast:30,heavyCast:40,help:30,dash:20,down:60,revive:45,win:60};
  for(const [action,frames] of Object.entries(actions)) {
    const p:PlayerSnap={...start,h:id}, m=new HeroMotion(p), rig=makeRig();
    rig.hull=hull;
    if(action==='revive') m.update({...p,ls:1},.7,0,false);
    if(action==='fire') m.fire(0);
    if(action==='cast') m.spell(0);
    if(action==='heavyCast') m.spell(0,true);
    let lowest=Infinity;
    for(let frame=0;frame<frames;frame++) {
      if(action==='run') p.x+=6;
      if(action==='dash') p.x+=16;
      m.update({...p,ls:action==='down'?1:0,dsh:action==='dash'},1/60,0,action==='win',action==='help'?{helping:true}:undefined);
      pose(rig,id,m);
      lowest=Math.min(lowest,ground(corners,rig));
    }
    // A sole that turns over may dip a little.
    expect(lowest,action).toBeGreaterThan(-3);
  }
  body.dispose();
});

it.each(everyone)('rolls %s (%s) along the ground, not through it or above it',(id,_,ev)=>{
  const body=costume(id,ev), corners=skinned(body), rig=makeRig(), p:PlayerSnap={...start,h:id}, m=new HeroMotion(p);
  rig.hull=hullOf(body);
  const heights:number[]=[];
  // The roll lasts 0.32 s. 49 samples from its first to its last frame.
  for(let i=0;i<49;i++) {
    p.x+=2;
    m.update(rolling(p),i?.32/49:1e-6,0,false);
    pose(rig,id,m);
    expect(m.state).toBe('dodge');
    heights.push(ground(corners,rig));
  }
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(-1);
  let afloat=0, longest=0;
  for(const h of heights) { afloat=h>1.5?afloat+1:0; longest=Math.max(longest,afloat); }
  expect(longest).toBeLessThanOrEqual(3);
  body.dispose();
});

/** Where the two ankles are in the world, in centimetres. */
function ankles(rig:ReturnType<typeof makeRig>,p:PlayerSnap,m:HeroMotion) {
  const scale=patterns[p.h as HeroId].height/180, turn=Math.PI/2-m.facing;
  rig.pivot.updateMatrixWorld(true);
  return (['L','R'] as const).map(side=>rig.bones[`boot${side}`].getWorldPosition(new T.Vector3()).multiplyScalar(scale).applyAxisAngle(new T.Vector3(0,1,0),turn).add(new T.Vector3(p.x,0,p.y)));
}

it.each(heroes)('plants the boots of %s when a run stops and the server pulls back a little',id=>{
  const rest=9.6*bootSize(id)*patterns[id].height/180;
  for(let phase=0;phase<14;phase++) {
    const p:PlayerSnap={...start,h:id}, m=new HeroMotion(p), rig=makeRig();
    let before:T.Vector3[]|null=null, worst=0;
    for(let frame=0;frame<90+phase;frame++) {
      const stop=frame-40-phase, x=p.x, y=p.y;
      if(stop<0) { p.x+=4.4; p.y+=1.1; }
      else p.x+=[2.1,.6,-.9,-.5,-.2,.3,-.1][stop]??0;
      m.update(p,1/60,stop>20?1.2:null,false);
      pose(rig,id,m);
      const now=ankles(rig,p,m);
      if(before&&Math.hypot(p.x-x,p.y-y)<=3) now.forEach((a,i)=>{
        if(a.y<rest+1.5&&before![i].y<rest+1.5) worst=Math.max(worst,Math.hypot(a.x-before![i].x,a.z-before![i].z));
      });
      before=now;
    }
    expect(worst,`stopped ${phase} frames into a step`).toBeLessThan(6);
    // Both boots end up under the hips.
    for(const a of before!) expect(Math.hypot(a.x-p.x,a.z-p.y)).toBeLessThan(32);
  }
});

it('turns round on a real reversal and forgets the old footing after a teleport',()=>{
  const p={...start}, m=new HeroMotion(p), rig=makeRig();
  const go=(frames:number,x:number)=>{ for(let i=0;i<frames;i++) { p.x+=x; m.update(p,1/60,null,false); pose(rig,p.h,m); } };
  go(40,4.4);
  expect(Math.cos(m.heading)).toBeGreaterThan(.99);
  go(20,-4.4);
  expect(Math.cos(m.heading)).toBeLessThan(-.95);
  expect(m.state).toBe('run');
  p.x+=700;
  go(1,0);
  for(const a of ankles(rig,p,m)) expect(Math.hypot(a.x-p.x,a.z-p.y)).toBeLessThan(60);
});

it.each(heroes)('rolls %s once for each dodge, and only leans into any other dash',id=>{
  const p:PlayerSnap={...start,h:id}, m=new HeroMotion(p);
  let rolls=0, was=1;
  const step=(snap:PlayerSnap,frames:number)=>{ for(let i=0;i<frames;i++) { p.x+=9; m.update({...snap,x:p.x},1/60,null,false); if(m.roll<was) rolls++; was=m.roll; } };
  step({...p,dsh:true},12);
  expect(rolls).toBe(0);
  expect(m.state).toBe('dash');
  expect(m.dash).toBeGreaterThan(.9);
  step(p,30);
  expect(m.dash).toBe(0);
  step(rolling(p),12); step(p,24); step(rolling(p),12);
  expect(rolls).toBe(2);
});

it('faces the teammate on the ground, breaks off to fight and then goes on helping',()=>{
  const p={...start,x:100,y:50,aim:2.6}, m=new HeroMotion(p), helpTarget={id:2,x:70,y:110};
  const step=(seconds:number,opts:Parameters<HeroMotion['update']>[4]={helping:true,helpTarget})=>{ for(let t=0;t<seconds-1e-6;t+=1/60) m.update(p,1/60,null,false,opts); };
  step(.1);
  expect(m.help).toBeGreaterThan(.3);
  expect(m.help).toBeLessThan(.7);
  step(.4);
  expect(m.help).toBe(1);
  expect(m.facing).toBeCloseTo(Math.atan2(60,-30),1);
  // Standing on top of them there is no way to turn to.
  const held=m.facing;
  step(.3,{helping:true,helpTarget:{id:2,x:100,y:50}});
  expect(m.facing).toBeCloseTo(held,5);
  m.fire(0);
  step(.15);
  expect(m.state).toBe('attack');
  expect(Math.abs(m.facing)).toBeLessThan(.2);
  step(.9);
  expect(m.state).toBe('help');
  expect(m.facing).toBeCloseTo(Math.atan2(60,-30),1);
});

it('models broad heroes instead of stretching them, shows Kestil blade forward, and keeps Veskir hand outside poncho', () => {
  for (const id of ['dorrum', 'brontel'] as HeroId[]) {
    const m = new HeroMotion({ ...start, h: id }), rig = makeRig();
    m.update({ ...start, h: id }, 1 / 60, 0, false);
    pose(rig, id, m);
    expect(rig.bones.head.scale.toArray()).toEqual([1, 1, 1]);
    expect(rig.bones.spine.scale.toArray()).toEqual([1, 1, 1]);
  }
  const km = new HeroMotion({ ...start, h: 'kestil' }), krig = makeRig();
  km.update({ ...start, h: 'kestil' }, 1 / 60, 0, false);
  pose(krig, 'kestil', km);
  krig.pivot.updateMatrixWorld(true);
  const tip = krig.bones.handR.localToWorld(new T.Vector3(0, 0, 102));
  expect(tip.z).toBeGreaterThan(25);
  expect(tip.y).toBeGreaterThan(20);

  const vm = new HeroMotion({ ...start, h: 'veskir' }), vrig = makeRig();
  vm.update({ ...start, h: 'veskir' }, 1 / 60, 0, false);
  pose(vrig, 'veskir', vm);
  expect(vrig.bones.handR.position.x).toBeLessThan(-20);
});

it('supports normal cast (0.35s), heavy ultimate cast (0.6s), and revive-helper crouch', () => {
  const p: PlayerSnap = { ...start, h: 'pella' };
  const idleRig = makeRig(), idleM = new HeroMotion(p);
  idleM.update(p, 1 / 60, 0, false);
  pose(idleRig, 'pella', idleM);

  // Normal cast ~0.35 s: distinct torso lean + forward arm thrust
  const castM = new HeroMotion(p), castRig = makeRig();
  castM.spell(0);
  castM.update(p, 0.12, 0, false);
  pose(castRig, 'pella', castM);
  expect(castM.state).toBe('cast');
  expect(castRig.bones.spine.rotation.x - idleRig.bones.spine.rotation.x).toBeGreaterThan(0.15);
  expect(castRig.bones.handL.position.z - idleRig.bones.handL.position.z).toBeGreaterThan(15);
  castM.update(p, 0.25, 0, false);
  expect(castM.state).toBe('idle');

  // Heavy ultimate cast ~0.6 s: still active at 0.45 s, both arms raised high
  const ultM = new HeroMotion(p), ultRig = makeRig();
  ultM.spell(0, true);
  ultM.update(p, 0.25, 0, false);
  pose(ultRig, 'pella', ultM);
  expect(ultM.state).toBe('cast');
  expect(ultRig.bones.handL.position.y).toBeGreaterThan(150);
  expect(ultRig.bones.handR.position.y).toBeGreaterThan(150);
  ultM.update(p, 0.2, 0, false);
  expect(ultM.state).toBe('cast');
  ultM.update(p, 0.2, 0, false);
  expect(ultM.state).toBe('idle');

  // Revive helper pose via optional 5th parameter (and backward-compat HeroView signature)
  const helpM = new HeroMotion(p), helpRig = makeRig();
  helpM.update(p, 0.25, 0, false, { helping: true });
  pose(helpRig, 'pella', helpM);
  expect(helpM.state).toBe('help');
  expect(helpRig.bones.hips.position.y).toBeLessThan(65);
  expect(helpRig.bones.spine.rotation.x).toBeGreaterThan(0.4);
  expect(typeof HeroView.prototype.cast).toBe('function');
});

it('builds all infected variants cleanly in near and far LOD', () => {
  const variants: Variant[] = ['gown', 'vest', 'coat', 'jogger', 'barefoot', 'office', 'overalls', 'joined'];
  for (const v of variants) {
    for (const far of [false, true]) {
      const g = infected(v, far);
      g.computeBoundingSphere();
      expect(Number.isFinite(g.boundingSphere!.radius)).toBe(true);
      g.dispose();
    }
  }
});

it('lowers a downed hero, lets them get up, and resolves the end of the match',()=>{
  const m=new HeroMotion(start);
  m.update({...start,ls:1},.7,null,false);
  expect(m.state).toBe('downed');
  expect(m.down).toBe(1);
  m.update(start,.25,null,false);
  expect(m.state).toBe('revive');
  expect(m.down).toBeLessThan(1);
  m.update(start,.45,null,true);
  expect(m.state).toBe('victory');
  m.update({...start,ls:2},.7,null,true);
  expect(m.state).toBe('die');
});

it('batches 200 walkers, caps corpses and clears them after sinking',()=>{
  const scene=new T.Scene(), horde=new Horde(scene,()=>{});
  const enemies=Array.from({length:200},(_,i)=>({id:i+1,kind:ENEMY_TYPES.indexOf((['shambler','runner','spitter','bloater','brute'] as const)[i%5]),x:i,y:20,flags:0,owner:0,extra:100}));
  const bodies=scene.children.filter((o): o is T.InstancedMesh=>o instanceof T.InstancedMesh && !!o.geometry.getAttribute('rig'));
  const count=()=>bodies.reduce((n,b)=>n+b.count,0);
  horde.update(enemies,[start],[],start,1/60);
  expect(count()).toBe(200);
  expect(bodies.length).toBeLessThanOrEqual(16); // eight people, each in a near and a far model
  horde.update([],[start],[],start,1/60);
  expect(horde.deaths).toHaveLength(200);
  expect(count()).toBe(40);
  horde.update([],[start],[],start,2.5);
  expect(count()).toBe(0);
});

const crowd=(n:number,flags=0)=>Array.from({length:n},(_,i)=>({id:i+1,kind:ENEMY_TYPES.indexOf((['shambler','runner','spitter','bloater','brute'] as const)[i%5]),x:(i%20)*40-400,y:Math.floor(i/20)*40-200,flags,owner:0,extra:100}));
const bodiesOf=(scene:T.Scene)=>scene.children.filter((o): o is T.InstancedMesh=>o instanceof T.InstancedMesh && !!o.geometry.getAttribute('rig'));

it('draws every walker, gives the closest the full model and stays within the triangles of a frame',()=>{
  const scene=new T.Scene(), horde=new Horde(scene,()=>{}), bodies=bodiesOf(scene), enemies=crowd(200);
  horde.update(enemies,[start],[],start,1/60);
  const size=(b:T.InstancedMesh)=>b.geometry.attributes.position.count/3, drawn=bodies.filter(b=>b.count);
  expect(drawn.reduce((n,b)=>n+b.count,0)).toBe(200);
  expect(drawn.reduce((n,b)=>n+b.count*size(b),0)).toBeLessThanOrEqual(600_000);
  // The full models are the big ones. Whoever stands next to the hero has one.
  const at=new T.Matrix4(), full:number[]=[], light:number[]=[];
  for(const b of drawn) for(let i=0;i<b.count;i++) {
    b.getMatrixAt(i,at);
    (size(b)>2000?full:light).push(Math.hypot(at.elements[12],at.elements[14])*100);
  }
  expect(full.length).toBeGreaterThan(80);
  expect(light.length).toBeGreaterThan(20);
  expect(Math.min(...light)).toBeGreaterThan(150);
  // Nobody flickers between the two while standing still.
  const counts=()=>bodies.map(b=>b.count).join();
  const first=counts();
  for(let i=0;i<20;i++) { horde.update(enemies,[start],[],start,1/60); expect(counts()).toBe(first); }
});

it('lights the shins of a runner only while it rushes',()=>{
  const scene=new T.Scene(), horde=new Horde(scene,()=>{}), bodies=bodiesOf(scene);
  const runner={id:3,kind:ENEMY_TYPES.indexOf('runner'),x:0,y:0,flags:0,owner:0,extra:100};
  const lit=()=>{ const b=bodies.find(o=>o.count)!; return (b.geometry.getAttribute('tint') as T.BufferAttribute).getW(0); };
  const step=(flags:number,x=0,list=[{...runner,flags,x}])=>{ horde.update(list,[start],[],start,1/60); return bodies.some(o=>o.count)?lit():0; };
  expect(step(0)).toBe(0);
  expect(step(32,9)).toBe(1);
  expect(step(32|4,9)).toBe(0); // stunned
  expect(step(32,18)).toBe(1);
  expect(step(0,18)).toBe(0);
  expect(step(32,27)).toBe(1);
  expect(step(0,0,[])).toBe(0); // the corpse
  // Nobody else has any use for the flag.
  horde.clear();
  expect(step(0,0,[{...runner,kind:ENEMY_TYPES.indexOf('shambler'),flags:32}])).toBe(0);
});

it('marks only the gel in the shins of the two runners for that light',()=>{
  for(const v of ['gown','vest','coat','jogger','barefoot','office','overalls','joined'] as const) for(const far of [false,true]) {
    const g=infected(v,far), rig=g.getAttribute('rig') as T.BufferAttribute, on=new Set<string>();
    expect(rig.itemSize).toBe(4);
    for(let i=0;i<rig.count;i++) if(rig.getW(i)===3) on.add(joints[rig.getX(i)]);
    expect([...on].sort()).toEqual(v==='jogger'||v==='barefoot'?['shinL','shinR']:[]);
    g.dispose();
  }
});
