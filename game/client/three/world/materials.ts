import * as T from 'three';
import { Finish as F, type Lamp, type Model } from './model';
import { COMMON, share, sunThroughLeaves, type World } from './textures';

const labels = [
  ['Varrow General', '#174933', '#d1d8c9'], ['6', '#e8dcc0', '#48482f'], ['9', '#ffb549', '#131618'],
  ['LINE  NINE', '#d9cfb4', '#3c5152'], ['HASK', '#d9cba6', '#6d3127'], ['WARD  3', '#d9cfb8', '#3e5653'],
  ['LAUNDRY', '#cbd6c8', '#2f5247'], ['9  •  VARROW', '#f3bd6b', '#141c1d'], ['COLD  STORE', '#c9c5ae', '#5d6262'],
  ['09', '#d6c6a4', '#6d3c2c'], ['DANGER', '#d1aa58', '#2b2a27'], ['1924', '#cbb48c', '#453a30'],
  ['FREIGHT', '#cdbf9f', '#4a453e'], ['GATE', '#c9bb96', '#4c4940'], ['PHARMACY', '#d2ceb6', '#33554b'],
  ['GENERAL STORE', '#dccdae', '#573a30'],
];

export function sign(m: Model, id: number, w: number, h: number, x: number, y: number, z: number) {
  m.quad(0xffffff, [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], F.Sign, id);
}

function lettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  labels.forEach(([text, ink, base], i) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, i * 128, 1024, 128);
    ctx.fillStyle = ink;
    if (i === 1) {
      // Gate Six: tall narrow military stencil matching the concept art.
      ctx.font = 'bold 114px sans-serif';
      ctx.save();
      ctx.translate(512, i * 128 + 68);
      ctx.scale(Math.min(280 / ctx.measureText(text).width, 4.35), 1);
      ctx.fillText(text, 0, 0);
      ctx.fillStyle = base;
      ctx.fillRect(-44, -22, 88, 4.5);
      ctx.fillRect(-44, 15, 88, 4.5);
      ctx.restore();
      return;
    }
    ctx.font = 'bold 108px sans-serif';
    ctx.save();
    ctx.translate(512, i * 128 + 68);
    ctx.scale(Math.min(984 / ctx.measureText(text).width, text.length < 3 ? 9 : 2.6), 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  });
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.flipY = false;
  return t;
}

const varyings = `
  varying vec3 vPos, vUp;
  varying vec2 vTile, vSpan;
  varying float vKind, vFade;
`;

/** Metres that one repeat of each cell covers, bump strength, and how metallic its bare parts are. */
const TABLES = `
  const float REACH[16] = float[16](1.7, 1.25, 2.3, .95, 1.7, 1.15, 1.3, 1.9, .82, .8, 1.5, 2.1, 1.5, 1.35, 1., 2.6);
  const float BUMP[16] = float[16](.35, .9, .5, .7, .75, 1.1, .5, 1., .8, 1.2, .5, .9, 1., 1.3, .9, .5);
  /* How much of each cell's own contrast and hue is kept. */
  const float KEEP[16] = float[16](.9, .85, .6, 1., .5, .62, .85, 1., .75, 1., .55, .7, 1., 1., 1., 1.);
  const float METAL[16] = float[16](.25, 0., 0., 0., 0., .55, .6, 0., 0., 0., .3, .45, 0., 0., 0., 0.);
`;

/** Darkness where other things stand close by, read from the baked height of the map. */
const SHELTER = `
  float shelter(vec3 p, vec3 n) {
    float dark = 0.;
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.047 + .4, r = i % 2 == 0 ? .13 : .42;
      vec2 at = p.xz + n.xz * (r * .8 + .05) + vec2(cos(a), sin(a)) * r;
      float h = texture2D(heights, fieldUV(at)).r - p.y - .02;
      dark += clamp(h / (r * 1.5), 0., 1.);
    }
    return 1. - dark / 6. * .82;
  }
`;

const solidVertex = (shader: string) => 'attribute float surface, fade; attribute vec2 span;\n' + varyings + shader.replace('#include <begin_vertex>', `
  #include <begin_vertex>
  vPos = position;
  vUp = normal;
  vTile = uv;
  vSpan = span;
  vKind = surface;
  vFade = fade;`);

function solid(world: World, signs: T.Texture, ghost: boolean) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true, side: ghost ? T.FrontSide : T.DoubleSide, transparent: ghost, depthWrite: !ghost, forceSinglePass: true, roughness: 0.8,
  });
  material.customProgramCacheKey = () => 'world-solid-' + ghost;
  material.onBeforeCompile = (s) => {
    share(s, world);
    s.uniforms.signs = { value: signs };
    s.vertexShader = solidVertex(s.vertexShader);
    s.fragmentShader = varyings + COMMON + TABLES + SHELTER + 'uniform sampler2D signs, details;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float kind = floor(vKind), seed = fract(vKind);
        bool cut = vFade > .001 && vPos.y > .235;
        if (${ghost ? '!cut || kind > 21.5 && kind < 22.5' : 'cut'}) discard;
        if (kind > 21.5 && kind < 22.5 && vFade < .01) discard;
        diffuseColor.a = 1. - .903 * vFade;
        vec2 size = abs(vSpan), metres = vTile * size;
        vec2 face = vec2(vTile.x, 1. - vTile.y);
        vec3 glow = vec3(0.), bent = vec3(0., 0., 1.);
        float rough = .8, metal = 0., bump = 0., lift = max(0., vUp.y);
        vec4 broad = texture2D(masks, vec2(vPos.x + vPos.y * .7, vPos.z - vPos.y * .6) * .11 + seed);
        float open = vPos.y < -.06 ? .8 : shelter(vPos, normalize(vUp));
        /* How close this point is to an edge of its face, in metres. */
        vec2 edge = min(metres, size - metres);
        if (vSpan.x < 0.) edge.x = 1.;
        if (vSpan.y < 0.) edge.y = 1.;
        float rim = min(.026, min(size.x, size.y) * .2);
        float worn = 1. - smoothstep(rim * .3, rim, min(edge.x, edge.y) + (broad.g - .5) * .02);
        vec3 tilt = vec3(0.);
        if (vSpan.x < 0. && (kind == 7. || kind == 12.)) {
          /* Loose rock has no sides to lay a picture on, so it is projected along all three axes. */
          int id = int(kind);
          vec3 at = vPos / REACH[id] + seed * vec3(3.1, 5.7, 7.9), w = pow(abs(normalize(vUp)), vec3(5.));
          w /= w.x + w.y + w.z;
          vec3 skin = (texture(surfaces, vec3(at.zy, kind)).rgb * w.x + texture(surfaces, vec3(at.xz, kind)).rgb * w.y + texture(surfaces, vec3(at.xy, kind)).rgb * w.z) / .35;
          vec3 bx = texture(surfaceBumps, vec3(at.zy, kind)).rgb, by = texture(surfaceBumps, vec3(at.xz, kind)).rgb, bz = texture(surfaceBumps, vec3(at.xy, kind)).rgb;
          bx.xy = bx.xy * 2. - 1.;
          by.xy = by.xy * 2. - 1.;
          bz.xy = bz.xy * 2. - 1.;
          tilt = (vec3(0., bx.y, bx.x) * w.x + vec3(by.x, 0., by.y) * w.y + vec3(bz.x, bz.y, 0.) * w.z) * BUMP[id];
          rough = .9;
          diffuseColor.rgb *= skin * (.8 + .4 * broad.g) * (.72 + .4 * smoothstep(-.4, .8, vUp.y));
        } else if (kind < 16.5) {
          float cell = kind > 15.5 ? 3. : kind;
          int id = int(cell);
          bool turn = kind == 3. && size.x > size.y;
          vec2 spot = (turn ? metres.yx : metres) / REACH[id] + vec2(seed * 7.3, seed * 3.9);
          spot.y = -spot.y;
          vec3 at = vec3(spot, cell);
          vec3 skin = mix(vec3(1.), texture(surfaces, at).rgb / .35, KEEP[id]);
          vec3 bumps = texture(surfaceBumps, at).rgb;
          bent.xy = (bumps.rg * 2. - 1.) * BUMP[id];
          if (turn) bent.xy = bent.yx;
          rough = bumps.b;
          diffuseColor.rgb *= skin * (.86 + .28 * seed) * (.8 + .4 * broad.g);
          float bare = dot(skin, vec3(.3, .55, .15));
          metal = METAL[id] * smoothstep(.02, .3, skin.b / max(.01, skin.r) - .35);
          /* Paint and planks lose their colour along the edges first. */
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .29, .24) * bare, worn * (id == 0 || id == 6 || id == 14 ? .5 : id == 3 ? .3 : .1));
          /* Rain draws dark streaks down walls. */
          if (lift < .5) {
            float streak = texture2D(masks, vec2((vPos.x + vPos.z) * .47 + seed, vPos.y * .035)).g;
            diffuseColor.rgb *= 1. - .34 * smoothstep(.52, .74, streak) * (1. - .4 * vTile.y);
          }
          bump = 1.;
        } else if (kind == 17. || kind == 21.) {
          vec3 ink = kind == 21. ? texture2D(details, (vec2(0., 1.) + .009 + .982 * face) * .5).rgb : vec3(.1);
          diffuseColor.rgb = mix(diffuseColor.rgb * .2, ink, .5);
          rough = .13;
          metal = .35;
        } else if (kind == 18.) {
          glow = diffuseColor.rgb * 3.4;
          diffuseColor.rgb *= .3;
        } else if (kind == 19. || kind == 20.) {
          vec3 ink = texture2D(details, (vec2(kind - 19., 0.) + .009 + .982 * face) * .5).rgb;
          glow = ink * diffuseColor.rgb * (kind == 20. ? 1.5 : 2.6);
          diffuseColor.rgb = ink * .25;
          rough = .25;
        } else if (kind == 22.) {
          diffuseColor.rgb *= .3 + .5 * broad.g;
          glow = vec3(.13, .094, .055) * (1. - smoothstep(.0, .035, min(min(face.x, face.y), min(1. - face.x, 1. - face.y))));
        } else if (kind >= 32.) {
          vec3 paint = texture2D(signs, vec2(face.x, (kind - 32. + .035 + .93 * face.y) / 16.)).rgb;
          vec3 skin = texture(surfaces, vec3(metres / 1.4, 0.)).rgb / .35;
          diffuseColor.rgb = paint * (.5 + .5 * skin);
          if (kind == 34. || kind == 39.) glow = paint * 2.4;
          rough = .7;
        } else {
          diffuseColor.rgb *= .8 + .4 * broad.g;
          rough = .62;
        }
        /* Dust or damp lies on level tops, and mud is splashed over the lowest part. */
        if (kind != 18. && kind < 32.) {
          float settled = smoothstep(.72, .97, lift) * smoothstep(.36, .66, broad.g + .1 * broad.b) * (kind < 16.5 ? .5 : .2);
          diffuseColor.rgb = mix(diffuseColor.rgb, dustTone, settled * (1. - damp));
          rough = mix(rough, .22, settled * damp);
          float mud = smoothstep(.42, .0, vPos.y + (broad.g - .5) * .3) * (1. - lift);
          diffuseColor.rgb = mix(diffuseColor.rgb, soilTone, mud * .62);
          metal *= 1. - mud;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .07, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <emissivemap_fragment>', `
        /* The pools of lamp light on the ground also reach what stands in them. */
        vec3 lamp = texture2D(spill, fieldUV(vPos.xz + vUp.xz * .35)).rgb;
        totalEmissiveRadiance += glow + lamp * lamp * diffuseColor.rgb * (1.9 * smoothstep(2.6, .3, vPos.y) * (.35 + .65 * max(0., vUp.z)));`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec2 mx = dFdx(metres), my = dFdy(metres);
          float side = mx.x * my.y - mx.y * my.x;
          if (abs(side) > 1e-12) {
            vec3 right = (px * my.y - py * mx.y) / side, top = (py * mx.x - px * my.x) / side;
            right /= max(1e-5, length(right));
            top /= max(1e-5, length(top));
            vec2 lean = bent.xy * bump;
            /* Edges turn away from their face, as if they were rounded, so they catch the light. */
            lean.x += (1. - smoothstep(0., rim, edge.x)) * (metres.x < size.x * .5 ? -.75 : .75);
            lean.y += (1. - smoothstep(0., rim, edge.y)) * (metres.y < size.y * .5 ? -.75 : .75);
            normal = normalize(normal + right * lean.x + top * lean.y + (viewMatrix * vec4(tilt, 0.)).xyz);
          }
        }`)
      .replace('#include <lights_fragment_begin>', sunThroughLeaves('vPos'))
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.indirectSpecular *= open * open;
        reflectedLight.directDiffuse *= .55 + .45 * open;`);
  };
  return material;
}

const cardVertex = (shader: string) => 'attribute float surface, fade; attribute vec2 span; uniform float clock;\n' + varyings + shader.replace('#include <begin_vertex>', `
  #include <begin_vertex>
  {
    float cell = floor(surface);
    float weight = cell == 1. || cell == 6. ? 1. - uv.y : uv.y;
    transformed.x += weight * min(.05, span.y * .06) * (sin(clock * 1.47 + position.z) + .5 * sin(clock * 2.9 + position.x * 2.2));
  }
  vPos = position;
  vUp = normal;
  vTile = uv;
  vSpan = span;
  vKind = surface;
  vFade = fade;`);

const cardColor = `
  float cell = floor(vKind);
  vec4 frond = texture2D(foliage, (vec2(mod(cell, 4.), floor(cell * .25)) + vec2(vTile.x, 1. - vTile.y)) * vec2(.25, .5));
`;

function cards(world: World) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, forceSinglePass: true, alphaToCoverage: true });
  material.customProgramCacheKey = () => 'world-cards';
  material.onBeforeCompile = (s) => {
    share(s, world);
    s.vertexShader = cardVertex(s.vertexShader);
    s.fragmentShader = varyings + COMMON + 'uniform sampler2D foliage;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        ${cardColor}
        /* Small mips lose cover, so it is given back, and the edge is one pixel wide for the MSAA mask. */
        vec2 texels = fwidth(vTile) * 512.;
        float cover = frond.a * (1. + (cell == 4. ? .06 : .2) * max(0., log2(max(texels.x, texels.y))));
        /* The foot breaks up into the soil instead of ending in a straight line. */
        if (cell == 4. || cell == 7. || cell == 2.) {
          float blade = fract(sin(floor(vTile.x * 34.) * 91.7 + floor(vPos.x * 3.)) * 437.58);
          cover *= smoothstep(0., .07, vTile.y - .3 * pow(abs(vTile.x - .5) * 2., 2.) - .2 * blade);
        }
        diffuseColor.a = clamp((cover - .45) / max(fwidth(cover), .001) + .5, 0., 1.);
        if (diffuseColor.a < .04) discard;
        /* A crown between the camera and a hero thins out in a fine grid. */
        if (vFade > .01 && fract(dot(floor(gl_FragCoord.xy), vec2(.5, .25))) < vFade * .9) discard;
        vec4 broad = texture2D(masks, vPos.xz * .09);
        bool low = cell == 4. || cell == 7. || cell == 2. || cell == 5.;
        diffuseColor.rgb *= mix(vec3(dot(frond.rgb, vec3(.3, .55, .15))), frond.rgb, low ? .56 : .72) * (.62 + .8 * broad.g);
        float foot = cell == 1. || cell == 6. ? 1. : smoothstep(0., .5, vTile.y);
        diffuseColor.rgb *= low ? .66 + .34 * foot : .36 + .64 * foot;
        /* Light that comes through the leaf from behind. */
        totalEmissiveRadiance += diffuseColor.rgb * mix(hazeTone, vec3(1.), .3) * .16 * foot * leafLight(vPos);`)
      // Leaves let light through, so both faces are lit from the same side.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', sunThroughLeaves('vPos'));
  };
  return material;
}

export function materials(world: World) {
  const signs = lettering();
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide });
  depth.onBeforeCompile = (s) => {
    s.vertexShader = solidVertex(s.vertexShader);
    s.fragmentShader = varyings + s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (vKind > 22. && vKind < 23.) discard;');
  };
  const cardDepth = new T.MeshDepthMaterial({ side: T.DoubleSide });
  cardDepth.onBeforeCompile = (s) => {
    share(s, world);
    s.vertexShader = cardVertex(s.vertexShader);
    s.fragmentShader = varyings + 'uniform sampler2D foliage;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `
      ${cardColor}
      if (frond.a < .42) discard;`);
  };
  return { opaque: solid(world, signs, false), ghost: solid(world, signs, true), depth, cards: cards(world), cardDepth };
}

/** Only modelled light sources bloom. Depth testing prevents glints through walls. */
export function halos(lights: Lamp[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(lights.flatMap((p) => [p.x, p.y, p.z]), 3));
  g.setAttribute('color', new T.Float32BufferAttribute(lights.flatMap((p) => new T.Color(p.color).toArray()), 3));
  g.setAttribute('radius', new T.Float32BufferAttribute(lights.map((p) => p.size), 1));
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true, uniforms: { time },
    vertexShader: `
      uniform float time;
      attribute float radius;
      varying vec3 rgb;
      void main(){
        /* Fires gutter all the time. One electric lamp in seven has a loose wire. */
        float id=fract(sin(dot(position.xz,vec2(12.99,78.23)))*4375.8), fire=smoothstep(.62,.5,color.g/color.r);
        float gutter=.82+.18*sin(time*11.+id*50.)*sin(time*7.3+id*20.);
        float loose=id>.86?1.-.65*step(.55,sin(time*23.+id*9.)*sin(time*3.1+id*40.)*sin(time*.9+id*60.)):1.;
        rgb=color*mix(loose,gutter,fire);
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.z+=.09;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(1900.*radius/-p.z,2.,190.);
      }`,
    fragmentShader: `
      varying vec3 rgb;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float halo=pow(max(0.,1.-r),3.);
        gl_FragColor=vec4(rgb,.5*halo);
      }`,
  });
  const points = new T.Points(g, material);
  points.renderOrder = -5;
  points.onBeforeRender = () => { time.value = performance.now() * 0.001; };
  return points;
}
