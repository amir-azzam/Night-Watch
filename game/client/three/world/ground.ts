import * as T from 'three';
import type { MapDef } from '../../../shared/data/map';
import type { Lamp } from './model';

/** Project static meshes into rainwater once per map. With the fixed south-facing camera, every
 * metre above the street projects cot(pitch) metres south in its mirror image. */
export function reflection(renderer: T.WebGLRenderer, meshes: T.Mesh[], pitch: number) {
  const target = new T.WebGLRenderTarget(1536,1536);
  const scene = new T.Scene();
  const material = new T.ShaderMaterial({
    vertexColors:true, side:T.DoubleSide,
    uniforms: { slope:{value:1/Math.tan(pitch)} },
    vertexShader:`
      uniform float slope;
      attribute float surface;
      varying vec3 tint;
      varying float type;
      void main(){
        type=surface;
        tint=color;
        gl_Position=vec4((position.x-24.)/32., (24.-position.z-slope*position.y)/32., position.y/9., 1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float type;
      void main(){
        if(type>29.5 && type<33.5 || type>37.5) discard;
        gl_FragColor=vec4(type==10. ? tint : type==34. || type==35. ? tint*.29 : tint*.092,1.);
      }`,
  });
  for(const mesh of meshes) {
    const image=new T.Mesh(mesh.geometry,material);
    image.frustumCulled=false;
    scene.add(image);
  }
  const previous = renderer.getRenderTarget();
  const color = renderer.getClearColor(new T.Color()), alpha=renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000,0);
  renderer.render(scene,new T.Camera());
  renderer.setClearColor(color,alpha);
  renderer.setRenderTarget(previous);
  material.dispose();
  return target;
}

type Footprint = { x: number; z: number; w: number; d: number };

/** Contact shadows, diffuse spill and reflected lights are stationary, even when the camera moves. */
export function lightField(lights: Lamp[], footprints: Footprint[], reflected?: T.WebGLRenderTarget) {
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1536;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(24,24);
    ctx.translate(8,8);
    return ctx;
  };
  const field = make(), mirror = make();
  field.fillStyle = '#808080';
  field.fillRect(-8,-8,64,64);
  for (const {x,z,w,d} of footprints) {
    field.shadowColor = '#000';
    field.shadowBlur = 10;
    field.fillStyle = '#151414';
    field.fillRect(x-w/2,z-d/2,w,d);
  }
  field.shadowBlur = 0;
  function pool(ctx: CanvasRenderingContext2D, x: number, z: number, w: number, d: number, color: number, intensity: number) {
    ctx.save();
    ctx.translate(x,z);
    ctx.scale(w,d);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = intensity;
    const gradient = ctx.createRadialGradient(0,0,0,0,0,1);
    const hex = '#'+color.toString(16).padStart(6,'0');
    gradient.addColorStop(0,hex);
    gradient.addColorStop(.46,hex+'60');
    gradient.addColorStop(1,hex+'00');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  for (const p of lights) {
    pool(field,p.x,p.z+.16,p.size*1.64,p.size*1.33,p.color,.68);
    if (reflected) {
      pool(mirror,p.x,p.z+.68*p.y,.48*p.size,1.34*p.size,p.color,.36);
      pool(mirror,p.x,p.z+.68*p.y,.098*p.size,1.04*p.size,p.color,.83);
    }
  }
  const textures = [field,mirror].map(ctx => {
    const t = new T.CanvasTexture(ctx.canvas);
    t.flipY = false;
    return t;
  });
  return { field:textures[0], mirror:textures[1], image:reflected?.texture,
    dispose(){ textures.forEach(t=>t.dispose()); reflected?.dispose(); } };
}

export function pavement(map: MapDef, texture: T.Texture, url: string, decal: boolean, light: ReturnType<typeof lightField>) {
  const wet = !!light.image && /asphalt|stained_concrete|pale_paving|sidewalk/.test(url);
  const rough = /gravel|mud|dirt|field|dead_lawn|grass|cinder/.test(url);
  const meadow = map.id === 'farm';
  const camp = map.id === 'camp';
  const softer = rough && !/grass/.test(url);
  const pit = map.id === 'railyard';
  const mat = new T.MeshStandardMaterial({ map:texture, transparent:decal, depthWrite:!decal, roughness:wet?.55:.94 });
  if (decal) {
    mat.opacity = /puddle|rations|oil|spill|leaves|straw|newsprint/.test(url) ? .42 :
      /crossing|tracks|manhole|bay_lines/.test(url) ? .62 : .93;
    if (!pit) return mat;
  }
  if (softer) mat.transparent=true;
  mat.customProgramCacheKey=()=>`pavement-${wet}-${softer}-${pit}-${decal}-${meadow}-${camp}-${url.includes("field")}`;
  mat.onBeforeCompile = s=>{
    s.uniforms.bounce = {value:light.image};
    s.uniforms.spill = {value:light.field};
    s.uniforms.mirror = {value:light.mirror};
    s.vertexShader = 'varying vec2 wp; attribute vec4 border; varying vec4 edgeUV;\n'+s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      wp = position.xz;
      edgeUV = border;
    `);
    s.fragmentShader = `
      varying vec2 wp; varying vec4 edgeUV;
      uniform sampler2D spill, mirror, bounce;
      float hash2(vec2 q) {
        vec3 p=fract(q.xyx*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float noise2(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);
      }
    ` + s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      ${pit ? 'if(length(wp - vec2(13.5,35.)) < 3.265) discard;' : ''}
      float patchy = noise2(wp*1.6)*.55+noise2(wp*4.17)*.25+noise2(wp*.52)*.2;
      float fine = hash2(floor(wp*120.));
      ${softer ? `
        vec2 edge = edgeUV.zw-abs(edgeUV.xy);
        float span = min(edge.x,edge.y);
        float crumbled = span + (patchy-.51)*1.7 + (fine-.5)*.194;
        diffuseColor.a *= smoothstep(.009,.864,crumbled);
        if (diffuseColor.a < .015) discard;
      ` : ''}
      vec2 uvLight=(wp+8.)/64.;
      vec3 baked=texture2D(spill,uvLight).rgb;
      diffuseColor.rgb *= (.81+.41*patchy) * min(vec3(1.),baked*2.);
      vec3 pool=max(vec3(0.),baked-.502);
      totalEmissiveRadiance += pool*pool*(diffuseColor.rgb*9.+.133);
      ${meadow ? `
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.32,.54,.14))),.36)*vec3(1.16,1.21,1.31);
        totalEmissiveRadiance += vec3(.023,.027,.031)*(.52+patchy);
      ` : ''}
      ${camp ? 'diffuseColor.rgb*=vec3(1.89,1.89,1.92);' : ''}
      ${pit ? 'diffuseColor.rgb*=vec3(1.52,1.73,2.01);' : ''}
      ${url.includes('field') ? 'diffuseColor.rgb *= .9+.179*cos((wp.x+sin(wp.y*.45)*.042)*14.);' : ''}
      ${camp || meadow ? `
        float path = ${camp ? '23.76+1.18*sin(wp.y*.46)-.31*cos(wp.y*.94)' : '6.73+1.04*sin(wp.y*.65)-.67*cos(wp.y*.28)'};
        float offset=abs(wp.x-path);
        float rut=abs(offset-.446)+(.53-patchy)*.162;
        float tread=smoothstep(.089,.136,abs(fract(wp.y*8.+offset*3.)-.5));
        float verge=1.-smoothstep(.49,1.09,offset+(.56-patchy)*.67);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.169,.138,.116)*(.39+fine*.36+patchy*.48),verge*.46);
        diffuseColor.rgb*=1.-(.25+.292*tread)*(1.-smoothstep(.029,.131,rut));
        totalEmissiveRadiance+=vec3(.035,.047,.056)*smoothstep(.589,.742,patchy+.051*fine)*verge*(.31+.66*fine);
      ` : ''}
      ${wet ? `
        float coat = smoothstep(.354,.727,patchy+.022*fine);
        float ripple=(noise2(wp*vec2(14.,92.))-.5)*.165 + (fine-.5)*.083;
        vec3 reflected=texture2D(mirror,uvLight+vec2(ripple,.6*ripple)/64.).rgb;
        vec2 reflectedUV = vec2(uvLight.x,1.-uvLight.y) + vec2(ripple,.61*ripple)/64.;
        vec4 image = texture2D(bounce,reflectedUV);
        totalEmissiveRadiance += image.rgb*(.037+.217*coat) + pow(reflected,vec3(2.1))*(.035+coat*.32)*(.62+.64*fine);
        totalEmissiveRadiance += vec3(.016,.022,.034)*coat*(.52+fine*.48)*(1.-image.a*.76);
        diffuseColor.rgb *= 1.-coat*.32;
      ` : ''}
    `);
  };
  return mat;
}
