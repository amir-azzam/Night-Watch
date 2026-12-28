// Struct-of-arrays enemy pool. Indices stay stable for the life of an enemy; a slot freed
// during a tick is only reused after flush(), so loops and the spatial hash never alias.
import { ENEMY_CAPACITY as CAPACITY } from '../../shared/data/enemies';
export { CAPACITY };

/** Bits of `role`. A summoned zombie drops nothing. */
export const ROLE = { summon: 1, siege: 2, hunted: 4, root: 8 } as const;

export class EnemyPool {
  readonly alive = new Uint8Array(CAPACITY);
  readonly type = new Uint8Array(CAPACITY);
  readonly id = new Uint32Array(CAPACITY);
  readonly x = new Float32Array(CAPACITY);
  readonly y = new Float32Array(CAPACITY);
  readonly hp = new Float32Array(CAPACITY);
  readonly maxHp = new Float32Array(CAPACITY);
  readonly target = new Int32Array(CAPACITY);
  readonly attackCd = new Float32Array(CAPACITY);
  readonly contactCd = new Float32Array(CAPACITY);
  readonly windup = new Float32Array(CAPACITY);
  readonly swell = new Float32Array(CAPACITY);
  readonly slowUntil = new Float64Array(CAPACITY);
  readonly slowBy = new Float32Array(CAPACITY);
  readonly stunUntil = new Float64Array(CAPACITY);
  readonly hitUntil = new Float64Array(CAPACITY);
  readonly orb = new Float32Array(CAPACITY);
  readonly role = new Uint8Array(CAPACITY);
  readonly chase = new Int32Array(CAPACITY);
  readonly seen = new Uint8Array(CAPACITY);
  readonly rush = new Float32Array(CAPACITY);
  readonly rushA = new Float32Array(CAPACITY);
  readonly markUntil = new Float64Array(CAPACITY);
  readonly bleedUntil = new Float64Array(CAPACITY);
  readonly bleedBy = new Int32Array(CAPACITY);
  readonly bleedDps = new Float32Array(CAPACITY);
  readonly burnUntil = new Float64Array(CAPACITY);
  readonly burnBy = new Int32Array(CAPACITY);
  readonly burnDps = new Float32Array(CAPACITY);
  readonly calledUntil = new Float64Array(CAPACITY);
  readonly calledBy = new Int32Array(CAPACITY);
  readonly chillUntil = new Float64Array(CAPACITY);
  readonly giantUntil = new Float64Array(CAPACITY);

  /** One past the highest slot ever used. */
  high = 0;
  count = 0;
  private free: number[] = [];
  private freed: number[] = [];

  spawn(type: number, id: number, x: number, y: number, hp: number): number {
    const i = this.free.pop() ?? (this.high < CAPACITY ? this.high++ : -1);
    if (i < 0) return -1;
    this.alive[i] = 1;
    this.type[i] = type;
    this.id[i] = id;
    this.x[i] = x;
    this.y[i] = y;
    this.hp[i] = this.maxHp[i] = hp;
    this.target[i] = 0;
    this.attackCd[i] = 1;
    this.contactCd[i] = 0;
    this.windup[i] = 0;
    this.swell[i] = -1;
    this.slowUntil[i] = this.stunUntil[i] = this.hitUntil[i] = 0;
    this.markUntil[i] = this.bleedUntil[i] = this.giantUntil[i] = this.burnUntil[i] = this.chillUntil[i] = 0;
    this.bleedDps[i] = 25;
    this.burnBy[i] = this.burnDps[i] = this.calledBy[i] = 0;
    this.calledUntil[i] = 0;
    this.slowBy[i] = this.orb[i] = this.rush[i] = this.rushA[i] = 0;
    this.role[i] = this.seen[i] = 0;
    this.chase[i] = this.bleedBy[i] = 0;
    this.count++;
    return i;
  }

  release(i: number) {
    if (!this.alive[i]) return;
    this.alive[i] = 0;
    this.count--;
    this.freed.push(i);
  }

  flush() {
    for (const i of this.freed) this.free.push(i);
    this.freed.length = 0;
  }
}
