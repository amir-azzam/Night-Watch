// The renderer's shape, the keys, your own hero's prediction, the input sent to the server, shot
// sounds and the off screen arrows. Nothing here draws.
import { DODGE_BIT, slotBit } from '../shared/data/abilityBar';
import { MAPS } from '../shared/data/map';
import { PICKUP_KINDS, PROJ_KINDS, PROJ_STRIDE, type Fx, type PlayerSnap, type Snapshot } from '../shared/protocol';
import type { AimMode } from '../shared/types';
import { SHOT_SOUND, castSound, type Sfx } from './audio/cues';
import { HERO_FIRE } from './anim/profiles';
import type { Interpolator } from './interp';
import { placeMarker, type Box } from './markers';
import { mapQuestPoints, questPoints } from './draw/quest';
import type { Net } from './net';
import { Predictor } from './predict';
import { chooseAim, onAimChosen, settings } from './settings';
import { AIM_CYCLE } from './ui/parts';

export interface Arrow { x: number; y: number; angle: number; kind: 'mate' | 'loot' | 'goal'; label: string }

export interface GameDeps {
  net: Net;
  interp: Interpolator;
  you: () => number;
  onFrame: (info: { arrows: Arrow[]; fps: number; entities: number }) => void;
  /** The parts of the screen the HUD covers. */
  hudBoxes: () => Box[];
  sound: (name: Sfx, loudness?: number) => void;
}

/** What main.ts needs from whatever draws the run. */
export interface Renderer {
  aimMode: AimMode;
  addFx(list: Fx[]): void;
  watchShots(snap: Snapshot): void;
  reset(): void;
  /** What the screenshot scripts read, exposed with ?debug=1. */
  animReport(): object;
}

type Point = { x: number; y: number };

const CAST_KEYS: Record<string, number> = { KeyQ: 0, KeyE: 1, KeyF: 2, KeyR: 3 };
const HELD = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
};

export class Controls {
  aim: AimMode = settings.aim;
  private held = new Set<string>();
  private casts = 0; // ability keys pressed since the last input message
  private seq = 0;
  private sendIn = 0;
  private predictor = new Predictor();
  private predictedFrom: Snapshot | null = null; // the last snapshot the prediction took in
  private sentAt = new Map<number, number>(); // input number to when it was sent
  private sentMove = '';
  private facing = { x: 1, y: 0 };
  private wantsDodge = false;
  private dodgedAt = -1e9;

  constructor(private deps: Pick<GameDeps, 'net' | 'you'>) {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      this.held.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyC') chooseAim(AIM_CYCLE[(AIM_CYCLE.indexOf(this.aim) + 1) % AIM_CYCLE.length]);
      if (e.code === 'Space') {
        this.wantsDodge = true;
        e.preventDefault();
      }
      const slot = CAST_KEYS[e.code];
      if (slot !== undefined) {
        this.casts |= slotBit(slot);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    onAimChosen((mode) => { this.aim = mode; });
    // A key released while the window was away would otherwise stay down.
    window.addEventListener('blur', () => this.held.clear());
  }

  reset() {
    this.predictor.reset();
    this.predictedFrom = null;
    this.sentAt.clear();
    this.wantsDodge = false;
    this.aim = settings.aim;
    this.casts = 0;
  }

  private down(keys: string[]) {
    return keys.some((k) => this.held.has(k));
  }

  move(): Point {
    return {
      x: Number(this.down(HELD.right)) - Number(this.down(HELD.left)),
      y: Number(this.down(HELD.down)) - Number(this.down(HELD.up)),
    };
  }

  /**
   * Dodges and predicts your own hero for one drawn frame. Returns the players with your hero
   * where the prediction has it.
   */
  players(now: number, dt: number, latest: Snapshot, drawn: PlayerSnap[]): PlayerSnap[] {
    const move = this.move();
    const fighting = latest.ph === 'running' || latest.ph === 'boss';
    if (move.x || move.y) {
      const len = Math.hypot(move.x, move.y);
      this.facing = { x: move.x / len, y: move.y / len };
    }
    this.dodge(now, latest, move, fighting);
    const mine = this.predict(now, latest, move, fighting ? dt : 0);
    const you = this.deps.you();
    return drawn.map((p) => (p.id === you && mine ? { ...p, x: mine.x, y: mine.y } : p));
  }

  /** Sends the dodge to the server, and starts it on screen at once when it is ready. */
  private dodge(now: number, latest: Snapshot, move: Point, fighting: boolean) {
    if (!this.wantsDodge) return;
    this.wantsDodge = false;
    const me = latest.ps.find((p) => p.id === this.deps.you());
    if (!fighting || !me || me.ls !== 0) return;
    this.casts |= DODGE_BIT;
    // The snapshot does not know about a dodge sent a moment ago, so that one is remembered here.
    if (latest.me?.dodge === 0 && !me.dsh && now - this.dodgedAt > 500) {
      this.dodgedAt = now;
      this.predictor.dodge(now, move, this.facing);
    }
  }

  /** Moves your own hero at once, and folds in what the server says as it arrives. */
  private predict(now: number, latest: Snapshot, move: Point, dt: number) {
    const server = latest.ps.find((p) => p.id === this.deps.you());
    if (!server || server.ls !== 0 || !latest.me) {
      this.predictor.reset();
      return null;
    }
    if (latest !== this.predictedFrom) {
      this.predictedFrom = latest;
      const sentAt = this.sentAt.get(latest.me.ack) ?? now - Math.max(0, server.pg);
      this.predictor.correct(now, { x: server.x, y: server.y, sentAt, dashing: server.dsh });
    }
    return this.predictor.step(server, { now, dt, move, speed: latest.me.speed, map: MAPS[latest.map], arena: latest.boss?.arena });
  }

  /** `cursor` is the mouse in world units. */
  send(deltaMs: number, cursor: Point) {
    this.sendIn -= deltaMs;
    const move = this.move();
    // A change of direction or a key press does not wait for the next slot.
    const moving = `${move.x},${move.y}`;
    if (this.sendIn > 0 && !this.casts && moving === this.sentMove) return;
    this.sentMove = moving;
    this.sendIn = 1000 / 30;
    this.sentAt.set(++this.seq, performance.now());
    this.sentAt.delete(this.seq - 120);
    this.deps.net.send({
      t: 'in', s: this.seq, mx: move.x, my: move.y,
      ax: Math.round(cursor.x), ay: Math.round(cursor.y), am: this.aim, k: this.casts,
      u: false, // nothing is held to use anything
    });
    this.casts = 0;
  }
}

/** Turns the sim's events into sounds, and works out which hero's weapon just fired. */
export class ShotWatch {
  private shotIds = new Set<number>();
  count = 0;

  constructor(
    private deps: Pick<GameDeps, 'interp' | 'you' | 'sound'>,
    private fired: (p: PlayerSnap, angle: number) => void,
    private cast: (owner: number, angle: number, heavy?: boolean) => void,
  ) {}

  reset() {
    this.shotIds.clear();
  }

  /** Allies are heard more quietly than you. */
  private loudness(owner: number) {
    return owner === this.deps.you() ? 1 : 0.5;
  }

  fx(list: Fx[]) {
    // A melee signature weapon shows itself as a swing centred on its owner.
    for (const f of list) {
      if (f.k === 'cone') {
        this.deps.sound('shot_cannon', this.loudness(f.o));
        this.near(f.x, f.y, f.a, (h) => 'cone' in HERO_FIRE[h]);
      } else if (f.k === 'ring') {
        this.near(f.x, f.y, 0, (h) => 'ring' in HERO_FIRE[h]);
      } else if (f.k === 'chain') this.deps.sound('shot_magic', this.loudness(f.o));
      else if (f.k === 'beam') this.deps.sound('shot_bow', this.loudness(f.o));
      else if (f.k === 'cast') {
        this.deps.sound(castSound(f), this.loudness(f.o));
        this.cast(f.o, f.a, f.s === 3);
      }
    }
  }

  /** New projectiles next to a hero mean that hero's weapon just fired. */
  shots(snap: Snapshot) {
    const seen = new Set<number>();
    for (let i = 0; i < snap.pr.length; i += PROJ_STRIDE) {
      const id = snap.pr[i];
      seen.add(id);
      if (id < 0 || this.shotIds.has(id)) continue;
      const kind = PROJ_KINDS[snap.pr[i + 1]];
      const sound = SHOT_SOUND[kind];
      if (sound) this.deps.sound(sound, this.loudness(snap.pr[i + 6]));
      this.near(snap.pr[i + 2], snap.pr[i + 3], snap.pr[i + 4], (h) => {
        const signal = HERO_FIRE[h];
        return 'proj' in signal && signal.proj === kind;
      });
    }
    this.shotIds = seen;
  }

  private near(x: number, y: number, angle: number, matches: (hero: PlayerSnap['h']) => boolean) {
    for (const p of this.deps.interp.latest?.ps ?? []) {
      if (p.ls !== 0 || !matches(p.h) || Math.hypot(p.x - x, p.y - y) > 220) continue;
      this.fired(p, angle);
      this.count++;
      return;
    }
  }
}

/**
 * Screen positions for pointers to downed teammates, loot and quest marks. `offset` says how far
 * a world point is drawn from the middle of the screen, in CSS pixels.
 */
export function arrows(
  snap: Snapshot,
  you: number,
  offset: (x: number, y: number) => [dx: number, dy: number],
  width: number,
  height: number,
  hudBoxes: () => Box[],
): Arrow[] {
  const out: Arrow[] = [];
  let boxes: Box[] | null = null; // measured only when something is off screen
  const clamp = (x: number, y: number) => ({
    x: Math.max(54, Math.min(width - 54, x)),
    y: Math.max(30, Math.min(height - 34, y)),
  });
  const point = (x: number, y: number, kind: Arrow['kind'], label: string) => {
    const [dx, dy] = offset(x, y);
    if (Math.abs(dx) < width / 2 - 20 && Math.abs(dy) < height / 2 - 20) return;
    boxes ??= hudBoxes();
    const pos = placeMarker(width, height, dx, dy, boxes);
    out.push({ ...clamp(pos.x, pos.y), angle: Math.atan2(dy, dx), kind, label });
  };
  for (const p of snap.ps) if (p.ls === 1 && p.id !== you) point(p.x, p.y, 'mate', 'Revive');
  for (const [, kind, x, y] of snap.pk) {
    const name = PICKUP_KINDS[kind];
    if (name === 'card') point(x, y, 'loot', 'Card');
    else if (name === 'item') point(x, y, 'loot', 'Crate');
  }
  if (snap.chest) point(snap.chest.x, snap.chest.y, 'loot', 'Chest');
  // Active quest objectives are capped to the nearest 2 off-screen points so they never clutter the screen.
  const goals: { x: number; y: number; dx: number; dy: number; dist: number }[] = [];
  const addGoal = (x: number, y: number) => {
    const [dx, dy] = offset(x, y);
    if (Math.abs(dx) < width / 2 - 20 && Math.abs(dy) < height / 2 - 20) return;
    goals.push({ x, y, dx, dy, dist: dx * dx + dy * dy });
  };
  if (snap.q) {
    if (snap.q.phase !== 'active') point(snap.q.x, snap.q.y, 'loot', 'Crate');
    else for (const [x, y] of questPoints(snap.q, you)) addGoal(x, y);
  }
  if (snap.mq) for (const [x, y] of mapQuestPoints(snap.mq, you)) addGoal(x, y);
  goals.sort((a, b) => a.dist - b.dist);
  for (const g of goals.slice(0, 2)) {
    boxes ??= hudBoxes();
    const pos = placeMarker(width, height, g.dx, g.dy, boxes);
    out.push({ ...clamp(pos.x, pos.y), angle: Math.atan2(g.dy, g.dx), kind: 'goal', label: 'Quest' });
  }
  return out;
}
