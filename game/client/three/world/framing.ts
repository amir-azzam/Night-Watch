import { circleType, type TelegraphSnap } from '../../../shared/protocol';

type Position = { x:number; y:number };
const warning = circleType('warnBoss');

/** Fit the vertical extents after perspective projection. The two HUD bands reserve 20% top and 25% bottom. */
export function frameFight(hero: Position, boss: Position, warnings: TelegraphSnap[], aspect: number, pitch: number, half: number, normal: number) {
  const sin=Math.sin(pitch), cos=Math.cos(pitch), top=.6*half, bottom=.50*half;
  const north=top/(sin-top*cos), south=bottom/(sin+bottom*cos);
  const width=half*aspect*.84;
  let far=Infinity, near=-Infinity, left=Infinity, right=-Infinity;
  const include=(x:number,z:number,h=0)=>{
    far=Math.min(far,z-h*(cos+top*sin)/(sin-top*cos));
    near=Math.max(near,z-h*(cos-bottom*sin)/(sin+bottom*cos));
    const loss=(sin*h+cos*z)*width;
    left=Math.min(left,x-loss);
    right=Math.max(right,x+loss);
  };
  for (const i of [-1,1]) {
    include(hero.x+i*73,hero.y+67);
    include(hero.x+i*73,hero.y-38,207);
    include(boss.x+i*166,boss.y+168);
    include(boss.x+i*152,boss.y-128,443);
  }
  for(const t of warnings){
    if(t.ct!==warning) continue;
    if(t.len>0){
      const c=Math.cos(t.a),s=Math.sin(t.a);
      for(const dist of [0,t.len]) for(const i of [-1,1]) include(t.x+c*dist-s*t.r*i,t.y+s*dist+c*t.r*i);
    }else{
      const arc=t.arc||2*Math.PI;
      for(let i=0;i<=16;i++){
        const a=t.a+arc*(i/16-.5);
        include(t.x+Math.cos(a)*t.r,t.y+Math.sin(a)*t.r);
      }
    }
  }
  const depth=(near-far)/(north+south);
  const centerZ=near-south*depth;
  const distance=Math.max(normal*100,depth,(right-left)/(2*width)-cos*centerZ);
  const z=Math.max(near-south*distance,Math.min(far+north*distance,centerZ));
  const x=Math.max(right-width*(distance+cos*z),Math.min(left+width*(distance+cos*z),hero.x));
  return {x,y:z,distance:distance/100};
}
