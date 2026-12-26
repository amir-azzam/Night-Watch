import * as T from 'three';
import { ENEMY_TYPES, type HeroId } from '../../../shared/types';
import { Horde } from '../horde';
import { costume } from '../heroMesh';
import { pose } from './pose';
import { hullOf, joints, makeRig } from './rig';
import { patterns } from './wardrobe';
import { HeroView } from '../heroes';
import { infected, type Variant } from './infected';
import { expect, it } from 'vitest';
import { HeroMotion } from './motion';
import type { PlayerSnap } from '../../../shared/protocol';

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

it.each(Object.keys(patterns) as HeroId[])('changes the geometry when %s evolves', id => {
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
    m.update({...p,dsh:frame===0},1/60,p.aim,false);
    pose(rig,p.h,m);
    expect(rig.bones.handR.localToWorld(new T.Vector3(0,0,132)).y).toBeGreaterThan(0);
  }
  expect(m.state).toBe('idle');
});

const everyone=(Object.keys(patterns) as HeroId[]).flatMap(id=>[[id,'base',false],[id,'evolved',true]] as const);
it.each(everyone)('keeps %s (%s) and what they carry above the ground in every action',(id,_,ev)=>{
  const body=costume(id,ev), {position,skinIndex}=body.attributes, v=new T.Vector3();
  const actions={idle:1,run:40,fire:30,cast:30,heavyCast:40,help:30,roll:22,down:60,revive:45,win:60};
  for(const [action,frames] of Object.entries(actions)) {
    const p:PlayerSnap={...start,h:id}, m=new HeroMotion(p), rig=makeRig();
    rig.hull=hullOf(body);
    if(action==='revive') m.update({...p,ls:1},.7,0,false);
    if(action==='fire') m.fire(0);
    if(action==='cast') m.spell(0);
    if(action==='heavyCast') m.spell(0,true);
    let lowest=Infinity;
    for(let frame=0;frame<frames;frame++) {
      if(action==='run'||action==='roll') p.x+=6;
      m.update({...p,ls:action==='down'?1:0,dsh:action==='roll'&&frame===0},1/60,0,action==='win',action==='help'?{helping:true}:undefined);
      pose(rig,id,m);
      rig.pivot.updateMatrixWorld(true);
      const world=joints.map(j=>rig.bones[j].matrixWorld);
      for(let i=0;i<position.count;i+=3) lowest=Math.min(lowest,v.fromBufferAttribute(position,i).applyMatrix4(world[skinIndex.getX(i)]).y);
    }
    // In centimetres. A sole that turns over may dip a little.
    expect(lowest,action).toBeGreaterThan(-3);
  }
  body.dispose();
});

it('counter-scales wide hero heads, shows Kestil blade forward, and keeps Veskir hand outside poncho', () => {
  for (const id of ['dorrum', 'brontel'] as HeroId[]) {
    const m = new HeroMotion({ ...start, h: id }), rig = makeRig();
    m.update({ ...start, h: id }, 1 / 60, 0, false);
    pose(rig, id, m);
    expect(rig.bones.head.scale.x).toBeCloseTo(1 / patterns[id].width, 5);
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
