// A hero's body and gear as one skinned mesh with its colours in the vertices, so a hero costs a
// few draw calls whatever it carries. The same geometry draws the outline around it and the
// silhouette that shows where it stands behind a crowd.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Bone } from './gear';

export interface GearPiece {
  bone: Bone;
  /** Posed in the hero's own space, with a `color` attribute. */
  geometry: THREE.BufferGeometry;
  /** Lamps and flames keep their colour whatever the light does. */
  glow: boolean;
}

/** Draws after the zombies and before the body, so only what hides the hero lets it show. */
const SILHOUETTE_ORDER = 1;
const BODY_ORDER = 2;

/**
 * Averages the normals of vertices that share a place, so the outline has no cracks. `unit` is
 * one world unit in the geometry's own units.
 */
function smoothNormals(geometry: THREE.BufferGeometry, unit: number) {
  const position = geometry.attributes.position, normal = geometry.attributes.normal;
  const sum = new Map<string, [number, number, number]>();
  const keys: string[] = [];
  for (let i = 0; i < position.count; i++) {
    const near = 500 / unit;
    const key = `${Math.round(position.getX(i) * near)},${Math.round(position.getY(i) * near)},${Math.round(position.getZ(i) * near)}`;
    keys.push(key);
    const at = sum.get(key) ?? [0, 0, 0];
    at[0] += normal.getX(i);
    at[1] += normal.getY(i);
    at[2] += normal.getZ(i);
    sum.set(key, at);
  }
  const out = new Float32Array(position.count * 3);
  const v = new THREE.Vector3();
  keys.forEach((key, i) => v.fromArray(sum.get(key)!).normalize().toArray(out, i * 3));
  geometry.setAttribute('softNormal', new THREE.BufferAttribute(out, 3));
}

function rigged(geometry: THREE.BufferGeometry, color: THREE.BufferAttribute, glow: number, index: THREE.BufferAttribute, weight: THREE.BufferAttribute) {
  const out = new THREE.BufferGeometry();
  const count = geometry.attributes.position.count;
  out.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => geometry.attributes.position.getComponent((i / 3) | 0, i % 3)), 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => geometry.attributes.normal.getComponent((i / 3) | 0, i % 3)), 3));
  out.setAttribute('color', color);
  out.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(count).fill(glow), 1));
  out.setAttribute('skinIndex', index);
  out.setAttribute('skinWeight', weight);
  return out;
}

/**
 * Joins the skinned meshes of a posed model and the gear fitted to that pose. `colorOf` gives a
 * mesh's colour, or null to leave it off. The model's own meshes are removed.
 */
export function mergeHero(
  meshes: THREE.SkinnedMesh[], gear: GearPiece[], boneNamed: (name: Bone) => THREE.Object3D | undefined,
  colorOf: (mesh: THREE.SkinnedMesh) => THREE.Color | null,
) {
  const bones: THREE.Bone[] = [];
  const inverses: THREE.Matrix4[] = [];
  const indexOf = (bone: THREE.Bone, inverse: THREE.Matrix4) => {
    let at = bones.indexOf(bone);
    if (at < 0) {
      at = bones.push(bone) - 1;
      inverses.push(inverse.clone());
    }
    return at;
  };
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), sum = new THREE.Vector3(), turned = new THREE.Vector3();

  for (const mesh of meshes) {
    const color = colorOf(mesh);
    if (color) {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      const count = g.attributes.position.count;
      const { skeleton } = mesh;
      const to = skeleton.bones.map((bone, i) => indexOf(bone, skeleton.boneInverses[i]));
      // Each skin of the file may be bound its own way, so every vertex moves to the shared one.
      const move = skeleton.bones.map((_, i) => inverses[to[i]].clone().invert().multiply(skeleton.boneInverses[i]).multiply(mesh.bindMatrix));
      const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4), colors = new Float32Array(count * 3);
      const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        sum.set(0, 0, 0);
        turned.set(0, 0, 0);
        let total = 0;
        for (let k = 0; k < 4; k++) {
          const weight = g.attributes.skinWeight.getComponent(i, k);
          const from = g.attributes.skinIndex.getComponent(i, k);
          skinIndex[i * 4 + k] = to[from] ?? 0;
          skinWeight[i * 4 + k] = weight;
          if (!weight) continue;
          total += weight;
          sum.addScaledVector(v.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i).applyMatrix4(move[from]), weight);
          turned.addScaledVector(n.fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, i).transformDirection(move[from]), weight);
        }
        sum.divideScalar(total || 1).toArray(position, i * 3);
        turned.normalize().toArray(normal, i * 3);
        color.toArray(colors, i * 3);
      }
      const part = new THREE.BufferGeometry();
      part.setAttribute('position', new THREE.BufferAttribute(position, 3));
      part.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      parts.push(rigged(part, new THREE.BufferAttribute(colors, 3), 0, new THREE.BufferAttribute(skinIndex, 4), new THREE.BufferAttribute(skinWeight, 4)));
      g.dispose();
    }
    mesh.removeFromParent();
  }

  for (const piece of gear) {
    const bone = boneNamed(piece.bone) as THREE.Bone | undefined;
    if (!bone) continue;
    const found = bones.indexOf(bone);
    const at = found >= 0 ? found : indexOf(bone, m.copy(bone.matrixWorld).invert());
    const g = piece.geometry;
    g.applyMatrix4(m.multiplyMatrices(bone.matrixWorld, inverses[at]).invert());
    const count = g.attributes.position.count;
    const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      skinIndex[i * 4] = at;
      skinWeight[i * 4] = 1;
    }
    parts.push(rigged(g, g.attributes.color as THREE.BufferAttribute, piece.glow ? 1 : 0, new THREE.BufferAttribute(skinIndex, 4), new THREE.BufferAttribute(skinWeight, 4)));
    g.dispose();
  }

  const geometry = mergeGeometries(parts, false)!;
  for (const part of parts) part.dispose();
  // The file keeps its vertices in units of its own, so a width in world units is converted.
  const unit = 1 / m.multiplyMatrices(bones[0].matrixWorld, inverses[0]).getMaxScaleOnAxis();
  smoothNormals(geometry, unit);
  return { geometry, skeleton: new THREE.Skeleton(bones, inverses), unit };
}

export interface HeroMaterials {
  body: THREE.MeshLambertMaterial;
  /** 0 to 1: drained of colour while downed. */
  grey: { value: number };
  outline: THREE.MeshBasicMaterial;
  through: THREE.MeshBasicMaterial;
  group: THREE.Group;
}

/** The three draws of one hero: an outline in the seat colour, the body, and the silhouette. */
export function heroMeshes(geometry: THREE.BufferGeometry, skeleton: THREE.Skeleton, seat: number, width: number): HeroMaterials {
  const grey = { value: 0 };
  const rim = { value: new THREE.Color(seat).lerp(new THREE.Color(0xffffff), 0.55) };
  const body = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  body.onBeforeCompile = (shader) => {
    shader.uniforms.grey = grey;
    shader.uniforms.rimColor = rim;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float grey;\nuniform vec3 rimColor;\nvarying float vGlow;')
      // The darkest cloth is lifted, or a hero in black is a hole in a dark street.
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = diffuseColor.rgb * 0.95 + 0.028;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 0.6), grey);`)
      .replace('#include <opaque_fragment>', `
        float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        outgoingLight += diffuseColor.rgb * 0.38 + rimColor * edge * 0.34 * (1.0 - grey);
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.6, vGlow);
        #include <opaque_fragment>`);
  };
  body.customProgramCacheKey = () => 'hero';

  const thickness = { value: width };
  const outline = new THREE.MeshBasicMaterial({ color: seat, side: THREE.BackSide, toneMapped: false, fog: false });
  outline.onBeforeCompile = (shader) => {
    shader.uniforms.thickness = thickness;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 softNormal;\nuniform float thickness;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position + softNormal * thickness;');
  };
  outline.customProgramCacheKey = () => 'hero-outline';

  const through = new THREE.MeshBasicMaterial({ color: new THREE.Color(seat).multiplyScalar(0.8), depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false });

  const group = new THREE.Group();
  for (const [material, order] of [[through, SILHOUETTE_ORDER], [body, BODY_ORDER], [outline, BODY_ORDER]] as const) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.castShadow = material === body;
    group.add(mesh);
  }
  return { body, grey, outline, through, group };
}
