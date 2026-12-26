import * as T from 'three';
import { into } from './ground';

/** Casters on this layer are seen by the sun's camera and by no other. */
export const SHADE_LAYER = 1;
const LONG = 4096;

/**
 * The shadows of everything that never moves, drawn once per map. Each frame one triangle copies the
 * part around the hero into the sun's shadow map, so the map's own triangles are not drawn twice.
 */
export class StillShade {
  readonly caster: T.Mesh;
  private map?: T.WebGLRenderTarget;
  private view = new T.Matrix4();
  private uniforms = { still: { value: null as T.Texture | null }, place: { value: new T.Vector4() }, depth: { value: new T.Vector2() } };

  constructor() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const copy = new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: this.uniforms,
      vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        uniform highp sampler2D still;
        uniform vec4 place;
        uniform vec2 depth;
        varying vec2 at;
        void main() {
          vec2 p = (at * place.xy + place.zw) * .5 + .5;
          float d = texture2D(still, p).r;
          if (d >= 1. || p != clamp(p, 0., 1.)) discard;
          gl_FragDepth = clamp(((d * 2. - 1.) * depth.x + depth.y) * .5 + .5, 0., 1.);
          gl_FragColor = vec4(1.);
        }`,
    });
    const mesh = this.caster = new T.Mesh(g, copy);
    mesh.customDepthMaterial = copy;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.layers.set(SHADE_LAYER);
    const moved = new T.Matrix4();
    mesh.onBeforeShadow = (_r, _o, _c, sun) => {
      // Both cameras look the same way without perspective, so one lies in the other by a scale and a shift.
      const e = moved.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse).invert().premultiply(this.view).elements;
      this.uniforms.place.value.set(e[0], e[5], e[12], e[13]);
      this.uniforms.depth.value.set(1 / e[10], -e[14] / e[10]);
      copy.uniformsNeedUpdate = true;
    };
  }

  /** `sun` points from the ground to the sun. */
  bake(renderer: T.WebGLRenderer, casters: { geometry: T.BufferGeometry; depth: T.Material }[], sun: T.Vector3) {
    this.clear();
    const eye = new T.OrthographicCamera();
    eye.position.copy(sun).normalize().multiplyScalar(60).add(new T.Vector3(24, 0, 24));
    eye.lookAt(24, 0, 24);
    eye.updateMatrixWorld();
    const scene = new T.Scene(), box = new T.Box3(), part = new T.Box3();
    for (const { geometry, depth } of casters) {
      const copy = new T.Mesh(geometry, depth);
      copy.frustumCulled = false;
      scene.add(copy);
      box.union(part.copy(geometry.boundingBox!).applyMatrix4(eye.matrixWorldInverse));
    }
    Object.assign(eye, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: -box.max.z - 1, far: -box.min.z + 1 });
    eye.updateProjectionMatrix();
    this.view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    const wide = box.max.x - box.min.x, tall = box.max.y - box.min.y, k = LONG / Math.max(wide, tall);
    const map = this.map = new T.WebGLRenderTarget(Math.round(wide * k), Math.round(tall * k));
    map.depthTexture = new T.DepthTexture(map.width, map.height, T.UnsignedIntType);
    into(renderer, map, () => renderer.render(scene, eye));
    this.uniforms.still.value = map.depthTexture;
    this.caster.visible = true;
  }

  clear() {
    this.map?.depthTexture?.dispose();
    this.map?.dispose();
    this.map = undefined;
    this.caster.visible = false;
  }
}
