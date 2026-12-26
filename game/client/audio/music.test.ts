import { afterEach, describe, expect, it, vi } from 'vitest';
import { circleType, type Snapshot } from '../../shared/protocol';
import { GameAudio } from './audio';
import { warns } from './cues';
import { MIX } from './engine';
import { MAP_LEAD, composeBar, leadAt, type Inst } from './score';

const player = (id: number, hp = 100, ls = 0) => ({ id, hp, mhp: 100, ls });
const snap = (ps = [player(1), player(2)], tg: { id: number; ct: number }[] = []) => ({ ps, tg }) as unknown as Snapshot;

describe('making room for bad news', () => {
  const before = snap();

  it('hears a new boss warning once, and no other warning', () => {
    const boss = snap(undefined, [{ id: 7, ct: circleType('warnBoss') }]);
    expect(warns(before, boss, 1)).toBe(true);
    expect(warns(boss, boss, 1)).toBe(false);
    expect(warns(before, snap(undefined, [{ id: 8, ct: circleType('warnEnemy') }]), 1)).toBe(false);
  });

  it('hears an ally going down, and you crossing 35% health', () => {
    expect(warns(before, snap([player(1), player(2, 0, 1)]), 1)).toBe(true);
    expect(warns(before, snap([player(1, 34), player(2)]), 1)).toBe(true);
    expect(warns(snap([player(1, 34), player(2)]), snap([player(1, 20), player(2)]), 1)).toBe(false);
    expect(warns(before, snap([player(1, 36), player(2, 10)]), 1)).toBe(false);
  });
});

it('keeps only the bed, at half level, while paused', () => {
  expect(MIX.paused).toEqual({ bed: 0.5, calm: 0, fight: 0, horde: 0, boss: 0 });
});

it('follows the pause in the snapshot, and lets go of it in the menu', () => {
  const audio = new GameAudio();
  const run = (pause: Snapshot['pause']) =>
    ({ ph: 'running', map: 'farm', pause, lu: null, boss: null, ps: [], tg: [], e: [], st: 1000 }) as unknown as Snapshot;
  audio.follow(null, run({ paused: true, voted: [1], vote: null }), 1);
  expect(audio.scene).toBe('paused');
  audio.follow(null, run(null), 1);
  expect(audio.scene).toBe('calm');
  audio.follow(null, run({ paused: true, voted: [1], vote: null }), 1);
  audio.music('menu');
  expect(audio.scene).toBe('menu');
});

describe('the map lead', () => {
  it('has an instrument for every map', () => {
    expect(MAP_LEAD).toEqual({ city: 'pluck', camp: 'reed', farm: 'bowed', hospital: 'bell', railyard: 'clank' });
  });

  it.each(Object.entries(MAP_LEAD))('plays twice as often on %s, never back to back', (_, favorite) => {
    const count = new Map<Inst, number>();
    for (const seed of [1, 2, 3, 4, 5]) {
      let last: Inst | undefined;
      for (let phrase = 0; phrase < 1200; phrase += 2) {
        const lead = leadAt(seed, phrase, favorite);
        expect(leadAt(seed, phrase + 1, favorite)).toBe(lead);
        expect(lead).not.toBe(last);
        last = lead;
        count.set(lead, (count.get(lead) ?? 0) + 1);
      }
    }
    const others = [...count].filter(([inst]) => inst !== favorite).map(([, n]) => n);
    const mean = others.reduce((a, b) => a + b, 0) / others.length;
    expect(count.get(favorite)! / mean).toBeGreaterThan(1.8);
    expect(count.get(favorite)! / mean).toBeLessThan(2.2);
  });

  it('writes the lead into the bar', () => {
    const bars = Array.from({ length: 64 }, (_, bar) => composeBar(3, bar, 'clank')).flat();
    expect(bars.some((n) => n.inst === 'clank' && n.midi > 0)).toBe(true);
  });
});

describe('starting the audio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('makes no AudioContext until a key or a press', () => {
    const made = vi.fn();
    const listeners = new Map<string, (e: object) => void>();
    vi.stubGlobal('window', { addEventListener: (type: string, listener: (e: object) => void) => listeners.set(type, listener) });
    vi.stubGlobal('KeyboardEvent', class { code = 'Escape'; });
    vi.stubGlobal('AudioContext', class { constructor() { made(); throw new Error('no audio here'); } });
    new GameAudio().load();
    expect(made).not.toHaveBeenCalled();
    listeners.get('keydown')!(new KeyboardEvent('keydown'));
    expect(made).not.toHaveBeenCalled();
    listeners.get('pointerdown')!({});
    expect(made).toHaveBeenCalledTimes(1);
  });
});
