import { describe, expect, it } from 'vitest';
import { MAPS } from '../../../shared/data/map';
import { Finish, Model, noise } from './model';
import { propBuilder } from '../map';
import { turntable } from '../propsV4';

describe('map geometry', () => {
  for (const map of Object.values(MAPS)) it('fits every ground-level model to its solid on '+map.id, () => {
    for(const prop of map.props) {
      if (!prop.collide) continue;
      const [left,top,width,depth]=prop.collide;
      const m=new Model(), w=width/100, d=depth/100;
      const x=left/100+w/2,z=top/100+d/2;
      m.solid(propBuilder(map.id,prop),x,z,w,d,noise(prop.x+prop.y*3));
      const geometry=m.geometry();
      const {position,surface}=geometry.attributes;
      let excess=-Infinity;
      for(let i=0;i<position.count;i++) {
        const y=position.getY(i), f=surface.getX(i);
        if(y>.76 || (f>=Finish.Oak&&f<=Finish.Shrub)) continue;
        excess=Math.max(excess,Math.abs(position.getX(i)-x)-w/2,Math.abs(position.getZ(i)-z)-d/2);
      }
      expect(excess,prop.image).toBeLessThan(.00001);
      expect(Number.isFinite(excess),prop.image).toBe(true);
      if(prop.image.includes('trailer')) {
        const bounds=geometry.boundingBox!;
        expect(bounds.min.z).toBeGreaterThan(z-d/2-.05);
        expect(bounds.max.z).toBeLessThan(z+d/2+.05);
      }
      geometry.dispose();
    }
  });

  it('recesses the mechanism but keeps the entire turntable open for the boss fight', () => {
    const model=new Model();
    turntable(model,3.3);
    const box=model.geometry().boundingBox!;
    expect(box.min.y).toBeLessThan(-.8);
    expect(box.max.y).toBeLessThan(.05);
  });
});
