import * as T from 'three';
import type { PlayerSnap } from '../../shared/protocol';
import type { HeroId } from '../../shared/types';
import { HeroMotion, type HeroOptions } from './characters/motion';
import { pose } from './characters/pose';
import { heroMeshes } from './heroMesh';
import { S } from './stage';

export type { HeroOptions, HeroState, HelpTarget } from './characters/motion';

export class HeroView {
  readonly root=new T.Group();
  private motion:HeroMotion;
  private body:ReturnType<typeof heroMeshes>;
  private evolved:boolean;

  constructor(readonly hero:HeroId,p:PlayerSnap,private mine:boolean) {
    this.motion=new HeroMotion(p);
    this.evolved=p.ev;
    this.body=heroMeshes(hero,mine,p.ev);
    this.root.add(this.body.group);
  }

  get state(){ return this.motion.state; }
  fire(aim:number){ this.motion.fire(aim); }
  cast(aim:number, heavy = false){ this.motion.spell(aim, heavy); }

  update(p:PlayerSnap,dt:number,ownAim:number|null,victory:boolean,opts?:HeroOptions) {
    const m=this.motion, body=this.body;
    m.update(p,dt,ownAim,victory,opts);
    this.root.position.set(p.x*S,0,p.y*S);
    this.root.rotation.y=Math.PI/2-m.facing;
    this.root.visible=m.fallen<1.6;
    if(!this.root.visible) return;
    if(this.evolved!==p.ev) body.evolve(this.evolved=p.ev);
    pose(body.rig,this.hero,m);
    body.grey.value=m.down*.76;
    body.flash.value=m.flash;
    body.through.visible=this.mine && !p.away && !p.ls;
    const alpha=(p.away?.45:1)*Math.min(1,(1.6-m.fallen)*2);
    if(body.body.transparent!==(alpha<1)) {
      body.body.transparent=alpha<1;
      body.body.needsUpdate=true;
    }
    body.body.opacity=alpha;
  }

  destroy() {
    this.root.removeFromParent();
    this.body.dispose();
  }
}
