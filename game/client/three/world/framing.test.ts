import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { circleType, type TelegraphSnap } from '../../../shared/protocol';
import { PITCH } from '../stage';
import { frameFight } from './framing';

const hero = { x: 960, y: 1320 };
const boss = { x: 1450, y: 760 };
const warnings: TelegraphSnap[] = [
  { id: 1, ...hero, r: 200, len: 0, a: 0, p: .7, o: 0, arc: 0, gap: -1, ct: circleType('warnBoss') },
  { id: 2, ...boss, r: 580, len: 0, a: 2, p: .8, o: 0, arc: 1.7, gap: -1, ct: circleType('warnBoss') },
  { id: 3, x: 675, y: 538, r: 90, len: 1640, a: .21, p: .5, o: 0, arc: 0, gap: 240, ct: circleType('warnBoss') },
];

describe('Hive Mother camera', () => {
  for (const aspect of [16/9, 4/3, 9/16, 21/9]) {
    it('keeps the boss, hero and attacks clear of the HUD at aspect ' + aspect, () => {
      const shot = frameFight(hero, boss, warnings, aspect, PITCH, Math.tan(Math.PI/12), 17.58);
      const camera = new PerspectiveCamera(30, aspect, 1, 120);
      const d = shot.distance;
      camera.position.set(shot.x/100, d*Math.sin(PITCH), shot.y/100+d*Math.cos(PITCH));
      camera.lookAt(shot.x/100,0,shot.y/100);
      camera.updateMatrixWorld();
      const check = (x:number,y:number,h=0) => {
        const p = new Vector3(x/100,h/100,y/100).project(camera);
        expect(Math.abs(p.x)).toBeLessThan(.85);
        expect(p.y).toBeLessThan(.61);
        expect(p.y).toBeGreaterThan(-.51);
      };
      check(hero.x,hero.y);
      check(hero.x,hero.y,206);
      check(boss.x,boss.y-128,440);
      check(boss.x,boss.y+160);
      for(const t of warnings) {
        if(t.len) {
          for(const side of [-1,1]) for(const d of [0,t.len])
            check(t.x+d*Math.cos(t.a)-side*t.r*Math.sin(t.a), t.y+d*Math.sin(t.a)+side*t.r*Math.cos(t.a));
        } else for(let i=0;i<=64;i++) {
          const a=t.a+(t.arc||Math.PI*2)*(i/64-.5);
          check(t.x+t.r*Math.cos(a),t.y+t.r*Math.sin(a));
        }
      }
    });
  }
});
