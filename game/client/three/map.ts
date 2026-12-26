import * as THREE from 'three';
import { MAPS, type MapDef, type MapId, type Prop, type Rect } from '../../shared/data/map';
import { PITCH, S } from './stage';
import { type Builder, Finish, type Lamp, Model, noise } from './world/model';
import { halos, materials } from './world/materials';
import { bakeMirror, bakeShade, Ground } from './world/ground';
import { sunThroughLeaves, share, World, COMMON } from './world/textures';
import { LOOKS } from './world/looks';
import { rubble } from './world/street';
import { air, plumes } from './world/air';
import { StillShade } from './world/still';
import { sites } from './world/sites';

interface Occluder { rect: Rect; reach: number; opacity: number; hard: [number, number]; soft: [number, number] }
interface Cell { model: Model; props: Occluder[] }
interface CellView { mesh: THREE.Mesh; veil: THREE.Mesh; crowns?: THREE.Mesh; props: Occluder[] }

/**
 * Flat pictures on the ground. `size` keeps the footprint of the image it replaces, in image pixels,
 * and `turn` rotates the art a quarter turn. An image with several files takes them in turn.
 */
interface Art { files: string[]; size?: [number, number]; turn?: boolean }
const CAMP_OIL = 'camp/oil';
const own = (map: string, names: string[]) => Object.fromEntries(names.map((n) => [n, { files: [`${map}/${n}`] }]));
const ART: Partial<Record<MapId, Record<string, Art>>> = {
  city: {
    crosswalk: { files: ['city/crossing'], size: [340, 181], turn: true },
    manhole: { files: ['city/manhole'], size: [110, 110] },
    crack_road: { files: ['city/crack'], size: [240, 240] },
    rubble_scuff: { files: ['city/newsprint'], size: [200, 200] },
    oil_stain: { files: [CAMP_OIL], size: [240, 176] },
  },
  camp: {
    spill: { files: [CAMP_OIL], size: [200, 146] },
    scatter: { files: ['camp/casings', 'camp/rations'], size: [120, 120] },
  },
  farm: { scatter: { files: ['farm/leaves', 'farm/straw', 'farm/stones', 'farm/planks'], size: [120, 120] } },
  hospital: {
    ...own('hospital', ['bay_lines', 'parking_lines', 'gel_drag', 'tire_marks', 'wet_papers']),
    green_plus: { files: ['camp/green_plus'] },
  },
  railyard: { ...own('railyard', ['gel_veins', 'cinder_heap']), oil_stain: { files: [CAMP_OIL] } },
};

/** Side of the squares that the map is split into, in metres. Only those on screen are drawn. */
const CELL = 6;
/** Tests the box of a mesh against the view. The sphere that three.js uses keeps far more off-screen parts. */
const boxed = (mesh: THREE.Mesh) => {
  mesh.intersectsFrustum = (view) => view.intersectsBox(mesh.geometry.boundingBox!);
  return mesh;
};

const nameOf = (image: string) => image.replace(/^.*\/|\.png$/g, '');

/** The model of a prop. Everything it draws near the ground has to fit the prop's solid. */
export function propBuilder(id: MapId, prop: Prop): Builder {
  const name = nameOf(prop.image);
  const build = sites[id].builder(name, prop);
  if (!build) throw new Error(`${id} has no model for ${name}`);
  return build;
}

export class MapScene {
  id: MapId | null = null;
  /** Settles when the pictures of the current map are loaded and its reflections are drawn. */
  ready: Promise<unknown> = Promise.resolve();
  private root = new THREE.Group();
  private cells: CellView[] = [];
  private textures = new Map<string, Promise<THREE.Texture>>();
  private loader = new THREE.TextureLoader();
  private world = new World();
  private paints = materials(this.world);
  private lamps: Lamp[] = [];
  private localLights = [new THREE.PointLight(), new THREE.PointLight()];
  private ground?: Ground;
  private still = new StillShade();

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) { scene.add(this.root, this.still.caster, ...this.localLights); }

  show(id: MapId) {
    if (id === this.id) return false;
    this.id = id;
    this.ground?.dispose();
    this.still.clear();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      if (o.material !== this.paints.ghost) o.geometry.dispose();
      if (o.userData.own) o.material.dispose();
    });
    this.root.clear();
    this.cells = [];
    this.build(MAPS[id]);
    return true;
  }

  private texture(url: string) {
    let found = this.textures.get(url);
    if (!found) {
      found = this.loader.loadAsync(url).then((t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        t.flipY = false;
        return t;
      });
      this.textures.set(url, found);
    }
    return found;
  }

  /** One mesh for all the flat pictures that share an image. */
  private flats(url: string, quads: ((w: number, h: number) => { corners: [number, number][]; uv: number[]; y: number })[]) {
    const owner = this.ground!;
    return this.texture(url).then((t) => {
      if (this.ground !== owner) return;
      const picture = t.image as { width: number; height: number };
      const position: number[] = [], uv: number[] = [], index: number[] = [];
      quads.forEach((quad, i) => {
        const made = quad(picture.width, picture.height);
        for (const [cx, cz] of made.corners) position.push(cx * S, made.y, cz * S);
        uv.push(...made.uv);
        index.push(...[0, 2, 1, 0, 3, 2].map((k) => k + i * 4));
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      const faint = /oil|stones|straw|leaves|newsprint|rations/.test(url) ? 0.55 : /crossing|tire|lines/.test(url) ? 0.72 : 0.95;
      const material = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.85, opacity: faint });
      material.customProgramCacheKey = () => 'world-flat';
      material.onBeforeCompile = (s) => {
        share(s, this.world);
        s.vertexShader = 'varying vec3 wp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position;');
        s.fragmentShader = 'varying vec3 wp;\n' + COMMON + s.fragmentShader
          .replace('#include <map_fragment>', `
            #include <map_fragment>
            vec4 worn = texture2D(masks, wp.xz * .31);
            diffuseColor.a *= smoothstep(.2, .46, worn.g) * (1. - .7 * texture2D(masks, wp.xz / 7.3).r);`)
          .replace('#include <lights_fragment_begin>', sunThroughLeaves('wp'));
      };
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      mesh.renderOrder = -50;
      mesh.userData.own = true;
      this.root.add(mesh);
    });
  }

  private decals(map: MapDef) {
    const skip = sites[map.id].skip;
    const groups = new Map<string, Parameters<MapScene['flats']>[1]>();
    map.decals.forEach((decal, i) => {
      const name = nameOf(decal.image), art = ART[map.id]?.[name];
      if (skip?.test(name) || /^(track|tracks|turntable|bank)$/.test(name)) return;
      const url = art ? `maps/v4/${art.files[i % art.files.length]}.webp` : `maps/${map.id}/${decal.image}`;
      let quads = groups.get(url);
      if (!quads) groups.set(url, (quads = []));
      quads.push((tw, th) => {
        const [pw, ph] = (decal.size as [number, number] | undefined) ?? art?.size ?? [tw, th];
        const shrink = /leaves|newsprint|rations|casings|planks|straw|manhole|stones/.test(url) ? 0.59 : url.includes('crossing') ? 0.848 : 1;
        const hw = pw * decal.scale * shrink / 2, hh = ph * decal.scale * shrink / 2;
        const cos = Math.cos(decal.rot), sin = Math.sin(decal.rot);
        const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([dx, dy]): [number, number] => [
          decal.x + dx * cos - dy * sin, decal.y + dx * sin + dy * cos,
        ]);
        return { corners, uv: art?.turn ? [0, 1, 0, 0, 1, 0, 1, 1] : [0, 0, 1, 0, 1, 1, 0, 1], y: 0.006 + (i % 40) * 0.0002 };
      });
    });
    return [...groups].map(([url, quads]) => this.flats(url, quads));
  }

  private build(map: MapDef) {
    const site = sites[map.id], look = LOOKS[map.id];
    const cells = new Map<string, Cell>();
    const cellAt = (x: number, z: number) => {
      const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { model: new Model(), props: [] }));
      return cell;
    };
    const place = (build: Builder, rect: Rect, seed: number) => {
      const w = (rect.x1 - rect.x0) * S, d = (rect.y1 - rect.y0) * S;
      const x = (rect.x0 + rect.x1) * S / 2, z = (rect.y0 + rect.y1) * S / 2;
      const cell = cellAt(x, z), m = cell.model, from = m.count, fromLeaf = m.leafCount;
      m.solid(build, x, z, w, d, seed);
      const height = m.height(from);
      if (height < 0.92) return;
      // When the prop is cut away for a hero behind it, this plate shows where it still blocks.
      m.box(0x594c40, w, 0.079, d, x, 0.019, z, Finish.Footprint);
      cell.props.push({ rect, reach: height / Math.tan(PITCH) / S, opacity: 0, hard: [from, m.count], soft: [fromLeaf, m.leafCount] });
    };
    let n = 0;
    for (const p of map.props) if (p.collide) place(propBuilder(map.id, p), map.solids[n++], noise(p.x + 3 * p.y));
    for (const rect of map.solids.slice(n)) place(rubble, rect, noise(rect.x0 + rect.y0));
    site.dress({
      map, at: (x, z) => cellAt(x, z).model,
      clear: (x, z, r) => !map.solids.some((b) => x + r > b.x0 * S && x - r < b.x1 * S && z + r > b.y0 * S && z - r < b.y1 * S),
      over: (rect, reach, x, z, draw) => {
        const cell = cellAt(x, z), from = cell.model.count, fromLeaf = cell.model.leafCount;
        draw(cell.model);
        cell.props.push({ rect, reach, opacity: 0, hard: [from, cell.model.count], soft: [fromLeaf, cell.model.leafCount] });
      },
    });

    const lights: Lamp[] = [], vents: Lamp[] = [], solids: THREE.Mesh[] = [], casters: Parameters<StillShade['bake']>[1] = [];
    for (const cell of cells.values()) {
      const mesh = boxed(new THREE.Mesh(cell.model.geometry(), this.paints.opaque));
      mesh.receiveShadow = true;
      casters.push({ geometry: mesh.geometry, depth: this.paints.depth });
      this.root.add(mesh);
      solids.push(mesh);
      lights.push(...cell.model.lights);
      vents.push(...cell.model.smokes);
      const [crowns, plants] = [cell.model.crowns(), cell.model.plants()].map((g, i) => {
        if (!g) return undefined;
        const cards = boxed(new THREE.Mesh(g, this.paints.cards));
        cards.receiveShadow = true;
        if (i === 0) casters.push({ geometry: g, depth: this.paints.cardDepth });
        this.root.add(cards);
        return cards;
      });
      if (plants) plants.renderOrder = 1;
      if (!cell.props.length) continue;
      const veil = boxed(new THREE.Mesh(mesh.geometry, this.paints.ghost));
      veil.visible = false;
      veil.renderOrder = -8;
      this.root.add(veil);
      this.cells.push({ mesh, veil, crowns, props: cell.props });
    }
    this.lamps = lights;
    const glow = halos(lights);
    glow.userData.own = true;
    this.root.add(glow);

    const w = this.world, [sx, sz, up] = look.from, rise = up * Math.PI / 180, flat = Math.cos(rise) / Math.hypot(sx, sz);
    w.sun.value.set(sx * flat, Math.sin(rise), sz * flat);
    w.leafShade.value = look.leafShade;
    w.dust.value.setHex(look.dust);
    w.soilTone.value.setHex(look.mud);
    w.wet.value = look.damp;
    w.haze.value.setHex(look.sun);
    const baked = bakeShade(this.renderer, solids);
    w.heights.value = baked.heights.texture;
    const pit = map.decals.find((p) => nameOf(p.image) === 'turntable');
    const ground = this.ground = new Ground(w, map, site, lights, baked, pit && { x: pit.x * S, z: pit.y * S, r: 3.265 });
    const smoke = plumes(vents);
    this.root.add(ground.mesh, air(map.id), smoke);
    this.ready = Promise.all([w.shared, w.ground(map.id), ...this.decals(map)]).then(() => {
      if (this.ground !== ground) return;
      this.still.bake(this.renderer, casters, w.sun.value);
      const keep = new Set<THREE.Object3D>([this.root, this.still.caster]);
      ground.mesh.visible = glow.visible = smoke.visible = false;
      ground.reflect(bakeMirror(this.renderer, this.scene, keep, PITCH));
      ground.mesh.visible = glow.visible = smoke.visible = true;
    });
  }

  private illuminate(x: number, z: number, dt: number) {
    // Keep the shader's light count fixed. Fade out a lamp before moving it to a new fixture.
    const distance = (p: Lamp) => (p.x - x) ** 2 + (p.z - z) ** 2;
    this.lamps.sort((a, b) => distance(a) - distance(b));
    for (let i = 0; i < this.localLights.length; i++) {
      const light = this.localLights[i];
      const p = this.lamps[i];
      if (!p) { light.intensity = 0; continue; }
      const same = light.userData.fixture === p;
      const intensity = same ? Math.min(5, Math.max(0, 8 - Math.sqrt(distance(p)))) * p.size : 0;
      light.intensity += (intensity - light.intensity) * (1 - Math.exp(-dt * 13));
      if (!same && light.intensity < 0.06) {
        light.position.set(p.x, Math.max(0.5, p.y - 0.18), p.z + 0.105);
        light.color.setHex(p.color);
        light.distance = 4.2;
        light.userData.fixture = p;
      }
    }
  }

  /** Cuts away whatever stands between the camera and a living hero, and lights the nearest lamps. */
  reveal(heroes: { x: number; y: number }[], dt: number, focus?: { x: number; y: number }) {
    this.world.time.value = performance.now() * 0.001;
    if (focus) {
      this.world.focus.value.set(focus.x * S, focus.y * S);
      this.illuminate(focus.x * S, focus.y * S, dt);
    }
    for (const cell of this.cells) {
      let visible = false;
      for (const p of cell.props) {
        const b = p.rect;
        const hides = heroes.some((h) => h.x > b.x0 - 47 && h.x < b.x1 + 47 && h.y < b.y1 + 4 && h.y > b.y0 - p.reach - 44);
        const next = hides ? Math.min(1, p.opacity + dt * 6) : Math.max(0, p.opacity - dt * 6);
        visible ||= next > 0;
        if (next === p.opacity) continue;
        p.opacity = next;
        for (const [mesh, [from, to]] of [[cell.mesh, p.hard], [cell.crowns, p.soft]] as const) {
          if (!mesh || to === from) continue;
          const attr = mesh.geometry.attributes.fade as THREE.BufferAttribute;
          attr.array.fill(next, from, to);
          attr.addUpdateRange(from, to - from);
          attr.needsUpdate = true;
        }
      }
      cell.veil.visible = visible;
    }
  }
}
