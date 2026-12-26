// What a test bot does with one tick: keep off the zombies and the warnings, do the objective,
// revive, pick up, and cast everything as soon as it is ready. It reads the world directly,
// which a real client cannot, so it says nothing about what a player can see.
import { FlowField, clearLine } from '../server/sim/nav';
import { inStrip, isAlive, type Player } from '../server/sim/players';
import type { World } from '../server/sim/world';
import { DODGE_BIT } from '../shared/data/abilityBar';
import { HEROES } from '../shared/data/heroes';
import { MAP_SIZE } from '../shared/data/map';
import type { InputMsg } from '../shared/protocol';

type Point = { x: number; y: number };
export type BotInput = Omit<InputMsg, 't' | 's'>;

/** `turn` is which way this bot circles. Nothing here is random, so a seed replays. */
export function makeBrain(turn = 0) {
  const field = new FlowField();
  const out = { x: 0, y: 0 };
  let tick = 0;
  let spin = turn % 2 ? -1 : 1;

  function goal(world: World, p: Player): { at: Point; keep: number } {
    const down = world.players.find((o) => o !== p && o.life.kind === 'downed');
    if (down) return { at: down, keep: 40 };
    const q = world.quest;
    if (q) {
      if (q.phase !== 'active') return { at: q, keep: 40 };
      if (q.kind === 'domination') {
        const open = q.zones.filter((z) => !z.done);
        if (open.length) return { at: open[0], keep: 60 };
      }
      if (q.kind === 'flag' && q.flag) {
        if (q.carrier === p.id) return { at: q.base!, keep: 0 };
        return { at: q.flag, keep: q.carrier ? 160 : 0 };
      }
      if (q.generator) return { at: q.generator, keep: 150 };
      if (q.hunt) return { at: { x: world.enemies.x[q.hunt.i], y: world.enemies.y[q.hunt.i] }, keep: 320 };
    }
    const b = world.boss;
    // Near enough for the hero's own weapon to land. Her body is 150 wide from the middle.
    if (b) {
      const keep = 150 + Math.min(270, HEROES[p.hero].weapon.range * 0.6);
      return { at: { x: world.enemies.x[b.idx], y: world.enemies.y[b.idx] }, keep };
    }
    let best: Point | null = null;
    let bestD = 700 ** 2;
    for (const item of world.pickups) {
      const d = (item.x - p.x) ** 2 + (item.y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = item; }
    }
    if (best) return { at: best, keep: 0 };
    const alive = world.players.filter(isAlive);
    return {
      at: { x: alive.reduce((s, o) => s + o.x, 0) / (alive.length || 1), y: alive.reduce((s, o) => s + o.y, 0) / (alive.length || 1) },
      keep: 200,
    };
  }

  return (world: World, p: Player): BotInput => {
    tick++;
    if (tick % 240 === 0) spin = -spin;
    const { at, keep } = goal(world, p);
    let mx = 0, my = 0;
    const dx = at.x - p.x, dy = at.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > keep) {
      mx = dx / d;
      my = dy / d;
      if (!clearLine(world.map, p.x, p.y, at.x, at.y)) {
        field.build(world.map, at.x, at.y);
        if (field.step(p.x, p.y, out)) { mx = out.x; my = out.y; }
      }
    } else {
      // Circle the goal, so there is always somewhere the zombies are not.
      mx = (-dy / d) * spin * 0.7;
      my = (dx / d) * spin * 0.7;
    }

    // Stay near the others, so there is someone to stand over you when you fall.
    const mates = world.players.filter((o) => o !== p && isAlive(o));
    if (mates.length) {
      const tx = mates.reduce((sum, o) => sum + o.x, 0) / mates.length - p.x;
      const ty = mates.reduce((sum, o) => sum + o.y, 0) / mates.length - p.y;
      const far = Math.hypot(tx, ty);
      if (far > 240 && world.quest?.carrier !== p.id) { mx += (tx / far) * 0.9; my += (ty / far) * 0.9; }
    }

    const { alive, x, y, high } = world.enemies;
    let nearest = Infinity;
    const look = { x: p.x + mx * 300, y: p.y + my * 300 };
    for (let i = 0; i < high; i++) {
      if (!alive[i]) continue;
      const ex = p.x - x[i], ey = p.y - y[i];
      const dd = ex * ex + ey * ey;
      if (dd < nearest) { nearest = dd; look.x = x[i]; look.y = y[i]; }
      if (dd > 260 ** 2 || dd < 1) continue;
      const push = 5000 / dd;
      mx += (ex / Math.sqrt(dd)) * push;
      my += (ey / Math.sqrt(dd)) * push;
    }

    // Get out of marked ground.
    for (const t of world.telegraphs) {
      if (t.owner) continue;
      const rx = p.x - t.x, ry = p.y - t.y;
      if (t.len) {
        const a = t.a ?? 0;
        if (t.gap !== undefined && t.gap >= 0) {
          const along = rx * Math.cos(a) + ry * Math.sin(a);
          const way = Math.sign(t.gap - along);
          if (Math.abs(t.gap - along) > 50) { mx += Math.cos(a) * way * 3; my += Math.sin(a) * way * 3; }
        } else if (inStrip({ x: t.x, y: t.y, r: t.r, a, len: t.len }, p.x, p.y, 40)) {
          const side = rx * -Math.sin(a) + ry * Math.cos(a) >= 0 ? 1 : -1;
          mx += -Math.sin(a) * side * 4;
          my += Math.cos(a) * side * 4;
        }
      } else if (Math.hypot(rx, ry) < t.r + 50) {
        const away = Math.hypot(rx, ry) || 1;
        mx += (rx / away) * 4;
        my += (ry / away) * 4;
      }
    }
    if (p.x < 200) mx += 1;
    if (p.x > MAP_SIZE - 200) mx -= 1;
    if (p.y < 200) my += 1;
    if (p.y > MAP_SIZE - 200) my -= 1;

    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const q = world.quest;
    return {
      mx, my, ax: Math.round(look.x), ay: Math.round(look.y), am: 'cursor' as const,
      // Dodge out of a crowd, cast as soon as anything is ready.
      k: (tick % 10 === 0 ? 15 : 0) | (nearest < 110 ** 2 ? DODGE_BIT : 0),
      u: q?.phase === 'waiting' && Math.hypot(q.x - p.x, q.y - p.y) < 90,
    };
  };
}
