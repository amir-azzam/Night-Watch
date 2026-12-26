// Low poly pieces with a colour baked into their vertices, so many of them merge into one mesh
// with one material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const painted = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
/** Lamps, screens and flames: the same colour whatever the light does. */
export const glowing = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

const color = new THREE.Color();

/** Bakes one colour into a geometry and drops what merging does not need. */
export function tint(geometry: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  g.deleteAttribute('uv');
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  color.setHex(hex);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** A box w wide, h tall and d deep, standing on `y` with its middle at x,z. */
export const box = (hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  tint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex);

export const cylinder = (hex: number, top: number, bottom: number, h: number, x = 0, y = 0, z = 0, sides = 8) =>
  tint(new THREE.CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z), hex);

export const ball = (hex: number, r: number, x = 0, y = 0, z = 0, detail = 0) =>
  tint(new THREE.IcosahedronGeometry(r, detail).translate(x, y, z), hex);

export const cone = (hex: number, r: number, h: number, x = 0, y = 0, z = 0, sides = 8) =>
  tint(new THREE.ConeGeometry(r, h, sides).translate(x, y + h / 2, z), hex);

/** A gable roof or tent: a triangular prism along x. */
export function prism(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(x, y, z);
  return tint(g, hex);
}

/** A thin bar between two points. */
export function rod(hex: number, a: [number, number, number], b: [number, number, number], r: number, sides = 5) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const along = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r, r, along.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return tint(g, hex);
}

export function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts, false)!;
  for (const part of parts) part.dispose();
  return merged;
}

export function mesh(parts: THREE.BufferGeometry[], material: THREE.Material = painted) {
  const m = new THREE.Mesh(merge(parts), material);
  m.castShadow = material === painted;
  m.receiveShadow = material === painted;
  return m;
}
