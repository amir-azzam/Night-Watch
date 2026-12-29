// Whether this is being played with fingers, and what the browser is asked to do about it. The
// whole of the phone layout hangs off the `touch` class on <html>.
import { interrupt, isFormField } from '../inputFocus';
import { onSettings, settings, type ControlsChoice } from '../settings';

/**
 * `forced` is ?touch=1 and `detected` is what the device last showed. A choice made in the
 * settings beats both.
 */
export const decideTouch = (choice: ControlsChoice, forced: boolean, detected: boolean) =>
  choice === 'touch' || (choice === 'auto' && (forced || detected));

export const touchOn = () => typeof document !== 'undefined' && document.documentElement.classList.contains('touch');

const listeners = new Set<() => void>();
/** Runs after the layout changes between touch and keys. */
export const onTouchMode = (listener: () => void) => void listeners.add(listener);

const VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover';
const DESKTOP_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
/** How far a mouse has to travel before it counts as a mouse. */
const MOUSE_MOVE = 4;

let running = false;
let lock: WakeLockSentinel | null = null;
let shownAt = 0; // when the page last came back into view

async function holdAwake() {
  if (!running || !touchOn() || document.hidden || (lock && !lock.released)) return;
  try {
    lock = (await navigator.wakeLock?.request('screen')) ?? null;
    if (!running) await lock?.release();
  } catch {
    // Refused, for example on a low battery. The run goes on.
  }
}

/** A run holds the screen awake and cannot be zoomed, so a thumb never gets stuck zoomed in. */
export function setRunActive(active: boolean) {
  if (running === active) return;
  running = active;
  document.querySelector('meta[name=viewport]')?.setAttribute('content', active ? `${VIEWPORT}, maximum-scale=1` : VIEWPORT);
  if (active) void holdAwake();
  else void lock?.release().catch(() => {});
}

/** Full screen and landscape, asked for from a Start, Ready or Join tap. Both may be refused. */
export function enterImmersive() {
  if (!touchOn()) return;
  const orientation = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
  const turn = () => orientation?.lock?.('landscape').catch(() => {});
  if (document.fullscreenElement) void turn();
  else document.documentElement.requestFullscreen?.().then(turn).catch(() => {});
}

/**
 * A phone that was put away loses its socket. When the page is back and the server answers, a
 * reload takes the saved seat again. Otherwise `lost` says the connection is gone.
 */
export function socketClosed(lost: () => void) {
  const backgrounded = document.hidden || performance.now() - shownAt < 5000;
  if (!touchOn() || !backgrounded) return lost();
  const rejoin = () => {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', rejoin);
    fetch('/healthz', { cache: 'no-store' }).then((r) => (r.ok ? location.reload() : lost()), lost);
  };
  document.addEventListener('visibilitychange', rejoin);
  rejoin();
}

/**
 * A browser makes a click only for the first finger down, so with a thumb on the stick every
 * button would be dead to the other one. This makes the click for a later finger.
 */
function clickForLaterFingers() {
  const CLICKABLE = 'button, .goals, .board-shade';
  const SLIP = 12; // further than this is a scroll, not a tap
  const pressed = new Map<number, { node: HTMLElement; x: number; y: number }>();
  let made: { node: HTMLElement; at: number } | null = null;

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || e.isPrimary || !(e.target instanceof Element)) return;
    const node = e.target.closest<HTMLElement>(CLICKABLE);
    if (node) pressed.set(e.pointerId, { node, x: e.clientX, y: e.clientY });
  }, true);
  window.addEventListener('pointercancel', (e) => pressed.delete(e.pointerId), true);
  window.addEventListener('pointerup', (e) => {
    const held = pressed.get(e.pointerId);
    pressed.delete(e.pointerId);
    if (!held || Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLIP) return;
    if (!held.node.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
    made = { node: held.node, at: performance.now() };
    held.node.click(); // a disabled button ignores this, as it does a tap
  }, true);
  // Should a browser make its own click for that finger too, it must not count twice.
  window.addEventListener('click', (e) => {
    if (!e.isTrusted || !made || performance.now() - made.at > 500 || !made.node.contains(e.target as Node)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
}

function start() {
  const forced = new URLSearchParams(location.search).get('touch') === '1';
  let detected = window.matchMedia('(pointer: coarse) and (hover: none)').matches;
  let mouseAt: { x: number; y: number } | null = null;

  const apply = () => {
    const on = decideTouch(settings.controls, forced, detected);
    if (on === touchOn()) return;
    interrupt(); // whatever is held belongs to the other way of playing
    document.documentElement.classList.toggle('touch', on);
    if (on) void holdAwake();
    for (const listener of listeners) listener();
  };
  const detect = (touch: boolean) => {
    detected = touch;
    apply();
  };
  apply();
  onSettings(apply);
  clickForLaterFingers();

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    mouseAt = null;
    if (detected) return;
    // On a menu or a card the layout waits for the tap to land, or it would move from under it.
    if (e.target instanceof Element && e.target.closest('#game')) detect(true);
    else window.addEventListener('pointerup', () => setTimeout(() => detect(true)), { once: true });
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !detected) return;
    mouseAt ??= { x: e.clientX, y: e.clientY };
    if (Math.hypot(e.clientX - mouseAt.x, e.clientY - mouseAt.y) <= MOUSE_MOVE) return;
    mouseAt = null;
    detect(false);
  });
  // Heard before the game's own key listeners, so the key that switches back still steers.
  window.addEventListener('keydown', (e) => {
    if (detected && DESKTOP_KEYS.has(e.code) && !isFormField(e.target)) detect(false);
  }, true);
  window.addEventListener('gesturestart', (e) => { if (running && touchOn()) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (touchOn()) interrupt();
      return;
    }
    shownAt = performance.now();
    void holdAwake();
  });
}

// Tests import this with no window, or with a bare stand in for one.
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') start();
