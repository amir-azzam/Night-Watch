import * as T from 'three';

/** A square image cut into cells, each a layer of one array texture, so that every cell can repeat. */
function sheet(url: string, cols: number, rows: number, color: boolean, done: (t: T.Texture) => void) {
  return new T.ImageLoader().loadAsync(url).then((image) => {
    const size = image.width / cols, layers = cols * rows;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    const data = new Uint8Array(size * size * 4 * layers);
    for (let i = 0; i < layers; i++) {
      data.set(ctx.getImageData(i % cols * size, Math.floor(i / cols) * size, size, size).data, i * size * size * 4);
    }
    const t = new T.DataArrayTexture(data, size, size, layers);
    t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    done(t);
  });
}

function flat(url: string, color: boolean, done: (t: T.Texture) => void, repeat = false) {
  return new T.TextureLoader().loadAsync(url).then((t) => {
    t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
    t.flipY = false;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    done(t);
  });
}

const blank = () => {
  const t = new T.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
  t.needsUpdate = true;
  return t as T.Texture;
};

/**
 * Uniforms that every map material shares. The images arrive after the first frame, and the bakes
 * change with the map, so materials keep these objects and only the values move.
 */
export class World {
  readonly surfaces = { value: blank() };
  readonly surfaceBumps = { value: blank() };
  readonly soil = { value: blank() };
  readonly soilBumps = { value: blank() };
  readonly masks = { value: null as T.Texture | null };
  readonly foliage = { value: null as T.Texture | null };
  readonly details = { value: null as T.Texture | null };
  /** Height of the tallest thing over each point, for the shade it throws on what stands near it. */
  readonly heights = { value: null as T.Texture | null };
  /** The light that lamps throw on the ground, seen from above. */
  readonly spill = { value: null as T.Texture | null };
  readonly time = { value: 0 };
  /** Toward the sun, and how much of its light passes through leaves that are out of view. */
  readonly sun = { value: new T.Vector3(0, 1, 0) };
  readonly leafShade = { value: 0 };
  /** Dust or damp that settles on level tops, and the mud splashed on the foot of things. */
  readonly dust = { value: new T.Color(0x8a7a62) };
  readonly soilTone = { value: new T.Color(0x5b4a3a) };
  readonly haze = { value: new T.Color(0xffffff) };
  readonly wet = { value: 0 };
  /** Where the local hero stands, for the soft light round their feet. */
  readonly focus = { value: new T.Vector2(-99, -99) };
  readonly shared: Promise<unknown>;
  private soils = new Map<string, Promise<void>>();

  constructor() {
    const at = 'art/maps/';
    this.shared = Promise.all([
      sheet(at + 'surfaces.webp', 4, 4, true, (t) => { this.surfaces.value = t; }),
      sheet(at + 'surfaces-n.webp', 4, 4, false, (t) => { this.surfaceBumps.value = t; }),
      flat(at + 'masks.webp', false, (t) => { this.masks.value = t; }, true),
      flat(at + 'foliage.webp', true, (t) => { this.foliage.value = t; }),
      flat(at + 'details.webp', true, (t) => { this.details.value = t; }),
    ]);
  }

  /** The four ground layers of one map. The last map's are let go. */
  async ground(id: string) {
    let found = this.soils.get(id);
    if (!found) {
      this.soils.clear();
      const old = [this.soil.value, this.soilBumps.value];
      const mine = () => this.soils.has(id);
      found = Promise.all([
        sheet(`art/maps/ground-${id}.webp`, 2, 2, true, (t) => { if (mine()) this.soil.value = t; else t.dispose(); }),
        sheet(`art/maps/ground-${id}-n.webp`, 2, 2, false, (t) => { if (mine()) this.soilBumps.value = t; else t.dispose(); }),
      ]).then(() => { if (mine()) old.forEach((t) => t.dispose()); });
      this.soils.set(id, found);
    }
    return found;
  }
}

/** Shader code shared by the ground and the props. Baked fields cover x and z from -8 to 56. */
export const COMMON = `
  uniform highp sampler2DArray surfaces, surfaceBumps, soil, soilBumps;
  uniform sampler2D masks, heights, spill;
  uniform vec3 sunward, dustTone, soilTone, hazeTone;
  uniform vec2 focus;
  uniform float leafShade, clock, damp;
  vec2 fieldUV(vec2 p) { return (p + 8.) / 64.; }
  /** Sunlight left after leaves above and outside the picture. */
  float leafLight(vec3 p) {
    if (leafShade <= 0.) return 1.;
    vec2 q = p.xz - sunward.xz * (p.y / max(.2, sunward.y));
    q += vec2(sin(clock * .7 + q.y), cos(clock * .53 + q.x)) * .02;
    float broad = texture2D(masks, q * .021 + .37).g;
    float leaves = texture2D(masks, q * vec2(.082, .094)).b;
    return 1. - leafShade * leaves * smoothstep(.4, .54, broad);
  }
`;

export function share(s: T.WebGLProgramParametersWithUniforms, w: World) {
  Object.assign(s.uniforms, {
    surfaces: w.surfaces, surfaceBumps: w.surfaceBumps, soil: w.soil, soilBumps: w.soilBumps, masks: w.masks, heights: w.heights,
    sunward: w.sun, dustTone: w.dust, soilTone: w.soilTone, leafShade: w.leafShade, clock: w.time, damp: w.wet, spill: w.spill, hazeTone: w.haze, focus: w.focus,
    foliage: w.foliage, details: w.details,
  });
}

/** Lets leaf shade dim the sun but not the lamps. `at` is the world position in the shader. */
export const sunThroughLeaves = (at: string) => '#define SUN_LEAVES\n' + T.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.color *= leafLight(${at});`);
