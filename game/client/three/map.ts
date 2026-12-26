import * as THREE from 'three';
import { MAPS, type MapDef, type MapId, type Prop, type Rect } from '../../shared/data/map';
import { props, rubble, signal } from './props';
import { orangeBarrier, turntable, v4 } from './propsV4';
import { PITCH, S } from './stage';
import { type Builder, type Lamp, Model, noise, Finish } from './world/model';
import { halos, materials } from './world/materials';
import { lightField, pavement, reflection } from './world/ground';
import { bridge } from './world/nature';
import { air } from './world/air';
import { dress } from './world/scenery';

interface Occluder { rect: Rect; reach: number; from: number; to: number; opacity: number }
interface Cell { model: Model; props: Occluder[] }
interface CellView { mesh: THREE.Mesh; veil: THREE.Mesh; props: Occluder[] }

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
  hospital: {
    wet_asphalt: tile('hospital/wet_asphalt'), stained_concrete: tile('hospital/stained_concrete'), dead_lawn: tile('camp/grass'),
    // Eight slabs across the image, and a slab is 60 units.
    pale_paving: { files: ['hospital/pale_paving'], size: [480, 480] },
    ...Object.fromEntries(['bay_lines', 'parking_lines', 'puddle', 'gel_drag', 'tire_marks', 'wet_papers'].map((n) => [n, { files: [`hospital/${n}`] }])),
    green_plus: { files: ['camp/green_plus'] },
  },
  railyard: {
    track_ballast: tile('railyard/track_ballast'), cinder_dirt: tile('railyard/cinder_dirt'), oil_concrete: tile('railyard/oil_concrete'),
    ...Object.fromEntries(['turntable', 'board_crossing', 'cinder_heap', 'hard_hats', 'gel_veins'].map((n) => [n, { files: [`railyard/${n}`] }])),
    // `size` is one length of track: 256 along the line, 140 across.
    track: { files: ['railyard/track'], size: [256, 140] },
    oil_stain: { files: [CAMP_OIL] },
  },
};

/** Where to load an image of a map from, and how to lay it down. `n` picks among several. */
function artFor(map: MapId, image: string, n: number) {
  const art = ART[map]?.[image.replace(/^ground\/|\.png$/g, '')];
  if (!art) return { url: `maps/${map}/${image}`, size: undefined, turn: false };
  return { url: `maps/v4/${art.files[n % art.files.length]}.webp`, size: art.size, turn: !!art.turn };
}

export function propBuilder(id: MapId, prop: Prop): Builder {
  const name=prop.image.replace(/^.*\/|\.png$/g,'');
  if(id==='city'&&name==='lamp_post'&&prop.x===2030) return signal;
  if(id==='farm'&&name==='fence') return props.farmFence;
  if(id==='hospital'&&name==='jersey_barrier_h') return orangeBarrier;
  return v4[name]??props[name];
}

export class MapScene {
  id: MapId | null = null;
  private root = new THREE.Group();
  private cells: CellView[] = [];
  private textures = new Map<string, Promise<THREE.Texture>>();
  private loader = new THREE.TextureLoader();
  private paints = materials();
  private lamps: Lamp[] = [];
  private localLights = [new THREE.PointLight(), new THREE.PointLight()];
  private current?: { map: MapDef; light: ReturnType<typeof lightField> };

  constructor(scene: THREE.Scene, private renderer: THREE.WebGLRenderer) { scene.add(this.root, ...this.localLights); }

  show(id: MapId) {
    if (id === this.id) return false;
    this.id = id;
    this.current?.light.dispose();
    this.root.traverse(o => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        if (o.material !== this.paints.ghost) o.geometry.dispose();
        if (o.userData.own) o.material.dispose();
      }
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
   * One mesh of flat textured rectangles that share an image. Corners are in sim units, and each
   * rectangle is worked out once the image size is known.
   */
  private flats(map: MapId, url: string, decal: boolean, quads: ((w: number, h: number) => { corners: [number, number][]; uv: number[]; y: number })[]) {
    const owner = this.current!;
    void this.texture(url).then((t) => {
      if (this.current !== owner) return;
      const picture = t.image as { width: number; height: number };
      const border: number[] = [], position: number[] = [], uv: number[] = [], index: number[] = [];
      quads.forEach((quad, i) => {
        const made = quad(picture.width, picture.height);
        const [x0,z0]=made.corners[0], [x1,z1]=made.corners[2];
        for (const [cx, cz] of made.corners) {
          position.push(cx * S, made.y, cz * S);
          border.push((cx-(x0+x1)/2)*S,(cz-(z0+z1)/2)*S,Math.abs(x1-x0)*S/2,Math.abs(z1-z0)*S/2);
        }
        uv.push(...made.uv);
        index.push(...[0, 2, 1, 0, 3, 2].map((k) => k + i * 4));
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('border',new THREE.Float32BufferAttribute(border,4));
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      const m = new THREE.Mesh(g, pavement(owner.map, t, url, decal, owner.light));
      m.receiveShadow = true;
      m.renderOrder = decal ? -50 : -100;
      m.userData.own = true;
      this.root.add(m);
    });
  }

  private ground(map: MapDef) {
    const groups = new Map<string, { url: string; decal: boolean; quads: Parameters<MapScene['flats']>[3] }>();
    const group = (url: string, decal: boolean) => {
      const key = `${decal} ${url}`;
      let found = groups.get(key);
      if (!found) groups.set(key, (found = { url, decal, quads: [] }));
      return found.quads;
    };
    const apron = artFor(map.id, map.ground[0].texture, 0);
    for (const [x,z,u,v] of [[-2400,-2400,7200,0],[-2400,4800,7200,7200],[-2400,0,0,4800],[4800,0,7200,4800]]) {
      const corners: [number,number][]=[[x,z],[u,z],[u,v],[x,v]];
      group(apron.url,false).push(()=>({corners,uv:corners.flatMap(([a,b])=>[a/512,b/512]),y:-.046}));
    }
    map.ground.forEach((ground, i) => {
      const [x, y, w, h] = ground.rect;
      const corners: [number, number][] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      // Tiles are anchored at the world origin, so neighbouring rects of one texture line up.
      // Later rects lie a hair higher, so they cover earlier ones.
      const art = artFor(map.id, ground.texture, i);
      group(art.url, false).push((tw, th) => {
        const [w2, h2] = art.size ?? [tw, th];
        return { corners, uv: corners.flatMap(([cx, cy]) => [cx / w2, cy / h2]), y: i * 0.00065 };
      });
    });
    // Rails: the image repeats along each line.
    for (const track of map.tracks ?? []) {
      const art = artFor(map.id, track.image, 0);
      const [length, across] = art.size ?? [256, 140];
      for (const [x0, y0, x1, y1] of track.lines) {
        const long = Math.hypot(x1 - x0, y1 - y0);
        const nx = (-(y1 - y0) / long) * (across / 2), ny = ((x1 - x0) / long) * (across / 2);
        group(art.url, true).push(() => ({
          corners: [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]],
          uv: [0, 0, long / length, 0, long / length, 1, 0, 1], y: 0.01,
        }));
      }
    }
    map.decals.forEach((decal, i) => {
      if (decal.image.endsWith('/turntable.png') || decal.image.endsWith('/track.png')) return;
      const art = artFor(map.id, decal.image, i);
      group(art.url, true).push((tw, th) => {
        // New art keeps the footprint of the image it replaces.
        const [pw, ph] = (decal.size as [number, number] | undefined) ?? art.size ?? [tw, th];
        const shrink = /leaves|newsprint|rations|casings|planks|straw|tracks|manhole|stones|puddle/.test(art.url) ? .59 :
          art.url.includes('crossing') ? .848 : 1;
        const size = new THREE.Vector2(pw * decal.scale * shrink, ph * decal.scale * shrink);
        const cos = Math.cos(decal.rot), sin = Math.sin(decal.rot);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]): [number, number] => {
          const dx = (sx * size.x) / 2, dy = (sy * size.y) / 2;
          return [decal.x + dx * cos - dy * sin, decal.y + dx * sin + dy * cos];
        });
        return { corners, uv: art.turn ? [0, 1, 0, 0, 1, 0, 1, 1] : [0, 0, 1, 0, 1, 1, 0, 1], y: 0.012 + (i % 40) * 0.0002 };
      });
    });
    for (const g of groups.values()) this.flats(map.id, g.url, g.decal, g.quads);
  }

  private build(map: MapDef) {
    const cells = new Map<string, Cell>();
    const lights: Lamp[] = [];
    const footprints: Parameters<typeof lightField>[1] = [];
    const model = (x: number,z: number) => {
      const key = Math.floor(x/9)+','+Math.floor(z/9);
      let cell = cells.get(key);
      if (!cell) cells.set(key,cell={model:new Model(),props:[]});
      return cell;
    };
    const place = (build: Builder, rect: Rect, seed: number, water = false) => {
      const w=(rect.x1-rect.x0)*S, d=(rect.y1-rect.y0)*S;
      const x=(rect.x0+rect.x1)*S/2,z=(rect.y0+rect.y1)*S/2;
      const cell=model(x,z), m=cell.model, from=m.count;
      m.solid(build,x,z,w,d,seed);
      if(!water){
        footprints.push({x,z,w,d});
        const height=m.height(from);
        if(height>.92) {
          m.box(0x594c40,w,.079,d,x,.019,z,Finish.Footprint);
          cell.props.push({rect,reach:height/Math.tan(PITCH)/S,from,to:m.count,opacity:0});
        }
      }
    };
    let n=0;
    for(const p of map.props){
      const name=p.image.replace(/^.*\/|\.png$/g,'');
      if(!p.collide){
        const x=p.x*S,z=p.y*S,m=model(x,z).model;
        m.at(x,0,z,0,()=>{
          if(name==='bridge') bridge(m,4.56,2.496,0);
          else if(name==='log') m.pipe(0x725441,[-.53,.056,-.116],[.53,.056,.116],.087);
          else m.rock(0x918679,.266,.106,.231,0,.038,0);
        });
        continue;
      }
      place(propBuilder(map.id,p),map.solids[n++],noise(p.x+3*p.y),name==='rocks');
    }
    for(const rect of map.solids.slice(n)) place(rubble,rect,noise(rect.x0+rect.y0));
    const pit=map.decals.find(p=>p.image.endsWith('/turntable.png'));
    if(pit){
      const x=pit.x*S,z=pit.y*S,m=model(x,z).model;
      m.at(x,0,z,0,()=>turntable(m,pit.size![0]*S/2));
    }
    if(map.id==='railyard'){
      const cell=model(39.75,42), m=cell.model, from=m.count;
      for(const x of [37,42.5]) m.box(0xc68f30,.321,.31,5.39,x,4,42,Finish.Iron);
      m.box(0xc68f30,5.83,.348,.444,39.75,4.312,42,Finish.Iron);
      cell.props.push({rect:{x0:3680,x1:4270,y0:3930,y1:4470},reach:330,from,to:m.count,opacity:0});
    }
    dress(map,(x,z)=>model(x,z).model);
    for(const cell of cells.values()){
      const mesh=new THREE.Mesh(cell.model.geometry(),this.paints.opaque);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.customDepthMaterial=this.paints.depth;
      this.root.add(mesh);
      lights.push(...cell.model.lights);
      if(!cell.props.length) continue;
      const veil = new THREE.Mesh(mesh.geometry,this.paints.ghost);
      veil.visible=false;
      veil.renderOrder=-8;
      this.root.add(veil);
      this.cells.push({ mesh, veil, props:cell.props });
    }
    this.lamps=lights;
    const glow=halos(lights);
    glow.userData.own=true;
    this.root.add(glow);
    const wet=map.id==='hospital'||map.id==='city';
    const image=wet?reflection(this.renderer,this.root.children.filter((m): m is THREE.Mesh => m instanceof THREE.Mesh && m.material===this.paints.opaque),PITCH):undefined;
    this.current={map,light:lightField(lights,footprints,image)};
    this.root.add(air(map.id));
    this.ground(map);
  }

  private illuminate(x:number,z:number,dt:number) {
    // Keep the shader's light count fixed. Fade out a lamp before moving it to a new fixture.
    const distance = (p:Lamp) => (p.x-x)**2+(p.z-z)**2;
    this.lamps.sort((a,b)=>distance(a)-distance(b));
    for(let i=0;i<this.localLights.length;i++){
      const light=this.localLights[i];
      const p=this.lamps[i];
      if(!p){light.intensity=0;continue;}
      const same=light.userData.fixture===p;
      const intensity=same?Math.min(5,Math.max(0,8-Math.sqrt(distance(p))))*p.size:0;
      light.intensity+=(intensity-light.intensity)*(1-Math.exp(-dt*13));
      if(!same&&light.intensity<.06) {
        light.position.set(p.x,Math.max(.5,p.y-.18),p.z+.105);
        light.color.setHex(p.color);
        light.distance=4.2;
        light.userData.fixture=p;
      }
    }
  }

  reveal(heroes: {x:number;y:number}[], dt: number, focus?: {x:number;y:number}) {
    this.paints.wind.value=performance.now()*.001;
    if(focus) this.illuminate(focus.x*S,focus.y*S,dt);
    for(const cell of this.cells){
      let visible=false;
      for(const p of cell.props){
        const b=p.rect;
        const hides=heroes.some(h=>h.x>b.x0-47 && h.x<b.x1+47 && h.y<b.y1+4 && h.y>b.y0-p.reach-44);
        const next = hides ? Math.min(1,p.opacity+dt*6) : Math.max(0,p.opacity-dt*6);
        visible ||= next>0;
        if(next===p.opacity) continue;
        p.opacity=next;
        const attr=cell.mesh.geometry.attributes.fade as THREE.BufferAttribute;
        attr.array.fill(next,p.from,p.to);
        attr.addUpdateRange(p.from,p.to-p.from);
        attr.needsUpdate=true;
      }
      cell.veil.visible=visible;
    }
  }
}
