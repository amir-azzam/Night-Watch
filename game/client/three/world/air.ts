import * as T from 'three';
import type { MapId } from '../../../shared/data/map';
import { noise } from './model';

/** Thin, wind-driven bands near the ground, plus a few specks catching the light. */
export function air(id: MapId) {
  const farm=id==='farm', dry=id==='camp'||id==='railyard';
  const color = new T.Color(farm?0xc3d2d4:dry?0xf4c797:0x96baca);
  const mist = farm?90:dry?30:24;
  const count = mist+(dry?370:142);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  geometry.instanceCount=count;
  const seed:number[]=[];
  for(let i=0;i<count;i++) seed.push(noise(23*i+1),noise(37*i+2),noise(81*i+3),i<mist?1:0);
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(seed),4));
  const uniforms = { time:{value:0}, hue:{value:color}, density:{value:farm?.11:dry?.035:.03} };
  const material = new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      uniform float time;
      attribute vec4 seed;
      varying vec2 q;
      varying float alpha;
      void main(){
        float t=time*(.12+.092*seed.z);
        float x=mod(seed.x*60.+t,60.)-6.;
        float z=seed.y*54.-3.+sin(seed.z*50.+t*.6)*.5;
        float y=mix(.5+seed.z*2.+sin(t+seed.x*41.)*.34,.21+seed.z*.67,seed.w);
        vec4 p=modelViewMatrix*vec4(x,y,z,1.);
        vec2 size=mix(vec2(.012+.009*seed.z),vec2(3.6+4.4*seed.z,.7+1.1*seed.z),seed.w);
        p.xy+=position.xy*size;
        gl_Position=projectionMatrix*p;
        q=position.xy;
        alpha=mix(.43+.25*sin(t*5.+seed.y*59.),-1.,seed.w);
      }`,
    fragmentShader:`
      uniform vec3 hue;
      uniform float density, time;
      varying vec2 q;
      varying float alpha;
      void main(){
        vec2 p=q;
        if(alpha<0.) p.y+=.23*sin(p.x*5.+time*.19)+.08*sin(p.x*12.+time*.28);
        float intensity=pow(max(0.,1.-dot(p,p)),2.);
        if(alpha<0.) intensity*=.55+.45*sin(p.x*3.1+p.y*4.+time*.13)*sin(p.x*7.3-p.y*3.+time*.09);
        gl_FragColor=vec4(hue,intensity*(alpha<0.?density:alpha));
      }`,
  });
  const mesh = new T.Mesh(geometry,material);
  mesh.renderOrder=-6;
  mesh.frustumCulled=false;
  mesh.userData.own=true;
  mesh.onBeforeRender=()=>{uniforms.time.value=performance.now()*.001;};
  return mesh;
}
