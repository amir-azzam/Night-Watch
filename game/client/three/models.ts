// Loads the glTF characters once and hands out animated copies with their own materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface Template {
  scene: THREE.Group;
  clips: Map<string, THREE.AnimationClip>;
}

const loader = new GLTFLoader();
const cache = new Map<string, Promise<Template>>();

export function loadModel(name: string): Promise<Template> {
  let found = cache.get(name);
  if (!found) {
    found = loader.loadAsync(`models/${name}.glb`).then((gltf) => ({
      scene: gltf.scene,
      clips: new Map(gltf.animations.map((clip) => [clip.name, clip])),
    }));
    cache.set(name, found);
  }
  return found;
}

/**
 * A copy that can be posed and recoloured on its own, standing on the origin and `height` units
 * tall, facing +z.
 */
export function instance(template: Template, height: number) {
  const model = clone(template.scene) as THREE.Group;
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const from = o.material as THREE.MeshStandardMaterial;
    const material = new THREE.MeshLambertMaterial({ color: from.color, map: from.map, flatShading: true });
    material.name = from.name;
    o.material = material;
    o.castShadow = true;
    // A posed limb can leave the bind pose bounds, and there are only a few of these.
    o.frustumCulled = false;
    if (o instanceof THREE.SkinnedMesh) meshes.push(o);
  });
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model, true);
  const scale = height / Math.max(0.01, bounds.max.y - bounds.min.y);
  const root = new THREE.Group();
  model.scale.setScalar(scale);
  model.position.y = -bounds.min.y * scale;
  root.add(model);
  return { root, model, meshes };
}

/** Plays one looping or one shot clip at a time, fading from the last. */
export class Animator {
  readonly mixer: THREE.AnimationMixer;
  private current: THREE.AnimationAction | null = null;
  name = '';

  constructor(model: THREE.Object3D, private clips: Map<string, THREE.AnimationClip>) {
    this.mixer = new THREE.AnimationMixer(model);
  }

  /** `once` holds the last frame. `restart` plays it again even when it is already playing. */
  play(name: string, { fade = 0.15, once = false, speed = 1, restart = false } = {}) {
    if (this.name === name && !restart) {
      if (this.current) this.current.timeScale = speed;
      return;
    }
    const clip = this.clips.get(name);
    if (!clip) return;
    const next = this.mixer.clipAction(clip);
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.timeScale = speed;
    next.play();
    if (this.current && this.current !== next) next.crossFadeFrom(this.current, fade, false);
    this.current = next;
    this.name = name;
  }

  seconds(name: string) {
    return this.clips.get(name)?.duration ?? 0;
  }

  update(dt: number) {
    this.mixer.update(dt);
  }
}
