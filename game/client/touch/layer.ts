// The touch controls on screen: the movement stick, the thumb keys and what a finger on them does.
// The geometry is in math.ts, who owns which finger in input.ts, and what a cast points at in aim.ts.
import { ABILITY_KEYS, abilityBar } from '../../shared/data/abilityBar';
import { DODGE } from '../../shared/data/rules';
import type { PlayerSnap, Snapshot } from '../../shared/protocol';
import type { HeroId } from '../../shared/types';
import type { Controls } from '../controls';
import { el } from '../dom';
import { interrupt, onInputBlocked } from '../inputFocus';
import { icon, shapeIcon } from '../ui/icons';
import { abilityAim, dragAim, tapAim, type AbilityAim } from './aim';
import { TouchInput, type Blocked, type Press, type Surface } from './input';
import { BUTTONS, castGate, plate, puckOffset, type Button, type Plate, type Point, type View } from './math';
import { onTouchMode, touchOn } from './mode';

/** A tap kept for an ability that is nearly ready waits this long, the cooldown and the trip to the server. */
const BUFFER_MS = 700;
const FLASH_MS = 80;
/** The ring drawn around a key while it is aimed. */
const THROW_RING = 64;

/** The shape on the ground while a key is dragged. */
export interface Preview {
  spec: Exclude<AbilityAim, { kind: 'instant' }>;
  /** The way of the drag on the ground. */
  dir: Point;
  share: number;
  cancelled: boolean;
}

interface KeyNode { root: HTMLElement; icon: HTMLElement; sec: HTMLElement; pips: HTMLElement; lock: HTMLElement }

export interface LayerDeps {
  controls: Controls;
  /** The way on the ground that a drag on screen points, from the hero. */
  groundWay: (hero: Point, dx: number, dy: number) => Point;
}

export class TouchLayer {
  private input = new TouchInput();
  private root = el('div', { hidden: true });
  private stickNode = el('div', { class: 'tstick' }, el('i'));
  private ring = el('div', { class: 'aim-ring', hidden: true });
  private tether = el('div', { class: 'aim-tether', hidden: true });
  private knob = el('div', { class: 'aim-knob', hidden: true });
  private name = el('div', { class: 'aim-name', hidden: true });
  private keys = new Map<Button, KeyNode>();
  private view: View = { w: 1, h: 1, sl: 12, sr: 12, st: 12, sb: 12 };
  private plate: Plate = plate(this.view);
  private latest: Snapshot | null = null;
  private me: PlayerSnap | null = null;
  private drawnHero: HeroId | null = null;
  private buffer: { press: Press; until: number } | null = null;

  constructor(private deps: LayerDeps, after: HTMLElement) {
    this.root.id = 'touch';
    this.root.append(this.stickNode);
    for (const id of BUTTONS) {
      const mark = el('span', { class: 'mark' });
      const sec = el('span', { class: 'sec' });
      const pips = el('span', { class: 'pips', hidden: true }, el('i'), el('i'));
      const lock = el('span', { class: 'lv' });
      const root = el('div', { class: id === 'dodge' ? 'tkey dodge' : `tkey k${id}` },
        el('i', { class: 'sweep' }),
        id === 'dodge' ? null : el('kbd', { text: ABILITY_KEYS[id] }),
        mark, sec, lock, pips);
      this.keys.set(id, { root, icon: mark, sec, pips, lock });
      this.root.append(root);
    }
    this.keys.get('dodge')!.icon.append(shapeIcon('dodge', 32));
    this.root.append(this.ring, this.tether, this.knob, this.name);
    after.after(this.root);

    this.root.addEventListener('pointerdown', (e) => this.down(e));
    this.root.addEventListener('pointermove', (e) => this.move(e));
    this.root.addEventListener('pointerup', (e) => this.up(e));
    // Taken away by the browser: nothing is cast. After a lift the finger is already gone.
    const cancel = (e: PointerEvent) => {
      if (!this.input.owns(e.pointerId)) return;
      this.input.cancel(e.pointerId);
      this.changed();
    };
    this.root.addEventListener('pointercancel', cancel);
    this.root.addEventListener('lostpointercapture', cancel);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());

    onInputBlocked(() => this.drop());
    onTouchMode(() => { this.drop(); this.root.hidden = true; });
    const measure = () => this.measure();
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
  }

  reset() {
    this.drop();
    this.input.block('none');
    this.latest = null;
    this.me = null;
    this.root.hidden = true;
  }

  private drop() {
    this.input.drop();
    this.buffer = null;
    this.changed();
  }

  private measure() {
    if (this.root.hidden) return;
    const pad = getComputedStyle(this.root);
    const margin = (v: string) => Math.max(12, parseFloat(v) || 0);
    const next: View = {
      w: window.visualViewport?.width ?? window.innerWidth,
      h: window.visualViewport?.height ?? window.innerHeight,
      sl: margin(pad.paddingLeft), sr: margin(pad.paddingRight), st: margin(pad.paddingTop), sb: margin(pad.paddingBottom),
    };
    const turned = this.plate.portrait !== next.h > next.w && this.view.w > 1;
    this.view = next;
    this.plate = plate(next);
    if (turned) interrupt(); // a turned phone has moved everything from under the thumbs
    for (const [id, node] of this.keys) {
      const spot = this.plate.keys[id];
      Object.assign(node.root.style, {
        left: `${spot.x - spot.size / 2}px`, top: `${spot.y - spot.size / 2}px`,
        width: `${spot.size}px`, height: `${spot.size}px`, borderRadius: `${spot.radius}px`,
      });
    }
    this.changed();
  }

  private surface(): Surface {
    return { view: this.view, plate: this.plate, keyKind: (b) => this.keyKind(b), manual: this.deps.controls.aim === 'manual' };
  }

  private left(button: Button) {
    const mine = this.latest?.me;
    if (!mine) return -1;
    return button === 'dodge' ? mine.dodge : mine.ab[button];
  }

  private keyKind(button: Button) {
    if (!this.me) return 'off';
    if (button === 'dodge') return 'instant';
    if (this.left(button) < 0) return 'off';
    return abilityAim(this.me.h, button).kind === 'instant' ? 'instant' : 'aimed';
  }

  private down(e: PointerEvent) {
    e.preventDefault(); // no mouse events made up from the touch, which would move the cursor
    this.root.setPointerCapture?.(e.pointerId);
    const at = { x: e.clientX, y: e.clientY };
    const press = this.input.down(e.pointerId, at, this.surface());
    for (const id of BUTTONS) if (this.input.held(id)) this.flash(id);
    if (press) this.fire(press, performance.now());
    this.changed();
  }

  private move(e: PointerEvent) {
    if (!this.input.owns(e.pointerId)) return;
    this.input.move(e.pointerId, { x: e.clientX, y: e.clientY }, this.surface());
    this.changed();
  }

  private up(e: PointerEvent) {
    if (!this.input.owns(e.pointerId)) return;
    const press = this.input.up(e.pointerId, { x: e.clientX, y: e.clientY }, this.surface());
    if (press) this.fire(press, performance.now());
    this.changed();
  }

  private flashed = new Set<Button>();
  /** An 80 ms invert, once for each press. */
  private flash(id: Button) {
    if (this.flashed.has(id)) return;
    this.flashed.add(id);
    const node = this.keys.get(id)!.root;
    node.classList.add('pressed');
    setTimeout(() => {
      node.classList.remove('pressed');
      this.flashed.delete(id);
    }, FLASH_MS);
  }

  /** Sends a press to the server if it is ready, or keeps it for a moment if it nearly is. */
  private fire(press: Press, now: number) {
    const gate = castGate(this.left(press.button), press.button === 0 ? this.latest?.me?.qUses : -1);
    if (gate === 'no') return;
    if (gate === 'buffer') {
      this.buffer = { press, until: now + BUFFER_MS };
      return;
    }
    this.buffer = null;
    this.send(press, now);
  }

  private send({ button, drag }: Press, now: number) {
    const { controls } = this.deps;
    const me = this.me;
    if (!me || !this.latest) return;
    navigator.vibrate?.(10);
    if (button === 'dodge') return controls.pressDodge();
    const spec = abilityAim(me.h, button);
    if (spec.kind !== 'instant') {
      const dash = spec.kind === 'way' && spec.shape === 'dash';
      const aim = drag
        ? dragAim(spec, me, this.deps.groundWay(me, drag.dx, drag.dy), drag.share)
        : tapAim(spec, button, { hero: me, enemies: this.latest.e, facing: controls.heading, stick: controls.move() });
      // On Full auto a tap leaves the choice to the server. A drag or a dash is yours to steer.
      const own = !!drag || dash;
      if (aim && (own || controls.aim !== 'auto')) controls.holdAim(now, aim, own);
    }
    controls.cast(button);
  }

  /** The stick and the aim, told to the game and drawn, the moment a finger changes them. */
  private changed() {
    const { controls } = this.deps;
    if (!touchOn()) return;
    controls.setStick(this.input.move2d());
    const weapon = this.input.weapon;
    if (weapon && this.me) controls.aimWeapon(this.deps.groundWay(this.me, weapon.x, weapon.y));
    this.drawStick();
    this.drawAim();
  }

  private drawStick() {
    const stick = this.input.stick();
    const at = stick?.origin ?? this.plate.rest;
    const puck = stick ? puckOffset(stick) : { x: 0, y: 0 };
    this.stickNode.classList.toggle('held', !!stick);
    this.stickNode.style.transform = `translate(${at.x}px, ${at.y}px)`;
    (this.stickNode.firstElementChild as HTMLElement).style.transform = `translate(${puck.x}px, ${puck.y}px)`;
  }

  private drawAim() {
    const aiming = this.input.aiming();
    for (const [id, node] of this.keys) {
      node.root.classList.toggle('aiming', aiming?.button === id);
      node.root.classList.toggle('cancel', aiming?.button === id && aiming.state === 'cancel');
    }
    this.ring.hidden = this.name.hidden = !aiming;
    // Brought back to cancel, the knob would sit on the cross.
    this.tether.hidden = this.knob.hidden = !aiming || aiming.state === 'cancel';
    if (!aiming || aiming.button === 'dodge' || !this.me) return;
    const spot = this.plate.keys[aiming.button];
    let dx = aiming.at.x - aiming.start.x, dy = aiming.at.y - aiming.start.y;
    const far = Math.hypot(dx, dy);
    if (far > THROW_RING) {
      dx *= THROW_RING / far;
      dy *= THROW_RING / far;
    }
    this.ring.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
    this.knob.style.transform = `translate(${spot.x + dx}px, ${spot.y + dy}px)`;
    this.tether.style.transform = `translate(${spot.x}px, ${spot.y}px) rotate(${Math.atan2(dy, dx)}rad)`;
    this.tether.style.width = `${Math.hypot(dx, dy)}px`;
    const text = aiming.state === 'cancel' ? 'Release to cancel' : abilityBar(this.me.h)[aiming.button].name;
    if (this.name.textContent !== text) this.name.textContent = text;
    this.name.style.bottom = `${this.view.sb + 52}px`;
  }

  /** Each drawn frame: what the run allows, the cooldowns on the keys and any tap still waiting. */
  update(latest: Snapshot, me: PlayerSnap | undefined, now: number) {
    if (!touchOn()) {
      this.root.hidden = true;
      return;
    }
    this.latest = latest;
    this.me = me ?? null;
    if (this.root.hidden) {
      this.root.hidden = false;
      this.measure();
    }
    const over = latest.ph === 'won' || latest.ph === 'lost';
    const blocked: Blocked = over || latest.pause?.paused || !me || me.ls !== 0 ? 'all'
      : latest.lu || latest.cd > 0 ? 'actions' : 'none';
    this.root.classList.toggle('out', over || !me || me.ls !== 0);
    if (blocked !== this.input.blocking) {
      this.input.block(blocked);
      this.buffer = null;
      if (blocked === 'all') this.deps.controls.release();
      else if (blocked === 'actions') this.deps.controls.dropActions();
      this.changed();
    }
    if (this.buffer) {
      const { press, until } = this.buffer;
      if (now > until) this.buffer = null;
      else if (castGate(this.left(press.button), press.button === 0 ? latest.me?.qUses : -1) === 'now') {
        this.buffer = null;
        this.send(press, now);
      }
    }
    this.drawKeys();
  }

  private drawKeys() {
    const mine = this.latest?.me;
    const me = this.me;
    if (!mine || !me) return;
    const slots = abilityBar(me.h);
    if (this.drawnHero !== me.h) {
      this.drawnHero = me.h;
      slots.forEach((slot, i) => {
        const node = this.keys.get(i as Button)!;
        const aim = abilityAim(me.h, i);
        node.icon.replaceChildren(shapeIcon(aim.kind === 'way' ? aim.shape : slot.shape, 28));
        node.lock.replaceChildren(icon('lock', 16), el('span', { text: `Lv ${slot.unlockLevel}` }));
      });
    }
    for (const [id, node] of this.keys) {
      const left = this.left(id);
      const whole = id === 'dodge' ? DODGE.cooldown : slots[id].cooldown;
      const uses = id === 0 ? mine.qUses : -1;
      const state = left < 0 ? 'locked' : left > 0 && !(uses > 0) ? 'cooling' : 'ready';
      for (const name of ['locked', 'cooling', 'ready']) node.root.classList.toggle(name, name === state);
      node.root.style.setProperty('--left', left > 0 ? String(Math.min(1, left / whole)) : '0');
      const sec = state === 'cooling' ? String(Math.ceil(left)) : '';
      if (node.sec.textContent !== sec) node.sec.textContent = sec;
      node.pips.hidden = uses < 0 || state === 'locked';
      [...node.pips.children].forEach((pip, n) => pip.classList.toggle('spent', n >= uses));
    }
  }

  preview(): Preview | null {
    const aiming = this.input.aiming();
    const me = this.me;
    if (!aiming?.drag || aiming.button === 'dodge' || !me) return null;
    const spec = abilityAim(me.h, aiming.button);
    if (spec.kind === 'instant') return null;
    const { dx, dy, share } = aiming.drag;
    return { spec, dir: this.deps.groundWay(me, dx, dy), share, cancelled: aiming.state === 'cancel' };
  }
}
