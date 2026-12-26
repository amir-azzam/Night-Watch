import * as T from 'three';
import type { MapDef } from '../../../shared/data/map';
import type { Lamp } from './model';
import { COMMON, share, sunThroughLeaves, type World } from './textures';

/** The four soils of a map are the cells of `ground-<map>.webp`. */
export type Soil = 0 | 1 | 2 | 3;
type Spot = [x: number, z: number];
/** A paved area in metres, with the radius of its corners. */
export type Plot = [x: number, z: number, w: number, d: number, r: number];

export interface GroundPlan {
  /** The soil that stands for each ground image of the sim, and the one under and around them. */
  soils: Record<string, Soil>;
  base: Soil;
  /** Metres that one repeat of each soil covers. Laid stone keeps its pattern: it is never blended with itself. */
  reach: [number, number, number, number];
  laid?: [number, number, number, number];
  /** Brightness of each soil against its picture, or its red, green and blue apart. */
  gain?: (number | [number, number, number])[];
  /** How far soil edges wander, in metres, and how cracked each soil is. */
  ragged: number;
  /** How far each soil is eased toward its own mean tone. */
  ease?: [number, number, number, number];
  cracks?: [number, number, number, number];
  /** The side of cast slabs in soil 2, in metres. */
  slabs?: number;
  /** Soil 1 is ploughed in rows this many metres apart. */
  furrows?: number;
  /** Soil 3 is running water. */
  river?: boolean;
  /** Rain on hard ground, from 0 to 1, and the colour of the sky in puddles. */
  damp: number;
  sky: number;
  paint?: (p: GroundPainter, map: MapDef) => void;
}

const FIELD = 64, EDGE = 8;

/** Draws soils and wear onto two canvases that the ground shader reads. Everything is in metres. */
export class GroundPainter {
  readonly soil = field(2048);
  /** Red is wheel ruts, green is standing water, blue is loose leaves and grit. */
  readonly wear = field(1024);

  constructor(base: Soil) {
    this.soil.fillStyle = ink(base);
    this.soil.fillRect(-EDGE, -EDGE, FIELD, FIELD);
    this.wear.fillStyle = '#000';
    this.wear.fillRect(-EDGE, -EDGE, FIELD, FIELD);
    this.wear.globalCompositeOperation = 'lighter';
    for (const ctx of [this.soil, this.wear]) ctx.lineCap = ctx.lineJoin = 'round';
  }

  area(soil: Soil, x: number, z: number, w: number, d: number) {
    this.soil.fillStyle = ink(soil);
    this.soil.fillRect(x, z, w, d);
  }

  /** A paved area with round corners. */
  slab(soil: Soil, [x, z, w, d, r]: Plot) {
    this.soil.fillStyle = ink(soil);
    this.soil.beginPath();
    this.soil.roundRect(x, z, w, d, r);
    this.soil.fill();
  }

  lane(soil: Soil, points: Spot[], width: number) {
    this.soil.strokeStyle = ink(soil);
    this.line(this.soil, points, width);
  }

  patch(soil: Soil, x: number, z: number, rx: number, rz = rx) {
    this.soil.fillStyle = ink(soil);
    this.soil.beginPath();
    this.soil.ellipse(x, z, rx, rz, 0, 0, 7);
    this.soil.fill();
  }

  /** Two wheel tracks along a line, deeper where `depth` is higher. */
  ruts(points: Spot[], gauge = 0.9, depth = 0.8) {
    const curve = smooth(points);
    for (const side of [-0.5, 0.5]) {
      const track = curve.map(([x, z], i): Spot => {
        const [ax, az] = curve[Math.max(0, i - 1)], [bx, bz] = curve[Math.min(curve.length - 1, i + 1)];
        const long = Math.hypot(bx - ax, bz - az) || 1;
        return [x - (bz - az) / long * gauge * side, z + (bx - ax) / long * gauge * side];
      });
      for (const [width, share] of [[0.34, 0.45], [0.2, 0.55]]) {
        this.wear.strokeStyle = `rgb(${Math.round(255 * depth * share)},0,0)`;
        this.line(this.wear, track, width, false);
      }
    }
  }

  puddle(x: number, z: number, rx: number, rz = rx, turn = 0) { this.blot(x, z, rx * 1.5, rz * 1.5, turn, 1); }
  litter(x: number, z: number, r: number, rz = r) { this.blot(x, z, r, rz, 0, 2); }

  private blot(x: number, z: number, rx: number, rz: number, turn: number, channel: number) {
    const ctx = this.wear;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(turn);
    ctx.scale(rx, rz);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    const tone = (v: number) => `rgb(${[0, 1, 2].map((i) => (i === channel ? Math.round(v * 255) : 0)).join()})`;
    g.addColorStop(0, tone(1));
    g.addColorStop(0.45, tone(0.72));
    g.addColorStop(1, tone(0));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  private line(ctx: CanvasRenderingContext2D, points: Spot[], width: number, curved = true) {
    ctx.lineWidth = width;
    ctx.beginPath();
    (curved ? smooth(points) : points).forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.stroke();
  }
}

const ink = (soil: Soil) => ['#000', '#f00', '#0f0', '#00f'][soil];

function smooth(points: Spot[]): Spot[] {
  if (points.length < 3) return points;
  return new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z))).getPoints(points.length * 14).map((p) => [p.x, p.z]);
}

function field(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(size / FIELD, size / FIELD);
  ctx.translate(EDGE, EDGE);
  return ctx;
}

function drawn(ctx: CanvasRenderingContext2D) {
  const t = new T.CanvasTexture(ctx.canvas);
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

/** Light that the lamps throw on the ground, and their long glints in the wet. Neither moves. */
function lampLight(lights: Lamp[], wet: boolean) {
  const spill = field(1024), glint = field(1024);
  for (const ctx of [spill, glint]) {
    ctx.fillStyle = '#000';
    ctx.fillRect(-EDGE, -EDGE, FIELD, FIELD);
    ctx.globalCompositeOperation = 'lighter';
  }
  const pool = (ctx: CanvasRenderingContext2D, x: number, z: number, w: number, d: number, color: number, power: number) => {
    ctx.save();
    ctx.translate(x, z);
    ctx.scale(w, d);
    ctx.globalAlpha = power;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1), hex = '#' + color.toString(16).padStart(6, '0');
    g.addColorStop(0, hex);
    g.addColorStop(0.3, hex + 'a0');
    g.addColorStop(0.62, hex + '38');
    g.addColorStop(1, hex + '00');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  for (const p of lights) {
    pool(spill, p.x, p.z + 0.16, p.size * 2.5, p.size * 2.1, p.color, 0.8);
    if (wet) {
      pool(glint, p.x, p.z + 0.7 * p.y + 0.5 * p.size, 0.66 * p.size, 2.6 * p.size, p.color, 0.66);
      pool(glint, p.x, p.z + 0.7 * p.y + 0.4 * p.size, 0.22 * p.size, 2.2 * p.size, p.color, 1);
    }
  }
  return [drawn(spill), drawn(glint)];
}

const everywhere = 'gl_Position = vec4((position.xz - 24.) / 32., 1. - position.y / 5., 1.);';

export function into(renderer: T.WebGLRenderer, target: T.WebGLRenderTarget, draw: () => void) {
  const old = renderer.getRenderTarget(), color = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha();
  const shadows = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear();
  draw();
  renderer.setClearColor(color, alpha);
  renderer.setRenderTarget(old);
  renderer.shadowMap.autoUpdate = shadows;
}

/** The top of every solid seen from straight above, and from that the shade it leaves on the ground. */
export function bakeShade(renderer: T.WebGLRenderer, meshes: T.Mesh[]) {
  const heights = new T.WebGLRenderTarget(2048, 2048, { format: T.RedFormat, type: T.HalfFloatType });
  const shade = new T.WebGLRenderTarget(1024, 1024, { depthBuffer: false });
  const top = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `attribute float surface; varying float y, kind; void main() { y = position.y; kind = surface; ${everywhere} }`,
    fragmentShader: 'varying float y, kind; void main() { if (kind > 22. && kind < 23. || y > 3.4) discard; gl_FragColor = vec4(y); }',
  });
  const scene = new T.Scene();
  for (const mesh of meshes) {
    const copy = new T.Mesh(mesh.geometry, top);
    copy.frustumCulled = false;
    scene.add(copy);
  }
  into(renderer, heights, () => renderer.render(scene, new T.Camera()));
  const spread = new T.ShaderMaterial({
    depthTest: false, uniforms: { heights: { value: heights.texture } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform sampler2D heights;
      varying vec2 at;
      void main() {
        float dark = 0., total = 0.;
        for (int i = 0; i < 40; i++) {
          float k = (float(i) + .5) / 40., r = .06 + 1.5 * k * k, a = float(i) * 2.39996, w = 1.15 - k;
          float h = texture2D(heights, at + vec2(cos(a), sin(a)) * r / 64.).r;
          dark += clamp(h / (r * 1.15 + .12), 0., 1.) * w;
          total += w;
        }
        gl_FragColor = vec4(1. - dark / total);
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), spread);
  quad.frustumCulled = false;
  into(renderer, shade, () => renderer.render(quad, new T.Camera()));
  top.dispose();
  spread.dispose();
  quad.geometry.dispose();
  return { heights, shade };
}

/**
 * The map mirrored in the ground, once per map. The camera always looks north at the same angle, so
 * a point `y` metres up shows `y / tan(pitch)` metres south of its foot, whatever the camera does.
 */
export function bakeMirror(renderer: T.WebGLRenderer, scene: T.Scene, keep: Set<T.Object3D>, pitch: number) {
  const target = new T.WebGLRenderTarget(1536, 1536, { type: T.HalfFloatType });
  const camera = new T.Camera();
  camera.projectionMatrix.set(
    1 / 32, 0, 0, -24 / 32,
    0, 1 / Math.tan(pitch) / 32, 1 / 32, -24 / 32,
    0, 2 / 9, 0, -1,
    0, 0, 0, 1,
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const hidden = scene.children.filter((o) => o.visible && !keep.has(o) && !(o as T.Light).isLight);
  const fog = scene.fog, background = scene.background;
  for (const o of hidden) o.visible = false;
  scene.fog = scene.background = null;
  into(renderer, target, () => renderer.render(scene, camera));
  scene.fog = fog;
  scene.background = background;
  for (const o of hidden) o.visible = true;
  return target;
}

export type Baked = ReturnType<typeof bakeShade>;

export class Ground {
  readonly mesh: T.Mesh;
  private canvases: T.Texture[];
  private mirror = { value: null as T.Texture | null };
  private targets: T.WebGLRenderTarget[] = [];

  constructor(world: World, readonly map: MapDef, plan: GroundPlan, lights: Lamp[], baked: Baked, hole?: { x: number; z: number; r: number }) {
    const painter = new GroundPainter(plan.base);
    for (const g of map.ground) {
      const soil = plan.soils[g.texture.replace(/^ground\/|\.png$/g, '')];
      const [x, z, w, d] = g.rect.map((v) => v / 100);
      if (soil !== undefined) painter.area(soil, x, z, w, d);
    }
    plan.paint?.(painter, map);
    const [spill, glint] = lampLight(lights, plan.damp > 0);
    this.canvases = [drawn(painter.soil), drawn(painter.wear), spill, glint];
    world.spill.value = spill;
    this.targets.push(baked.heights, baked.shade);
    const g = new T.PlaneGeometry(112, 112).rotateX(-Math.PI / 2).translate(24, -0.004, 24);
    this.mesh = new T.Mesh(g, this.material(world, plan, baked, hole));
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -100;
  }

  /** Shows the mirror image once it is drawn. */
  reflect(target: T.WebGLRenderTarget) {
    this.targets.push(target);
    this.mirror.value = target.texture;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as T.Material).dispose();
    this.canvases.forEach((t) => t.dispose());
    this.targets.forEach((t) => t.dispose());
  }

  private material(world: World, plan: GroundPlan, baked: Baked, hole?: { x: number; z: number; r: number }) {
    const material = new T.MeshStandardMaterial({ roughness: 1 });
    const flags = `${plan.river ? 'river' : ''}${plan.furrows ?? ''}/${plan.slabs ?? ''}${hole ? 'hole' : ''}${plan.damp > 0 ? 'damp' : ''}`;
    material.customProgramCacheKey = () => 'world-ground-' + flags;
    material.onBeforeCompile = (s) => {
      share(s, world);
      Object.assign(s.uniforms, {
        soilMap: { value: this.canvases[0] }, wear: { value: this.canvases[1] }, glint: { value: this.canvases[3] },
        shade: { value: baked.shade.texture }, mirror: this.mirror,
        reach: { value: new T.Vector4(...plan.reach) }, laid: { value: new T.Vector4(...(plan.laid ?? [0, 0, 0, 0])) },
        cracks: { value: new T.Vector4(...(plan.cracks ?? [0, 0, 0, 0])) }, ease: { value: new T.Vector4(...(plan.ease ?? [0.34, 0.34, 0.34, 0.34])) }, gain: { value: (plan.gain ?? [1, 1, 1, 1]).map((v) => (typeof v === 'number' ? new T.Vector3(v, v, v) : new T.Vector3(...v))) }, ragged: { value: plan.ragged }, rain: { value: plan.damp },
        skyTone: { value: new T.Color(plan.sky) }, hole: { value: new T.Vector3(hole?.x, hole?.z, hole?.r) },
      });
      s.vertexShader = 'varying vec2 wp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position.xz;');
      s.fragmentShader = COMMON + `
        varying vec2 wp;
        uniform sampler2D soilMap, wear, glint, shade, mirror;
        uniform vec4 reach, laid, cracks, ease;
        uniform vec3 gain[4];
        uniform vec3 skyTone, hole;
        uniform float ragged, rain;
      ` + s.fragmentShader
        .replace('#include <color_fragment>', `
          ${hole ? 'if (distance(wp, hole.xy) < hole.z) discard;' : ''}
          vec4 broad = texture2D(masks, wp * .023), mid = texture2D(masks, wp * .097 + .3), fine = texture2D(masks, wp * .43);
          vec2 wander = (vec2(mid.g, texture2D(masks, wp * .097 + .71).g) - .5) * ragged * 2.4 + (fine.g - .5) * ragged * .7;
          vec3 share = texture2D(soilMap, fieldUV(wp + wander)).rgb;
          vec4 weight = vec4(max(0., 1. - share.r - share.g - share.b), share);
          vec3 tone[4], bumps[4];
          vec4 tall = vec4(0.);
          vec2 dx = dFdx(wp), dy = dFdy(wp);
          mat2 turn = mat2(.8, -.6, .6, .8);
          for (int i = 0; i < 4; i++) {
            tone[i] = vec3(0.);
            bumps[i] = vec3(.5, .5, 1.);
            if (weight[i] < .02) continue;
            vec2 at = wp / reach[i];
            tone[i] = textureGrad(soil, vec3(at, i), dx / reach[i], dy / reach[i]).rgb;
            bumps[i] = textureGrad(soilBumps, vec3(at, i), dx / reach[i], dy / reach[i]).rgb;
            if (laid[i] < .5) {
              /* A turned copy in patches hides the repeat. */
              float other = smoothstep(.46, .56, mid.g);
              if (other > .01) tone[i] = mix(tone[i], textureGrad(soil, vec3(turn * at * .87 + .31, i), dx / reach[i], dy / reach[i]).rgb, other);
            }
            tone[i] *= gain[i];
            tall[i] = weight[i] * (.35 + dot(tone[i], vec3(3.)));
          }
          /* The taller soil shows through at a border, so stones poke out of mud. */
          float crest = max(max(tall.x, tall.y), max(tall.z, tall.w)) * .72;
          vec4 part = max(tall - crest, 0.);
          part /= max(1e-4, dot(part, vec4(1.)));
          vec3 skin = vec3(0.), bent = vec3(0.);
          vec3 calm = vec3(0.);
          for (int i = 0; i < 4; i++) {
            skin += tone[i] * part[i];
            bent += bumps[i] * part[i];
            if (part[i] > .01) calm += textureLod(soil, vec3(wp / reach[i], i), 7.5).rgb * part[i] * gain[i];
          }
          bent.xy = bent.xy * 2. - 1.;
          float rough = bent.z;
          vec4 worn = texture2D(wear, fieldUV(wp + wander * .22));
          /* Scans have harder light in them than the paintings, so their contrast is eased. */
          skin = mix(skin, vec3(dot(skin, vec3(.3, .55, .15))) * .3 + calm * .7, dot(ease, part));
          bent.xy *= .62;
          skin *= .62 + .76 * broad.g;
          /* Two sizes of crack: long ones across the road and a finer net between them. */
          vec2 bend = wp + (mid.gr - .5) * .5;
          float split = min(1., .85 * smoothstep(.3, .85, texture2D(masks, bend / 10.3 + .13).r) + .7 * texture2D(masks, wp / 6.1).r + .5 * smoothstep(.2, .8, texture2D(masks, bend.yx / 4.4).r) * smoothstep(.5, .62, broad.g)) * dot(part, cracks);
          ${plan.slabs ? `
            vec2 slab = abs(fract(wp / ${plan.slabs.toFixed(2)} + .5) - .5) * ${plan.slabs.toFixed(2)};
            split = max(split, (1. - smoothstep(.004, .024, min(slab.x + (mid.g - .5) * .1, slab.y + (broad.g - .5) * .14) + (fine.g - .5) * .035)) * part.z * .8);
            vec2 which = floor(wp / ${plan.slabs.toFixed(2)} + .5);
            skin *= 1. + (fract(sin(dot(which, vec2(12.99, 78.23))) * 4375.8) - .5) * .17 * part.z;` : ''}
          ${plan.furrows ? `
            float row = (wp.y + sin(wp.x * .7) * .1 + (mid.g - .5) * .3) * ${(6.28318 / plan.furrows).toFixed(4)};
            float field = smoothstep(.3, .8, part.y);
            skin *= 1. - field * (.5 * smoothstep(.1, -.9, cos(row)) - .18 * smoothstep(.3, 1., cos(row)));
            bent.y += field * sin(row) * .7;` : ''}
          skin *= (1. - .8 * split) * (1. + .22 * smoothstep(.3, .7, mid.g) * dot(part, cracks));
          bent.xy *= 1. + split;
          /* Wheels press the soil down and leave it darker, with a pale crumbled lip. */
          float rut = worn.r * smoothstep(.2, .55, worn.r + (fine.g - .5) * .3);
          skin *= 1. - .46 * rut + .3 * smoothstep(.05, .2, worn.r) * smoothstep(.5, .25, worn.r) * fine.g;
          skin = mix(skin, skin * vec3(1.25, .97, .6) * (.75 + fine.g), worn.b * smoothstep(.5, .62, fine.g) * .8);
          float level = worn.g * 1.05 + (mid.g - .5) * 1.1 + (fine.g - .5) * .75 + rut * .1;
          float water = smoothstep(.55, .61, level) * step(.04, worn.g);
          float shore = smoothstep(.28, .56, level) * smoothstep(.02, .12, worn.g);
          float coat = rain * (.32 + .68 * smoothstep(.4, .62, mid.g * .6 + broad.g * .4)) * (1. - .6 * bent.z * bent.z);
          ${plan.river ? `
            float deep = smoothstep(.35, .95, part.w);
            vec2 flow = vec2(sin(wp.y * .8) * .1, -clock * .34);
            float wave = texture2D(masks, wp * vec2(.62, .2) + flow * .3).g + texture2D(masks, wp * vec2(1.3, .43) + flow * .62 + .4).g;
            float near = texture2D(shade, fieldUV(wp)).r;
            float foam = smoothstep(1.09, 1.25, wave + (1. - near) * .5) * smoothstep(.1, .8, part.w);
            skin = mix(skin * .55, vec3(.021, .041, .046) + skin * .13, deep);
            skin += foam * vec3(.16, .19, .2);
            water = max(water, deep);
            bent.xy = mix(bent.xy, vec2(wave - 1., .3 * wave), deep);` : ''}
          skin *= 1. - .42 * max(shore, coat * .7);
          skin = mix(skin, skin * vec3(.42, .43, .46), water);
          bent.xy *= 1. - .92 * water;
          ${plan.damp > 0 ? `
            /* Drops still fall: a ring opens in one square of the puddle, then in another. */
            for (int i = 0; i < 2; i++) {
              vec2 q = wp * (i == 0 ? 2.3 : 3.7) + float(i) * 3.3, cell = floor(q);
              vec2 dice = fract(sin(vec2(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)))) * 43758.5);
              float life = clock * (.5 + dice.x * .5) + dice.y, t = fract(life);
              vec2 drop = q - cell - .25 - .5 * fract(dice.yx * 7.7 + floor(life) * vec2(.37, .71));
              float far = length(drop);
              bent.xy += drop / max(far, .01) * sin((far - t * .5) * 44.) * smoothstep(.1, 0., abs(far - t * .46)) * (1. - t) * water * .24;
            }` : ''}
          rough = mix(mix(rough, .42, coat), .09, water);
          float open = texture2D(shade, fieldUV(wp)).r;
          vec2 away = wp - focus;
          skin *= 1. + .42 * exp(-dot(away, away) * .42);
          diffuseColor.rgb = skin;
          vec3 lamp = texture2D(spill, fieldUV(wp)).rgb;
          vec3 lp = lamp / (1. + lamp * .45);
          totalEmissiveRadiance += lp * lp * (skin * 4.6 + .01 + .018 * coat) * open;
          {
            float gloss = water * .5 + coat * coat * .3 + shore * .03;
            if (gloss > .005) {
              vec2 ripple = bent.xy * (.5 - .36 * water) + (fine.gr - .5) * .1 * (1. - water);
              vec2 at = fieldUV(wp + ripple * vec2(.35, .8));
              vec4 image = texture2D(mirror, at);
              /* Bare branches and cloud break up the sky in still water. */
              vec3 seen = skyTone * mix(.08, 1.05, smoothstep(.45, .6, texture2D(masks, at * vec2(4.3, 8.7) + .2).g + .12 * texture2D(masks, at * 21.).g)) * (1. - .75 * water * texture2D(masks, at * vec2(9., 5.)).b);
              seen = mix(seen, image.rgb, clamp(image.a, 0., 1.));
              totalEmissiveRadiance += seen * gloss * (.55 + .45 * open);
              vec3 streak = texture2D(glint, at).rgb;
              vec3 st = streak / (1. + streak * .4);
              /* The film of water is thicker in places, so a lamp's image breaks into flakes. */
              totalEmissiveRadiance += st * st * (coat * 2.3 + water * 1.85) * (.25 + 1.5 * smoothstep(.3, .75, fine.g));
            }
          }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .06, 1.);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(bent.x, 1., -bent.y, 0.)).xyz);')
        .replace('#include <lights_fragment_begin>', sunThroughLeaves('vec3(wp.x, 0., wp.y)'))
        .replace('#include <aomap_fragment>', `
          reflectedLight.indirectDiffuse *= open;
          reflectedLight.directDiffuse *= .45 + .55 * open;
          reflectedLight.indirectSpecular *= open;
          /* The low sun is behind cloud in wet maps, so it leaves no white disc in the water. */
          reflectedLight.directSpecular *= 1. - .93 * water;`);
    };
    return material;
  }
}
