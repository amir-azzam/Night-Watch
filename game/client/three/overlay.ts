// Hero labels are placed first and drawn last: the damage numbers make room for them.
import { overlaps, type Box } from '../markers';
import type { Stage } from './stage';

/** Hits on one target within this many seconds add up into the total shown. */
export const WINDOW = 0.35;
export const LINGER = 0.7;
export const NUMBER_CAP = 24;
const RISE = 22;
const RISE_SECONDS = 0.25;
const FONT = '"IBM Plex Sans", system-ui, sans-serif';
/** Your own hero's body around its chest, which numbers keep off. */
const BODY = { x: 26, up: 46, down: 34 };

export interface Hit { x: number; y: number; up: number; value: number; key: number; big: boolean }
export interface Total extends Hit { bornAt: number; windowAt: number; hitAt: number }

/** Key -1 is the boss, whose total is never evicted. */
export class Ledger {
  private totals = new Map<number, Total>();

  add(now: number, hit: Hit) {
    const held = this.totals.get(hit.key);
    if (held && now - held.hitAt < LINGER) {
      // The next window replaces the total on show instead of growing it for ever.
      if (now - held.windowAt >= WINDOW) {
        held.value = 0;
        held.windowAt = now;
      }
      held.value += hit.value;
      held.x = hit.x;
      held.y = hit.y;
      held.up = hit.up;
      held.big ||= hit.big;
      held.hitAt = now;
      return;
    }
    if (!held && this.totals.size >= NUMBER_CAP && !this.makeRoom(hit.big)) return;
    this.totals.set(hit.key, { ...hit, bornAt: now, windowAt: now, hitAt: now });
  }

  private makeRoom(big: boolean) {
    let victim: Total | undefined;
    for (const t of this.totals.values()) {
      if (t.key === -1 || (t.big && !big)) continue;
      if (!victim || (victim.big && !t.big) || (victim.big === t.big && t.hitAt < victim.hitAt)) victim = t;
    }
    if (victim) this.totals.delete(victim.key);
    return !!victim;
  }

  live(now: number) {
    for (const [key, t] of this.totals) if (now - t.hitAt >= LINGER) this.totals.delete(key);
    const rank = (t: Total) => (t.key === -1 ? 2 : t.big ? 1 : 0);
    return [...this.totals.values()].sort((a, b) => rank(b) - rank(a) || b.hitAt - a.hitAt);
  }

  clear() {
    this.totals.clear();
  }
}

export interface Tag {
  id: number;
  x: number; y: number; up: number;
  name: string;
  color: string;
  hp: number; // 0 to 1
  hpColor: string;
  shield: number; // 0 to 1, no bar at 0
  status: string;
  mine: boolean;
}

const BAR = 56;
const STATUS_HEIGHT = 16;
const LEADER_AT = 6; // px of lift from which a line ties a label back to its hero
const HOLD = 6; // px of extra room a label wants before it drops back down

/** A label's rectangle around its anchor on screen, `lift` px above its own place. */
export const tagBox = (px: number, py: number, width: number, status: boolean, lift = 0): Box => ({
  left: px - width / 2, right: px + width / 2,
  top: py - 17 - (status ? STATUS_HEIGHT : 0) - lift, bottom: py + 11 - lift,
});

export interface Anchor { id: number; px: number; py: number; width: number; status: boolean; mine: boolean }

/**
 * Lifts each label until none lies on another: yours stays put, then by id, so a stack keeps its
 * order. `lifts` carries the last frame's, so a label does not jump back and forth.
 */
export function stackTags(anchors: Anchor[], lifts: Map<number, number>) {
  const placed: { id: number; box: Box; lift: number }[] = [];
  const order = [...anchors].sort((a, b) => Number(b.mine) - Number(a.mine) || a.id - b.id);
  for (const { id, px, py, width, status } of order) {
    const box = (lift: number) => tagBox(px, py, width, status, lift);
    const hits = (lift: number, room: number) => placed.filter((p) => overlaps(box(lift), p.box, room));
    let lift = lifts.get(id) && hits(0, HOLD).length ? lifts.get(id)! : 0;
    for (let under = hits(lift, 0); under.length; under = hits(lift, 0)) {
      lift = Math.ceil(box(0).bottom - Math.min(...under.map((p) => p.box.top))) + 2;
    }
    lifts.set(id, lift);
    placed.push({ id, box: box(lift), lift });
  }
  return placed;
}

export interface Wanted { px: number; py: number; width: number; height: number; big: boolean; key: number }

/**
 * Finds each number a place clear of the reserved rectangles and of the numbers before it, in the
 * order given. A big one climbs as far as it must. A small one that finds no room is left out.
 */
export function placeNumbers(numbers: Wanted[], reserved: Box[]) {
  const taken = [...reserved];
  const out: { key: number; px: number; py: number; box: Box }[] = [];
  for (const n of numbers) {
    const step = n.height + 2, side = n.width + 4;
    const tries: [number, number][] = [[0, 0], [0, -step], [-side, 0], [side, 0], [0, -2 * step]];
    if (n.big) for (let k = 3; k <= 12; k++) tries.push([0, -k * step]);
    for (const [dx, dy] of tries) {
      const px = n.px + dx, py = n.py + dy;
      const box = { left: px - n.width / 2, right: px + n.width / 2, top: py - n.height / 2, bottom: py + n.height / 2 };
      if (taken.some((other) => overlaps(box, other, 1))) continue;
      taken.push(box);
      out.push({ key: n.key, px, py, box });
      break;
    }
  }
  return out;
}

export class Overlay {
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private ledger = new Ledger();
  private tags: Tag[] = [];
  private lifts = new Map<number, number>();
  private time = 0;
  private at = { x: 0, y: 0 };
  private fontSize = 0;
  private widths = new Map<string, number>();
  private laid: ReturnType<Overlay['layTags']> | null = null;
  /** What the last frame drew, for the checks. */
  private shown = { numbers: [] as { key: number; box: Box }[], labels: [] as { id: number; box: Box; lift: number }[] };

  constructor(parent: HTMLElement, private stage: Stage) {
    this.canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    parent.append(this.canvas);
    // Widths measured in the fallback font are wrong once the real one arrives.
    document.fonts.addEventListener('loadingdone', () => this.widths.clear());
  }

  begin() {
    const ratio = Math.min(window.devicePixelRatio, 1.5);
    const { width, height } = this.stage;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      // Resizing a canvas resets its context, font included.
      this.fontSize = 0;
    }
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.g.clearRect(0, 0, width, height);
    this.tags = [];
    this.laid = null;
  }

  /** A health bar above a sim point, `up` world units off the ground. */
  bar(x: number, y: number, up: number, width: number, frac: number, color: string, lower = 0, height = 5) {
    const { x: px, y: py } = this.stage.project(x, y, up, this.at);
    this.rect(px, py + lower, width, frac, color, height);
  }

  private rect(px: number, py: number, width: number, frac: number, color: string, height: number) {
    const left = Math.round(px - width / 2), top = Math.round(py);
    this.g.fillStyle = 'rgba(12,14,16,0.85)';
    this.g.fillRect(left - 1, top - 1, width + 2, height + 2);
    this.g.fillStyle = color;
    this.g.fillRect(left, top, width * Math.max(0, Math.min(1, frac)), height);
  }

  private font(size: number) {
    if (size === this.fontSize) return;
    this.fontSize = size;
    this.g.font = `600 ${size}px ${FONT}`;
  }

  private write(text: string, px: number, py: number, color: string, size: number) {
    const g = this.g;
    this.font(size);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,0.85)';
    g.strokeText(text, px, py);
    g.fillStyle = color;
    g.fillText(text, px, py);
  }

  private width(text: string, size: number) {
    const key = `${size} ${text}`;
    let width = this.widths.get(key);
    if (width === undefined) {
      this.font(size);
      if (this.widths.size >= 2000) this.widths.clear();
      this.widths.set(key, (width = this.g.measureText(text).width));
    }
    return width;
  }

  /** Only queued here. `drawTags` paints it. */
  hero(tag: Tag) {
    this.tags.push(tag);
  }

  hurt(x: number, y: number, up: number, value: number, key: number, big = false) {
    if (value >= 1) this.ledger.add(this.time, { x, y, up, value, key, big });
  }

  private layTags() {
    const anchors = this.tags.map((t) => {
      const { x: px, y: py } = this.stage.project(t.x, t.y, t.up, this.at);
      const width = Math.ceil(Math.max(BAR + 2, this.width(t.name, 11) + 4, t.status ? this.width(t.status, 13) + 4 : 0));
      return { id: t.id, px, py, width, status: !!t.status, mine: t.mine };
    });
    const placed = stackTags(anchors, this.lifts);
    return placed.map((p) => ({ ...p, ...anchors.find((a) => a.id === p.id)! }));
  }

  /** `spare` is your own hero's sim position. */
  drawNumbers(dt: number, spare?: { x: number; y: number }) {
    this.time += dt;
    const reserved = (this.laid = this.layTags()).map((t) => t.box);
    if (spare) {
      const body = this.stage.project(spare.x, spare.y, 0.95, { x: 0, y: 0 });
      reserved.push({ left: body.x - BODY.x, right: body.x + BODY.x, top: body.y - BODY.up, bottom: body.y + BODY.down });
    }
    const live = this.ledger.live(this.time);
    const numbers = live.map((t) => {
      const { x: px, y: py } = this.stage.project(t.x, t.y, t.up, this.at);
      const size = t.big ? 18 : 13;
      const rise = RISE * Math.min(1, (this.time - t.bornAt) / RISE_SECONDS);
      return { px, py: py - rise, width: Math.ceil(this.width(String(Math.round(t.value)), size)) + 2, height: size, big: t.big, key: t.key };
    });
    const placed = placeNumbers(numbers, reserved);
    for (const { key, px, py } of placed) {
      const t = live.find((o) => o.key === key)!;
      const k = (this.time - t.hitAt) / LINGER;
      this.g.globalAlpha = k < 0.6 ? 1 : (1 - k) / 0.4;
      this.write(String(Math.round(t.value)), px, py, t.big ? '#ffd36a' : '#ffffff', t.big ? 18 : 13);
    }
    this.g.globalAlpha = 1;
    this.shown.numbers = placed.map(({ key, box }) => ({ key, box }));
  }

  /** The hero labels, after everything else so nothing lies on them. */
  drawTags() {
    const placed = this.laid ?? this.layTags();
    // Every leader goes down before any label, so no line crosses a name.
    for (const { id, px, py, box, lift } of placed) {
      if (lift < LEADER_AT) continue;
      this.g.strokeStyle = this.tags.find((o) => o.id === id)!.color;
      this.g.lineWidth = 1.5;
      this.g.beginPath();
      this.g.moveTo(px, box.bottom);
      this.g.lineTo(px, py + 8);
      this.g.stroke();
    }
    for (const { id, px, py, lift } of placed) {
      const t = this.tags.find((o) => o.id === id)!;
      const y = py - lift;
      this.rect(px, y - 1, BAR, t.hp, t.hpColor, 5);
      if (t.shield > 0) this.rect(px, y + 6, BAR, t.shield, '#9cc7ff', 3);
      this.write(t.name, px, y - 10, t.color, 11);
      if (t.status) this.write(t.status, px, y - 25, '#ffffff', 13);
    }
    this.shown.labels = placed.map(({ id, box, lift }) => ({ id, box, lift }));
  }

  report() {
    return this.shown;
  }

  clear() {
    this.ledger.clear();
    this.tags = [];
    this.lifts.clear();
    this.shown = { numbers: [], labels: [] };
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
