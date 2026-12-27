import { afterAll, describe, expect, it, vi } from 'vitest';
import { gameKey, isFormField, onInputBlocked, setSettingsOpen } from './inputFocus';
import { layoutMarkers, markerBoxes, overlaps, type Arrow, type Box, type Want } from './markers';
import { LINGER, Ledger, NUMBER_CAP, WINDOW, placeNumbers, stackTags, tagBox, type Anchor } from './three/overlay';

const hit = (key: number, value: number, big = false) => ({ x: 0, y: 0, up: 1, value, key, big });
const shown = (ledger: Ledger, now: number) => ledger.live(now).map((t) => [t.key, t.value]);

describe('damage totals', () => {
  it('keeps one per target and adds up a window of hits', () => {
    const ledger = new Ledger();
    ledger.add(0, hit(7, 10));
    ledger.add(0.1, hit(7, 5));
    ledger.add(0.2, hit(-1, 100, true));
    expect(shown(ledger, 0.2)).toEqual([[-1, 100], [7, 15]]);
  });

  it('replaces the total with the next window and expires after the last hit', () => {
    const ledger = new Ledger();
    ledger.add(0, hit(7, 10));
    ledger.add(WINDOW + 0.01, hit(7, 3));
    ledger.add(WINDOW + 0.05, hit(7, 4));
    expect(shown(ledger, WINDOW + 0.05)).toEqual([[7, 7]]);
    expect(shown(ledger, WINDOW + 0.04 + LINGER)).toEqual([[7, 7]]);
    expect(shown(ledger, WINDOW + 0.06 + LINGER)).toEqual([]);
  });

  it('caps every entry, big ones included, and drops the stalest small one first', () => {
    const ledger = new Ledger();
    ledger.add(0, hit(-1, 9, true));
    for (let key = 1; key < 60; key++) ledger.add(key / 1000, hit(key, 2, key % 10 === 0));
    const keys = ledger.live(0.06).map((t) => t.key);
    expect(keys).toHaveLength(NUMBER_CAP);
    expect(new Set(keys).size).toBe(NUMBER_CAP);
    expect(keys[0]).toBe(-1);
    expect([10, 20, 30, 40, 50].every((key) => keys.includes(key))).toBe(true);
    expect(keys).not.toContain(1);
    expect(keys).toContain(59);
    const bigOnly = new Ledger();
    for (let key = 1; key <= NUMBER_CAP; key++) bigOnly.add(0, hit(key, 2, true));
    bigOnly.add(0.01, hit(99, 2));
    expect(bigOnly.live(0.02).map((t) => t.key)).not.toContain(99);
    bigOnly.add(0.01, hit(-1, 2, true));
    expect(bigOnly.live(0.02)).toHaveLength(NUMBER_CAP);
    expect(bigOnly.live(0.02)[0].key).toBe(-1);
  });
});

const pairs = <T>(list: T[]) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b] as const));

describe('hero labels', () => {
  const crowd = (status = false): Anchor[] => [1, 2, 3, 4].map((id) => ({ id, px: 640 + id * 6, py: 360 + id * 2, width: 70, status, mine: id === 3 }));

  it('stacks four heroes on one spot without overlap, yours on the ground', () => {
    for (const status of [false, true]) {
      const placed = stackTags(crowd(status), new Map());
      expect(placed).toHaveLength(4);
      for (const [a, b] of pairs(placed)) expect(overlaps(a.box, b.box)).toBe(false);
      expect(placed[0]).toMatchObject({ id: 3, lift: 0 });
      expect(placed.map((p) => p.id)).toEqual([3, 1, 2, 4]);
    }
  });

  it('holds a lift while heroes shuffle and lets it go once there is room', () => {
    const lifts = new Map<number, number>();
    const two = (gap: number): Anchor[] => [1, 2].map((id) => ({ id, px: 640 + (id - 1) * gap, py: 360, width: 60, status: false, mine: id === 1 }));
    const lift = (gap: number) => stackTags(two(gap), lifts)[1].lift;
    const up = lift(30);
    expect(up).toBeGreaterThan(0);
    expect(lift(63)).toBe(up);
    expect(lift(90)).toBe(0);
  });
});

describe('damage number placing', () => {
  const at = (key: number, big = false) => ({ px: 640, py: 360, width: 24, height: big ? 18 : 13, big, key });

  it('keeps off the hero labels and off other numbers', () => {
    const label = tagBox(640, 372, 70, true);
    const placed = placeNumbers([at(-1, true), at(1, true), at(2), at(3), at(4), at(5), at(6), at(7)], [label]);
    for (const p of placed) expect(overlaps(p.box, label)).toBe(false);
    for (const [a, b] of pairs(placed)) expect(overlaps(a.box, b.box)).toBe(false);
  });

  it('always finds the big ones a place and leaves out small ones that have none', () => {
    const wall: Box = { left: 500, right: 800, top: 290, bottom: 400 };
    const placed = placeNumbers([at(-1, true), at(1)], [wall]);
    expect(placed.map((p) => p.key)).toEqual([-1]);
    expect(placed[0].box.bottom).toBeLessThan(wall.top);
  });
});

/** The HUD's boxes as the client measures them, roughly: top centre, team, tasks and the bottom. */
const hud = (width: number, height: number): Box[] => [
  { left: width / 2 - 170, top: 0, right: width / 2 + 170, bottom: 76 },
  { left: 0, top: 8, right: 230, bottom: 220 },
  { left: width - 280, top: 8, right: width, bottom: 210 },
  { left: width / 2 - 290, top: height - 130, right: width / 2 + 290, bottom: height },
  { left: 0, top: height - 34, right: width, bottom: height },
];

describe.each([[1280, 720], [960, 540]])('off screen markers at %i by %i', (width, height) => {
  const marks = (dx: number, dy: number, kinds: Arrow['kind'][]): Want[] =>
    kinds.map((kind, i) => ({ dx: dx * (1 + i / 7), dy: dy * (1 + i / 7), kind, label: kind }));
  const clear = (out: Arrow[], blocks: Box[]) => {
    for (const [a, b] of pairs(out)) {
      for (const one of markerBoxes(a)) for (const other of markerBoxes(b)) expect(overlaps(one, other), `${a.label} on ${b.label}`).toBe(false);
    }
    for (const a of out) {
      for (const box of markerBoxes(a)) {
        expect(blocks.some((b) => overlaps(box, b))).toBe(false);
        expect(box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height).toBe(true);
      }
    }
  };

  it.each([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 0.55], [-1, -0.6], [0.3, 1]])(
    'lays collinear targets toward (%f, %f) side by side and keeps every rescue', (x, y) => {
      const wants = marks(x * 3000, y * 3000, ['mate', 'mate', 'mate', 'goal', 'goal', 'loot', 'loot', 'loot']);
      const out = layoutMarkers(width, height, wants, hud(width, height));
      expect(out.filter((a) => a.kind === 'mate')).toHaveLength(3);
      expect(out.filter((a) => a.kind === 'goal')).toHaveLength(2);
      clear(out, hud(width, height));
      // Each still points the way its target lies.
      for (const a of out) expect(a.angle).toBeCloseTo(Math.atan2(y, x));
    });

  it('leaves out loot before it moves it far from its bearing', () => {
    const out = layoutMarkers(width, height, marks(3000, 0, Array<Arrow['kind']>(40).fill('loot')), hud(width, height));
    expect(out.length).toBeGreaterThan(2);
    expect(out.length).toBeLessThan(40);
    clear(out, hud(width, height));
    for (const a of out) expect(a.x).toBeGreaterThan(width / 2);
  });
});

/** An element as the focus rule sees one. */
const node = (tagName: string) => ({ tagName }) as unknown as EventTarget;
const key = (code: string, tagName = 'BODY') => ({ code, target: node(tagName) });

describe('who a key belongs to', () => {
  afterAll(() => setSettingsOpen(false));

  it('leaves form fields every key and buttons their own two', () => {
    for (const tag of ['INPUT', 'SELECT', 'TEXTAREA']) {
      expect(isFormField(node(tag))).toBe(true);
      for (const code of ['ArrowUp', 'Space', 'KeyW', 'KeyP', 'Digit1', 'Tab']) expect(gameKey(key(code, tag))).toBe(false);
    }
    expect([gameKey(key('Space', 'BUTTON')), gameKey(key('Enter', 'BUTTON'))]).toEqual([false, false]);
    expect([gameKey(key('KeyW', 'BUTTON')), gameKey(key('Space'))]).toEqual([true, true]);
  });

  it('hears nothing while the settings are open, and says so once they open', () => {
    let dropped = 0;
    const stop = onInputBlocked(() => dropped++);
    setSettingsOpen(true);
    expect([dropped, gameKey(key('KeyW'))]).toEqual([1, false]);
    setSettingsOpen(false);
    expect([dropped, gameKey(key('KeyW'))]).toEqual([1, true]);
    stop();
  });
});

describe('what is sent while the keys belong elsewhere', () => {
  it('lets go of movement, casts and dodge at once, and stays still until a fresh press', async () => {
    const window = new EventTarget();
    vi.stubGlobal('window', window);
    const { Controls } = await import('./controls');
    const sent: { mx: number; my: number; k: number }[] = [];
    const controls = new Controls({ net: { send: (m: object) => sent.push(m as typeof sent[number]) } as never, you: () => 1 });
    const press = (type: string, code: string, tagName = 'BODY', repeat = false) => {
      const e = Object.assign(new Event(type, { cancelable: true }), { code, repeat });
      Object.defineProperty(e, 'target', { value: { tagName } });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const send = () => {
      controls.send(100, { x: 0, y: 0 });
      const last = sent.at(-1)!;
      return [last.mx, last.my, last.k];
    };

    press('keydown', 'KeyD');
    press('keydown', 'KeyQ');
    expect(send()).toEqual([1, 0, 1]);
    const before = sent.length;
    press('keydown', 'KeyE');
    setSettingsOpen(true);
    // Sent there and then, with no frame drawn, and the cast that was waiting is gone.
    expect(sent.slice(before).map((m) => [m.mx, m.my, m.k])).toEqual([[0, 0, 0]]);
    expect(press('keydown', 'ArrowDown', 'SELECT')).toBe(false);
    expect(press('keydown', 'Space', 'SELECT')).toBe(false);
    expect(press('keydown', 'Space', 'BUTTON')).toBe(false);
    expect(send()).toEqual([0, 0, 0]);
    setSettingsOpen(false);
    // Still held from before: its repeats do not bring it back.
    press('keydown', 'KeyD', 'BODY', true);
    press('keydown', 'ArrowDown', 'BODY', true);
    expect(send()).toEqual([0, 0, 0]);
    press('keyup', 'KeyD', 'SELECT');
    press('keydown', 'KeyD');
    expect(send()).toEqual([1, 0, 0]);
    press('keyup', 'KeyD', 'SELECT');
    expect(send()).toEqual([0, 0, 0]);
    vi.unstubAllGlobals();
  });
});
