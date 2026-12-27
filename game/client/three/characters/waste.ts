import * as T from 'three';
import { ball, box, cylinder, merge, mesh, rod, tint } from '../shapes';
import { tube, type Point } from './rig';

const dark=0x5a2b2e, flesh=0x93443f, gel=0xc9736b, hot=0xff5a4a, grey=0x777774, polished=0xb5b5aa;
const tau=Math.PI*2;

// Bake the worn enamel, welds and the ward stencil once, in barrel coordinates.
export function enamel(){
  const surface=document.createElement('canvas');
  surface.width=1024; surface.height=512;
  const g=surface.getContext('2d')!;
  let seed=913;
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const grad=g.createLinearGradient(0,0,0,512);
  for(const [at,color] of [[0,'#343538'],[.08,'#a1a6a3'],[.35,'#858983'],[.56,'#c8c9bb'],[.9,'#747373'],[1,'#403633']] as const) grad.addColorStop(at,color);
  g.fillStyle=grad; g.fillRect(0,0,1024,512);
  g.fillStyle='#305852'; g.fillRect(0,122,1024,58);
  g.fillStyle='#c1bfae'; g.fillRect(0,129,1024,3);
  g.fillStyle='#202329'; g.fillRect(0,430,1024,49);
  for(let i=-1;i<16;i++){
    g.fillStyle='#c79a3e';g.beginPath();
    g.moveTo(70*i,430);g.lineTo(70*i+33,430);g.lineTo(70*i+4,479);g.lineTo(70*i-29,479);g.fill();
  }
  g.fillStyle='#d9d6bd';g.fillRect(54,196,392,177);
  g.lineWidth=4;g.strokeStyle='#322e26';g.strokeRect(62,204,376,161);
  g.font='900 69px sans-serif';g.fillStyle='#201d1b';g.textAlign='center';g.fillText('WARD 3',250,277);
  g.font='bold 41px sans-serif';g.fillText('GEL WASTE',250,329);
  g.font='bold 19px monospace';g.fillText('ONDREL   /   DO NOT OPEN',250,354);
  for(let i=0;i<145;i++){
    const x=noise()*1024,y=noise()*512;
    for(let j=0;j<8;j++){
      g.fillStyle='rgba(69,29,16,'+noise()*.13+')';
      g.fillRect(x+noise()*17,y,noise()*4,noise()*118);
    }
  }
  for(let i=0;i<42000;i++){
    g.fillStyle=noise()>.47?'rgba(24,15,12,.19)':'rgba(255,233,202,.17)';
    g.fillRect(noise()*1024,noise()*512,noise()**6*17+1,1+noise()*1.4);
  }
  const tex=new T.CanvasTexture(surface);
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4;
  return tex;
}

export function plate(r:number,index:number,map:T.Texture){
  const group=new T.Group();
  const from=index*tau/3-Math.PI/3+.018, arc=tau/3-.036;
  const metal = new T.MeshStandardMaterial({map,roughness:.49,metalness:.36,side:T.DoubleSide});
  const wall=new T.CylinderGeometry(r,r,2.46,24,6,true,from,arc).translate(0,1.55,0);
  const pos=wall.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const dent=Math.sin(i*2.31)*.011+Math.sin(pos.getX(i)*8+pos.getY(i)*3)*.017;
    pos.setXYZ(i,pos.getX(i)*(1+dent),pos.getY(i),pos.getZ(i)*(1+dent));
  }
  wall.computeVertexNormals();
  const skin=new T.Mesh(wall,metal);
  skin.castShadow=skin.receiveShadow=true;
  group.add(skin);
  const parts:T.BufferGeometry[]=[];
  for(const y of [.32,.48,1.88,2.59,2.77]){
    const band=y===2.77||y===.32;
    const base=band?r+.076:r+.044;
    parts.push(tint(new T.CylinderGeometry(base,base,band?.14:.072,24,1,true,from,arc).translate(0,y,0),band?0x454344:grey));
    for(const h of [-1,1]) parts.push(tint(new T.CylinderGeometry(base+.008,base+.008,.018,24,1,true,from,arc).translate(0,y+h*(band?.067:.032),0),polished));
  }
  parts.push(tint(new T.RingGeometry(r-.115,r+.08,24,1,from-Math.PI/2,arc).rotateX(-Math.PI/2).translate(0,2.846,0),steelEdge));
  for(const a of [from+.026,from+arc-.026]){
    parts.push(box(0x494842,.12,2.4,.1,0,.34,r+.038).rotateY(a));
    for(let i=0;i<6;i++) parts.push(ball(polished,.046,0,.55+i*.4,r+.105).rotateY(a));
  }
  for(let i=0;i<9;i++){
    const a=from+(i+.5)*arc/9;
    parts.push(cylinder(i%2?grey:0x564132,.042,.045,.054,0,2.85,r-.018,6).rotateY(a));
  }
  group.add(mesh(parts,hardware));
  return group;
}

const steelEdge=0x92918b;
const hardware=new T.MeshPhongMaterial({vertexColors:true,specular:0x686061,shininess:26,side:T.DoubleSide});
// Everything soft on her is one material: raw cords, the bed rails they hold on to and wet gel.
const FLESH=0, METAL=1, GEL=2;
const tissue=new T.MeshPhongMaterial({vertexColors:true,specular:0x6d4c4a,shininess:42});
tissue.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float kind; varying vec3 fleshP; varying vec2 grainUV; varying float vKind;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nfleshP=position; grainUV=uv; vKind=kind;');
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 fleshP; varying vec2 grainUV; varying float vKind;
      float speck(vec2 p) { return fract(sin(dot(p,vec2(41.3,289.1)))*43758.55); }
      float cloud(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(speck(i),speck(i+vec2(1,0)),f.x),mix(speck(i+vec2(0,1)),speck(i+vec2(1,1)),f.x),f.y); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      // Long fibres run down each cord and split where it bends. Pale sinew shows between them.
      float drift = cloud(fleshP.xz*3.+fleshP.y*2.);
      float twist = grainUV.y*11.+grainUV.x*9.+drift*2.2;
      float fibre = .68*abs(sin(twist*3.14))+.32*cloud(vec2(grainUV.x*22., twist*2.));
      // Fibres thinner than a pixel would only flicker, so they fade to their average.
      float fine = 1.-smoothstep(.16,.42,fwidth(twist));
      fibre = mix(.5,fibre,fine);
      float groove = smoothstep(.16,.62,fibre);
      float sinew = smoothstep(.74,.9,cloud(vec2(grainUV.x*4.-drift*1.5, grainUV.y*9.+3.)));
      float isFlesh = 1.-step(.5,vKind), isMetal = step(.5,vKind)*(1.-step(1.5,vKind)), isGel = step(1.5,vKind);
      vec3 raw = diffuseColor.rgb*(.2+.95*groove)*(.55+.8*drift);
      raw = mix(raw, vec3(.42,.2,.17)*(.7+.5*groove), sinew*.42);
      vec3 rail = mix(diffuseColor.rgb*(.55+.6*drift), vec3(.16,.07,.035), smoothstep(.5,.8,cloud(fleshP.xy*9.+fleshP.z*7.))*.75);
      vec3 g = fleshP*9.;
      float cell = sin(g.x*1.9+sin(g.z*1.7)+cos(g.y*1.3))+cos(g.z*2.1+sin(g.x*1.3)+g.y*1.7);
      float seam = 1.-smoothstep(.0,.24,abs(cell));
      vec3 jelly = diffuseColor.rgb*vec3(.8,.42,.42)*(.34+.4*smoothstep(-1.,1.2,cell)+.25*seam);
      diffuseColor.rgb = raw*isFlesh + rail*isMetal + jelly*isGel;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // The fibres stand proud of the cord, so the wet light breaks up on them.
      float bump = isFlesh*fibre*.03*fine + isGel*seam*.012;
      vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
      vec3 r1 = cross(py,normal), r2 = cross(normal,px);
      float det = dot(px,r1);
      vec3 slope = sign(det)*(dFdx(bump)*r1+dFdy(bump)*r2);
      normal = normalize(abs(det)*normal+clamp(slope,-abs(det),abs(det)));`)
    .replace('#include <emissivemap_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      float facing = saturate(dot(normal,toEye));
      float wet = pow(saturate(dot(reflect(-toEye,normal),normalize(vec3(-.3,.86,.42)))),30.);
      totalEmissiveRadiance += isGel*vec3(.62,.05,.035)*(.05+.5*facing*facing*facing+1.1*seam*facing);
      totalEmissiveRadiance += isFlesh*vec3(.12,.008,.006)*pow(facing,2.)*(1.-groove*.6);
      totalEmissiveRadiance += (1.-isMetal)*wet*vec3(.5,.34,.31)*(.25+.75*groove);
      totalEmissiveRadiance += isMetal*vec3(.2,.22,.25)*smoothstep(.1,.9,reflect(-toEye,normal).y)*(.3+drift);`);
};
function dyed(g:T.BufferGeometry,color:number,kind=FLESH){
  const piece=g.index?g.toNonIndexed():g, n=piece.attributes.position.count, dye=new T.Color(color);
  const colors=new Float32Array(n*3);
  for(let i=0;i<n;i++) dye.toArray(colors,i*3);
  piece.setAttribute('color',new T.BufferAttribute(colors,3));
  piece.setAttribute('kind',new T.BufferAttribute(new Float32Array(n).fill(kind),1));
  return piece;
}
const rail=(a:Point,b:Point,r:number,n=7)=>dyed(tube(a,b,r,r,n),grey,METAL);
const bulb=(color:number,x:number,y:number,z:number,w:number,h=w,d=w,kind=GEL,n=9)=>
  dyed(new T.SphereGeometry(1,n,Math.round(n*.7)).scale(w,h,d).translate(x,y,z),color,kind);
/** A cord that thins out along its length, with knots in it. */
function strand(color:number,points:Point[],r:number,n=9,kind=FLESH,tip=.4,sides=7){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const g=new T.TubeGeometry(curve,n,r,sides), p=g.attributes.position;
  const axis=new T.Vector3(), v=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const ring=Math.floor(i/(sides+1)), k=ring/n;
    curve.getPointAt(k,axis);
    v.fromBufferAttribute(p,i).sub(axis).multiplyScalar((1-(1-tip)*k+.13*Math.cos(k*n*1.35+i%(sides+1)))*(k>.93?.35:1)).add(axis);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  g.computeVertexNormals();
  return dyed(g,color,kind);
}
/** A bent rail: a tube that keeps its thickness. */
const bent=(points:Point[],r:number,n=8)=>
  dyed(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),n,r,6),grey,METAL);
/** A cluster of blisters, sunk into whatever they sit on. */
function blisters(x:number,y:number,z:number,r:number){
  return [0,1,2,3,4].map(i=>{
    const a=i*2.4, d=i?r*.95:0, size=r*(i?.62-.07*i:.8);
    return bulb(i===3?hot:gel,x+Math.cos(a)*d,y+.25*r*Math.sin(i*4),z+Math.sin(a)*d,size,size*.8,size,GEL,8);
  });
}
/** A thin cord wound round a limb that runs from a to b. */
function wound(a:Point,b:Point,r:number,turns:number,color:number){
  const from=new T.Vector3(...a), along=new T.Vector3(...b).sub(from), points:Point[]=[];
  const u=new T.Vector3(1,0,0).addScaledVector(along,-along.x/along.lengthSq()).normalize(), v=along.clone().normalize().cross(u);
  for(let i=0;i<=turns*7;i++){
    const k=i/(turns*7), t=k*turns*tau, R=r*(1+.12*Math.sin(i*2.3));
    points.push(from.clone().addScaledVector(along,k+.05*Math.sin(i*1.7)).addScaledVector(u,Math.cos(t)*R).addScaledVector(v,Math.sin(t)*R).toArray());
  }
  return strand(color,points,.045,turns*9,FLESH,.7,5);
}
const soft=(parts:T.BufferGeometry[])=>{
  const m=new T.Mesh(merge(parts),tissue);
  m.castShadow=true;
  return m;
};

export function tendril(i:number){
  const s=i%2?1:-1, far=2.5+.12*Math.sin(i*3.1);
  const parts=[
    strand(dark,[[0,1.02,.7],[.16*s,1.34,1.36],[.2*s,.92,1.92],[.02,.2,2.2],[.2*s,.1,far]],.27,12,FLESH,.5,8),
    strand(flesh,[[.12*s,1.0,.8],[-.1*s,1.45,1.42],[0,1.02,1.93],[.14*s,.3,2.2],[.24*s,.1,far-.06]],.18,12,FLESH,.42),
    strand(flesh,[[-.18*s,.84,.8],[.06,1.1,1.28],[-.12*s,.72,1.74],[-.1*s,.16,2.12]],.13,9),
    strand(gel,[[0,1.28,.9],[.05,1.56,1.44],[-.1,1.04,1.96],[.09,.34,2.26]],.075,10,GEL),
    // A side rail of a bed, held on by loops of flesh, carries the weight.
    rail([.2*s,.16,2.36],[.24*s,1.44,1.76],.05),rail([.24*s,1.44,1.76],[.12*s,1.2,.96],.052),
    rail([.24*s,1.44,1.76],[-.2*s,1.38,1.7],.04),
    ...blisters(.16*s,.42,2.18,.13),...blisters(-.1*s,1.5,1.36,.12),
  ];
  parts.push(wound([.16*s,1.2,1.86],[.1*s,.36,2.2],.25,3,dark),wound([.08*s,1.12,1.0],[.1*s,1.24,1.5],.33,2,flesh));
  for(let j=0;j<4;j++) parts.push(strand(j%2?flesh:dark,[[.1*s,.2,2.2],[.17*(j-1.5),.15,2.42],[(j-1.5)*.3,.03,far+.16+.1*Math.sin(i+j)]],.075,6,FLESH,.3,6));
  return soft(parts);
}

export function claw(range:number){
  const wrist=range-1.25;
  const parts=[
    strand(dark,[[0,1.2,.7],[.17,1.78,1.6],[.22,1.68,2.7],[-.15,.98,wrist-.5],[0,.72,wrist+.35]],.42,20,FLESH,.52,9),
    strand(flesh,[[.2,1.5,.9],[.4,2.06,1.9],[.2,1.86,2.9],[-.24,1.2,wrist-.5],[.2,.8,wrist+.3]],.25,20,FLESH,.5,8),
    strand(flesh,[[-.28,1.26,.8],[-.2,1.72,1.8],[-.06,1.44,2.9],[-.36,.86,wrist-.4],[-.26,.66,wrist+.3]],.21,20,FLESH,.45,8),
    strand(gel,[[-.2,1.6,1],[.02,2.2,1.8],[.26,2.06,2.5],[.02,1.42,3.5],[-.05,.98,wrist]],.105,16,GEL,.6),
    strand(gel,[[.34,1.3,1],[.5,1.7,2],[.33,1.4,3],[.05,.72,wrist]],.07,14,GEL),
    // The long side of the bed is grown into the arm.
    bent([[.42,1.72,1.7],[.46,1.86,2.4],[.2,1.42,3.4],[.1,.94,wrist+.2]],.056,10),
  ];
  // What is left of the headboard: a bent cross bar with its bars wrenched forward into hooks.
  parts.push(bent([[-.66,.6,wrist+.18],[-.28,.86,wrist+.34],[.3,.9,wrist+.34],[.72,.58,wrist+.14]],.075,10));
  for(let i=0;i<5;i++) {
    const x=-.6+i*.3, splay=x*1.45, reach=range-.06-Math.abs(i-2)*.13;
    parts.push(bent([[x,.72+.12*Math.cos(x*2),wrist+.24],[x*1.2,.98-.08*(i%2),wrist+.62],[splay,.74,reach-.24],[splay*1.04,.08,reach]],i%4?.05:.062,9));
  }
  // Flesh wraps the bar and runs some way down the hooks.
  for(let i=0;i<4;i++) parts.push(strand(i%2?flesh:dark,[[-.1+i*.08,.78,wrist],[-.42+i*.28,.95,wrist+.3],[-.52+i*.36,.96,wrist+.62],[-.66+i*.45,.66,wrist+.9]],.13,8,FLESH,.25));
  for(const [x,y,z,r] of [[0,.92,wrist+.3,.2],[-.34,.8,wrist+.2,.15],[.36,.84,wrist+.26,.17],[.2,1.96,2,.17],[-.2,1.4,3.1,.15]] as const) parts.push(...blisters(x,y,z,r));
  parts.push(wound([.14,1.78,1.8],[.1,1.42,3],.42,3,dark),wound([-.08,1.2,wrist-.9],[0,.76,wrist+.1],.36,3,flesh));
  return soft(parts);
}

export function hatch(r:number){
  const parts=[cylinder(0x525453,r*.88,r*.92,.13,0,0,0,28),cylinder(grey,r*.78,r*.78,.045,0,.13,0,28),
    tint(new T.TorusGeometry(r*.84,.052,6,28).rotateX(Math.PI/2).translate(0,.16,0),polished)];
  for(let i=0;i<12;i++){
    const a=i*tau/12;
    parts.push(cylinder(0x353232,.055,.05,.084,0,.15,r*.7,6).rotateY(a));
  }
  for(const s of [-1,1]) parts.push(rod(grey,[s*.24,.1,0],[s*.24,.34,0],.055));
  parts.push(rod(0x3e3430,[-.24,.34,0],[.24,.34,0],.069));
  return mesh(parts,hardware);
}

/** The gel. As a `core` it is the hot heart of her: bright where you look straight in, with red vessels and a dark rim that stay readable however hot it gets. */
export function viscera(core=false){
  const material=new T.MeshPhongMaterial({color:0xb4463f,emissive:0x72181e,specular:0x9a7a74,shininess:80});
  const time={value:0}, heat={value:0};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{time,heat});
    shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; varying vec3 gelP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        gelP=position;
        // Slow swells travel through the gel, so its outline is never still.
        transformed += normal*.035*(sin(position.y*4.+time*1.7+position.x*3.)+sin(position.z*5.-time*1.3));`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gelP; uniform float time, heat;')
      .replace('#include <emissivemap_fragment>',`
        vec3 p=gelP*5.;
        float vein=sin(p.x*1.9+sin(p.z*2.+time)+cos(p.y*2.7-time));
        float cell=cos(p.z*2.1+sin(p.x*1.3+time*.4)+p.y*2.)+vein;
        float seam=1.-smoothstep(.0,.2,abs(cell));
        float light = .5+.5*sin(p.x+p.z+vein+time);
        vec3 toEye=normalize(vViewPosition);
        float facing=saturate(dot(normal,toEye));
        float wet=pow(saturate(dot(reflect(-toEye,normal),normalize(vec3(-.3,.86,.42)))),40.);
        diffuseColor.rgb*=.3+.42*light+.2*seam;
        // Bright where you look straight in, dark red where it turns away.
${core?`
        float bed=1.-smoothstep(.12,.55,abs(cell));
        diffuseColor.rgb*=1.-.55*bed;
        totalEmissiveRadiance*=(.1+.2*light+.46*heat*pow(facing,3.))*(1.-.82*bed);
        totalEmissiveRadiance+=vec3(1.,.4,.22)*heat*pow(facing,7.)*(1.-bed)*.55;
        totalEmissiveRadiance+=vec3(.42,.02,.02)*bed*(.5+.5*heat)*facing;
        totalEmissiveRadiance+=vec3(1.,.72,.64)*wet*.35;`:`
        totalEmissiveRadiance*=.2+.7*light*facing+heat*(.2+.5*facing);
        totalEmissiveRadiance+=vec3(.78,.08,.05)*seam*(.35+.65*light)*(.6+.5*heat);
        totalEmissiveRadiance+=vec3(1.,.72,.64)*wet*.5;`}
      `);
  };
  material.customProgramCacheKey=()=>core?'core':'gel';
  return {material,time,heat};
}

/** The gel in the drum. Its sides bulge and its rim is uneven, for when the plates come off. */
export function jelly(r:number,height:number){
  const g=new T.CylinderGeometry(r*.9,r*.86,height,36,12).translate(0,height/2,0), p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=y/height;
    const bulge=1+.05*Math.sin(3*a+y*2.3)+.045*Math.sin(5*a-y*3.7)-.06*Math.sin(k*Math.PI);
    p.setXYZ(i,x*bulge,y-(k>.99?0:k*.05*Math.sin(4*a)),z*bulge);
  }
  g.computeVertexNormals();
  return g;
}

const lip=0x66645f;
/** The tear down the front plate: rolled steel edges, and gel with hands pressed against it. */
export function rupture(gelled:T.Material){
  const group=new T.Group(), edge:T.BufferGeometry[]=[];
  const wide=(k:number,s:number)=>.05+.3*Math.sin(Math.min(1,k*1.05)*Math.PI)**.8+.05*Math.sin(k*23+s*2);
  for(const s of [-1,1]) for(let i=0;i<15;i++){
    const at=(j:number)=>{ const k=j/15; return {x:s*wide(k,s),y:.42+k*2.3}; };
    const a=at(i), b=at(i+1), curl=.085+.06*Math.sin(i*2.7+s), mid=(a.y+b.y)/2;
    const g=new T.BufferGeometry();
    const inner=[a.x,a.y,.02], next=[b.x,b.y,.02], tip=[(a.x+b.x)/2+s*curl*1.5,mid+.05*Math.sin(i*5),.1+curl], low=[a.x+s*.2,a.y,.03], high=[b.x+s*.2,b.y,.03];
    g.setAttribute('position',new T.BufferAttribute(new Float32Array([inner,next,tip,inner,tip,low,next,high,tip].flat()),3));
    g.computeVertexNormals();
    edge.push(tint(g,i%3?lip:0x3f3c39));
  }
  group.add(mesh(edge,hardware));
  const lumps:T.BufferGeometry[]=[];
  lumps.push(new T.SphereGeometry(1,16,14).scale(.3,1.12,.17).translate(0,1.55,0));
  // Two hands and a face, only as bulges in the gel.
  for(const [x,y,turn,size] of [[-.05,1.98,.25,1],[.06,1.12,-.35,1.1]] as const) {
    const hand:T.BufferGeometry[]=[];
    hand.push(new T.SphereGeometry(1,9,7).scale(.105,.12,.05));
    for(let f=0;f<5;f++) {
      const a=(f-2)*.36, long=f===0||f===4?.11:.16;
      const finger=new T.CapsuleGeometry(.026,long,3,6).translate(0,.13+long/2,0).rotateZ(-a);
      hand.push(finger);
    }
    for(const g of hand) lumps.push(g.scale(size,size,size).rotateZ(turn).translate(x,y,.185));
  }
  for(const [x,y,w,h] of [[0,1.6,.13,.03],[0,1.545,.03,.055],[-.055,1.555,.04,.02],[.055,1.555,.04,.02],[0,1.47,.06,.02]] as const)
    lumps.push(new T.SphereGeometry(1,8,6).scale(w,h,.04).translate(x,y,.185));
  for(const g of lumps) g.deleteAttribute('uv');
  const bulge=new T.Mesh(merge(lumps.map(g=>g.index?g.toNonIndexed():g)),gelled);
  group.add(bulge);
  return group;
}

/** What has run out of her: a dark wet gel slick that fades smoothly into the floor. */
export function spill(){
  const g=new T.SphereGeometry(1,56,12,0,tau,0,Math.PI*.5), p=g.attributes.position;
  const edge=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=p.getZ(i), a=Math.atan2(z,x);
    edge[i]=Math.hypot(x,z);
    const r=1+.07*Math.sin(3*a+1)+.06*Math.sin(5*a)+.045*Math.sin(11*a+2);
    p.setX(i,x*r); p.setZ(i,z*r);
  }
  g.setAttribute('edge',new T.BufferAttribute(edge,1));
  g.computeVertexNormals();
  const m=new T.MeshPhongMaterial({color:0x361014,emissive:0x140304,specular:0x381416,shininess:24,transparent:true,depthWrite:false});
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float edge; varying vec2 slick; varying float vEdge;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nslick=position.xz; vEdge=edge;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec2 slick; varying float vEdge;')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec2 w=slick*9.; float r=vEdge;
        float swirl=sin(w.x+1.7*sin(w.y*.8)+r*9.)+cos(w.y*1.3-1.4*sin(w.x*.9));
        normal=normalize(normal+.12*vec3(cos(w.x+1.7*sin(w.y*.8)+r*9.),sin(w.y*1.3),0.));`)
      .replace('#include <emissivemap_fragment>',`
        diffuseColor.rgb*=.58+.22*swirl;
        diffuseColor.a*=1.-smoothstep(.45,1.,r);
        totalEmissiveRadiance+=vec3(.34,.035,.025)*(1.-smoothstep(.0,.16,abs(swirl)))*(1.-smoothstep(.45,.92,r));`);
  };
  const out=new T.Mesh(g,m);
  out.position.y=.015;
  return out;
}

/** Ropes of gel across the three gaps once the drum has come apart. */
export function webs(r:number){
  const parts:T.BufferGeometry[]=[];
  for(let gap=0;gap<3;gap++){
    const middle=Math.PI/3+gap*tau/3;
    for(let i=0;i<6;i++){
      const y=.55+i*.4, half=.42+.09*Math.sin(i*3+gap), sag=.12+.08*Math.sin(i*2.1);
      const on=(a:number,d:number,h:number):Point=>[Math.sin(middle+a)*d,h,Math.cos(middle+a)*d];
      parts.push(strand(i%3===1?flesh:gel,[on(-half,r+.2,y+.12),on(-half*.4,r+.12,y-sag),on(half*.4,r+.12,y-sag*1.1),on(half,r+.2,y+.16*Math.sin(i+gap))],.055+.02*(i%2),10,i%3===1?FLESH:GEL,.9,6));
      if(i%2) parts.push(strand(gel,[on(0,r*.8,y+.2),on(.05,r+.1,y-.1),on(0,r+.16,y-.5)],.05,6,GEL,.2,6));
    }
  }
  return soft(parts);
}

export function pipes(r:number){
  const parts=[];
  for(const s of [-1,1]){
    const x=s*(r+.28);
    parts.push(rod(grey,[s*r*.88,2.4,.04],[x,2.4,.04],.107,9),
      rod(grey,[x,2.42,.04],[x,1.19,.04],.105,9),
      rod(steelEdge,[x,1.27,.04],[x,1.07,.04],.136,9),
      rod(0x252223,[x,1.07,.04],[x,1.05,.04],.086,9));
    for(let i=0;i<3;i++) parts.push(cylinder(0x49413d,.13,.13,.06,x,1.5+.37*i,.04,10));
    parts.push(cylinder(grey,.047,.047,.48,x,2.4,.04),
      tint(new T.TorusGeometry(.19,.035,5,12).rotateX(Math.PI/2).translate(x,2.87,.04),0x933b2e),
      rod(0xa84c37,[x-.19,2.87,.04],[x+.19,2.87,.04],.025));
  }
  parts.push(tint(tube([-.69,2.23,1.01],[-.69,2.23,1.28],.23,.23,18),0x424140),
    tint(tube([-.69,2.23,1.28],[-.69,2.23,1.3],.185,.185,18),0xe5d9ba));
  for(let i=-4;i<=4;i++){
    const a=i*.38;
    parts.push(rod(i>2?0xa13123:0x292520,[-.69+.13*Math.sin(a),2.23+.13*Math.cos(a),1.314],[-.69+.165*Math.sin(a),2.23+.165*Math.cos(a),1.314],.012,4));
  }
  return mesh(parts,hardware);
}

export function colony(root:boolean){
  // Irregular creeping wet gel mat hugging the ground (no flat circular disc).
  const matGeo=new T.SphereGeometry(1,36,10,0,tau,0,Math.PI*.5), mp=matGeo.attributes.position;
  for(let i=0;i<mp.count;i++){
    const x=mp.getX(i), y=mp.getY(i), z=mp.getZ(i), a=Math.atan2(z,x);
    const spread=.95+.11*Math.sin(3*a+.4)+.07*Math.cos(5*a-1)+.04*Math.sin(7*a);
    const ripple=1+.2*Math.sin(x*4.8+z*3.9)*Math.cos(z*4.3-x*3.1);
    mp.setXYZ(i,x*spread,Math.max(.004,y*.11*ripple),z*spread);
  }
  matGeo.computeVertexNormals();
  const matColor=root?0x38231e:0x361518;
  const sacColor=root?0x5e2a25:0x601e22;
  const bedRail=(a:Point,b:Point,r:number)=>dyed(tube(a,b,r,r,8),0x8f948f,METAL);
  const bedBent=(points:Point[],r:number,n=8)=>
    dyed(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),n,r,7),0x8f948f,METAL);
  const parts:T.BufferGeometry[]=[dyed(matGeo,matColor,GEL)];
  // Ground-hugging organic gel veins extending smoothly into the floor.
  for(let i=0;i<8;i++){
    const a=i*tau/8+.2*Math.sin(i*3.1), reach=.84+.09*Math.sin(i*2.3);
    const s=Math.sin(a), c=Math.cos(a);
    parts.push(strand(i%2?matColor:0x4a1d20,[[c*.38,.04,s*.38],[c*.66,.024,s*.66],[c*reach,.008,s*reach]],.06,7,GEL,.24,6));
  }
  // Three low, broad organic pulsing gel mounds tucked under tangled sinew.
  for(let i=0;i<3;i++){
    const a=i*tau/3+.35, wide=1+.08*Math.sin(i*2.1), tall=.88+.12*Math.sin(i*2.7);
    const put=(g:T.BufferGeometry)=>parts.push(g.rotateY(a));
    const sac=new T.SphereGeometry(1,16,10), sp=sac.attributes.position;
    for(let k=0;k<sp.count;k++){
      const vx=sp.getX(k), vy=sp.getY(k), vz=sp.getZ(k);
      const bump=1+.1*Math.sin(vx*4.0+i)+.08*Math.cos(vy*3.6-vz*3.2);
      sp.setXYZ(k,vx*.32*wide*bump,Math.max(.02,(vy*.20*tall+.14*tall)*bump),vz*.30*wide*bump+.32);
    }
    sac.computeVertexNormals();
    put(dyed(sac,sacColor,GEL));
    // Tightly hugging dark sinew webbing draped flush over each mound.
    for(let j=0;j<4;j++){
      const b=j*tau/4+i*.7, r0=.33*wide;
      put(strand(j%2?matColor:0x542225,[
        [Math.cos(b)*r0,.02,.32+Math.sin(b)*r0],
        [Math.cos(b+.25)*r0*.76,.19*tall,.32+Math.sin(b+.25)*r0*.76],
        [Math.cos(b+.55)*r0*.18,.31*tall,.32+Math.sin(b+.55)*r0*.18],
      ],.034,7,FLESH,.4,6));
    }
  }
  // Mangled hospital bed frame: pale chipped-steel side rails, crooked footboard, slats, bent IV pole & tubes.
  parts.push(
    bedBent([[-.78,.06,-.38],[-.1,.11,-.32],[.72,.07,-.22]],.036,8),
    bedBent([[-.66,.05,.46],[.08,.09,.48],[.74,.04,.32]],.036,8),
    bedRail([-.48,.07,-.35],[-.4,.08,.45],.024),
    bedRail([.04,.1,-.3],[.1,.09,.46],.024),
    bedRail([.48,.07,-.26],[.44,.06,.38],.024),
    // Crooked tubular hospital bed footboard rising through the gel mat
    bedBent([[-.5,.07,-.26],[-.44,.44,-.18],[-.36,.66,-.08]],.036,8),
    bedBent([[.4,.06,-.32],[.46,.38,-.2],[.48,.58,-.08]],.036,8),
    bedBent([[-.36,.64,-.08],[.06,.62,-.11],[.48,.56,-.08]],.034,8),
    bedRail([-.15,.12,-.22],[-.11,.62,-.1],.021),
    bedRail([.18,.12,-.25],[.2,.59,-.1],.021),
    // Bent IV drip pole and draped gel-filled tubes
    bedBent([[.48,.08,.12],[.58,.44,.04],[.66,.74,-.06]],.02,8),
    strand(sacColor,[[.64,.7,-.05],[.46,.42,.18],[.22,.2,.34],[.02,.05,.56]],.022,9,GEL,.75,6),
    strand(matColor,[[-.36,.62,-.08],[-.16,.36,.12],[-.02,.15,.28],[.12,.04,.46]],.028,8,FLESH,.55,6),
  );
  return soft(parts);
}
