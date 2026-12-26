// Things that live on their own after being created: projectiles, ground zones, telegraphs, timers.
import { PROJ_KINDS, ZONE_KINDS, circleType, type ProjKind, type ZoneKind } from '../../shared/protocol';
import { MAP_SIZE } from '../../shared/data/map';
import { forEachInCircle } from './enemies';
import type { World } from './world';

export interface Projectile {
  id: number;
  kind: number;
  owner: number; // player id, 0 = hostile. Sets the colour the client draws it in
  x: number; y: number;
  vx: number; vy: number;
  age: number;
  ttl: number;
  r: number;
  lob: boolean; // flies over foes and only acts when it lands
  /** Replaces straight flight. Returns true when the projectile is done. */
  move?: (p: Projectile, dt: number) => boolean;
  hit: Set<number>;
  onHit?: (enemy: number, p: Projectile) => boolean; // true removes the projectile
  onEnd?: (p: Projectile) => void;
}

export interface Zone {
  id: number;
  kind: number;
  owner: number; // player id, 0 = hostile
  x: number; y: number;
  r: number;
  ttl: number;
  every: number; // seconds between ticks, 0 = every step
  next: number;
  dr?: number; // damage reduction for players standing inside
  rally?: boolean; // Wolf call: carbine hits slow at once
  taunt?: number; // player id that ordinary foes inside will target
  lure?: number; // ordinary foes within this distance walk to the center
  speed?: boolean; // Slip seam: heroes on this strip move faster
  follow?: number; // player id the zone walks with
  weaponRate?: boolean; // Lead the pack: heroes inside attack faster
  coals?: boolean; // Coal bed: rolling across these resets Stoked clay
  a?: number; // direction of a strip
  len?: number; // length of a strip, which then starts at x,y with half width r
  gap?: number; // distance along a strip of the middle of its safe gap
  tick: (z: Zone) => boolean | void; // true removes the zone
}

export interface Telegraph {
  id: number;
  x: number; y: number;
  r: number; // circle radius, or half width of a rect
  len: number; // 0 = circle or cone
  a: number;
  arc: number; // a cone of this many radians when above 0
  gap: number; // for a wall: distance along it of the middle of the safe gap, -1 = none
  ct: number; // index in CIRCLE_TYPES
  shot?: boolean; // a thrown attack that Floodgate can knock down
  t: number;
  dur: number;
  owner: number; // player id, 0 = hostile
  fire?: () => void;
}

export function spawnProjectile(
  world: World,
  kind: ProjKind,
  init: Partial<Projectile> & Pick<Projectile, 'owner' | 'x' | 'y' | 'vx' | 'vy' | 'ttl' | 'r'>,
): Projectile {
  const p: Projectile = {
    lob: false, age: 0, hit: new Set(), ...init,
    id: world.newId(), kind: PROJ_KINDS.indexOf(kind),
  };
  world.projectiles.push(p);
  return p;
}

export function addZone(world: World, kind: ZoneKind, init: Omit<Zone, 'id' | 'kind' | 'next'>): Zone {
  const z: Zone = { ...init, id: world.newId(), kind: ZONE_KINDS.indexOf(kind), next: init.every };
  world.zones.push(z);
  return z;
}

type Optional = 'len' | 'a' | 'owner' | 'arc' | 'gap' | 'ct';

export function addTelegraph(world: World, init: Omit<Telegraph, 'id' | 'dur' | Optional> & Partial<Pick<Telegraph, Optional>>): Telegraph {
  // A mark with no type is a hero's own strike on its way, or an enemy's warning.
  const ct = circleType(init.owner ? 'damage' : 'warnEnemy');
  const t: Telegraph = { len: 0, a: 0, owner: 0, arc: 0, gap: -1, ct, ...init, id: world.newId(), dur: init.t };
  world.telegraphs.push(t);
  return t;
}

export const later = (world: World, seconds: number, run: () => void) =>
  world.timers.push({ at: world.time + seconds, run });

function hitAlong(world: World, p: Projectile): boolean {
  if (p.lob || !p.onHit) return false;
  let done = false;
  forEachInCircle(world, p.x, p.y, p.r, (i) => {
    const id = world.enemies.id[i];
    if (done || p.hit.has(id)) return;
    p.hit.add(id);
    done = p.onHit!(i, p);
  });
  return done;
}

function updateProjectile(world: World, p: Projectile, dt: number): boolean {
  p.age += dt;
  const steps = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy) * dt) / 40));
  for (let s = 0; s < steps; s++) {
    if (p.move) {
      if (p.move(p, dt / steps)) return true;
    } else {
      p.x += (p.vx * dt) / steps;
      p.y += (p.vy * dt) / steps;
    }
    if (hitAlong(world, p)) return true;
  }
  const offMap = !p.move && (p.x < 0 || p.y < 0 || p.x > MAP_SIZE || p.y > MAP_SIZE);
  if (p.age >= p.ttl || offMap) {
    p.onEnd?.(p);
    return true;
  }
  return false;
}

/** Removes finished entries in place, keeping ones that callbacks append while we walk. */
function sweep<T>(list: T[], done: (item: T) => boolean) {
  let keep = 0;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!done(item)) list[keep++] = item;
  }
  list.length = keep;
}

export function updateEffects(world: World, dt: number) {
  sweep(world.timers, (timer) => {
    if (timer.at > world.time) return false;
    timer.run();
    return true;
  });
  sweep(world.projectiles, (p) => updateProjectile(world, p, dt));
  sweep(world.zones, (z) => {
    if (z.follow) {
      const p = world.players.find((o) => o.id === z.follow);
      if (p) { z.x = p.x; z.y = p.y; }
    }
    z.ttl -= dt;
    let done = false;
    z.next -= dt;
    if (z.next <= 0) {
      z.next += z.every;
      done = z.tick(z) === true;
    }
    return done || z.ttl <= 0;
  });
  sweep(world.telegraphs, (t) => {
    t.t -= dt;
    if (t.t > 0) return false;
    t.fire?.();
    return true;
  });
}
