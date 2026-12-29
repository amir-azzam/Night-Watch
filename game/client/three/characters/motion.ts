import type { PlayerSnap } from '../../../shared/protocol';
import { easeAngle } from '../../anim/direction';

const duration = { kestil:.24, dorrum:.45, veskir:.45, brontel:.4, pella:.4, tullo:.32, sivra:.3, ombru:.32, nacreth:.35, torven:.21 };
export type HeroState = 'idle'|'run'|'attack'|'cast'|'dodge'|'dash'|'hit'|'downed'|'revive'|'help'|'die'|'victory';
export const smooth = (x:number) => { const t = Math.max(0,Math.min(1,x)); return t*t*(3-2*t); };

export type HelpTarget = Pick<PlayerSnap,'id'|'x'|'y'>;
export type HeroOptions = { helping?:boolean; helpTarget?:HelpTarget };
/** Slower than this is a correction of the position, not a walk. In units per second. */
const DRIFT = 45;
/** One boot: where its sole stands in the world, which way it points, and whether it bears weight. */
export interface Boot { x:number; y:number; turn:number; lift:number; down:boolean }

export class HeroMotion {
  state:HeroState = 'idle';
  time = 0;
  facing: number;
  heading: number;
  stride = 0;
  run = 0;
  attack = 1;
  /** Smoothly held at 1 while actively shooting so rapid-fire rifles stay shouldered instead of jerking back and forth. */
  engage = 0;
  cast = 1;
  heavyCast = false;
  help = 0;
  hurt = 1;
  /** Progress of a somersault. Only the dodge on Space rolls. */
  roll = 1;
  /** How far an ability dash leans into its run, and the time since it ended. */
  dash = 0;
  follow = 1;
  /** Where the hero stands, and the boots that stay there until they step. */
  x = 0;
  y = 0;
  boots: { L:Boot; R:Boot } | null = null;
  /** Seconds since the pose last looked. */
  elapsed = 0;
  down = 0;
  fallen = 0;
  win = 0;
  swing = 1;
  private last: PlayerSnap;
  private aim = 0;
  private sinceFire = 9;
  private sinceHit = 1;
  private speed = 0;
  private dodging = false;
  private dashing = false;

  constructor(p:PlayerSnap) {
    this.last = {...p};
    this.facing = this.heading = p.aim;
    this.time = p.id * .37;
    this.x = p.x;
    this.y = p.y;
  }
  get flash() { return Math.max(0,1-this.sinceHit/.1); }
  fire(aim:number) {
    if(this.attack>.6) this.swing *= -1;
    this.attack = 0;
    this.sinceFire = 0;
    this.aim = aim;
  }
  spell(aim:number, heavy = false) {
    this.cast = 0;
    this.heavyCast = heavy;
    this.aim = aim;
  }
  update(p:PlayerSnap, dt:number, ownAim:number|null, victory:boolean, opts?:HeroOptions) {
    const last = this.last;
    this.time += dt;
    this.elapsed += dt;
    this.sinceFire += dt;
    this.sinceHit += dt;
    this.attack = Math.min(1,this.attack+dt/duration[p.h]);
    const wantEngage = this.sinceFire < 0.7 && !p.ls && !victory ? 1 : 0;
    this.engage += (wantEngage - this.engage) * (1 - Math.exp(-14 * dt));
    this.cast = Math.min(1,this.cast+dt/(this.heavyCast?.6:.35));
    if(this.cast>=1) this.heavyCast = false;
    this.roll = Math.min(1,this.roll+dt/.32);
    if (p.ls===0 && last.ls===0 && this.sinceHit>=.5 && (p.hp<last.hp || p.sh<last.sh)) this.sinceHit=0;
    this.hurt = Math.min(1,this.sinceHit/.22);
    // The flag is left out of a snapshot when it is off, so its last value is kept here.
    const dodging = (p as PlayerSnap & { dodging?:true }).dodging === true, dashing = p.dsh && !dodging && !p.ls;
    if (dodging && !this.dodging && !p.ls) this.roll=0;
    if (p.ls) this.roll=1;
    if (this.dashing && !dashing && !p.ls && this.roll===1) this.follow=0;
    this.dodging = dodging;
    this.dashing = dashing;
    this.follow = Math.min(1,this.follow+dt/.3);
    this.dash = Math.min(1,Math.max(0,this.dash+dt*(dashing&&this.roll===1?1/.06:-1/.16)));
    this.down = Math.min(1,Math.max(0,this.down+dt*(p.ls?1/.68:-1/.6)));
    this.fallen = p.ls===2 ? this.fallen+dt : 0;
    this.win = victory && !p.ls ? Math.min(1,this.win+dt/1.5) : 0;
    const dx = p.x-last.x, dy = p.y-last.y;
    const distance = Math.hypot(dx,dy);
    const jumped = distance >= 90;
    const moving = distance > .01 && !jumped && !p.ls && !victory;
    const speed = moving ? Math.min(distance/Math.max(.001,dt),650) : 0;
    this.speed += (speed-this.speed)*(1-Math.exp(-18*dt));
    this.run += (smooth((this.speed-12)/112)-this.run)*(1-Math.exp(-20*dt));
    this.x = p.x;
    this.y = p.y;
    if(jumped || this.roll<1 || this.down>0) this.boots = null;
    // A tiny pull back to the server's position must not turn the legs or walk them.
    if(moving && distance > DRIFT*dt) {
      this.heading = easeAngle(this.heading,Math.atan2(dy,dx),dt,26);
      if(this.roll===1) this.stride += distance/252;
    }
    const busy = this.cast<1 || this.attack<1;
    // Fighting comes first, then the teammate on the ground.
    const helping = !!opts?.helping && p.ls===0 && !victory && this.roll===1 && !dashing && !busy && this.run<.35;
    this.help = Math.min(1,Math.max(0,this.help+dt*(helping?1/.2:-1/.2)));
    const target = helping ? opts?.helpTarget : undefined, tx = target ? target.x-p.x : 0, ty = target ? target.y-p.y : 0;
    const toward = target ? (Math.hypot(tx,ty)>1 ? Math.atan2(ty,tx) : this.facing) : undefined;
    const look = this.roll<1 || this.dash>.2 ? this.heading : busy ? ownAim ?? this.aim : toward ?? ownAim ?? (this.run>.25 ? this.heading : p.aim);
    if(!p.ls) this.facing = easeAngle(this.facing,look,dt,busy||this.roll<1||this.dash>.2?32:16);
    this.state = p.ls===2?'die':p.ls===1?'downed':this.down>0?'revive':victory?'victory':
      this.roll<1?'dodge':this.dash>0?'dash':this.cast<1?'cast':this.attack<1?'attack':this.help>.25?'help':this.hurt<1?'hit':this.run>.2?'run':'idle';
    Object.assign(this.last,p);
  }
}
