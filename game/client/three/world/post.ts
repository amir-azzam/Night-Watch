import * as T from 'three';

/** How a map's picture is finished. Tints multiply, and 1 is neutral. */
export interface Grade {
  exposure: number;
  contrast: number;
  saturation: number;
  /** Colour pushed into the dark and the light parts. */
  shadows: [number, number, number];
  lights: [number, number, number];
  bloom: number;
  vignette: number;
}

const vertex = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const LEVELS = 4;

/**
 * Draws the scene to a floating point image, adds the glow of whatever is brighter than the screen
 * can show, and grades the result. It replaces the browser's own antialiasing with the same kind.
 */
export class Post {
  private scene = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
  private chain = Array.from({ length: LEVELS }, () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }));
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  private camera = new T.Camera();
  private down = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { from: { value: null }, texel: { value: new T.Vector2() }, floor: { value: 0 } },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D from;
      uniform vec2 texel;
      uniform float floor;
      varying vec2 at;
      vec3 bright(vec2 p) {
        vec3 c = min(texture2D(from, p).rgb, vec3(12.));
        float top = max(c.r, max(c.g, c.b));
        return c * (floor > 0. ? max(0., top - floor) / max(top, 1e-4) : 1.);
      }
      void main() {
        vec3 c = bright(at) * .5;
        for (int i = 0; i < 4; i++) c += bright(at + vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.) * texel) * .125;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  private up = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: T.AdditiveBlending, transparent: true,
    uniforms: { from: { value: null }, texel: { value: new T.Vector2() } },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D from;
      uniform vec2 texel;
      varying vec2 at;
      void main() {
        vec3 c = texture2D(from, at).rgb * .25;
        for (int i = 0; i < 4; i++) {
          vec2 side = vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.) * texel;
          c += texture2D(from, at + side).rgb * .0625 + texture2D(from, at + vec2(side.x * float(i < 2), side.y * float(i > 1)) * 1.4).rgb * .125;
        }
        gl_FragColor = vec4(c * .8, 1.);
      }`,
  });
  private finish = new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      from: { value: this.scene.texture }, glow: { value: this.chain[0].texture }, exposure: { value: 1 }, contrast: { value: 1 }, saturation: { value: 1 },
      shadows: { value: new T.Vector3() }, lights: { value: new T.Vector3() }, bloom: { value: 0 }, vignette: { value: 0 },
    },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D from, glow;
      uniform float exposure, contrast, saturation, bloom, vignette;
      uniform vec3 shadows, lights;
      varying vec2 at;
      vec3 film(vec3 c) {
        c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c * exposure / .6;
        c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
        return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
      }
      void main() {
        vec3 c = film(texture2D(from, at).rgb + texture2D(glow, at).rgb * bloom);
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
        float luma = dot(c, vec3(.3, .59, .11));
        c = mix(vec3(luma), c, saturation);
        c *= mix(shadows, lights, smoothstep(.04, .72, luma));
        c = mix(c, c * c * (3. - 2. * c), contrast);
        vec2 q = at - .5;
        c *= 1. - vignette * smoothstep(.16, .62, dot(q, q) * 1.35);
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5) / 255.;
        gl_FragColor = vec4(c, 1.);
      }`,
  });

  constructor() { this.quad.frustumCulled = false; }

  setGrade(g: Grade) {
    const u = this.finish.uniforms;
    u.exposure.value = g.exposure;
    u.contrast.value = g.contrast;
    u.saturation.value = g.saturation;
    u.shadows.value.set(...g.shadows);
    u.lights.value.set(...g.lights);
    u.bloom.value = g.bloom;
    u.vignette.value = g.vignette;
  }

  resize(width: number, height: number) {
    this.scene.setSize(width, height);
    this.chain.forEach((t, i) => t.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1))));
  }

  render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    let from = this.scene;
    for (const [i, to] of this.chain.entries()) {
      this.down.uniforms.floor.value = i === 0 ? 1.25 : 0;
      this.pass(renderer, this.down, from, to);
      from = to;
    }
    for (let i = LEVELS - 1; i > 0; i--) this.pass(renderer, this.up, this.chain[i], this.chain[i - 1]);
    this.quad.material = this.finish;
    renderer.setRenderTarget(null);
    renderer.render(this.quad, this.camera);
    renderer.autoClear = auto;
  }

  private pass(renderer: T.WebGLRenderer, material: T.ShaderMaterial, from: T.WebGLRenderTarget, to: T.WebGLRenderTarget) {
    material.uniforms.from.value = from.texture;
    material.uniforms.texel.value.set(1 / from.width, 1 / from.height);
    this.quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(this.quad, this.camera);
  }
}
