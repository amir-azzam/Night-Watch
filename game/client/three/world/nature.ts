import { type Builder, Finish as F, type Model, noise, sides, timber } from './model';

/** The meshes follow branches and grass stems in world space, never the camera. */
export function leaves(m: Model, cell: number, x: number, y: number, z: number, w: number, h: number, a: number, tilt: number, tint = 0xffffff) {
  const dx=Math.cos(a)*w/2, dz=Math.sin(a)*w/2, tx=-Math.sin(a)*tilt, tz=Math.cos(a)*tilt;
  m.quad(tint,[x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx+tx,y+h,z+dz+tz],[x-dx+tx,y+h,z-dz+tz],30+cell);
}

export const tree = (kind: 'oak'|'pine'|'snag'): Builder => (m,w,d,s) => {
  const pine=kind==='pine', h=(pine ? 3.45:2.59)+s*.935, r=Math.min(.227,w*.44,d*.45);
  m.post(0x695443,r,h,0,0,0,F.Wood,8,.14);
  for(let i=0;i<5;i++) {
    const a=i*1.257;
    m.pipe(0x74604a,[0,.28,0],[Math.sin(a)*w*.45,.034,Math.cos(a)*d*.446],r*.61,F.Wood,5,.31);
  }
  if(pine) {
    for(let i=0;i<33;i++) {
      const a=i*2.4, t=i/33, y=h*(.14+t*.79), size=(1.32-t*.91)*(.81+noise(i+s)*.37);
      leaves(m,1,Math.sin(a)*size*.62,y,Math.cos(a)*size*.62,size,size*.62, -a, -size*.66,0xc1c9c2);
    }
    return;
  }
  for(let i=0;i<12;i++) {
    const a=i*2.39+s*2, t=i/12;
    const y=h*(.36+t*.52), x=Math.sin(a)*(.97-t*.53), z=Math.cos(a)*(.97-t*.53);
    m.pipe(0x6e5540,[0,y,0],[x*.69,y+.32,z*.69],r*.51,F.Wood,5,.57);
    for(const j of sides){
      const X=x+j*.237, Z=z-j*.233, Y=y+.5+noise(i+j+s)*.31;
      m.pipe(0x685a45,[x*.69,y+.32,z*.69],[X,Y,Z],r*.34,F.Wood,5,.21);
      if(kind==='oak'){
        leaves(m,i%3?0:3,X,Y-.31,Z,1.23,.82,a+j,.51,0xbbc68a);
        leaves(m,0,X,Y-.24,Z,1.16,.54,a-j,-.69,0xbabc82);
      } else {
        m.pipe(0x89765e,[X,Y,Z],[X+j*.217,Y+.287,Z+.094],.023,F.Wood,4,.16);
      }
    }
  }
};

export const water: Builder = (m,w,d,s) => {
  m.box(0x436873,w,.046,d,0,-.014,0,F.Water);
  for(const side of sides) for(let i=0;i<d*5;i++) {
    const n=noise(s+i*3+side*11), z=(i/(d*5)-.5)*d, size=.096+n*.29;
    const x=side*(w*.5-size*.69);
    m.rock(0x9a968a,size,.093+n*.28,size*.81,x,.046,z);
    if(i%2) leaves(m,2,x,.074,z,.462,.433,n*3,.241);
    if(i%4===0) m.rock(0x767e79,size*.8,.176,size*.68,x*.612,.024,z);
  }
};

export const bridge: Builder = (m,w,d) => {
  for(let i=0;i<17;i++) m.box(0x947758,w/17-.008,.041,d,(i-8)*w/17,.002,0,F.Wood);
  for(const i of sides) m.box(timber,w,.059,.098,0,.024,i*d*.476,F.Wood);
};
