import * as T from 'three';
import type { MapId } from '../../../shared/data/map';
import type { Grade } from './post';

/** The light of one map. `from` is where the sun stands: x east, y south, and how high in degrees. */
export interface Look {
  sky: number;
  ground: number;
  hemi: number;
  sun: number;
  sunPower: number;
  from: [number, number, number];
  fog: number;
  /** How much of the painted sky shows in wet and shiny things. */
  shine: number;
  horizon: number;
  leafShade: number;
  dust: number;
  mud: number;
  damp: number;
  grade: Grade;
}

// Colours and sun angles from the v4 design. The powers are set by eye against the concept art.
export const LOOKS: Record<MapId, Look> = {
  city: {
    sky: 0x959cab, ground: 0x57504c, hemi: 1.75, sun: 0xb6bfd0, sunPower: 1.9, from: [-1, -1, 45], fog: 0x2f3238, shine: 0.5, horizon: 0x9a9ca4,
    leafShade: 0, dust: 0x54585c, mud: 0x3b3b3c, damp: 1,
    grade: { exposure: 1.02, contrast: 0.32, saturation: 0.76, shadows: [0.95, 0.98, 1.07], lights: [1.05, 1, 0.94], bloom: 0.26, vignette: 0.5 },
  },
  camp: {
    sky: 0xa4a6b4, ground: 0x6a5946, hemi: 1.4, sun: 0xffd6a8, sunPower: 4.1, from: [-1, 0.2, 33], fog: 0x75664f, shine: 0.45, horizon: 0xe0b78c,
    leafShade: 0.6, dust: 0x8f7d62, mud: 0x5a4737, damp: 0,
    grade: { exposure: 0.94, contrast: 0.3, saturation: 0.56, shadows: [0.99, 0.98, 1.01], lights: [1.05, 1, 0.92], bloom: 0.26, vignette: 0.48 },
  },
  farm: {
    sky: 0xb4bfc8, ground: 0x5d6260, hemi: 2, sun: 0xdadfe0, sunPower: 1.7, from: [0.7, 0.3, 42], fog: 0x68747a, shine: 0.45, horizon: 0xb4bfc6,
    leafShade: 0.15, dust: 0x85897f, mud: 0x4f4c45, damp: 0.25,
    grade: { exposure: 1.1, contrast: 0.26, saturation: 0.62, shadows: [0.97, 1, 1.04], lights: [1, 1.01, 1.01], bloom: 0.25, vignette: 0.42 },
  },
  hospital: {
    sky: 0x95a0ab, ground: 0x4c5150, hemi: 1.7, sun: 0xb2bfd0, sunPower: 1.8, from: [1, -1, 55], fog: 0x292d32, shine: 0.55, horizon: 0x959ca2,
    leafShade: 0, dust: 0x555c62, mud: 0x3c4043, damp: 1,
    grade: { exposure: 1.02, contrast: 0.32, saturation: 0.58, shadows: [0.95, 0.99, 1.05], lights: [1.03, 1.01, 0.96], bloom: 0.26, vignette: 0.52 },
  },
  railyard: {
    sky: 0xa2a4b8, ground: 0x6d5a4b, hemi: 1.35, sun: 0xffcd9c, sunPower: 4.3, from: [-1, 0.38, 29], fog: 0x6d574a, shine: 0.5, horizon: 0xdcae86,
    leafShade: 0.72, dust: 0x8d7a66, mud: 0x57463a, damp: 0,
    grade: { exposure: 0.84, contrast: 0.32, saturation: 0.56, shadows: [0.98, 0.98, 1.04], lights: [1.05, 1, 0.92], bloom: 0.26, vignette: 0.5 },
  },
};

/** A painted sky with a glow where the sun stands, for reflections. */
export function skyLight(renderer: T.WebGLRenderer, look: Look, sun: T.Vector3) {
  const sphere = new T.Mesh(new T.SphereGeometry(10, 32, 24), new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: {
      top: { value: new T.Color(look.sky) }, rim: { value: new T.Color(look.horizon) }, low: { value: new T.Color(look.ground).multiplyScalar(0.5) },
      sun: { value: sun.clone().normalize() }, glow: { value: new T.Color(look.sun) },
    },
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 top, rim, low, sun, glow;
      varying vec3 way;
      void main() {
        vec3 d = normalize(way);
        vec3 c = d.y < 0. ? mix(rim * .5, low, smoothstep(0., -.25, d.y)) : mix(rim, top * .8, smoothstep(0., .55, d.y));
        c += glow * (pow(max(0., dot(d, sun)), 24.) * 2.5 + pow(max(0., dot(d, sun)), 5.) * .4);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  const scene = new T.Scene();
  scene.add(sphere);
  const maker = new T.PMREMGenerator(renderer);
  const target = maker.fromScene(scene, 0.03);
  maker.dispose();
  sphere.geometry.dispose();
  sphere.material.dispose();
  return target;
}
