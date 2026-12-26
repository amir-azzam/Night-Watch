import { describe, expect, it } from 'vitest';
import { MAPS } from '../../../shared/data/map';
import { Model, noise } from './model';
import { propBuilder } from '../map';
import { sites } from './sites';
import { turntable } from './sites/railyard';

describe('map geometry', () => {
  for (const map of Object.values(MAPS)) it('fits every ground-level model to its solid on '+map.id, () => {
    for(const prop of map.props) {
      if (!prop.collide) continue;
      const [left,top,width,depth]=prop.collide;
      const m=new Model(), w=width/100, d=depth/100;
      const x=left/100+w/2,z=top/100+d/2;
      m.solid(propBuilder(map.id,prop),x,z,w,d,noise(prop.x+prop.y*3));
      const geometry=m.geometry();
      const {position}=geometry.attributes;
      let excess=-Infinity;
      for(let i=0;i<position.count;i++) {
        if(position.getY(i)>.76) continue;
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

  for (const map of Object.values(MAPS)) it('leaves nothing in the way that has no solid on '+map.id, () => {
    // Heroes walk through dressing, so on open ground it may not rise above the ankle.
    const ground=new Model(), clear=(x: number,z: number,r: number)=>!map.solids.some(b=>x+r>b.x0/100 && x-r<b.x1/100 && z+r>b.y0/100 && z-r<b.y1/100);
    sites[map.id].dress({map,at:()=>ground,clear,over:(_rect,_reach,_x,_z,draw)=>draw(new Model())});
    const {position}=ground.geometry().attributes, high: string[]=[];
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      if(y>.21 && x>.1 && x<47.9 && z>.1 && z<47.9 && clear(x,z,-.02)) high.push([x,y,z].map(v=>v.toFixed(1)).join());
    }
    expect([...new Set(high)].slice(0,8)).toEqual([]);
  });

  it('recesses the mechanism but keeps the entire turntable open for the boss fight', () => {
    const model=new Model();
    turntable(model);
    const box=model.geometry().boundingBox!;
    expect(box.min.y).toBeLessThan(-.8);
    expect(box.max.y).toBeLessThan(.05);
  });
});
