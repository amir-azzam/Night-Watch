// The renderer's shape, the keys, your own hero's prediction, the input sent to the server, shot
// sounds and the off screen arrows. Nothing here draws.
import { DODGE_BIT, slotBit } from '../shared/data/abilityBar';
import { MAPS } from '../shared/data/map';
import { PICKUP_KINDS, PROJ_KINDS, PROJ_STRIDE, type Fx, type PlayerSnap, type Snapshot } from '../shared/protocol';
import type { AimMode } from '../shared/types';
import { HERO_ATTACK_SOUND, SHOT_SOUND, castSound, type Sfx } from './audio/cues';
import { HERO_FIRE } from './anim/profiles';
import type { Interpolator } from './interp';
import { gameKey, onInputBlocked } from './inputFocus';
import { layoutMarkers, type Arrow, type Box, type Want } from './markers';
import { mapQuestPoints, questPoints } from './draw/quest';
import type { Net } from './net';
import { Predictor } from './predict';
import { cursorFor, type Aim } from './touch/aim';
import { chooseAim, onAimChosen, settings } from './settings';
import { AIM_CYCLE } from './ui/parts';

export type { Arrow };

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

/** How long a touch cast holds the cursor. The server aims with the newest input at its tick. */
const AIM_HOLD_MS = 300;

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
  private cursor: Point = { x: 0, y: 0 };
  private dodgedAt = -1e9;
  private stick: Point = { x: 0, y: 0 }; // the touch stick, zero at rest
  private aimHold: { aim: Aim; until: number; overAuto: boolean } | null = null;
  /** Where the weapon points in Full manual on touch. */
  private weaponWay: Point | null = null;

  constructor(private deps: Pick<GameDeps, 'net' | 'you'>) {
    window.addEventListener('keydown', (e) => {
      // Only a fresh press counts. A key held while the game could not hear it stays dead until
      // it is let go, so its repeats must not bring it back.
      if (e.repeat) {
        if (this.held.has(e.code) && (e.code === 'Space' || e.code in CAST_KEYS)) e.preventDefault();
        return;
      }
      if (!gameKey(e)) return;
      this.held.add(e.code);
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
    // The settings, a focused field or the window losing focus: drop everything that is pressed.
    onInputBlocked(() => this.release());
  }

  /**
   * Lets go of every key, cast and dodge, and tells the server so at once. A hidden tab stops
   * drawing, so waiting for the next frame would leave the hero walking.
   */
  release() {
    this.held.clear();
    this.stick = { x: 0, y: 0 };
    this.dropActions();
    if (this.sentMove !== '' && this.sentMove !== '0,0') this.transmit({ x: 0, y: 0 });
  }

  reset() {
    this.predictor.reset();
    this.predictedFrom = null;
    this.sentAt.clear();
    this.sentMove = '';
    this.aim = settings.aim;
    this.weaponWay = null;
    this.stick = { x: 0, y: 0 };
    this.dropActions();
  }

  /** Forgets every cast, dodge and held aim, and leaves movement alone. */
  dropActions() {
    this.casts = 0;
    this.wantsDodge = false;
    this.aimHold = null;
  }

  private down(keys: string[]) {
    return keys.some((k) => this.held.has(k));
  }

  /** The keys, or the touch stick while no movement key is down. */
  move(): Point {
    const x = Number(this.down(HELD.right)) - Number(this.down(HELD.left));
    const y = Number(this.down(HELD.down)) - Number(this.down(HELD.up));
    return x || y ? { x, y } : this.stick;
  }

  setStick(move: Point) {
    this.stick = move;
  }

  /** The way you last walked. */
  get heading(): Point {
    return this.facing;
  }

  cast(slot: number) {
    this.casts |= slotBit(slot);
  }

  pressDodge() {
    this.wantsDodge = true;
  }

  /**
   * Holds the cursor where a touch cast points. With `overAuto`, Full auto is told to take the
   * cursor for that long, then goes back to choosing for itself.
   */
  holdAim(now: number, aim: Aim, overAuto: boolean) {
    this.aimHold = { aim, overAuto, until: now + AIM_HOLD_MS };
  }

  aimWeapon(way: Point) {
    this.weaponWay = way;
  }

  /** Puts the cursor where touch play has it, in place of the mouse. */
  touchCursor(now: number, hero: Point, out: Point) {
    if (this.aimHold && now >= this.aimHold.until) this.aimHold = null;
    const way = (this.aim === 'manual' && this.weaponWay) || this.facing;
    Object.assign(out, cursorFor(this.aimHold?.aim ?? { way }, hero));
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
    this.cursor = { x: cursor.x, y: cursor.y };
    this.sendIn -= deltaMs;
    const move = this.move();
    // A change of direction or a key press does not wait for the next slot. A thumb on the stick
    // drifts every frame, so while it walks only starting and stopping are that urgent.
    const changed = `${move.x},${move.y}` !== this.sentMove;
    const drifting = move === this.stick && (move.x !== 0 || move.y !== 0) && this.sentMove !== '' && this.sentMove !== '0,0';
    if (this.sendIn > 0 && !this.casts && (!changed || drifting)) return;
    this.transmit(move);
  }

  private transmit(move: Point) {
    this.sentMove = `${move.x},${move.y}`;
    this.sendIn = 1000 / 30;
    this.sentAt.set(++this.seq, performance.now());
    this.sentAt.delete(this.seq - 120);
    this.deps.net.send({
      t: 'in', s: this.seq, mx: move.x, my: move.y,
      ax: Math.round(this.cursor.x), ay: Math.round(this.cursor.y), am: this.aim === 'auto' && this.aimHold?.overAuto ? 'cursor' : this.aim, k: this.casts,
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

  private ownerHero(owner: number): PlayerSnap | undefined {
    return this.deps.interp.latest?.ps.find((p) => p.id === owner);
  }

  fx(list: Fx[]) {
    // A melee or nova signature weapon shows itself as an effect centred on its owner.
    for (const f of list) {
      if (f.k === 'cone') {
        const who = this.ownerHero(f.o);
        const sfx: Sfx = who && 'cone' in HERO_FIRE[who.h] ? HERO_ATTACK_SOUND[who.h] : 'shot_cannon';
        this.deps.sound(sfx, this.loudness(f.o));
        this.near(f.x, f.y, f.a, (h) => 'cone' in HERO_FIRE[h]);
      } else if (f.k === 'ring') {
        const who = this.ownerHero(f.o);
        if (who && 'ring' in HERO_FIRE[who.h]) this.deps.sound(HERO_ATTACK_SOUND[who.h], this.loudness(f.o));
        this.near(f.x, f.y, 0, (h) => 'ring' in HERO_FIRE[h]);
      } else if (f.k === 'boom') {
        const who = this.ownerHero(f.o);
        if (who?.h === 'tullo') {
          this.deps.sound(HERO_ATTACK_SOUND.tullo, this.loudness(f.o));
          this.fired(who, Math.atan2(f.y - who.y, f.x - who.x));
          this.count++;
        }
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

/** How many of the nearest quest marks and of the nearest loot get a pointer. */
const GOALS = 2, LOOT = 3;

/**
 * Screen positions for pointers to downed teammates, quest marks and loot. `offset` says how far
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
  const rescues: Want[] = [], goals: Want[] = [], loot: Want[] = [];
  const point = (into: Want[], x: number, y: number, kind: Arrow['kind'], label: string) => {
    const [dx, dy] = offset(x, y);
    if (Math.abs(dx) < width / 2 - 20 && Math.abs(dy) < height / 2 - 20) return;
    into.push({ dx, dy, kind, label });
  };
  for (const p of snap.ps) if (p.ls === 1 && p.id !== you) point(rescues, p.x, p.y, 'mate', 'Revive');
  for (const [, kind, x, y] of snap.pk) {
    const name = PICKUP_KINDS[kind];
    if (name === 'card') point(loot, x, y, 'loot', 'Card');
    else if (name === 'item') point(loot, x, y, 'loot', 'Crate');
  }
  if (snap.chest) point(loot, snap.chest.x, snap.chest.y, 'loot', 'Chest');
  if (snap.q) {
    if (snap.q.phase !== 'active') point(loot, snap.q.x, snap.q.y, 'loot', 'Crate');
    else for (const [x, y] of questPoints(snap.q, you)) point(goals, x, y, 'goal', 'Quest');
  }
  if (snap.mq) for (const [x, y] of mapQuestPoints(snap.mq, you)) point(goals, x, y, 'goal', 'Quest');
  if (!rescues.length && !goals.length && !loot.length) return []; // the HUD is only measured when needed
  const nearest = (list: Want[], n: number) => list.sort((a, b) => a.dx ** 2 + a.dy ** 2 - (b.dx ** 2 + b.dy ** 2)).slice(0, n);
  return layoutMarkers(width, height, [...rescues, ...nearest(goals, GOALS), ...nearest(loot, LOOT)], hudBoxes());
}
