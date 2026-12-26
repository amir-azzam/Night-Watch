import type { PlayerSnap } from '../../../shared/protocol';
import { easeAngle } from '../../anim/direction';

const duration = { kestil:.24, dorrum:.45, veskir:.45, brontel:.4, pella:.4, tullo:.32, sivra:.3, ombru:.32, nacreth:.35, torven:.21 };
export type HeroState = 'idle'|'run'|'attack'|'cast'|'dodge'|'hit'|'downed'|'revive'|'help'|'die'|'victory';
export const smooth = (x:number) => { const t = Math.max(0,Math.min(1,x)); return t*t*(3-2*t); };

export class HeroMotion {
  state:HeroState = 'idle';
  time = 0;
  facing: number;
  heading: number;
  stride = 0;
  run = 0;
  attack = 1;
  cast = 1;
  heavyCast = false;
  help = 0;
  hurt = 1;
  roll = 1;
  down = 0;
  fallen = 0;
  win = 0;
  swing = 1;
  private last: PlayerSnap;
  private aim = 0;
  private sinceHit = 1;
  private speed = 0;

  constructor(p:PlayerSnap) {
    this.last = {...p};
    this.facing = this.heading = p.aim;
    this.time = p.id * .37;
  }
  get flash() { return Math.max(0,1-this.sinceHit/.1); }
  fire(aim:number) {
    if(this.attack>.6) this.swing *= -1;
    this.attack = 0;
    this.aim = aim;
  }
  spell(aim:number, heavy = false) {
    this.cast = 0;
    this.heavyCast = heavy;
    this.aim = aim;
  }
  update(p:PlayerSnap, dt:number, ownAim:number|null, victory:boolean, opts?:{helping?:boolean}) {
    const last = this.last;
    this.time += dt;
    this.sinceHit += dt;
    this.attack = Math.min(1,this.attack+dt/duration[p.h]);
    this.cast = Math.min(1,this.cast+dt/(this.heavyCast?.6:.35));
    if(this.cast>=1) this.heavyCast = false;
    this.roll = Math.min(1,this.roll+dt/.32);
    if (p.ls===0 && last.ls===0 && this.sinceHit>=.5 && (p.hp<last.hp || p.sh<last.sh)) this.sinceHit=0;
    this.hurt = Math.min(1,this.sinceHit/.22);
    if (p.dsh && !last.dsh && !p.ls) this.roll=0;
    if (p.ls) this.roll=1;
    this.down = Math.min(1,Math.max(0,this.down+dt*(p.ls?1/.68:-1/.6)));
    this.fallen = p.ls===2 ? this.fallen+dt : 0;
    this.win = victory && !p.ls ? Math.min(1,this.win+dt/1.5) : 0;
    const helping = !!opts?.helping && p.ls===0 && !victory && this.roll===1;
    this.help = Math.min(1,Math.max(0,this.help+dt*(helping?1/.2:-1/.2)));
    const dx = p.x-last.x, dy = p.y-last.y;
    const distance = Math.hypot(dx,dy);
    const moving = distance > .01 && distance < 90 && !p.ls && !victory;
    const speed = moving ? Math.min(distance/Math.max(.001,dt),650) : 0;
    this.speed += (speed-this.speed)*(1-Math.exp(-18*dt));
    this.run += (smooth((this.speed-12)/112)-this.run)*(1-Math.exp(-20*dt));
    if(moving) {
      this.heading = easeAngle(this.heading,Math.atan2(dy,dx),dt,26);
      if(this.roll===1) this.stride += distance/252;
    }
    const busy = this.cast<1 || this.attack<1;
    const look = this.roll<1 ? this.heading : ownAim ?? (busy ? this.aim : this.run>.25 ? this.heading : p.aim);
    if(!p.ls) this.facing = easeAngle(this.facing,look,dt,busy||this.roll<1?32:16);
    this.state = p.ls===2?'die':p.ls===1?'downed':this.down>0?'revive':victory?'victory':
      this.roll<1?'dodge':this.cast<1?'cast':this.attack<1?'attack':this.help>.25?'help':this.hurt<1?'hit':this.run>.2?'run':'idle';
    Object.assign(this.last,p);
  }
}
