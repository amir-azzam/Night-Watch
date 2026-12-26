// Builds one map: tiled ground, decals, a 3D blocker on every solid rectangle of the sim, and the
// few flat things that do not block.
import * as THREE from 'three';
import { MAP_SIZE, MAPS, type MapDef, type MapId, type Rect } from '../../shared/data/map';
import { builderFor, noise, rubble, type Built } from './props';
import { box, glowing, merge, mesh, painted } from './shapes';
import { PITCH, S } from './stage';

/** Side of one merged chunk of low props, in world units, so what is off screen is skipped. */
const CHUNK = 12;
/** Props at least this tall are kept on their own, to fade when they hide your hero. */
const TALL = 1.1;
const GHOST_OPACITY = 0.28;

const ghostPainted = painted.clone();
ghostPainted.transparent = true;
ghostPainted.opacity = GHOST_OPACITY;
ghostPainted.depthWrite = false;
const ghostGlowing = glowing.clone();
ghostGlowing.transparent = true;
ghostGlowing.opacity = GHOST_OPACITY;
ghostGlowing.depthWrite = false;

interface Tall { group: THREE.Group; rect: Rect; reach: number; faded: boolean }

/**
 * The v4 art, for the images of each map that it replaces. `size` keeps the old footprint in image
 * pixels (for ground, the size of one tile), and `turn` rotates the art a quarter turn. An image
 * with several files takes them in turn. Images not listed here are drawn as before.
 */
interface Art { files: string[]; size?: [number, number]; turn?: boolean }
const tile = (file: string): Art => ({ files: [file], size: [512, 512] });
const CAMP_OIL = 'camp/oil';
const ART: Partial<Record<MapId, Record<string, Art>>> = {
  city: {
    asphalt: tile('city/asphalt'), sidewalk: tile('city/sidewalk'), plaza_tile: tile('city/plaza_tile'),
    crosswalk: { files: ['city/crossing'], size: [340, 181], turn: true },
    manhole: { files: ['city/manhole'], size: [110, 110] },
    crack_road: { files: ['city/crack'], size: [240, 240] },
    rubble_scuff: { files: ['city/newsprint'], size: [200, 200] },
    oil_stain: { files: [CAMP_OIL], size: [240, 176] },
  },
  camp: {
    grass: tile('camp/grass'), mud: tile('camp/mud'), gravel: tile('camp/gravel'),
    tracks: { files: ['camp/tracks'], size: [190, 240], turn: true },
    spill: { files: [CAMP_OIL], size: [200, 146] },
    scatter: { files: ['camp/casings', 'camp/rations'], size: [120, 120] },
  },
  farm: {
    grass: tile('farm/grass'), field: tile('farm/field'), dirt: tile('farm/dirt'),
    tracks: { files: ['camp/tracks'], size: [190, 240], turn: true },
    scatter: { files: ['farm/leaves', 'farm/straw', 'farm/stones', 'farm/planks'], size: [120, 120] },
  },
};

/** Where to load an image of a map from, and how to lay it down. `n` picks among several. */
function artFor(map: MapId, image: string, n: number) {
  const art = ART[map]?.[image.replace(/^ground\/|\.png$/g, '')];
  if (!art) return { url: `maps/${map}/${image}`, size: undefined, turn: false };
  return { url: `maps/v4/${art.files[n % art.files.length]}.webp`, size: art.size, turn: !!art.turn };
}

export class MapScene {
  id: MapId | null = null;
  private root = new THREE.Group();
  private tall: Tall[] = [];
  private textures = new Map<string, Promise<THREE.Texture>>();
  private loader = new THREE.TextureLoader();

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
  }

  show(id: MapId) {
    if (id === this.id) return false;
    this.id = id;
    this.clear();
    this.build(MAPS[id]);
    return true;
  }

  private clear() {
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      // The shared prop materials stay. Ground and decal materials belong to this map.
      if (o.userData.own) (o.material as THREE.Material).dispose();
    });
    this.root.clear();
    this.tall = [];
  }

  private texture(url: string) {
    let found = this.textures.get(url);
    if (!found) {
      found = this.loader.loadAsync(url).then((t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.flipY = false;
        return t;
      });
      this.textures.set(url, found);
    }
    return found;
  }

  /**
   * A flat textured rectangle. Corners are in sim units. `uv` gives the texture coordinate of each
   * corner once the image size is known.
   */
  private flat(corners: [number, number][], y: number, order: number, map: MapId, url: string, decal: boolean, uv: (w: number, h: number) => number[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([cx, cz]) => [cx * S, y, cz * S]), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(8, 2));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    const material = new THREE.MeshLambertMaterial({ transparent: decal, depthWrite: !decal, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order });
    material.visible = false;
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    m.renderOrder = order - 100;
    m.userData.own = true;
    this.root.add(m);
    void this.texture(url).then((t) => {
      if (this.id !== map) return;
      const picture = t.image as { width: number; height: number };
      (g.attributes.uv as THREE.BufferAttribute).copyArray(uv(picture.width, picture.height)).needsUpdate = true;
      material.map = t;
      material.visible = true;
      material.needsUpdate = true;
    });
  }

  private build(map: MapDef) {
    const edge = 1400;
    // Beyond the fence: dark ground, so the edge of the map reads as an edge.
    const outside = new THREE.Mesh(
      new THREE.PlaneGeometry((MAP_SIZE + edge * 2) * S, (MAP_SIZE + edge * 2) * S).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x0d0f10 }),
    );
    outside.position.set((MAP_SIZE / 2) * S, -0.03, (MAP_SIZE / 2) * S);
    outside.userData.own = true;
    this.root.add(outside);

    map.ground.forEach((ground, i) => {
      const [x, y, w, h] = ground.rect;
      const corners: [number, number][] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      // Tiles are anchored at the world origin, so neighbouring rects of one texture line up.
      const art = artFor(map.id, ground.texture, i);
      this.flat(corners, i * 0.0004, i, map.id, art.url, false, (tw, th) => {
        const [w2, h2] = art.size ?? [tw, th];
        return corners.flatMap(([cx, cy]) => [cx / w2, cy / h2]);
      });
    });
    map.decals.forEach((decal, i) => {
      const art = artFor(map.id, decal.image, i);
      void this.texture(art.url).then((t) => {
        if (this.id !== map.id) return;
        const picture = t.image as { width: number; height: number };
        // New art keeps the footprint of the image it replaces.
        const [pw, ph] = art.size ?? [picture.width, picture.height];
        const size = new THREE.Vector2(pw * decal.scale, ph * decal.scale);
        const cos = Math.cos(decal.rot), sin = Math.sin(decal.rot);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]): [number, number] => {
          const dx = (sx * size.x) / 2, dy = (sy * size.y) / 2;
          return [decal.x + dx * cos - dy * sin, decal.y + dx * sin + dy * cos];
        });
        this.flat(corners, 0.012 + (i % 40) * 0.0002, 20 + (i % 40), map.id, art.url, true, () => (art.turn ? [0, 1, 0, 0, 1, 0, 1, 1] : [0, 0, 1, 0, 1, 1, 0, 1]));
      });
    });

    const chunks = new Map<string, { solid: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] }>();
    const place = (built: Built, x: number, z: number, rect: Rect | null) => {
      for (const g of [...built.solid, ...(built.glow ?? [])]) g.translate(x, 0, z);
      if (rect && built.height >= TALL) {
        const group = new THREE.Group();
        group.add(mesh(built.solid));
        if (built.glow?.length) group.add(mesh(built.glow, glowing));
        this.root.add(group);
        // Seen from the camera, this much ground north of it is hidden.
        this.tall.push({ group, rect, reach: (built.height / Math.tan(PITCH)) / S, faded: false });
        return;
      }
      const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
      let chunk = chunks.get(key);
      if (!chunk) chunks.set(key, (chunk = { solid: [], glow: [] }));
      chunk.solid.push(...built.solid);
      chunk.glow.push(...(built.glow ?? []));
    };
    const size = (r: Rect) => [(r.x1 - r.x0) * S, (r.y1 - r.y0) * S, ((r.x0 + r.x1) / 2) * S, ((r.y0 + r.y1) / 2) * S] as const;

    // map.solids holds the props' boxes in order, then the fillers that close narrow gaps.
    let n = 0;
    for (const prop of map.props) {
      if (!prop.collide) {
        place(this.walkable(prop.image), prop.x * S, prop.y * S, null);
        continue;
      }
      const rect = map.solids[n++];
      const [w, d, x, z] = size(rect);
      place(builderFor(prop.image)(w, d, noise(prop.x + prop.y * 3)), x, z, rect);
    }
    for (const rect of map.solids.slice(n)) {
      const [w, d, x, z] = size(rect);
      place(rubble(w, d, noise(rect.x0 + rect.y0)), x, z, null);
    }

    for (const chunk of chunks.values()) {
      if (chunk.solid.length) this.root.add(mesh(chunk.solid));
      if (chunk.glow.length) this.root.add(new THREE.Mesh(merge(chunk.glow), glowing));
    }

    // The map's edge: a low wall just outside it.
    const side = MAP_SIZE * S;
    this.root.add(mesh([
      box(0x2a201c, side + 0.6, 0.45, 0.3, side / 2, 0, -0.15), box(0x2a201c, side + 0.6, 0.45, 0.3, side / 2, 0, side + 0.15),
      box(0x2a201c, 0.3, 0.45, side, -0.15, 0, side / 2), box(0x2a201c, 0.3, 0.45, side, side + 0.15, 0, side / 2),
    ]));
  }

  /** Props without a collision box are walked over, so they are kept flat. */
  private walkable(image: string): Built {
    if (image.includes('bridge')) {
      const solid = [];
      for (let i = 0; i < 14; i++) solid.push(box(i % 2 ? 0x8d6c46 : 0x9b7a51, 0.33, 0.07, 2.5, -2.13 + i * 0.328, 0.03, 0));
      for (const z of [-1.3, 1.3]) solid.push(box(0x5e4528, 4.7, 0.14, 0.12, 0, 0.03, z));
      return { solid, height: 0.2 };
    }
    if (image.includes('log')) return { solid: [box(0x6b4d2f, 1.1, 0.08, 0.2, 0, 0.02, 0).rotateY(0.3)], height: 0.1 };
    return { solid: [box(0x74756e, 0.3, 0.06, 0.3)], height: 0.1 };
  }

  /** Fades whatever hides a living hero of the team. Positions are in sim units. */
  reveal(heroes: { x: number; y: number }[]) {
    for (const t of this.tall) {
      const hides = heroes.some((h) => h.x > t.rect.x0 - 70 && h.x < t.rect.x1 + 70 && h.y < t.rect.y1 && h.y > t.rect.y0 - t.reach - 40);
      if (hides === t.faded) continue;
      t.faded = hides;
      for (const child of t.group.children as THREE.Mesh[]) {
        const solid = child.material === painted || child.material === ghostPainted;
        child.material = solid ? (hides ? ghostPainted : painted) : hides ? ghostGlowing : glowing;
        child.castShadow = solid && !hides;
      }
    }
  }
}
