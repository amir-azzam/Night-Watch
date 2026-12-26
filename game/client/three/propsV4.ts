import { type Builder, Finish as F, iron, noise, rust, sides, steel } from './world/model';
import { hospital, tent } from './world/buildings';
import { bus, car, trailer, van } from './world/vehicles';

const cradle: Builder = (m,w,d) => {
  const r=d*.414;
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16;
    m.at(Math.cos(a)*r,0,Math.sin(a)*r,-a,()=>{
      m.box(0x743f2b,.136,.216,.175,0,.028,0,F.Iron);
      m.box(rust,.235,.042,.185,0,.237);
      if(i%2===0) m.post(steel,.028,.099,.043,.265);
      if(i%8===0) {
        m.beam(iron,[.141,.036,0],[.029,.672,0],.119,.117,F.Iron);
        m.box(rust,.175,.057,.151,.037,.676,0);
      }
    });
  }
  for(const i of sides) {
    m.pipe(iron,[i*w*.49,.156,-.353],[i*r*.97,.156,-.356],.118,F.Iron,12);
    m.pipe(iron,[i*w*.449,.147,-.349],[i*w*.449,.417,-.692],.126,F.Iron,12);
    m.pipe(rust,[i*w*.449,.414,-.691],[i*w*.449,.514,-.793],.157,F.Paint,12);
  }
  for(let i=0;i<8;i++) m.rock(0xb35144,.023+i*.006,.016,.057,noise(i)*.453,.044,.664+noise(i+17)*.314,F.Glass);
};

const tank: Builder = (m,w,d,s) => {
  const r=Math.min(w,d)*.489;
  m.post(0xb2aba1,r,1.813,0,0,0,F.Paint,18);
  m.post(steel,r,.298,0,1.808,0,F.Iron,18,.51);
  for(const h of [.123,.528,1.632]) m.post(h===.528?0x48756c:iron,r+.019,.074,0,h,0,F.Paint,18);
  m.post(iron,.089,.192,0,2.106);
  m.post(rust,.106,.048,0,2.296);
};

export const v4: Record<string, Builder> = {
  main_block:hospital('main'), ward_wing:hospital('ward'), clinic:hospital('clinic'), laundry:hospital('laundry'),
  ambulance:van(true), triage_tent:tent(true,true), oxygen_tank:tank, waste_cradle:cradle, car, bus_nine:bus,
  morgue_trailer:trailer,
};
