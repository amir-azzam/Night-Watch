import * as T from 'three';
import { Finish as F, type Lamp, type Model } from './model';

const labels = [
  ['Varrow General','#174933','#d1d8c9'], ['6','#f1ddba','#514531'], ['9','#ffb549','#131618'],
  ['LINE  NINE','#eee3c4','#244648'], ['HASK','#ead8ae','#712e23'], ['WARD  3','#eddabc','#395857'],
  ['LAUNDRY','#deeee2','#295449'], ['9  •  VARROW','#f3bd6b','#141c1d'], ['COLD  STORE','#ded8be','#626969'],
  ['09','#e3d3b3','#82412d'], ['DANGER','#d8b05e','#282723'], ['1924','#f3d5a3','#47362c'],
  ['FREIGHT','#d8c6a8','#4e4740'], ['GATE','#decfa7','#554f40'], ['PHARMACY','#dcd9c3','#365e52'],
  ['GENERAL STORE','#f6e4c3','#653f32'],
];

export function sign(m: Model, id: number, w: number, h: number, x: number, y: number, z: number) {
  m.quad(0xffffff, [x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z], F.Sign, id);
}

function lettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  labels.forEach(([text,ink,base], i) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, i*128, 1024, 128);
    ctx.fillStyle = ink;
    ctx.font = 'bold 108px sans-serif';
    ctx.save();
    ctx.translate(512, i*128+68);
    ctx.scale(Math.min(984/ctx.measureText(text).width, text.length < 3 ? 9 : 2.6), 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  });
  const t = new T.CanvasTexture(canvas);
  t.flipY = false;
  return t;
}

const varyings = `
  varying vec3 vPos;
  varying vec2 vTile;
  varying float vType;
  varying float vFade;
`;

const leaf = `
  if (vType > 29.5 && vType < 33.5) {
    float cell = floor(vType+.5) - 30.;
    vec2 p = vec2(mod(cell, 2.), floor(cell * .5)) + vec2(vTile.x, 1.-vTile.y);
    vec4 frond = texture2D(foliage, p * .5);
    if (frond.a < .35) discard;
`;

function start(shader: T.WebGLProgramParametersWithUniforms, foliage: T.Texture, wind: {value:number}) {
  shader.uniforms.wind=wind;
  shader.uniforms.foliage = { value: foliage };
  shader.vertexShader = 'uniform float wind; attribute float surface, fade;\n' + varyings + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    if (surface >= 30. && surface < 34.) {
      float weight = surface == 31. ? 1.-uv.y : uv.y;
      transformed.x += weight * (.017*sin(wind*1.47+position.z)+.009*cos(wind*2.1+position.x*2.2));
    }
    vPos = position;
    vTile = uv;
    vType = surface;
    vFade = fade;`);
  shader.fragmentShader = 'uniform sampler2D foliage;\n' + varyings + shader.fragmentShader;
}

export function materials() {
  const wind = {value:0};
  const loader = new T.TextureLoader();
  const atlas = loader.load('art/maps/surfaces.webp'), foliage = loader.load('art/maps/foliage.webp');
  atlas.flipY = foliage.flipY = false;
  atlas.anisotropy = 4;
  const details=loader.load('art/maps/details.webp');
  details.flipY=false;
  details.anisotropy=4;
  const signs = lettering();
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  depth.onBeforeCompile = (s) => {
    start(s, foliage, wind);
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (vType>31.5 && vType<32.5 || vType>37.5) discard;' + leaf + '}');
  };
  const finish = (ghost: boolean) => {
    const material = new T.MeshStandardMaterial({
      vertexColors: true, side: ghost ? T.FrontSide : T.DoubleSide, transparent: ghost, depthWrite: !ghost, forceSinglePass: true,
    });
    material.customProgramCacheKey = () => 'world-' + ghost;
    material.onBeforeCompile = (s) => {
      start(s, foliage, wind);
      s.uniforms.atlas = { value: atlas };
      s.uniforms.details = {value:details};
      s.uniforms.signs = { value: signs };
      s.fragmentShader = 'uniform sampler2D atlas, signs, details;\n' + s.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          float f = floor(vType+.5);
          if(f==38. && vFade<.01) discard;
          bool cut = vFade > .001 && vPos.y > .235;
          if (${ghost ? '!cut' : 'cut'}) discard;
          diffuseColor.a = 1. - .903*vFade;
          float slot = min(f,8.);
          vec2 coord = vec2(mod(slot,3.),floor(slot/3.));
          vec2 uvFace = vec2(vTile.x,1.-vTile.y);
          vec3 tile = texture2D(atlas, (coord + .018 + .964*uvFace)/3.).rgb;
          float grain = dot(tile,vec3(.27,.57,.16));
          float wear = 1.-smoothstep(.0,.024,min(min(vTile.x,vTile.y),min(1.-vTile.x,1.-vTile.y)));
          float wet = 0.;
          float metal = 0.;
          vec3 glow = vec3(0.);
          ${leaf}
            diffuseColor.rgb *= pow(frond.rgb, vec3(1.83)) * 1.45;
            glow = diffuseColor.rgb * .082;
          } else if (f == 38.) {
            diffuseColor.rgb *= .28+.61*grain;
            glow=vec3(.13,.094,.055)*(1.-smoothstep(.0,.035,min(min(uvFace.x,uvFace.y),min(1.-uvFace.x,1.-uvFace.y))));
          } else if(f>=34.) {
            float id=f-34.;
            vec2 origin=vec2(mod(id,2.),floor(id*.5));
            vec3 sampled=texture2D(details,(origin+.009+.982*uvFace)*.5).rgb;
            vec3 ink=pow(sampled,vec3(2.16));
            if(id<2.){
              glow=ink*diffuseColor.rgb*(id==1.?1.32:1.85);
              diffuseColor.rgb = ink*.39;
            }else{
              diffuseColor.rgb = ink*(id==2.?1.12:1.38);
              wet=id==2.?.9:.59;
              glow = ink*.15;
            }
          } else if (f >= 13.) {
            vec2 lettering = vec2(uvFace.x, (f-13.+.035+.93*uvFace.y)/16.);
            diffuseColor.rgb = pow(texture2D(signs, lettering).rgb,vec3(2.2)) * (.6+grain);
            if (f == 15. || f == 20.) glow = diffuseColor.rgb*1.8;
          } else if (f == 10.) {
            glow = diffuseColor.rgb*1.06;
          } else if (f == 9. || f == 12.) {
            wet = 1.;
            float band = sin(vPos.x*4.+vPos.y*3.+vPos.z*2.);
            diffuseColor.rgb *= .7 + grain*.54;
            glow = vec3(.025,.051,.065) * (.68+.38*band) * (.27+grain) * (.55+vTile.y);
          } else {
            float strength = f==6. ? 3.1 : (f==1. || f==3. || f==7.) ? 2.0 : 1.4;
            vec3 detail = mix(vec3(grain),tile,.64);
            diffuseColor.rgb *= clamp(pow(detail*strength,vec3(1.8)),.13,2.1);
            if (f == 0. || f == 5. || f == 6.) {
              float oxide = smoothstep(.07,.27,tile.r-tile.b);
              if (f == 0.) diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.26,.079,.026),oxide*.82);
              metal = (.31+wear*.24)*(1.-oxide);
              wet = .48*grain;
              diffuseColor.rgb += wear*grain*vec3(.115,.092,.07);
            }
            diffuseColor.rgb *= .55+.45*smoothstep(-.04,.55,vPos.y);
          }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(.91 - .72*wet - .15*grain,.17,.96);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;')
        .replace('#include <normal_fragment_maps>', `
          vec3 rough = vec3(dFdx(grain),dFdy(grain),0.);
          normal = normalize(normal - rough * (f < 9. ? .27 : .06));
        `);
    };
    return material;
  };
  return { opaque: finish(false), ghost: finish(true), depth, wind };
}

/** Only modelled light sources bloom. Depth testing prevents glints through walls. */
export function halos(lights: Lamp[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(lights.flatMap(p => [p.x,p.y,p.z]), 3));
  g.setAttribute('color', new T.Float32BufferAttribute(lights.flatMap(p => new T.Color(p.color).toArray()), 3));
  g.setAttribute('radius', new T.Float32BufferAttribute(lights.map(p => p.size), 1));
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
    vertexShader: `
      attribute float radius;
      varying vec3 rgb;
      void main(){
        rgb=color;
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.z+=.09;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(1800.*radius/-p.z,2.,190.);
      }`,
    fragmentShader: `
      varying vec3 rgb;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float halo=pow(max(0.,1.-r),3.);
        gl_FragColor=vec4(rgb,.58*halo);
      }`,
  });
  const points = new T.Points(g,material);
  points.renderOrder = -5;
  return points;
}
