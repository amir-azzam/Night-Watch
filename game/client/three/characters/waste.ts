import * as T from 'three';
import { ball, box, cylinder, mesh, rod, tint } from '../shapes';
import { tube, type Point } from './rig';

const dark=0x5a2b2e, flesh=0xa85a55, gel=0xc9736b, grey=0x777774, polished=0xb5b5aa;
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
const tissue=new T.MeshPhongMaterial({vertexColors:true,specular:0xa28886,shininess:36});
tissue.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 fleshP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nfleshP=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 fleshP;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 p=fleshP*12.;
      float line = sin(p.x*1.3+p.y*2.1+sin(p.z*1.45)+cos(p.z+p.x));
      float cord = smoothstep(.83,.99,abs(line));
      diffuseColor.rgb *= .71+.22*sin(p.y*1.4-p.z*1.5)+.17*line;
      diffuseColor.rgb += vec3(.18,.021,.012)*cord;`);
};
function strand(color:number,points:Point[],r:number,n=9){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const g=new T.TubeGeometry(curve,n,r,6);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const k=Math.floor(i/7)/n;
    const axis=curve.getPointAt(k);
    const v=new T.Vector3().fromBufferAttribute(p,i).sub(axis);
    v.multiplyScalar((1.02-.29*k+.14*Math.cos(k*14+i%7))*(1-.86*Math.pow(k,10))).add(axis);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  g.computeVertexNormals();
  return tint(g,color);
}

export function tendril(i:number){
  const s=i%2?1:-1;
  const parts=[
    strand(dark,[[0,1,.82],[.14*s,1.22,1.42],[.18*s,.86,1.89],[0,.16,2.23],[.27*s,.09,2.59]],.21),
    strand(flesh,[[.07,.88,.8],[-.12*s,1.28,1.45],[0,.95,1.9],[.12,.21,2.17],[.27*s,.08,2.52]],.145),
    strand(gel,[[0,1.22,.98],[.04,1.42,1.47],[-.12,.92,1.92],[.1,.25,2.29]],.063),
    rod(grey,[.16,.23,2.39],[.16,1.31,1.78],.043),rod(polished,[.16,1.31,1.78],[.1,1.06,1.1],.046),
    ball(flesh,.18,.06,.18,2.22,1),
  ];
  for(let j=0;j<3;j++) parts.push(strand(j===1?flesh:dark,[[0,.23,2.14],[.12*(j-1),.09,2.38],[(j-1)*.29,.045,2.65+.09*Math.sin(i+j)]],.057,5));
  return mesh(parts,tissue);
}

export function claw(range:number){
  const end=range-.97;
  const parts=[
    strand(dark,[[0,1.28,.86],[.17,1.66,1.69],[.22,1.54,2.7],[-.17,.6,4.3],[0,.38,end+.23]],.33,18),
    strand(flesh,[[.14,1.52,1],[.37,1.89,2],[.19,1.64,2.9],[-.23,.86,4.21],[.37,.33,end+.49]],.21,18),
    strand(gel,[[-.23,1.53,1],[-.01,2,1.8],[.27,1.84,2.5],[.06,1.21,3.47],[-.09,.58,end]],.093,14),
    strand(0x753637,[[.28,1.4,.9],[.42,1.53,2.72],[.01,1.09,3.32],[-.2,.39,end],[-.56,.25,range]],.12,14),
    rod(grey,[.3,1.66,2.51],[.09,.33,end],.057),
  ];
  for(const s of [-1,1]){
    parts.push(rod(grey,[s*.54,.22,end],[s*.54,.22,range-.08],.068,8),
      rod(polished,[s*.54,.22,range-.08],[s*.47,.91,range],.071,8),
      rod(grey,[s*.47,.91,range],[s*.38,1.04,range-.24],.054,7),
      strand(flesh,[[0,.44,end-.3],[s*.5,.3,end],[s*.58,.18,end+.38],[s*.35,.21,end+.64]],.105));
  }
  for(let i=0;i<5;i++)parts.push(rod(i%2?grey:polished,[-.55,.22,end+i*.218],[.55,.22,end+i*.218],.038,6));
  return mesh(parts,tissue);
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

export function viscera(){
  const material=new T.MeshPhongMaterial({color:0xc9736b,emissive:0x72181e,specular:0xffcac0,shininess:54});
  const time={value:0}, heat={value:0};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{time,heat});
    shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gelP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ngelP=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gelP; uniform float time, heat;')
      .replace('#include <emissivemap_fragment>',`
        vec3 p=gelP*5.;
        float vein=sin(p.x*1.9+sin(p.z*2.+time)+cos(p.y*2.7-time));
        float cell=cos(p.z*2.1+sin(p.x*1.3+time*.4)+p.y*2.)+vein;
        float seam=1.-smoothstep(.0,.24,abs(cell));
        float light = .5+.5*sin(p.x+p.z+vein+time);
        diffuseColor.rgb*=.52+.55*light+.29*seam;
        totalEmissiveRadiance*=.24+.8*light+seam*.72+heat;
        totalEmissiveRadiance+=vec3(.73,.10,.075)*seam*light;
      `);
  };
  return {material,time,heat};
}

export function rupture(){
  const strands=[];
  for(let i=-2;i<=2;i++){
    const x=i*.09;
    strands.push(strand(i%2?dark:flesh,[[x,.4,0],[x-.1,.89,.08],[x*1.65,1.36,.16],[x+.13,1.94,.14],[x,2.74,0]],.104));
  }
  for(let i=0;i<2;i++){
    const y=.95+i*.96, x=i?.05:-.13;
    strands.push(ball(gel,.18,x,y,.24,1));
    for(let j=-2;j<=2;j++) strands.push(rod(gel,[x+j*.052,y+.04,.32],[x+j*.096,y+.32-.043*Math.abs(j),.34],.034));
  }
  return mesh(strands,tissue);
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
  const parts=[cylinder(root?0x493029:dark,.6,.86,.095,0,0,0,15)];
  for(let i=0;i<3;i++){
    const a=i*tau/3;
    parts.push(tint(new T.SphereGeometry(.31,10,7).scale(1,1.3,1).translate(0,.25,.35).rotateY(a),i===1?gel:flesh));
    for(let j=0;j<4;j++) parts.push(strand(j%2?dark:flesh,[[0,.17,.02],[.15,.34,.37],[.18,.11,.65],[.03,.043,.9+.1*Math.sin(i+j)]],.055,6).rotateY(a+j*.48));
    parts.push(rod(grey,[0,.18,.28],[.1,.6,.47],.028).rotateY(a));
  }
  return mesh(parts,tissue);
}
