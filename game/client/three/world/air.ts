import * as T from 'three';
import type { MapId } from '../../../shared/data/map';
import { type Lamp, noise } from './model';

const rainy = (id: MapId) => id === 'city' || id === 'hospital';

/** What falls: a drizzle over the two wet maps, and dead leaves on the wind everywhere. One draw call. */
function falling(id: MapId) {
  const drops = rainy(id) ? 1500 : 0, leaves = id === 'farm' ? 60 : id === 'hospital' ? 70 : 130, count = drops + leaves;
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = count;
  g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => [noise(i * 13 + 1), noise(i * 29 + 2), noise(i * 71 + 3), i < drops ? 1 : 0]).flat()), 4));
  const uniforms = { time: { value: 0 }, leaf: { value: new T.Color(id === 'farm' ? 0x7a4a30 : 0xa87434) } };
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms,
    vertexShader: `
      uniform float time;
      attribute vec4 seed;
      varying vec2 q;
      varying float rain, shade;
      void main() {
        q = position.xy;
        rain = seed.w;
        shade = .6 + .7 * seed.z;
        if (rain > .5) {
          float y = 5. - mod(seed.z * 5. + time * (8. + seed.x * 2.), 5.);
          vec4 p = modelViewMatrix * vec4(seed.x * 56. - 4. + y * .07, y, seed.y * 58. - 4., 1.);
          p.xy += position.xy * vec2(.0065, .17) + vec2(position.y * .012, 0.);
          gl_Position = projectionMatrix * p;
        } else {
          float t = time * (.32 + .16 * seed.z) + seed.z * 60., y = 4.2 - mod(t, 4.2);
          vec3 at = vec3(mod(seed.x * 60. + time * .5, 60.) - 6. + sin(t * 2.3 + seed.y * 9.) * .5, y, seed.y * 58. - 5. + cos(t * 1.7) * .3);
          float a = t * 2.1 + seed.x * 6., b = t * 3.3;
          vec3 side = vec3(cos(a), 0., sin(a)), top = vec3(-sin(a) * cos(b), sin(b), cos(a) * cos(b));
          at += (side * position.x * .055 + top * position.y * .075) * (.8 + seed.z * .5) * smoothstep(0., .25, y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
        }
      }`,
    fragmentShader: `
      uniform vec3 leaf;
      varying vec2 q;
      varying float rain, shade;
      void main() {
        if (rain > .5) gl_FragColor = vec4(.62, .68, .76, .17 * (1. - abs(q.x)) * (1. - q.y * q.y));
        else {
          if (abs(q.x) > (1. - q.y * q.y) * (.75 + .25 * sin(q.y * 14.))) discard;
          gl_FragColor = vec4(leaf * shade * (abs(q.x) < .08 ? .7 : 1.) * .62, 1.);
        }
      }`,
  });
  const mesh = new T.Mesh(g, material);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  mesh.userData.own = true;
  mesh.onBeforeRender = () => { uniforms.time.value = performance.now() * 0.001; };
  return mesh;
}

/** Thin, wind-driven bands near the ground, a few specks catching the light, and what falls. */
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
  return new T.Group().add(mesh, falling(id));
}

/** Every plume of a map in one draw call: puffs that swell, thin out and lean east with the wind. */
export function plumes(vents: Lamp[]) {
  const puffs = 14, count = vents.length * puffs;
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = count;
  const each = (width: number, of: (v: Lamp, i: number, k: number) => number[]) => new T.InstancedBufferAttribute(new Float32Array(vents.flatMap((v, k) => Array.from({ length: puffs }, (_, i) => of(v, i, k)).flat())), width);
  g.setAttribute('from', each(4, (v) => [v.x, v.y, v.z, v.size]));
  g.setAttribute('hue', each(3, (v) => new T.Color(v.color).toArray()));
  g.setAttribute('seed', each(2, (_, i, k) => [i / puffs + noise(k * 7 + 1), noise(i * 11 + k * 5)]));
  const uniforms = { time: { value: 0 } };
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      uniform float time;
      attribute vec4 from;
      attribute vec3 hue;
      attribute vec2 seed;
      varying vec2 q;
      varying vec4 tone;
      varying float turn;
      void main() {
        float t = fract(time * .15 + seed.x), size = from.w;
        vec3 at = from.xyz + size * vec3(t * t * 1.15 + sin(time * .8 + seed.x * 6.3 + t * 5.) * .09 * t, t * (1.9 - .5 * t), (seed.y - .5) * .3 * t);
        vec4 p = modelViewMatrix * vec4(at, 1.);
        p.xy += position.xy * size * (.09 + .5 * t) * (.8 + .4 * seed.y);
        gl_Position = projectionMatrix * p;
        q = position.xy;
        turn = seed.y * 40. + t * 2.;
        tone = vec4(hue, .85 * smoothstep(0., .07, t) * pow(1. - t, 1.4));
      }`,
    fragmentShader: `
      varying vec2 q;
      varying vec4 tone;
      varying float turn;
      void main() {
        vec2 p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
        float curl = sin(p.x * 3.7 + 1.9 * sin(p.y * 2.9)) * sin(p.y * 4.3 + 1.6 * sin(p.x * 3.1));
        float body = max(0., 1. - dot(q, q) * (1.1 - .3 * curl));
        gl_FragColor = vec4(tone.rgb * (.8 + .22 * curl + .2 * q.y), tone.a * body * body * (.8 + .4 * curl));
      }`,
  }));
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  mesh.userData.own = true;
  mesh.onBeforeRender = () => { uniforms.time.value = performance.now() * 0.001; };
  return mesh;
}
